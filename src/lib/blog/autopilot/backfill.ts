import "server-only";

import { and, asc, eq, isNull, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { blogPosts } from "@/lib/db/schema";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";
import { blogSiteHosts } from "@/lib/blog/post-fields";
import { blogLinkTargets, localizeLinks } from "@/lib/blog/translation-links";
import { siteUrl } from "@/lib/site-url";

import { estimateTranslation, type BackfillEstimate } from "./backfill-estimate";
import { removeAddedLinks } from "./links";
import { saveAutopilotTranslation } from "./run";
import { bodySlices, translateBodyPart, translateFields, type TranslationSource } from "./translate";

/**
 * The blog's existing English posts translated into a language they do not
 * have yet - Romanian, added to the blog on 2026-12-02 - by the autopilot's
 * own translation (lib/blog/autopilot/translate.ts), run from
 * scripts/blog-translation-backfill.ts. New posts get the language from the
 * autopilot itself once it is ticked in Admin -> Blog -> Autopilot.
 *
 * Each translation is saved as the autopilot saves one: a draft linked to the
 * English post, marked "needs review", so nothing is published until an
 * administrator ticks "reviewed by a native speaker". The English post's
 * pictures are kept as they are (their alt text is translated with the body):
 * the autopilot draws a translation's diagrams again in its language only
 * while writing a new post. Links to other websites the English post has stay,
 * as in the editor's own "Translate" (lib/admin/blog.ts); one the translator
 * added goes.
 */

export type BackfillCandidate = { id: string; slug: string; title: string; publishedAt: Date | null; estimate: BackfillEstimate };

type Source = typeof blogPosts.$inferSelect;

function fieldsOf(post: Source): TranslationSource {
  return {
    title: post.title,
    seoTitle: post.seoTitle ?? "",
    description: post.description,
    shortAnswer: post.shortAnswer ?? "",
    breadcrumbLabel: post.breadcrumbLabel ?? "",
    primaryKeyword: post.primaryKeyword ?? "",
    secondaryKeywords: post.secondaryKeywords,
    faqs: post.faqs,
    pictures: [],
  };
}

/** The published English posts with no translation in `locale` yet, oldest first. Reads only. */
export async function backfillCandidates(locale: Exclude<Locale, "en">): Promise<BackfillCandidate[]> {
  const rows = await db
    .select()
    .from(blogPosts)
    .where(
      and(
        eq(blogPosts.status, "published"),
        eq(blogPosts.locale, DEFAULT_LOCALE),
        isNull(blogPosts.translationOf),
        sql`not exists (select 1 from blog_posts t where t.translation_of = ${blogPosts.id} and t.locale = ${locale})`,
      ),
    )
    .orderBy(asc(blogPosts.publishedAt));
  return rows.map((post) => ({
    id: post.id,
    slug: post.slug,
    title: post.title,
    publishedAt: post.publishedAt,
    estimate: estimateTranslation({
      fieldsChars: JSON.stringify(fieldsOf(post)).length,
      bodyChars: post.bodyHtml.length,
      bodyParts: bodySlices(post.bodyHtml).length,
    }),
  }));
}

/**
 * Translates one English post into `locale` and saves the draft. Spends money
 * (MODELS.BLOG_TRANSLATION). Throws when a call fails or a part comes back
 * with a heading, table, picture or link lost; nothing is saved then, and what
 * was spent is on the error (SpentError.usage).
 */
export async function backfillTranslation(
  sourceId: string,
  locale: Exclude<Locale, "en">,
  actor: string,
): Promise<{ postId: string; slug: string; costUsd: number }> {
  const [source] = await db.select().from(blogPosts).where(eq(blogPosts.id, sourceId)).limit(1);
  if (!source || source.locale !== DEFAULT_LOCALE || source.translationOf) throw new Error(`Not an English original: ${sourceId}`);

  let costUsd = 0;
  const { fields, usage } = await translateFields(fieldsOf(source), locale);
  costUsd += usage.costUsd;

  const links = await blogLinkTargets(locale);
  const parts: string[] = [];
  for (const slice of bodySlices(source.bodyHtml)) {
    const part = await translateBodyPart(localizeLinks(slice, locale, links), locale, fields);
    costUsd += part.usage.costUsd;
    parts.push(part.html);
  }

  const originals = [source.bodyHtml, ...source.faqs.map((faq) => faq.answer)];
  const rules = { siteOrigin: new URL(siteUrl()).origin, siteHosts: blogSiteHosts() };
  const bodyHtml = removeAddedLinks(parts.join(""), originals, rules).html;
  const faqs = fields.faqs.map((faq) => ({ ...faq, answer: removeAddedLinks(localizeLinks(faq.answer, locale, links), originals, rules).html }));
  const { title, slug, seoTitle, description, shortAnswer, breadcrumbLabel, primaryKeyword, secondaryKeywords } = fields;
  const saved = await saveAutopilotTranslation(
    source.id,
    locale,
    { title, slug, seoTitle, description, shortAnswer, breadcrumbLabel, primaryKeyword, secondaryKeywords, faqs, bodyHtml },
    actor,
  );
  return { ...saved, costUsd };
}
