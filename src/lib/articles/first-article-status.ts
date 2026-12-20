import "server-only";

import { and, asc, eq, isNull, sql } from "drizzle-orm";

import { isFreeLimitFailure } from "@/lib/admin/article-failure";
import { RETRY_FAILED_FOR_DAYS, startsLeft } from "@/lib/articles/pace";
import { isEntitledToSpend } from "@/lib/billing/entitled";
import { db } from "@/lib/db";
import { member, user } from "@/lib/db/auth-tables";
import { agencyWorkspaces, articles, calendarItems, websites } from "@/lib/db/schema";
import { FIRST_PLAN_ATTEMPTS, FIRST_PLAN_WINDOW_MS, firstPlanSinceSql, nextFirstPlanTry, researchRuns } from "@/lib/keywords/first-plan";
import { researchInFlight } from "@/lib/keywords/research-state";
import { autoFreeBlocker, type AutoFreeBlocker } from "@/lib/plans/auto-free";
import { PAUSED_RETRY_FOR_DAYS } from "@/lib/plans/free-plan";
import { deletedWrittenCount, readFreeFlow } from "@/lib/plans/free-flow-server";
import { checkLimit } from "@/lib/usage";
import { STALE_ANALYSIS_MS } from "@/lib/websites/reanalyze";

/**
 * Why a website has no article yet, for administrators (client, 2026-11-24:
 * three websites signed up together and one got its article; nothing showed
 * why). Read from the same rules that decide it - the plan, the first content
 * plan (lib/keywords/first-plan.ts), the pace (lib/articles/pace.ts) - and
 * changing nothing.
 *
 * English, for the admin: `message` is a whole sentence, `waiting` says
 * whether RepGet goes on by itself or a person has to act. No personal data.
 *
 * WRITTEN AND DELETED IS NOT NEVER WRITTEN: `deleted` counts the articles
 * that were written and deleted since, and the message says so first. The rest
 * of the status is then about the NEXT article.
 */
export type FirstArticleCode =
  | "written"
  | "writing"
  | "writing_failed"
  | "analysing"
  | "analysis_failed"
  | "email_unconfirmed"
  | "no_plan"
  | "free_starting"
  | "free_blocked"
  | "plan_inactive"
  | "free_paused"
  | "researching"
  | "research_not_started"
  | "research_waiting"
  | "research_gave_up"
  /** It had a plan, and no topic is left to write. */
  | "no_topics"
  | "manual"
  | "articles_used"
  | "due_later"
  | "due_now";

/** Who has to do what when RepGet does not go on by itself. */
export type FirstArticleAction =
  /** The team: correct the cause, then "Try again" (lib/admin/first-plan-retry.ts). */
  | "retry_plan"
  /** The team: "Retry analysis" (lib/admin/failed-analysis-actions.ts). */
  | "retry_analysis"
  /** The team may start Free for it (lib/admin/start-free.ts). */
  | "start_free"
  /** An agency's website, planned by hand. */
  | "by_hand"
  /** The customer: choose a plan, pay, or press Write. */
  | "customer";

export type FirstArticleStatus = {
  code: FirstArticleCode;
  message: string;
  /** True: RepGet continues by itself. False: somebody has to do something (or nothing is wrong, for "written"). */
  waiting: boolean;
  /** Set when somebody has to act. */
  action?: FirstArticleAction;
  /** Research runs that spent something, of the FIRST_PLAN_ATTEMPTS made by themselves, while there is no content plan. */
  attempts?: { used: number; of: number };
  /** When the next automatic try is due, while one is waiting. */
  nextTry?: Date;
  /** Articles written and deleted since; absent when there are none. */
  deleted?: number;
};

const FREE_BLOCKED: Record<Exclude<AutoFreeBlocker, "off" | "has_subscription" | "sign_up_unfinished" | "closed">, string> = {
  platform_domain: "its address is a platform's own (shopify.com, facebook.com, a hosted <name>.myshopify.com...), which RepGet never starts on Free by itself.",
  other_website: "its workspace already has Free on another website (Free covers one website per workspace).",
  domain_taken: "this domain is already on another workspace's Free account.",
  full: "the Free plan's launch cap is reached (Admin -> Free plan launch).",
  agency: "it belongs to an agency workspace, planned by hand.",
};

const said = (code: FirstArticleCode, message: string, waiting: boolean, more: Pick<FirstArticleStatus, "action" | "attempts" | "nextTry"> = {}): FirstArticleStatus => ({ code, message, waiting, ...more });

const day = (date: Date) => date.toISOString().slice(0, 10);

