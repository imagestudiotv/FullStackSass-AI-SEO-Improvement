import "server-only";

import { and, desc, eq, isNotNull, notLike, sql } from "drizzle-orm";

import { pagePerformance } from "@/lib/articles/decay";
import { reviewHash, type ReviewFields } from "@/lib/articles/review";
import { personEdits, rewriteText, type RewriteContext, type RewriteMode } from "@/lib/articles/rewrite-keep";
import { db } from "@/lib/db";
import { articles, articleVersions } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * The database half of keeping what an article already is (problems E7, E8
 * and H5): what a run reads before it rewrites one, and whether it may still
 * replace it when it has finished, about a quarter of an hour later. The pure
 * half is lib/articles/rewrite-keep.ts.
 */

/* ------------------------------ before writing ---------------------------- */

/** What the run read, so its save can tell whether somebody has changed the article since. */
export type RevisionBase = {
  /** reviewHash of the article as read. */
  hash: string;
  /** When it was last approved, as read: only a later approval is a new one. ISO, or null. */
  reviewApprovedAt: string | null;
  researchApprovedAt: string | null;
  /** Whether it had text at all: a first writing replaces nothing. */
  hasText: boolean;
};

type ApprovalFields = {
  reviewApprovedHash: string | null;
  reviewApprovedAt: Date | null;
  researchApprovedHash: string | null;
  researchApprovedAt: Date | null;
};

export function revisionBaseOf(row: ReviewFields & ApprovalFields): RevisionBase {
  return {
    hash: reviewHash(row),
    reviewApprovedAt: row.reviewApprovedAt?.toISOString() ?? null,
    researchApprovedAt: row.researchApprovedAt?.toISOString() ?? null,
    hasText: Boolean(row.bodyHtml?.trim()),
  };
}

/**
 * Whether somebody approved exactly this text after the run read it. An
 * approval that is gone is none: the run itself clears the research one
 * before it writes (the job's "research-brief" step).
 */
function approvedSince(base: RevisionBase, row: ReviewFields & ApprovalFields): boolean {
  const now = revisionBaseOf(row);
  return (
    (row.reviewApprovedHash === now.hash && now.reviewApprovedAt !== null && now.reviewApprovedAt !== base.reviewApprovedAt) ||
    (row.researchApprovedHash === now.hash && now.researchApprovedAt !== null && now.researchApprovedAt !== base.researchApprovedAt)
  );
}

const REVISION = {
  title: articles.title, slug: articles.slug, metaDescription: articles.metaDescription,
  bodyHtml: articles.bodyHtml, imageUrl: articles.imageUrl, imageAlt: articles.imageAlt,
  reviewApprovedHash: articles.reviewApprovedHash, reviewApprovedAt: articles.reviewApprovedAt,
  researchApprovedHash: articles.researchApprovedHash, researchApprovedAt: articles.researchApprovedAt,
};

/** Marks the version of a run whose text was not used, so it never counts as what RepGet last wrote. */
const KEPT = ":kept";

/**
 * The article a refresh or rewrite starts from, or null when it has no text
 * yet: that run writes a new article. `base` is of exactly the text in the
 * context.
 */
export async function rewriteContextFor(articleId: string, mode: RewriteMode, now: Date = new Date()): Promise<{ context: RewriteContext; base: RevisionBase } | null> {
  const [row] = await db
    .select({ ...REVISION, websiteId: articles.websiteId, publishedUrl: articles.publishedUrl, firstLiveAt: articles.firstLiveAt })
    .from(articles)
    .where(eq(articles.id, articleId))
    .limit(1);
  if (!row?.bodyHtml?.trim()) return null;
  // Every other version is the text BEFORE somebody's edit; only a run's own save says what RepGet wrote.
  const [generated] = await db
    .select({ bodyHtml: articleVersions.bodyHtml, fields: articleVersions.fields })
    .from(articleVersions)
    .where(and(eq(articleVersions.articleId, articleId), isNotNull(articleVersions.generationRun), notLike(articleVersions.generationRun, `%${KEPT}`)))
    .orderBy(desc(articleVersions.createdAt))
    .limit(1);

  const current: ReviewFields = {
    title: row.title, slug: row.slug, metaDescription: row.metaDescription, bodyHtml: row.bodyHtml, imageUrl: row.imageUrl, imageAlt: row.imageAlt,
  };
  return {
    base: revisionBaseOf(row),
    context: {
      mode, current,
      ...rewriteText(row.bodyHtml),
      live: { url: row.publishedUrl, everLive: Boolean(row.publishedUrl || row.firstLiveAt) },
      edits: personEdits(
        generated ? { bodyHtml: generated.bodyHtml, ...(generated.fields ? { metaDescription: generated.fields.metaDescription } : {}) } : null,
        current,
      ),
      performance: row.publishedUrl ? await pagePerformance(row.websiteId, row.publishedUrl, now) : null,
    },
  };
}

