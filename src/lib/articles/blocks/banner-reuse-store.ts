import "server-only";

import { and, desc, eq, gte, isNotNull, isNull, ne, sql } from "drizzle-orm";

import { readSwitch, switchKeys, switchOn } from "@/lib/articles/website-switch";
import { db } from "@/lib/db";
import { articleBannerWords, usageEvents } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { fullBannerWords, pickSavedBannerWords, REUSE_LIMIT, REUSE_MAX_AGE_DAYS, type BannerWordsKey, type FullBannerWords } from "./banner-reuse";

/**
 * "Reuse article banners": the Admin switch (Admin > Spending; Off, chosen
 * websites, all websites, lib/articles/website-switch.ts; no row is Off) and
 * the saved words (article_banner_words, migration 0142). The rule is
 * banner-reuse.ts. Every read and write here is skipped while the switch is
 * off, and a failure only means new words are written, as before.
 */
export const REUSE_BANNER_KEYS = switchKeys("reuse_banners");

export const readReuseBannerSettings = (executor: Pick<Executor, "select"> = db) => readSwitch(REUSE_BANNER_KEYS, executor);

/** Off when it cannot be read: the words are then written for the article, as before. */
export async function reuseBannersOn(websiteId: string, executor: Pick<Executor, "select"> = db): Promise<boolean> {
  try {
    return await switchOn(REUSE_BANNER_KEYS, websiteId, executor);
  } catch (error) {
    console.error("[banner-reuse] the setting could not be read; the banner words are written as before", error instanceof Error ? error.message : error);
    return false;
  }
}

const uses = sql<number>`(select count(*)::int from ${articleBannerWords} as used where used.reused_from = ${articleBannerWords.id})`;
const sameKey = (key: BannerWordsKey) =>
  and(
    eq(articleBannerWords.websiteId, key.websiteId),
    eq(articleBannerWords.language, key.language),
    eq(articleBannerWords.target, key.target),
    eq(articleBannerWords.offerKey, key.offerKey),
  );

export type TakenBannerWords = { words: FullBannerWords; reusedFrom: string | null };

/**
 * Saved words for this article (banner-reuse.ts), or null: then the model
 * writes them. A second try of the same article finds what its first one
 * took or wrote, when they still fit. A reuse is recorded here, in the same
 * transaction that counts the set's uses, so two articles at once cannot
 * both take its last use.
 */
export async function takeSavedBannerWords(
  key: BannerWordsKey,
  articleId: string,
  accepts: (words: FullBannerWords) => boolean,
  now: Date = new Date(),
): Promise<TakenBannerWords | null> {
  const [own] = await db
    .select({ words: articleBannerWords.words, reusedFrom: articleBannerWords.reusedFrom })
    .from(articleBannerWords)
    .where(and(eq(articleBannerWords.articleId, articleId), sameKey(key)))
    .limit(1);
  const ownWords = fullBannerWords(own?.words);
  if (own && ownWords && accepts(ownWords)) return { words: ownWords, reusedFrom: own.reusedFrom };

  const since = new Date(now.getTime() - REUSE_MAX_AGE_DAYS * 24 * 60 * 60 * 1000);
  const candidates = await db
    .select({ id: articleBannerWords.id, words: articleBannerWords.words, createdAt: articleBannerWords.createdAt, uses })
    .from(articleBannerWords)
    .where(and(sameKey(key), isNull(articleBannerWords.reusedFrom), ne(articleBannerWords.articleId, articleId), gte(articleBannerWords.createdAt, since)))
    .orderBy(desc(articleBannerWords.createdAt))
    .limit(20);
  const chosen = pickSavedBannerWords(
    candidates.map((one) => ({ ...one, uses: Number(one.uses) })),
    accepts,
    now,
  );
  if (!chosen) return null;

  return db.transaction(async (tx) => {
    const [locked] = await tx.select({ id: articleBannerWords.id }).from(articleBannerWords).where(eq(articleBannerWords.id, chosen.id)).for("update");
    if (!locked) return null;
    const [{ count } = { count: 0 }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(articleBannerWords)
      .where(and(eq(articleBannerWords.reusedFrom, chosen.id), ne(articleBannerWords.articleId, articleId)));
    if (Number(count) >= REUSE_LIMIT) return null;
    await tx
      .insert(articleBannerWords)
      .values({ ...key, articleId, words: chosen.words, reusedFrom: chosen.id, createdAt: now })
      .onConflictDoUpdate({ target: articleBannerWords.articleId, set: { ...key, words: chosen.words, reusedFrom: chosen.id, createdAt: now } });
    return { words: chosen.words, reusedFrom: chosen.id };
  });
}

/** Keeps the words written for this article (already found savable), for later ones. Its own earlier row is replaced. */
export async function saveBannerWords(key: BannerWordsKey, articleId: string, words: FullBannerWords, now: Date = new Date()): Promise<void> {
  await db
    .insert(articleBannerWords)
    .values({ ...key, articleId, words, reusedFrom: null, createdAt: now })
    .onConflictDoUpdate({ target: articleBannerWords.articleId, set: { ...key, words, reusedFrom: null, createdAt: now } });
}

/** Whether this article's banners use saved words, for its cost panel. False when it cannot be told. */
export async function bannerWordsReused(articleId: string): Promise<boolean> {
  try {
    const [row] = await db
      .select({ id: articleBannerWords.id })
      .from(articleBannerWords)
      .where(and(eq(articleBannerWords.articleId, articleId), isNotNull(articleBannerWords.reusedFrom)))
      .limit(1);
    return Boolean(row);
  } catch (error) {
    console.error("[banner-reuse] could not tell whether an article's banner words were reused", error instanceof Error ? error.message : error);
    return false;
  }
}

export type BannerReuseCounts = {
  /** Articles whose words were written and saved for later ones. */
  saved: number;
  /** Articles that used saved words instead of a model call. */
  reused: number;
  /** The recorded average of one banner-words call over the same days; null when none has a cost. */
  averageCallUsd: number | null;
};

/** What the switch did since `since`, from the saved rows and the recorded calls. */
export async function bannerReuseCounts(since: Date): Promise<BannerReuseCounts> {
  const [counts] = await db
    .select({
      saved: sql<number>`count(*) filter (where ${articleBannerWords.reusedFrom} is null)::int`,
      reused: sql<number>`count(*) filter (where ${articleBannerWords.reusedFrom} is not null)::int`,
    })
    .from(articleBannerWords)
    .where(gte(articleBannerWords.createdAt, since));
  const [average] = await db
    .select({ usd: sql<string | null>`avg(${usageEvents.costUsd})` })
    .from(usageEvents)
    .where(and(gte(usageEvents.createdAt, since), sql`${usageEvents.metadata} ->> 'purpose' = 'article_banner_text'`, isNotNull(usageEvents.costUsd)));
  return { saved: Number(counts?.saved ?? 0), reused: Number(counts?.reused ?? 0), averageCallUsd: average?.usd == null ? null : Number(average.usd) };
}
