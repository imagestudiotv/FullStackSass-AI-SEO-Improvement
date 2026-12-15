import "server-only";

import { and, count, eq, gt, inArray, isNotNull, isNull, lte, ne, or } from "drizzle-orm";
import { cookies } from "next/headers";

import { requireAdmin } from "@/lib/admin/guard";
import { waitingForReviewSql } from "@/lib/admin/review-queue-sql";
import { FAILED_ANALYSIS_WHAT, openFailedAnalysisSql } from "@/lib/admin/failed-analysis";
import { FAILED_ARTICLES_WHAT, openFailedArticleSql, recentFailureSince } from "@/lib/admin/failed-articles";
import { failedPostSql, failedVideoSql } from "@/lib/admin/social-posting";
import { missingPlacements } from "@/lib/backlinks/placements";
import { db } from "@/lib/db";
import {
  addonPurchases,
  addons,
  articles,
  blogAutopilotTopics,
  blogComments,
  blogSponsorships,
  earnSubmissions,
  feedback,
  freePlanAccounts,
  organization,
  partnerApplications,
  partnerCommissions,
  partnerProviderEvents,
  partnerReviewCases,
  partnerSettlements,
  payments,
  publicationDispatches,
  socialAccounts,
  socialSuggestions,
  user,
  videoIdeas,
  websiteProjects,
  websites,
} from "@/lib/db/schema";
import { partnerDeps } from "@/lib/partners/server";
import { IN_FLIGHT_TIMEOUT_MS, UNACKNOWLEDGED } from "@/lib/publishing/dispatch";
import { newRequestSql, unreadForTeamSql } from "@/lib/website-projects/inbox-sql";

import { readSeen, SEEN_COOKIE } from "./badges-seen";
import { assembleBadges, type AdminBadges, type BadgeNoticeItem, type BadgePart, type SeenPath } from "./badges-shared";

/**
 * The counts beside the admin sidebar's sections (Daniel, 2026-11-24: "it will
 * be good to receive a notification, 1, 2 or something to understand what is
 * happening ... and we act instant instead of guessing").
 *
 * Two kinds: "waiting" is something a person must act on, and stays until they
 * do; "new" is what arrived since this administrator last opened the page, for
 * pages with nothing to act on. The last-opened times are in a cookie
 * (lib/admin/badges-seen.ts), so nothing is written to the database.
 *
 * FAILS SOFT, one count at a time: a count that cannot be read shows no badge
 * and breaks nothing. Cheap counts, in parallel, kept for a few seconds so
 * several tabs do not repeat them.
 */

type Seen = Partial<Record<SeenPath, Date>>;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Never opened on this browser: what arrived in the last day is new. */
const FIRST_LOOK_MS = DAY_MS;

const one = async (query: PromiseLike<{ n: number }[]>) => Number((await query)[0]?.n ?? 0);

/**
 * Where a count is dealt with, for the page that explains its own badge
 * (getBadgeNotice): only a source with one is listed there. `one` may be left
 * out where `what` reads right after "1" as it is ("1 failed in the last 30 days").
 */
type Handled = { one?: string; href: string; label: string };
/** `one`: `what` for a count of 1, where it differs and there is no `handled` to say it ("1 claim to decide"). */
type WaitingSource = { href: string; what: string; one?: string; handled?: Handled; count: (now: Date) => Promise<number> };
type NewSource = { href: string; what: string; one?: string; seen: SeenPath; handled?: Handled; count: (since: Date) => Promise<number> };

/** The words for a count of 1. */
const oneOf = (source: { one?: string; handled?: Handled }): string | undefined => source.one ?? source.handled?.one;

/** The environment the partner program runs in here; its other one's rows are never shown on these pages. */
const partnerEnvironment = () => partnerDeps().settings.environment();

