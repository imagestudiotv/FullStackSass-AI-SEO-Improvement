import "server-only";

import { eq } from "drizzle-orm";

import { invitePath } from "@/lib/club/engage-config";
import { actingProfile } from "@/lib/club/ownership";
import { db } from "@/lib/db";
import { user } from "@/lib/db/auth-tables";
import { grantDaysLeft, grantWeeks, nextMonthStart } from "@/lib/plans/grant-rules";
import { activeGrant, grantBlock, growWeeksThisMonth, readGrowWeeksLimit, type GrantBlock } from "@/lib/plans/grants";

import { siteUrl } from "@/lib/site-url";

import { REWARDS, SUPPORT_TARGET, type RewardId } from "./config";
import { supportCount } from "./earn";
import { lastVisit, pointBalance, taskDone } from "./ledger";
import { accountWebsites } from "./redeem";
import { dayOf, weekRow, type WeekDay } from "./rules";
import { readPointsSwitch } from "./switch";

/** Everything the points box shows (components/points/points-box.tsx). Plain values: it crosses to the browser. */
export type PointsSummary = {
  confirmed: boolean;
  /** Shown to an unconfirmed account, so the code goes where it expects it. */
  email: string;
  balance: number;
  week: { days: WeekDay[]; todayDone: boolean };
  tasks: { support: { done: boolean; count: number; target: number }; contribute: { done: boolean }; share: { done: boolean } };
  /** The account's own websites and what a reward would do for each now. */
  websites: { id: string; domain: string; block: GrantBlock | null; endsAt: string | null; daysLeft: number | null }[];
  /** Rewards the month's total still has room for, and when it opens again. */
  month: { open: Record<RewardId, boolean>; nextOpens: string };
  /** The member's profile: its invitation link, and whether it exists and is visible. */
  profile: { handle: string; link: string; visible: boolean } | null;
};

/** Websites the box offers a reward for. */
const WEBSITES_SHOWN = 20;

/** The account's points as they are now; reads only. Null while the switch is off. */
export async function pointsSummary(userId: string, now: Date = new Date()): Promise<PointsSummary | null> {
  if (!(await readPointsSwitch())) return null;
  const today = dayOf(now);
  const [[account], balance, last, support, contribute, share, supported, sites, used, limit, profile] = await Promise.all([
    db.select({ email: user.email, confirmed: user.emailVerified }).from(user).where(eq(user.id, userId)).limit(1),
    pointBalance(userId),
    lastVisit(userId, today),
    supportCount(userId, today),
    taskDone(userId, "contribute", today),
    taskDone(userId, "share", today),
    taskDone(userId, "support", today),
    accountWebsites(userId),
    growWeeksThisMonth(db, now),
    readGrowWeeksLimit(),
    actingProfile(userId, null),
  ]);
  if (!account) return null;
  const week = weekRow(last, today);
  const websites = await Promise.all(
    sites.slice(0, WEBSITES_SHOWN).map(async (site) => {
      const block = await grantBlock({ websiteId: site.id }, db, now);
      const grant = block === "running" ? await activeGrant(site.id, db, now) : null;
      return { id: site.id, domain: site.domain, block, endsAt: grant?.endsAt.toISOString() ?? null, daysLeft: grant ? grantDaysLeft(grant.endsAt, now) : null };
    }),
  );
  return {
    confirmed: account.confirmed === true,
    email: account.email,
    balance,
    week: { days: week.days, todayDone: week.todayDone },
    tasks: { support: { done: supported, count: Math.min(support, SUPPORT_TARGET), target: SUPPORT_TARGET }, contribute: { done: contribute }, share: { done: share } },
    websites,
    month: {
      open: Object.fromEntries(REWARDS.map((reward) => [reward.id, used.points + grantWeeks(reward.days) <= limit])) as Record<RewardId, boolean>,
      nextOpens: nextMonthStart(now).toISOString(),
    },
    profile: profile ? { handle: profile.handle, link: `${siteUrl()}${invitePath(profile.handle)}`, visible: profile.visibility === "visible" } : null,
  };
}
