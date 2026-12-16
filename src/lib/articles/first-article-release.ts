import "server-only";

import { and, eq, isNull, sql } from "drizzle-orm";

import { notifyReady, releaseAfterApproval } from "@/lib/articles/release";
import { readFormatCheck } from "@/lib/articles/format-record";
import { readResearch } from "@/lib/articles/research-types";
import { articleModelExperiment } from "@/lib/ai/article-tasks";
import { reviewHash, twoStepArticles } from "@/lib/articles/review";
import { approveArticle } from "@/lib/backlinks/managed";
import { db } from "@/lib/db";
import { articles, websites } from "@/lib/db/schema";
import { firstArticleSettingOn } from "@/lib/onboarding/first-article-settings";

/**
 * A new customer's FIRST article, released by RepGet when every automatic
 * check passed - ONLY while an administrator has switched that on (setting
 * auto_release in lib/onboarding/first-article-settings.ts). Off by default
 * since 2026-12-16 (Daniel: "We want all manual reviewing for now, don't
 * auto approve"); built 2026-12-02, when it was on by default.
 *
 * WHY. A website taking part in the Partner Network has every new draft held
 * for the RepGet team (lib/articles/review.ts), the first one included. On
 * 30 Nov a new Free customer's first article was written two minutes after
 * sign-up and waited seven hours in the queue for a person; the product is
 * "an article in minutes".
 *
 * WHAT. Straight after it is written, an article that is
 *   - held for the team (review_status "pending"),
 *   - the website's first: its earliest article, nothing of the website sent,
 *     published or approved yet,
 *   - and passed every automatic check (failedChecks): complete research, the
 *     evidence check finished with no issue, the format delivered after its
 *     correction, and no model under test,
 * is approved through the team's own approval (approveArticle), as
 * "RepGet (automatic checks)" in the audit log. So everything an approval
 * guarantees holds unchanged: it covers EXACTLY this revision (its hash), any
 * later edit takes it back to the team, placed network links must be in the
 * text, and it goes out by the usual first-article path at once. The approval
 * also covers the research, as a person's review of the sources would.
 *
 * THE RESEARCH NOTES ARE NOT A FAILED CHECK (3 Dec 2026). The research step
 * writes notes for the writer ("prices change often", "no source names the
 * brand"), and every researched article has some: 0 of 30 in the 60 days to
 * 3 Dec had none. Counted as failures, they held every researched first
 * article, so none was ever released by itself. They guided the writing; the
 * evidence check then read the finished text against the sources, and its
 * issues still hold the article. The notes stay on the review page.
 *
 * ANY CHECK FAILED: nothing changes - it stays held, and the team is emailed
 * at once with what failed (lib/articles/team-notify.ts, the step after).
 */

/** Who approved it, in the audit log and on the article. */
export const AUTO_RELEASE_ACTOR = "RepGet (automatic checks)";

export type FirstArticleRelease =
  | { released: true }
  | { released: false; reason: "off" | "not_found" | "not_held" | "not_written" | "not_first" | "checks_failed" | "refused"; failed?: string[] };

type CheckRow = { researchReviewRequired: boolean; research: unknown; formatCheck?: unknown };

/** The start of formatHoldWarning (format-plan.ts), which a researched article carries among its notes. */
const FORMAT_HOLD_NOTE = "The article does not deliver its format";

/** What the automatic checks flagged for a person, in the team's words; empty when they all passed. */
export function failedChecks(row: CheckRow): string[] {
  if (!row.researchReviewRequired) return [];
  const research = readResearch(row.research);
  const failed: string[] = [];
  if (research) {
    if (research.mode === "pilot") failed.push("Research is in its pilot: every article is checked by a person.");
    if (research.status !== "ready") failed.push(`The research is ${research.status}: not enough sources were found.`);
    if (!research.quality?.checked) failed.push("The evidence check did not run to the end.");
    for (const issue of research.quality?.issues ?? []) failed.push(issue);
    // Notes for the writer are not failures; a format hold, saved among them, is.
    for (const warning of research.warnings) if (warning.startsWith(FORMAT_HOLD_NOTE)) failed.push(warning);
  }
  const format = readFormatCheck(row.formatCheck);
  if (format?.verdict === "held" && !failed.some((reason) => reason.startsWith(FORMAT_HOLD_NOTE))) {
    failed.push(`${FORMAT_HOLD_NOTE} after one automatic correction: ${format.problems.join(" ")}`.trim());
  }
  // The generation job holds every article written while a model is under test (lib/ai/article-tasks.ts).
  if (articleModelExperiment()) failed.push("A model under test wrote part of this article.");
  // Held with nothing above to show why: kept for a person, as before.
  if (failed.length === 0 && !research) failed.push("An automatic check (format, or a model under test) asked for a person's review.");
  return [...new Set(failed)].slice(0, 8);
}

/**
 * True when the article is its website's first: the earliest article, and
 * nothing of the website sent, published or approved yet (the review queue's
 * "First article", lib/admin/network.ts, and team-notify.ts).
 */
export async function isWebsitesFirstArticle(articleId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: articles.id })
    .from(articles)
    .innerJoin(websites, eq(websites.id, articles.websiteId))
    .where(
      and(
        eq(articles.id, articleId),
        isNull(websites.firstArticleSentAt),
        sql`${articles.id} = (select first.id from articles first where first.website_id = ${articles.websiteId} order by first.created_at asc, first.id asc limit 1)`,
        sql`not exists (
          select 1 from ${articles} other
          where other.website_id = ${articles.websiteId} and other.id <> ${articles.id}
            and (other.published_url is not null or other.status = 'published' or other.review_status = 'approved')
        )`,
      ),
    )
    .limit(1);
  return Boolean(row);
}

export async function releaseFirstArticleIfChecked(articleId: string): Promise<FirstArticleRelease> {
  const [row] = await db
    .select()
    .from(articles)
    .where(eq(articles.id, articleId))
    .limit(1);
  if (!row) return { released: false, reason: "not_found" };
  if (row.reviewStatus !== "pending") return { released: false, reason: "not_held" };
  if (!row.bodyHtml) return { released: false, reason: "not_written" };
  if (row.translationOf) return { released: false, reason: "not_first" };
  if (!(await isWebsitesFirstArticle(row.id))) return { released: false, reason: "not_first" };

  const failed = failedChecks(row);
  if (failed.length > 0) return { released: false, reason: "checks_failed", failed };
  if (!(await firstArticleSettingOn("auto_release"))) return { released: false, reason: "off" };

  try {
    await approveArticle({
      articleId: row.id,
      expectedVersion: row.reviewVersion,
      expectedHash: reviewHash(row),
      note: "First article: every automatic check passed, released without waiting for the team",
      actorEmail: AUTO_RELEASE_ACTOR,
      coversResearch: true,
    });
  } catch (error) {
    // Changed meanwhile, or a placed link is missing: it stays with the team.
    console.warn("[first-article] not released automatically", row.id, error instanceof Error ? error.message : error);
    return { released: false, reason: "refused" };
  }

  /*
    With the two-step flow on, the generation job releases nothing itself:
    what the team's approval does next is done here (lib/articles/release.ts).
    With it off, the job's own auto-publish step sends it now, by the
    first-article rule.
  */
  if (await twoStepArticles()) {
    const outcome = await releaseAfterApproval(row.id).catch(() => "nothing_connected" as const);
    await notifyReady(row.id, outcome);
  }
  return { released: true };
}