/** Exported for the test that checks every one of them. */
export const WAITING_SOURCES: WaitingSource[] = [
  {
    // Dec 8 ticket: the project inbox's count - new requests, and conversations with something from the client unread.
    href: "/admin/website-projects",
    what: "new requests",
    one: "new request",
    count: () => one(db.select({ n: count() }).from(websiteProjects).where(newRequestSql)),
  },
  {
    href: "/admin/website-projects",
    what: "projects with unread client messages",
    one: "project with unread client messages",
    count: () => one(db.select({ n: count() }).from(websiteProjects).where(unreadForTeamSql)),
  },
  {
    href: "/admin/feedback",
    what: "unread",
    count: () => one(db.select({ n: count() }).from(feedback).where(eq(feedback.status, "new"))),
  },
  {
    href: "/admin/earn-credits",
    what: "claims to decide",
    one: "claim to decide",
    count: () => one(db.select({ n: count() }).from(earnSubmissions).where(eq(earnSubmissions.status, "pending"))),
  },
  {
    // The same claims, for the page a story ends up on; it links to Earn Credits, where they are decided.
    href: "/admin/success-stories",
    what: "customer stories sent through Earn Credits",
    one: "customer story sent through Earn Credits",
    count: () =>
      one(db.select({ n: count() }).from(earnSubmissions).where(and(eq(earnSubmissions.status, "pending"), eq(earnSubmissions.kind, "story")))),
  },
  {
    href: "/admin/service-orders",
    what: "to deliver",
    count: () =>
      one(
        db
          .select({ n: count() })
          .from(addonPurchases)
          .innerJoin(addons, eq(addons.id, addonPurchases.addonId))
          .leftJoin(websiteProjects, eq(websiteProjects.id, addonPurchases.id))
          // A website project's order is delivered on its own page.
          .where(and(eq(addons.kind, "service"), eq(addonPurchases.status, "paid"), isNull(websiteProjects.id))),
      ),
  },
  {
    href: "/admin/network",
    what: "articles to review",
    one: "article to review",
    count: () => one(db.select({ n: count() }).from(articles).where(waitingForReviewSql)),
  },
  {
    href: "/admin/network",
    what: "links reported missing",
    one: "link reported missing",
    count: async () => (await missingPlacements(100)).length,
  },
  {
    href: "/admin/network/operations",
    what: "deliveries with no known outcome",
    one: "delivery with no known outcome",
    count: (now) =>
      one(
        db
          .select({ n: count() })
          .from(publicationDispatches)
          .where(
            or(
              eq(publicationDispatches.status, "uncertain"),
              inArray(publicationDispatches.status, [...UNACKNOWLEDGED]),
              and(eq(publicationDispatches.status, "in_flight"), lte(publicationDispatches.claimedAt, new Date(now.getTime() - IN_FLIGHT_TIMEOUT_MS))),
            ),
          ),
      ),
  },
  {
    href: "/admin/articles",
    what: FAILED_ARTICLES_WHAT,
    /*
      Explained on the page itself, where the notice's line carries Dismiss /
      Dismiss all (client, 2026-12-12). Without `handled`, getBadgeNotice left
      this line out, so Admin -> Articles never showed the notice or its
      buttons (tester, 2026-12-15).
    */
    handled: {
      href: "/admin/articles?status=failed",
      label: "Show them (Status: Failed) - each stays until it is written again, dismissed or deleted",
    },
    // Not the ones an administrator dismissed (client, 2026-12-12; lib/admin/failed-articles.ts).
    count: (now) =>
      one(db.select({ n: count() }).from(articles).where(openFailedArticleSql(recentFailureSince(now)))),
  },
  {
    // Explained on the page itself (owner, 2026-11-27: "1" on Websites he could not explain).
    href: "/admin/websites",
    what: FAILED_ANALYSIS_WHAT,
    handled: {
      one: "website with a failed analysis",
      href: "/admin/websites?status=failed",
      label: "Show them (Status: Failed) - each stays until it is analysed again, dismissed or deleted",
    },
    // Not the ones an administrator dismissed (client, 2026-12-04; lib/admin/failed-analysis.ts).
    count: () => one(db.select({ n: count() }).from(websites).where(openFailedAnalysisSql())),
  },
  {
    href: "/admin/blog",
    what: "paid Get Featured requests",
    handled: { one: "paid Get Featured request", href: "/admin/blog/sponsorships", label: "Open Featured placements to publish or decline" },
    count: () => one(db.select({ n: count() }).from(blogSponsorships).where(eq(blogSponsorships.status, "paid"))),
  },
  {
    href: "/admin/blog",
    what: "failed autopilot topics",
    handled: { one: "failed autopilot topic", href: "/admin/blog/autopilot#failed-topics", label: "Open Autopilot to try again or remove" },
    count: () => one(db.select({ n: count() }).from(blogAutopilotTopics).where(eq(blogAutopilotTopics.status, "failed"))),
  },
  {
    href: "/admin/social-posting",
    what: "accounts paused by the provider",
    one: "account paused by the provider",
    count: () => one(db.select({ n: count() }).from(socialAccounts).where(isNotNull(socialAccounts.pausedAt))),
  },
  {
    href: "/admin/partners",
    what: "Stripe events that failed",
    one: "Stripe event that failed",
    count: () => one(db.select({ n: count() }).from(partnerProviderEvents).where(eq(partnerProviderEvents.status, "failed"))),
  },
  {
    href: "/admin/partners/applications",
    what: "applications to review",
    one: "application to review",
    count: () => one(db.select({ n: count() }).from(partnerApplications).where(eq(partnerApplications.status, "submitted"))),
  },
  {
    href: "/admin/partners/commissions",
    what: "commissions to review",
    one: "commission to review",
    count: async () => {
      const environment = partnerEnvironment();
      if (!environment) return 0;
      return one(
        db
          .select({ n: count() })
          .from(partnerCommissions)
          .where(and(eq(partnerCommissions.environment, environment), eq(partnerCommissions.reviewState, "needs_review"), eq(partnerCommissions.status, "pending"))),
      );
    },
  },
  {
    href: "/admin/partners/payouts",
    what: "payouts to look at",
    one: "payout to look at",
    count: async () => {
      const environment = partnerEnvironment();
      if (!environment) return 0;
      return one(
        db
          .select({ n: count() })
          .from(partnerSettlements)
          .where(and(eq(partnerSettlements.environment, environment), inArray(partnerSettlements.state, ["transfer_unknown", "needs_review", "payout_failed"]))),
      );
    },
  },
  {
    href: "/admin/partners/reviews",
    what: "cases to decide",
    one: "case to decide",
    count: () => one(db.select({ n: count() }).from(partnerReviewCases).where(eq(partnerReviewCases.status, "open"))),
  },
];

