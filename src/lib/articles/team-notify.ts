import "server-only";

import { eq, sql } from "drizzle-orm";

import { adminEmails } from "@/lib/admin/guard";
import { checksView, type ApprovalRow } from "@/lib/articles/approval-policy";
import { db } from "@/lib/db";
import { articles, organization, websites } from "@/lib/db/schema";
import { emailButton, emailLayout, emailNote, emailText, escapeHtml } from "@/lib/email/layout";
import { sendEmail } from "@/lib/email/send";
import { siteUrl } from "@/lib/site-url";

const RESULT = { block: "serious", unavailable: "no result", warning: "to check" } as const;

/** The checks that hold an article, by name; null for an article without saved checks, or with all of them passed. */
function heldChecks(row: ApprovalRow): string[] | null {
  const view = checksView(row);
  if (!view || view.verdict === "clear") return null;
  if (view.verdict === "unreadable") return ["The saved checks could not be read"];
  const named = new Map<string, string>();
  // The serious ones come first, so a check is named once, with its worst result.
  for (const finding of view.findings) if (!named.has(finding.label)) named.set(finding.label, RESULT[finding.status]);
  for (const label of view.missing) if (!named.has(label)) named.set(label, RESULT.unavailable);
  const checks = [...named].map(([label, result]) => `${label} (${result})`);
  return view.stale ? ["The text changed after the checks", ...checks] : checks;
}

/**
 * "Article is generating on autopilot for the client and We receive a
 * notification" (ticket 2026-11-19, item 4). An article written and HELD for
 * the team (review status "pending": the two-step flow, or managed review on
 * a Partner Network site; lib/articles/review.ts) emails ADMIN_EMAILS with a
 * link straight to its review page. The team used to learn of it only by
 * opening the admin.
 *
 * A website's first article says so in the subject: a new client is waiting
 * for it, and it is the one the review queue lists first.
 *
 * Only for held articles: one that goes straight to the client needs nothing
 * from the team. Never throws - the article is saved either way - and a
 * retried step does not email twice (Resend idempotency key per article
 * version).
 *
 * An article with saved checks (articles.assessment) says which of them held
 * it by name only ("Prices"): what they found, with the article's words and
 * what it was compared with, is on its review page.
 */
export async function emailTeamArticleHeld(input: {
  articleId: string;
  /**
   * A first article held because an automatic check failed (lib/articles/
   * first-article-release.ts): what failed, so the team sees at once why a
   * new client is waiting. One that passed every check is released and needs
   * no email.
   */
  failedChecks?: string[];
}): Promise<{ sent: number }> {
  const to = adminEmails();
  if (to.length === 0) return { sent: 0 };
  try {
    const [row] = await db
      .select({
        title: articles.title,
        slug: articles.slug,
        metaDescription: articles.metaDescription,
        bodyHtml: articles.bodyHtml,
        imageUrl: articles.imageUrl,
        imageAlt: articles.imageAlt,
        assessment: articles.assessment,
        reviewStatus: articles.reviewStatus,
        reviewVersion: articles.reviewVersion,
        wordCount: articles.wordCount,
        domain: websites.domain,
        workspace: organization.name,
        // The review queue's rule (lib/admin/network.ts): nothing of this website published or approved yet.
        first: sql<boolean>`not exists (
          select 1 from ${articles} other
          where other.website_id = ${articles.websiteId} and other.id <> ${articles.id}
            and (other.published_url is not null or other.status = 'published' or other.review_status = 'approved')
        )`,
      })
      .from(articles)
      .innerJoin(websites, eq(websites.id, articles.websiteId))
      .innerJoin(organization, eq(organization.id, websites.organizationId))
      .where(eq(articles.id, input.articleId))
      .limit(1);
    if (!row || row.reviewStatus !== "pending") return { sent: 0 };
    const first = row.first === true;

    const link = `${siteUrl()}/admin/network/${input.articleId}`;
    const subject = `${first ? "First article" : "Article"} to review: ${row.title} (${row.domain})`;
    const lead = first
      ? `A new client's <strong>first article</strong> is written and waiting for the team.`
      : `A planned article is written and waiting for the team.`;
    const held = heldChecks({ ...row, research: null });
    const failed = held ?? (input.failedChecks ?? []).filter(Boolean);
    const why =
      failed.length === 0 ? null
      : held && !first ? "Held because of these automatic checks:"
      : "Held because an automatic check failed. The client is waiting for it: please look now.";
    const html = emailLayout({
      heading: first ? "A new client's first article is ready for review" : "An article is ready for review",
      preheader: subject,
      body: [
        emailText(lead),
        ...(why ? [emailText(`<strong>${escapeHtml(why)}</strong><br>${failed.map((item) => `- ${escapeHtml(item)}`).join("<br>")}`)] : []),
        emailText(
          `<strong>${escapeHtml(row.title)}</strong><br>${escapeHtml(row.domain)} &middot; ${escapeHtml(row.workspace)}${row.wordCount ? ` &middot; ${row.wordCount} words` : ""}`,
        ),
        emailText("Nothing is published or sent until it is approved. Edit it as needed, then approve it from its review page."),
        emailButton(link, "Review the article"),
        emailNote("Sent to ADMIN_EMAILS for every article held for the team's review."),
      ].join(""),
    });
    const text = [
      first ? "A new client's first article is written and waiting for the team." : "A planned article is written and waiting for the team.",
      ...(why ? [[why, ...failed.map((item) => `- ${item}`)].join("\n")] : []),
      `${row.title}\n${row.domain} - ${row.workspace}`,
      "Nothing is published or sent until it is approved. Edit it as needed, then approve it from its review page.",
      `Review: ${link}`,
    ].join("\n\n");

    let sent = 0;
    for (const address of to) {
      const result = await sendEmail({ to: address, subject, html, text, idempotencyKey: `article-held:${input.articleId}:${row.reviewVersion}:${address}` });
      if (result.ok) sent += 1;
    }
    return { sent };
  } catch (error) {
    console.error("[articles] team notification failed", input.articleId, error);
    return { sent: 0 };
  }
}
