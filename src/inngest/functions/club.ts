import { and, gte, isNull } from "drizzle-orm";

import { inngest } from "@/inngest/client";
import { checkBadges } from "@/lib/club/badge";
import { CLUB_BACKFILL_EVENT, CLUB_ENSURE_EVENT, RECENT_WEBSITE_DAYS } from "@/lib/club/config";
import { syncDofollow } from "@/lib/club/dofollow";
import { sendDofollowOffers, sendProfileLiveEmails, sendUpvoteEmails } from "@/lib/club/emails";
import { validateClubReferrals } from "@/lib/club/referrals";
import { backfillClubProfiles, ensureClubProfileForWebsite, ensureTeamClubProfiles, isMissingClubSchema } from "@/lib/club/profiles";
import { teamFollowRound, teamPostUpvoteRound } from "@/lib/club/team-gestures";
import { teamUpvoteRound } from "@/lib/club/upvotes";
import { db } from "@/lib/db";
import { onReferralsChecked } from "@/lib/points/hooks";
import { remindEndingGrants } from "@/lib/points/reminders";
import { clubProfiles, websites } from "@/lib/db/schema";

/**
 * The Network's background jobs (docs/network.md, "Jobs").
 *
 * - club-ensure-profile: a website's profile as soon as its analysis is done
 *   (analyze-website sends the event) - the "new website" path.
 * - club-backfill: every existing website's profile, then one "your profile
 *   is live" email per workspace. Only when an administrator presses the
 *   button (Admin -> Growth Club); idempotent.
 * - club-daily: team profiles, any recent website the event missed, the
 *   link states, the team's upvotes (one a day per new profile), its
 *   follows and its upvotes on posts (one a day each, team-gestures.ts),
 *   the day's upvote emails and the day-2 dofollow offers.
 * - club-first-upvote: hourly, a new profile's first team upvote and
 *   follow, and a new post's first team upvote, once it is an hour old
 *   (Daniel, 2026-12-08: the first came too quickly).
 *   The same run pays the points of invited businesses and writes the notice
 *   before a free Grow period ends (lib/points).
 * - club-badge-weekly: the RepGet-link check that keeps a Free profile
 *   dofollow.
 *
 * Every step tolerates the tables not existing yet (migration 0110 not
 * applied): it logs and does nothing.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

async function guarded<T>(label: string, work: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (isMissingClubSchema(error)) {
      console.warn(`[club] ${label}: the Network tables do not exist yet (migration 0110)`);
      return fallback;
    }
    throw error;
  }
}

export const clubEnsureProfile = inngest.createFunction(
  { id: "club-ensure-profile", retries: 3, triggers: [{ event: CLUB_ENSURE_EVENT }] },
  async ({ event, step }) => {
    const websiteId = String((event.data as { websiteId?: string })?.websiteId ?? "");
    if (!websiteId) return { skipped: "no_website" };
    const result = await step.run("ensure-profile", () =>
      guarded("ensure", async () => (await ensureClubProfileForWebsite(websiteId, "onboarding")) ?? { skipped: "not_listable" }, { skipped: "no_schema" }),
    );
    // Network wave 2: a website added can validate a pending invitation referral (verified email + website).
    await step.run("validate-referrals", () => guarded("referrals", () => validateClubReferrals({ limit: 200 }), { checked: 0, validated: 0, rejected: 0 }));
    // ...and the points an invited business brings (lib/points).
    await step.run("invite-points", () => onReferralsChecked());
    return result;
  },
);

export const clubBackfill = inngest.createFunction(
  { id: "club-backfill", retries: 1, concurrency: { limit: 1 }, triggers: [{ event: CLUB_BACKFILL_EVENT }] },
  async ({ step, logger }) => {
    const result = await step.run("create-profiles", () => guarded("backfill", () => backfillClubProfiles(), { created: 0, existing: 0, skipped: 0, organizations: [] as string[] }));
    logger.info({ step: "create-profiles", ...result, organizations: result.organizations.length }, "Network backfill");
    // Every workspace with a profile not yet told, not only this run's: a run cut short is finished by the next.
    const organizations = await step.run("workspaces-to-tell", () =>
      guarded(
        "workspaces",
        async () => {
          const rows = await db
            .selectDistinct({ organizationId: clubProfiles.organizationId })
            .from(clubProfiles)
            .where(and(isNull(clubProfiles.hideEmailSentAt)));
          return rows.map((row) => row.organizationId).filter((id): id is string => Boolean(id));
        },
        [] as string[],
      ),
    );
    const sent = await step.run("profile-live-emails", () => sendProfileLiveEmails(organizations));
    return { ...result, organizations: organizations.length, emailed: sent };
  },
);

export const clubDaily = inngest.createFunction(
  { id: "club-daily", retries: 2, concurrency: { limit: 1 }, triggers: [{ cron: "20 8 * * *" }] },
  async ({ step, logger }) => {
    await step.run("team-profiles", () => guarded("team", () => ensureTeamClubProfiles(), [] as string[]));
    const recent = await step.run("recent-websites", () =>
      guarded(
        "recent",
        async () => {
          const since = new Date(Date.now() - RECENT_WEBSITE_DAYS * DAY_MS);
          const rows = await db.select({ id: websites.id }).from(websites).where(gte(websites.createdAt, since));
          let created = 0;
          for (const row of rows) if ((await ensureClubProfileForWebsite(row.id, "sync"))?.created) created += 1;
          return created;
        },
        0,
      ),
    );
    const synced = await step.run("sync-dofollow", () => guarded("sync", () => syncDofollow(), 0));
    const upvoted = await step.run("team-upvotes", () => guarded("upvotes", async () => (await teamUpvoteRound()).length, 0));
    const followed = await step.run("team-follows", () => guarded("follows", async () => (await teamFollowRound()).length, 0));
    const postsUpvoted = await step.run("team-post-upvotes", () => guarded("post upvotes", async () => (await teamPostUpvoteRound()).length, 0));
    const upvoteEmails = await step.run("upvote-emails", () => guarded("upvote emails", () => sendUpvoteEmails(new Date(Date.now() - DAY_MS)), 0));
    const offers = await step.run("dofollow-offers", () => guarded("offers", () => sendDofollowOffers(), 0));
    // Network wave 2: invitation referrals whose account has since verified its email and added a website.
    const referrals = await step.run("validate-referrals", () => guarded("referrals", () => validateClubReferrals(), { checked: 0, validated: 0, rejected: 0 }));
    logger.info({ recent, synced, upvoted, followed, postsUpvoted, upvoteEmails, offers, referrals }, "Network daily");
    return { recent, synced, upvoted, followed, postsUpvoted, upvoteEmails, offers, referrals };
  },
);

/**
 * A new profile's first automatic upvote, about an hour after it is
 * created (not at the next 08:20 run, and never in its first hour): every
 * hour, member profiles at least FIRST_UPVOTE_MIN_AGE_MS old with no team
 * upvote yet get one; the same for their first team follow, and for new
 * posts' first team upvote. The day's upvote email still goes from club-daily.
 */