export const NEW_SOURCES: NewSource[] = [
  { href: "/admin/users", what: "new", seen: "/admin/users", count: (since) => one(db.select({ n: count() }).from(user).where(gt(user.createdAt, since))) },
  {
    href: "/admin/websites",
    what: "new websites",
    handled: {
      one: "new website",
      href: "/admin/websites",
      label: "Added since you last opened Websites: at the top of the list (opening the page clears this count)",
    },
    seen: "/admin/websites",
    /*
      Not one whose analysis failed: it is already counted above, under
      "websites with a failed analysis", and a new website that failed was
      counted twice - a "2" for one website (eval 2026-11-28).
    */
    count: (since) => one(db.select({ n: count() }).from(websites).where(and(gt(websites.createdAt, since), ne(websites.status, "failed")))),
  },
  {
    href: "/admin/organizations",
    what: "new",
    seen: "/admin/organizations",
    count: (since) => one(db.select({ n: count() }).from(organization).where(gt(organization.createdAt, since))),
  },
  {
    href: "/admin/free-plan",
    what: "new",
    seen: "/admin/free-plan",
    count: (since) => one(db.select({ n: count() }).from(freePlanAccounts).where(gt(freePlanAccounts.startedAt, since))),
  },
  { href: "/admin/payments", what: "new", seen: "/admin/payments", count: (since) => one(db.select({ n: count() }).from(payments).where(gt(payments.createdAt, since))) },
  {
    // Comments go live at once: moderating them starts with knowing there is one.
    href: "/admin/blog",
    what: "new comments",
    handled: { one: "new comment", href: "/admin/blog/comments", label: "Open Comments (opening it clears this count)" },
    seen: "/admin/blog/comments",
    count: (since) =>
      one(
        db
          .select({ n: count() })
          .from(blogComments)
          // Readers' comments only: RepGet's own blog profiles' (profile_id) are not news to moderate.
          .where(and(gt(blogComments.createdAt, since), isNull(blogComments.removedAt), isNull(blogComments.deletedAt), isNull(blogComments.profileId))),
      ),
  },
  {
    href: "/admin/social-posting",
    what: "new failed posts",
    one: "new failed post",
    seen: "/admin/social-posting",
    count: (since) => one(db.select({ n: count() }).from(socialSuggestions).where(and(failedPostSql, gt(socialSuggestions.updatedAt, since)))),
  },
  {
    href: "/admin/social-posting",
    what: "new failed videos",
    one: "new failed video",
    seen: "/admin/social-posting",
    count: (since) => one(db.select({ n: count() }).from(videoIdeas).where(and(failedVideoSql, gt(videoIdeas.updatedAt, since)))),
  },
];