/* -------------------------------- at the save ------------------------------ */

export type SaveDecision =
  /** Nobody touched it: the run's text replaces the one it read. */
  | { save: "write" }
  /** A person edited or approved it while the run was writing: theirs stays (keepCurrentText). */
  | { save: "keep"; reason: "edited" | "approved" }
  /** Nothing left to save to. */
  | { save: "gone" }
  /** This run's save committed before, and only its answer was lost: nothing is written twice. */
  | { save: "done"; kept: boolean };

/**
 * May this run save its text? First thing in the save's transaction: it takes
 * the article's row lock, so an edit, an approval or a deletion is either
 * seen here or waits for the save. `run` is generationRunOf(event data).
 */
export async function saveDecision(tx: Executor, input: { articleId: string; base: RevisionBase; run: string | null }): Promise<SaveDecision> {
  const [row] = await tx.select(REVISION).from(articles).where(eq(articles.id, input.articleId)).limit(1).for("update");
  if (!row) return { save: "gone" };
  if (input.run) {
    const saved = await tx
      .select({ run: articleVersions.generationRun })
      .from(articleVersions)
      .where(and(eq(articleVersions.articleId, input.articleId), sql`${articleVersions.generationRun} in (${input.run}, ${input.run + KEPT})`))
      .limit(1);
    if (saved[0]) return { save: "done", kept: saved[0].run !== input.run };
  }
  const now = revisionBaseOf(row);
  // Nothing written then and nothing now: a new title on a waiting article stands in the row either way.
  if (!input.base.hasText && !now.hasText) return { save: "write" };
  if (now.hash !== input.base.hash) return { save: "keep", reason: "edited" };
  if (approvedSince(input.base, row)) return { save: "keep", reason: "approved" };
  return { save: "write" };
}

/**
 * Keeps the person's text: the article only leaves "generating", with its
 * approval, address and pictures as they are, and the run's own text is kept
 * as a version. The customer is told by textKeptNotice
 * (lib/i18n/dec17-articles-rewrite.ts). In the same transaction as saveDecision; never with
 * spending.deliver, because nothing was delivered.
 */
export async function keepCurrentText(
  tx: Executor,
  input: { articleId: string; run: string | null; written: ReviewFields; previousStatus?: string | null },
): Promise<void> {
  const { written } = input;
  await tx.insert(articleVersions).values({
    articleId: input.articleId,
    bodyHtml: written.bodyHtml,
    generationRun: `${input.run ?? "article-generate:unknown"}${KEPT}`,
    revisionHash: reviewHash(written),
    fields: { title: written.title, slug: written.slug, metaDescription: written.metaDescription, imageUrl: written.imageUrl, imageAlt: written.imageAlt },
  });
  const before = input.previousStatus;
  const status = before && !["queued", "generating", "failed"].includes(before) ? before : "draft";
  await tx
    .update(articles)
    .set({
      // A delivery meanwhile may have moved it on already.
      status: sql`case when ${articles.status} in ('queued', 'generating') then ${status} else ${articles.status} end`,
      generationStep: null,
      error: null,
      updatedAt: new Date(),
    })
    .where(eq(articles.id, input.articleId));
}
