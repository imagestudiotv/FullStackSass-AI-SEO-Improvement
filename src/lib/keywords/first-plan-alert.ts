import "server-only";

import { and, eq, isNotNull, isNull, or, sql } from "drizzle-orm";

import { recordAdminAction } from "@/lib/admin/audit";
import { dismissedFailures } from "@/lib/admin/failed-analysis";
import { adminEmails } from "@/lib/admin/guard";
import { firstArticleStatus, type FirstArticleStatus } from "@/lib/articles/first-article-status";
import { deletedArticleSql } from "@/lib/articles/pace";
import { db } from "@/lib/db";
import { adminAuditLog, agencyWorkspaces, articles, organization, websites } from "@/lib/db/schema";
import { emailButton, emailLayout, emailNote, emailText, escapeHtml } from "@/lib/email/layout";
import { sendEmail } from "@/lib/email/send";
import { FIRST_PLAN_WINDOW_MS, firstPlanSinceSql } from "@/lib/keywords/first-plan";
import { recordPipelineEvent } from "@/lib/pipeline-events";
import { onFreePlan } from "@/lib/plans/free-plan-server";
import { grantActiveSql } from "@/lib/plans/grants";
import { siteUrl } from "@/lib/site-url";

/**
 * A website with a plan, no article, and nothing RepGet still does about it
 * by itself is a customer who waits for nobody: the team is emailed ONCE,
 * with the website's admin row, instead of finding it on the Websites list
 * days later (production check, 2026-12-02: a Free website added 21 Nov with
 * an empty analysis and no plan).
 *
 * WHICH is decided by firstArticleStatus, the same sentence the admin pages
 * show: the research gave up (FIRST_PLAN_ATTEMPTS runs, no plan), the website
 * grew too old for the sweep without ever getting a plan (until 2026-12-16
 * nobody was told about those), no topic is left, or the analysis failed or
 * died. Never a choice of the customer's: no plan, an ended one, writing
 * switched off, its articles deleted.
 *
 * ONCE means once DELIVERED. The audit log (actor "RepGet") records the email
 * after it was accepted; recorded before, a failed send was never tried
 * again. The sweep runs one at a time (first-content-plan.ts) and the
 * idempotency key makes a repeated send the same email, so a crash between
 * the two does not email twice.
 */
export const GAVE_UP_ACTION = "first_plan.gave_up_alert";

/** Looked at until this long after the sweep stopped looking; older ones are history, not news. */
const REPORT_WINDOW_MS = 2 * FIRST_PLAN_WINDOW_MS;

/** A failed analysis is told only once the customer had time to press "Try again". */
const ANALYSIS_GRACE_MS = 60 * 60 * 1000;

const SITES_PER_RUN = 100;

type Candidate = { id: string; domain: string; organizationId: string; workspace: string; updatedAt: Date };

/** Websites that could be stuck: no article ever written, entitled (or never analysed to the end), not an agency's, and not reported yet. */
async function candidates(now: Date): Promise<Candidate[]> {
  return db
    .select({ id: websites.id, domain: websites.domain, organizationId: websites.organizationId, workspace: organization.name, updatedAt: websites.updatedAt })
    .from(websites)
    .innerJoin(organization, eq(organization.id, websites.organizationId))
    .where(
      and(
        sql`${firstPlanSinceSql} >= ${new Date(now.getTime() - REPORT_WINDOW_MS).toISOString()}::timestamp`,
        sql`not exists (select 1 from ${articles} where ${and(eq(articles.websiteId, websites.id), isNotNull(articles.bodyHtml), isNull(articles.translationOf))})`,
        sql`not ${deletedArticleSql(websites.id)}`,
        sql`not exists (select 1 from ${agencyWorkspaces} where ${agencyWorkspaces.organizationId} = ${websites.organizationId})`,
        or(
          onFreePlan(websites.id),
          grantActiveSql(websites.id, now),
          sql`exists (select 1 from subscriptions es where es.website_id = ${websites.id} and es.status in ('active', 'trialing', 'past_due'))`,
          // Free starts after the analysis: one that died has no plan yet, and no failed analysis to count either.
          sql`${websites.status} in ('pending', 'crawling')`,
        ),
        sql`not exists (select 1 from ${adminAuditLog} where ${and(eq(adminAuditLog.action, GAVE_UP_ACTION), eq(adminAuditLog.targetId, sql`${websites.id}::text`))})`,
      ),
    )
    .orderBy(websites.createdAt)
    .limit(SITES_PER_RUN);
}