async function soft(href: string, work: () => Promise<number>): Promise<number> {
  try {
    const value = await work();
    return Number.isFinite(value) ? value : 0;
  } catch (error) {
    console.error(`[admin/badges] the count for ${href} failed`, error);
    return 0;
  }
}

const WAITING_TTL_MS = 10_000;
let waitingMemo: { at: number; parts: Promise<BadgePart[]> } | null = null;

/** What waits is the same for every administrator, so one read serves them all for a few seconds. */
function waitingParts(now: Date, fresh: boolean): Promise<BadgePart[]> {
  if (!fresh && waitingMemo && now.getTime() - waitingMemo.at < WAITING_TTL_MS && now.getTime() >= waitingMemo.at) return waitingMemo.parts;
  const parts = Promise.all(
    WAITING_SOURCES.map(async (source): Promise<BadgePart> => ({
      href: source.href,
      kind: "waiting",
      what: source.what,
      one: oneOf(source),
      count: await soft(source.href, () => source.count(now)),
    })),
  );
  waitingMemo = { at: now.getTime(), parts };
  return parts;
}

/** Every badge for the signed-in administrator. `fresh` skips the few-second memory, after something changed. */
export async function getAdminBadges(seen: Seen, options: { fresh?: boolean; now?: Date } = {}): Promise<AdminBadges> {
  await requireAdmin();
  const now = options.now ?? new Date();
  const firstLook = new Date(now.getTime() - FIRST_LOOK_MS);
  const [waiting, fresh] = await Promise.all([
    waitingParts(now, options.fresh ?? false),
    Promise.all(
      NEW_SOURCES.map(async (source): Promise<BadgePart> => ({
        href: source.href,
        kind: "new",
        what: source.what,
        one: oneOf(source),
        count: await soft(source.href, () => source.count(seen[source.seen] ?? firstLook)),
      })),
    ),
  ]);
  return assembleBadges([...waiting, ...fresh]);
}

/**
 * What one page's sidebar badge counts, each with the page where it is dealt
 * with (Daniel, 2026-11-26: "I see on blog dashboard 2 notifications, but I
 * don't see anything there as new, all articles are published"). The same
 * counts as the badge, read the same way - "new" from this administrator's
 * last look (the cookie) - and only those above 0; none that cannot be read.
 */
export async function getBadgeNotice(href: string, options: { now?: Date } = {}): Promise<BadgeNoticeItem[]> {
  const admin = await requireAdmin();
  const now = options.now ?? new Date();
  const seen = readSeen((await cookies()).get(SEEN_COOKIE)?.value, admin.userId);
  const firstLook = new Date(now.getTime() - FIRST_LOOK_MS);
  const line = async (kind: BadgeNoticeItem["kind"], what: string, handled: Handled, work: () => Promise<number>): Promise<BadgeNoticeItem> => ({
    kind,
    what,
    ...handled,
    count: await soft(href, work),
  });
  const items = await Promise.all([
    ...WAITING_SOURCES.flatMap(({ href: at, what, handled, count: read }) => (at === href && handled ? [line("waiting", what, handled, () => read(now))] : [])),
    ...NEW_SOURCES.flatMap(({ href: at, what, handled, seen: path, count: read }) =>
      at === href && handled ? [line("new", what, handled, () => read(seen[path] ?? firstLook))] : [],
    ),
  ]);
  return items.filter((item) => item.count > 0);
}