export const clubFirstUpvote = inngest.createFunction(
  { id: "club-first-upvote", retries: 1, concurrency: { limit: 1 }, triggers: [{ cron: "5 * * * *" }] },
  async ({ step, logger }) => {
    const upvoted = await step.run("first-team-upvotes", () => guarded("first upvotes", async () => (await teamUpvoteRound(new Date(), undefined, { firstOnly: true })).length, 0));
    const followed = await step.run("first-team-follows", () => guarded("first follows", async () => (await teamFollowRound(new Date(), undefined, { firstOnly: true })).length, 0));
    const postsUpvoted = await step.run("first-team-post-upvotes", () => guarded("first post upvotes", async () => (await teamPostUpvoteRound(new Date(), undefined, { firstOnly: true })).length, 0));
    // Points for invited businesses whose website has been read since, and the notice two days before a free Grow period ends.
    await step.run("invite-points", () => onReferralsChecked());
    const reminded = await step.run("free-grow-ending", () => guarded("free grow", () => remindEndingGrants(), 0));
    if (upvoted + followed + postsUpvoted + reminded > 0) logger.info({ upvoted, followed, postsUpvoted, reminded }, "Network first upvotes");
    return { upvoted, followed, postsUpvoted, reminded };
  },
);

export const clubBadgeWeekly = inngest.createFunction(
  { id: "club-badge-weekly", retries: 1, concurrency: { limit: 1 }, triggers: [{ cron: "0 5 * * 1" }] },
  async ({ step }) => {
    let total = { checked: 0, ok: 0 };
    // In batches, each its own step, so a long run survives a retry without fetching everything again.
    for (let batch = 0; batch < 20; batch += 1) {
      const result = await step.run(`check-${batch}`, () => guarded("badges", () => checkBadges({ limit: 100 }), { checked: 0, ok: 0 }));
      total = { checked: total.checked + result.checked, ok: total.ok + result.ok };
      if (result.checked < 100) break;
    }
    return total;
  },
);