/**
 * Tells the team about every website without an article that RepGet does
 * nothing more for by itself, once each. Returns the ids told about now.
 * Never throws: the next sweep looks again.
 */
export async function reportWebsitesWithoutArticle(now: Date = new Date()): Promise<string[]> {
  if (adminEmails().length === 0) return [];
  const told: string[] = [];
  try {
    for (const site of await candidates(now)) {
      const status = await firstArticleStatus(site.id, now).catch((error: unknown) => {
        console.error("[first-plan] status could not be read", site.id, error);
        return null;
      });
      if (!status || status.waiting || (status.action !== "retry_plan" && status.action !== "retry_analysis")) continue;
      if (status.action === "retry_analysis") {
        if (now.getTime() - site.updatedAt.getTime() < ANALYSIS_GRACE_MS) continue;
        if ((await dismissedFailures([site.id])).has(site.id)) continue;
      }
      if (await alertTeam(site, status, now)) told.push(site.id);
    }
  } catch (error) {
    console.error("[first-plan] websites without an article could not be checked", error);
  }
  return told;
}

async function alertTeam(site: Candidate, status: FirstArticleStatus, now: Date): Promise<boolean> {
  try {
    const link = `${siteUrl()}/admin/websites?q=${encodeURIComponent(site.domain)}`;
    const subject = `No article yet: ${site.domain}`;
    const lead = "This website has no article, and RepGet does nothing more for it by itself until somebody looks at it.";
    const next =
      status.action === "retry_analysis"
        ? "Open the website to see whether it answers, then press Retry analysis in its row on Admin -> Websites."
        : "Check its profile (industry, language, country) and correct what is wrong or missing. Then press Try again in its row on Admin -> Websites.";
    const html = emailLayout({
      heading: "A website is waiting for its first article",
      preheader: subject,
      body: [
        emailText(lead),
        emailText(`<strong>${escapeHtml(site.domain)}</strong><br>${escapeHtml(site.workspace)}`),
        emailText(escapeHtml(status.message)),
        emailText(escapeHtml(next)),
        emailButton(link, "Open in Admin -> Websites"),
        emailNote("Sent once per website to ADMIN_EMAILS."),
      ].join(""),
    });
    const text = [lead, `${site.domain} - ${site.workspace}`, status.message, next, `Admin: ${link}`].join("\n\n");
    const to = adminEmails();
    let sent = 0;
    for (const address of to) {
      const result = await sendEmail({ to: address, subject, html, text, idempotencyKey: `first-plan-stuck:${site.id}:${status.code}:${address}` });
      if (result.ok) sent += 1;
    }
    if (sent === 0) {
      // Not recorded as told, so the next sweep sends it again.
      await recordPipelineEvent({
        stage: "planning", code: "team_alert_failed", level: "error", websiteId: site.id, detail: { reason: status.code },
        dedupeKey: `${site.id}:${now.toISOString().slice(0, 10)}:planning:team_alert_failed`,
      });
      return false;
    }
    await recordAdminAction({
      actorEmail: "RepGet",
      action: GAVE_UP_ACTION,
      targetType: "website",
      targetId: site.id,
      organizationId: site.organizationId,
      summary: `${site.domain} has no article and nothing more happens by itself (${status.code}); the team was emailed`,
      detail: { code: status.code, sent, of: to.length },
    });
    return true;
  } catch (error) {
    console.error("[first-plan] team alert failed", site.id, error);
    return false;
  }
}
