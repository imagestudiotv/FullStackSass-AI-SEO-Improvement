import "server-only";

import { createHash } from "node:crypto";

import { load } from "cheerio";
import { and, eq, sql, type SQL } from "drizzle-orm";

import { articleGuardOn } from "@/lib/articles/article-guard";
import { readAssessment, type ArticleAssessment } from "@/lib/articles/guard-types";
import { heldFromCustomer, reviewHash, storedRevision, twoStepArticles, type ReviewFields } from "@/lib/articles/review";
import { articles, spendReservations } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * Which text of an article its translations are made from, and whether a
 * translation that was never sent still is of that text. Read by the
 * translation job (translations.ts) and by the two places that send one
 * (lib/plugin/due.ts, lib/publishing/dispatch.ts).
 */

export type PermittedSource = { ok: true; source: ReviewFields; assessment: ArticleAssessment | null } | { ok: false; reason: string };

/**
 * The revision of the original that may be translated: what the team and the
 * customer have let go, never a change that still waits for one of them.
 */
export async function translationSource(executor: Executor, original: { articleId: string; websiteId: string }, guarded: boolean): Promise<PermittedSource> {
  const [row] = await executor
    .select({
      title: articles.title,
      slug: articles.slug,
      metaDescription: articles.metaDescription,
      bodyHtml: articles.bodyHtml,
      imageUrl: articles.imageUrl,
      imageAlt: articles.imageAlt,
      reviewStatus: articles.reviewStatus,
      reviewApprovedHash: articles.reviewApprovedHash,
      researchReviewRequired: articles.researchReviewRequired,
      researchApprovedHash: articles.researchApprovedHash,
      assessment: articles.assessment,
      status: articles.status,
      approvedRevision: articles.approvedRevision,
    })
    .from(articles)
    .where(and(eq(articles.id, original.articleId), eq(articles.websiteId, original.websiteId)))
    .limit(1);
  if (!row?.bodyHtml) return { ok: false, reason: "no article" };
  const assessment = readAssessment(row.assessment);
  /*
    The two-step flow: "the text that went live", never a working copy waiting
    for the team. With nothing stored to translate, it waits for their approval.
    Without that flow there is no stored text: a change waiting for review waits here too.
  */
  if (heldFromCustomer(row)) {
    const stored = (await twoStepArticles(executor)) ? storedRevision(row.approvedRevision) : null;
    return stored?.bodyHtml ? { ok: true, source: stored, assessment } : { ok: false, reason: "the team is working on this article" };
  }
  // Written under the safer rules, or on a website that has them now: its facts need their approval first.
  if ((guarded || row.assessment !== null) && row.researchReviewRequired && row.researchApprovedHash !== reviewHash(row)) {
    return { ok: false, reason: "the article waits for its review" };
  }
  return { ok: true, source: row, assessment };
}

/**
 * What a reader reads: the title, the search description and the words of the
 * body. Not its addresses: a send gives the cover another one and a repaired
 * link another target, which changes reviewHash and nothing to translate.
 */
export function readableHash(fields: Pick<ReviewFields, "title" | "metaDescription" | "bodyHtml">): string {
  const words = load(fields.bodyHtml ?? "", null, false).root().text();
  const text = [fields.title, fields.metaDescription ?? "", words].map((part) => part.replace(/\s+/g, " ").trim()).join("\u001f");
  return createHash("sha256").update(text, "utf8").digest("hex");
}

/** What a translation's own reservation remembers of it (spend_reservations.metadata). */
export type TranslationLedger = {
  /** reviewHash of the original it was made from, or was last compared with. */
  sourceHash?: string;
  /** readableHash of that original. Absent: never compared. */
  sourceTextHash?: string;
  /** reviewHash of the translation as RepGet saved it. */
  targetHash?: string;
  /** How often a new translation for a changed original was started. */
  replacements?: number;
  /** ISO time of one that is running. */
  replacingSince?: string | null;
};

/** In no post, and on its way to none. For queries with `articles` in scope. */
const neverSentSql: SQL<boolean> = sql<boolean>`(${articles.status} = 'draft' and ${articles.publishedUrl} is null and ${articles.firstLiveAt} is null and not exists (
  select 1 from publication_dispatches pd where pd.article_id = ${articles.id} and pd.status in ('sent', 'in_flight')
))`;

export type TranslationState =
  | { outdated: false; ledgerId: string; sourceHash: string }
  | {
      outdated: true;
      ledgerId: string;
      ledger: TranslationLedger;
      translation: ReviewFields & { reviewStatus: string | null };
      source: ReviewFields;
      assessment: ArticleAssessment | null;
      sourceHash: string;
      textHash: string;
    };

/**
 * A never-sent translation against its original as that may be translated now.
 * Null when there is nothing to compare: the safer rules are off for the
 * website (lib/articles/article-guard.ts), the translation was sent, no hash
 * was kept with it, or the original itself waits for an approval.
 */
export async function translationState(executor: Executor, input: { translationId: string; websiteId: string }): Promise<TranslationState | null> {
  if (!(await articleGuardOn(input.websiteId, executor))) return null;
  const [row] = await executor
    .select({
      translationOf: articles.translationOf,
      title: articles.title,
      slug: articles.slug,
      metaDescription: articles.metaDescription,
      bodyHtml: articles.bodyHtml,
      imageUrl: articles.imageUrl,
      imageAlt: articles.imageAlt,
      reviewStatus: articles.reviewStatus,
      ledgerId: spendReservations.id,
      metadata: spendReservations.metadata,
    })
    .from(articles)
    .innerJoin(spendReservations, and(eq(spendReservations.operation, "article.translation"), eq(spendReservations.subjectId, sql`${articles.id}::text`)))
    .where(and(eq(articles.id, input.translationId), eq(articles.websiteId, input.websiteId), neverSentSql))
    .limit(1);
  if (!row?.translationOf) return null;
  const { translationOf, ledgerId, metadata, ...translation } = row;
  const ledger = (metadata ?? {}) as TranslationLedger;
  if (!ledger.sourceTextHash) return null;
  const permitted = await translationSource(executor, { articleId: translationOf, websiteId: input.websiteId }, true);
  if (!permitted.ok) return null;
  const { source, assessment } = permitted;
  const sourceHash = reviewHash(source);
  const textHash = readableHash(source);
  if (textHash === ledger.sourceTextHash) return { outdated: false, ledgerId, sourceHash };
  return { outdated: true, ledgerId, ledger, translation, source, assessment, sourceHash, textHash };
}
