import "server-only";

import { and, asc, eq, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";
import { sendLifecycleEmail, type LifecycleOutcome } from "@/lib/email/lifecycle";
import { siteUrl } from "@/lib/site-url";

import { paidWebsiteSql } from "./dofollow";
import { displayHost } from "./handles";
import { hidePath } from "./hide-token";
import { profilePath } from "./links";
import { upvotesReceivedSince, utcDay } from "./upvotes";

/**
 * The Network's emails (docs/network.md), all through the lifecycle sender
 * (lib/email/lifecycle.ts): its kill switch, its one-row-per-email claim,
 * the reader's language and the "tips and reports" preference apply. Each
 * goes to the owner of the profile's workspace.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Outcomes after which the moment is spent: the email went, was a duplicate, or the person does not want it. */
function settled(outcome: LifecycleOutcome): boolean {
  return outcome.status === "sent" || outcome.status === "duplicate" || (outcome.status === "skipped" && outcome.reason !== "disabled");
}

/**
 * "Your business is now on the RepGet Network", once per workspace, with
 * the one-click hide link (Daniel: "email each existing owner once with a
 * one-click hide my profile link"). Returns how many went.
 */
export async function sendProfileLiveEmails(organizationIds: string[], executor: Executor = db): Promise<number> {
  let sent = 0;
  for (const organizationId of organizationIds) {
    const [profile] = await executor
      .select({ handle: clubProfiles.handle, businessName: clubProfiles.businessName })
      .from(clubProfiles)
      .where(and(eq(clubProfiles.organizationId, organizationId), eq(clubProfiles.visibility, "visible"), isNull(clubProfiles.hideEmailSentAt)))
      .orderBy(asc(clubProfiles.createdAt))
      .limit(1);
    if (!profile) continue;
    const path = hidePath(organizationId);
    if (!path) continue;
    const outcome = await sendLifecycleEmail(
      {
        kind: "network_profile_live",
        organizationId,
        dedupeKey: `club-live:${organizationId}`,
        build: (recipient) => ({
          kind: "network_profile_live",
          name: profile.businessName,
          profilePath: profilePath(recipient.locale, profile.handle),
          hideUrl: `${siteUrl()}${path}?l=${recipient.locale}`,
        }),
      },
      executor,
    );
    if (outcome.status === "sent") sent += 1;
    if (settled(outcome)) {
      await executor.update(clubProfiles).set({ hideEmailSentAt: new Date() }).where(eq(clubProfiles.organizationId, organizationId));
    }
  }
  return sent;
}

/** The day's "new upvotes" emails: one per profile that received any since `since`. */
export async function sendUpvoteEmails(since: Date, now: Date = new Date(), executor: Executor = db): Promise<number> {
  const due = await upvotesReceivedSince(since, executor);
  if (due.length === 0) return 0;
  const profiles = await executor
    .select({ id: clubProfiles.id, organizationId: clubProfiles.organizationId, handle: clubProfiles.handle, businessName: clubProfiles.businessName })
    .from(clubProfiles)
    .where(inArray(clubProfiles.id, due.map((row) => row.profileId)));
  let sent = 0;
  for (const row of due) {
    const profile = profiles.find((p) => p.id === row.profileId);
    if (!profile?.organizationId) continue;
    const outcome = await sendLifecycleEmail(
      {
        kind: "network_upvote",
        organizationId: profile.organizationId,
        dedupeKey: `club-upvote:${profile.id}:${utcDay(now)}`,
        build: (recipient) => ({
          kind: "network_upvote",
          name: profile.businessName,
          profilePath: profilePath(recipient.locale, profile.handle),
          count: row.count,
          total: row.total,
        }),
      },
      executor,
    );
    if (outcome.status === "sent") sent += 1;
  }
  return sent;
}

/**
 * Day 2 "get a dofollow link" (Daniel: to new Free users on their second
 * day, and once to existing ones): every visible profile of a website at
 * least a day old with no dofollow and no paid plan, not offered before.
 */
export async function sendDofollowOffers(now: Date = new Date(), executor: Executor = db, limit = 300): Promise<number> {
  const due = await executor
    .select({
      id: clubProfiles.id,
      organizationId: clubProfiles.organizationId,
      businessName: clubProfiles.businessName,
      websiteUrl: clubProfiles.websiteUrl,
      domain: websites.domain,
    })
    .from(clubProfiles)
    .innerJoin(websites, eq(websites.id, clubProfiles.websiteId))
    .where(
      and(
        eq(clubProfiles.visibility, "visible"),
        isNotNull(clubProfiles.organizationId),
        eq(clubProfiles.dofollowSource, "none"),
        isNull(clubProfiles.dofollowOfferSentAt),
        lte(websites.createdAt, new Date(now.getTime() - DAY_MS)),
        // Not on a paid plan right now (the stored source may lag a renewal by a day).
        sql`not ${paidWebsiteSql('"websites"."id"')}`,
      ),
    )
    .orderBy(asc(clubProfiles.createdAt))
    .limit(limit);
  let sent = 0;
  for (const profile of due) {
    if (!profile.organizationId) continue;
    const outcome = await sendLifecycleEmail(
      {
        kind: "network_dofollow_offer",
        organizationId: profile.organizationId,
        dedupeKey: `club-dofollow-offer:${profile.id}`,
        build: () => ({ kind: "network_dofollow_offer", name: profile.businessName, domain: displayHost(profile.websiteUrl) || profile.domain }),
      },
      executor,
    );
    if (outcome.status === "sent") sent += 1;
    if (settled(outcome)) await executor.update(clubProfiles).set({ dofollowOfferSentAt: now }).where(eq(clubProfiles.id, profile.id));
  }
  return sent;
}