/** Null for a website that does not exist. */
export async function firstArticleStatus(websiteId: string, now: Date = new Date()): Promise<FirstArticleStatus | null> {
  const deleted = await deletedWrittenCount(websiteId);
  const status = await statusOf(websiteId, deleted, now);
  if (!status || deleted === 0 || status.code === "written") return status;
  return { ...status, deleted, message: `${deleted === 1 ? "1 article was" : `${deleted} articles were`} written and deleted since. ${status.message}` };
}

async function statusOf(websiteId: string, deleted: number, now: Date): Promise<FirstArticleStatus | null> {
  const [site] = await db
    .select({
      id: websites.id,
      organizationId: websites.organizationId,
      status: websites.status,
      updatedAt: websites.updatedAt,
      // What the sweep counts its two weeks from: added, or its plan started (lib/keywords/first-plan.ts).
      inWindow: sql<boolean>`(${firstPlanSinceSql} >= ${new Date(now.getTime() - FIRST_PLAN_WINDOW_MS).toISOString()}::timestamp)`,
      generationMode: websites.generationMode,
    })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  if (!site) return null;
  const article = deleted > 0 ? "next article" : "first article";

  const own = await db
    .select({ status: articles.status, written: sql<boolean>`(${articles.bodyHtml} is not null)`, error: articles.error, createdAt: articles.createdAt })
    .from(articles)
    .where(and(eq(articles.websiteId, site.id), isNull(articles.translationOf)))
    .orderBy(asc(articles.createdAt));
  if (own.some((row) => row.written)) return said("written", "It has an article.", false);
  if (own.some((row) => row.status === "queued" || row.status === "generating")) {
    return said("writing", `Its ${article} is being written.`, true);
  }

  if (site.status === "pending" || site.status === "crawling") {
    // The job died without saying so: nothing starts it again by itself.
    if (now.getTime() - site.updatedAt.getTime() > STALE_ANALYSIS_MS) {
      return said("analysis_failed", "Its analysis started and never finished. It has to be started again.", false, { action: "retry_analysis" });
    }
    return said("analysing", "The website is still being analysed.", true);
  }
  if (site.status === "failed") return said("analysis_failed", "The website could not be analysed. It has to be checked again.", false, { action: "retry_analysis" });

  const limit = await checkLimit(site.id, "articles");
  if (limit.reason === "no_active_plan") {
    /*
      RepGet starts Free by itself for a website nobody chose a plan for
      (lib/plans/auto-free.ts), unless something stands in the way: say which,
      so a workspace's extra website, or one whose domain already has Free,
      does not look normal on the list (2026-12-02).
    */
    const blocker = await autoFreeBlocker(site.id);
    // The sweep looks at websites of the last two weeks only (first-content-plan.ts).
    if (blocker === null && !site.inWindow) {
      return said("no_plan", "No plan was started: neither Free nor a paid one. Free starts by itself only for websites added in the last two weeks, so nothing is written until the customer starts one.", false, { action: "customer" });
    }
    if (blocker === null) {
      return said("free_starting", "No plan yet: RepGet starts Free for it by itself within ten minutes, then its content plan and first article follow.", true);
    }
    /*
      Sign-up not finished (owner, 2026-12-08): no confirmed email and no
      plan chosen. Free starts by itself within ten minutes of either.
    */
    if (blocker === "sign_up_unfinished") {
      return said("email_unconfirmed", "The owner has not confirmed the email address or chosen a plan yet. Free starts by itself within ten minutes of either; until then nothing is written.", false, { action: "start_free" });
    }
    // The usual case since Free closed: a new website waits for its customer to choose a plan, with its free trial.
    if (blocker === "closed") {
      return said("no_plan", "No plan was started. The Free plan is closed for new customers, so nothing is written until the customer starts a plan (with its free trial), or the team gives it a free Grow period.", false, { action: "customer" });
    }
    if (blocker !== "off" && blocker !== "has_subscription") {
      return said("free_blocked", `No plan, and Free cannot start for it by itself: ${FREE_BLOCKED[blocker]} Nothing is written until a plan is started for this website.`, false, { action: blocker === "agency" ? "by_hand" : "customer" });
    }
    const [owner] = await db
      .select({ verified: user.emailVerified })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(eq(member.organizationId, site.organizationId))
      .orderBy(sql`case when ${member.role} = 'owner' then 0 else 1 end`, asc(member.createdAt))
      .limit(1);
    if (owner && !owner.verified) return said("email_unconfirmed", "The owner has not confirmed the email address, so neither Free nor a plan has started.", false, { action: "start_free" });
    return said("no_plan", "No plan was started: neither Free nor a paid one. Nothing is written until the customer starts one.", false, { action: "customer" });
  }
  if (limit.reason === "subscription_inactive") return said("plan_inactive", "Its subscription is not active.", false, { action: "customer" });

  // The Free 3-article flow counts the deleted ones too: nothing more is ever written for it on Free.
  if (deleted > 0 && (await readFreeFlow(site.id, now))?.state.kind === "used_up") {
    return said("articles_used", "It used its three free articles. Nothing more is written until the customer starts a plan.", false, { action: "customer" });
  }

  const failed = own.filter((row) => row.status === "failed");
  const reason = failed.at(-1)?.error ? ` Last error: ${failed.at(-1)!.error!.slice(0, 160)}` : "";

  const [calendar] = await db
    .select({
      total: sql<number>`count(*)::int`,
      next: sql<string | null>`to_char(min(${calendarItems.scheduledFor}) filter (where ${calendarItems.status} = 'planned'
        and not exists (select 1 from articles a where a.calendar_item_id = calendar_items.id)), 'YYYY-MM-DD')`,
      unstarted: sql<number>`(count(*) filter (where ${calendarItems.status} = 'planned'
        and not exists (select 1 from articles a where a.calendar_item_id = calendar_items.id)))::int`,
    })
    .from(calendarItems)
    .where(eq(calendarItems.websiteId, site.id));

  if (!calendar || Number(calendar.total) === 0) {
    if (researchInFlight(site, now)) return said("researching", "Its search terms are being researched; the content plan follows.", true);
    const [agency] = await db
      .select({ id: agencyWorkspaces.id })
      .from(agencyWorkspaces)
      .where(eq(agencyWorkspaces.organizationId, site.organizationId))
      .limit(1);
    if (agency) return said("research_not_started", "An agency website: its content plan is started by hand.", false, { action: "by_hand" });
    const runs = await researchRuns(site.id);
    const attempts = { used: runs.spent, of: FIRST_PLAN_ATTEMPTS };
    // Before Free's pause: neither goes on by itself when the budget renews.
    if (runs.spent >= FIRST_PLAN_ATTEMPTS) {
      return said("research_gave_up", `The research ran ${runs.spent} times and brought no content plan. It has to be looked at.`, false, { action: "retry_plan", attempts });
    }
    if (!site.inWindow) {
      return said("research_not_started", "It was added, or its plan started, more than two weeks ago and it never got a content plan: somebody has to start the research.", false, { action: "retry_plan", attempts });
    }
    if (!(await isEntitledToSpend(site.id, { freeArticles: true })).ok) {
      return said("free_paused", "Free's AI budget is used up for now; its content plan starts when it renews.", true, { attempts });
    }
    const next = nextFirstPlanTry(runs);
    if (next) {
      return said("research_waiting", `The research brought no content plan; the next try is due ${next <= now ? "now" : `at ${next.toISOString().slice(0, 16).replace("T", " ")} UTC`}.`, true, { attempts, nextTry: next });
    }
    return said("research_not_started", "Its research has not started yet; it starts within ten minutes.", true, { attempts });
  }

  const automatic = site.generationMode === "automatic";
  const unstarted = Number(calendar.unstarted);
  // Still tried again by the daily runs (scheduled-articles.ts), or another topic takes its place.
  const retriable = failed.some((row) => now.getTime() - row.createdAt.getTime() < (isFreeLimitFailure(row.error) ? PAUSED_RETRY_FOR_DAYS : RETRY_FAILED_FOR_DAYS) * 24 * 60 * 60 * 1000);
  if (failed.length > 0 && !automatic) {
    return said("writing_failed", `Its ${article} could not be written, and automatic writing is switched off in its settings: the customer has to press Write again.${reason}`, false, { action: "customer" });
  }
  if (failed.length > 0 && (retriable || unstarted > 0)) {
    return said("writing_failed", `Its ${article} could not be written. RepGet tries again a few times, then goes on to the next topic.${reason}`, true);
  }
  if (!automatic) return said("manual", "Automatic writing is switched off in its settings: articles are written when the customer presses Write.", false, { action: "customer" });
  if (unstarted === 0) return said("no_topics", `No topic is left to write: every one was removed or could not be written. It needs a new content plan.${reason}`, false, { action: "retry_plan" });
  if (!limit.allowed) return said("articles_used", "This month's articles are used.", true);
  if (!(await isEntitledToSpend(site.id, { freeArticles: true })).ok) return said("free_paused", "Free's AI budget is used up for now; writing continues when it renews.", true);
  const { left } = await startsLeft(site.id, now);
  if (left === 0 || (calendar.next && calendar.next > day(new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000)))) {
    return said("due_later", `Its next article is planned for ${calendar.next ?? "a later day"}.`, true);
  }
  return said("due_now", `Its ${article} is due and starts with the next writing run (06:00 or 14:00 UTC).`, true);
}
