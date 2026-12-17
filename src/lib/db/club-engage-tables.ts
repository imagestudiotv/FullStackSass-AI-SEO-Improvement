/**
 * The Network's engagement tables (docs/network.md, "Wave 2: engagement"),
 * re-exported by ./schema at its end. Every table goes through ./table's
 * pgTable, so RLS is on with no policy (server-only access).
 *
 * Reputation is a ledger (club_rp_events): one row per earned event, keyed
 * so the same event can never be counted twice; the total is the sum. The
 * streak is a ledger of qualifying activities per UTC day
 * (club_activity_days). Milestone claims are once per profile
 * (club_reward_claims), and what they grant is recorded in
 * club_reward_grants (the promo-credit wallet and Network Pro belong to the
 * monetisation wave, which applies the grants).
 */

import { sql } from "drizzle-orm";
import { type AnyPgColumn, boolean, check, date, index, integer, jsonb, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { user } from "./auth-tables";
import { pk } from "./columns";
import { clubPosts, clubProfiles } from "./schema";
import { pgTable } from "./table";

/** One earned reputation event. `event_key` is unique per profile: the same vote, referral or milestone counts once. */
export const clubRpEvents = pgTable(
  "club_rp_events",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** e.g. "first_post", "vote:<post id>:<voter user id>", "referral:<user id>". */
    eventKey: text("event_key").notNull(),
    /** "milestone" | "vote" | "helpful" | "referral" | "collaboration" | "weekly" - what the daily caps and achievements count. */
    kind: text("kind").notNull(),
    /** lib/club/engage-config.ts RP_AWARDS key ("post_upvote", "helpful", ...), worded by the page. */
    reason: text("reason").notNull(),
    amount: integer("amount").notNull(),
    /** Who caused it (the voting/endorsing member's profile), when known. */
    sourceProfileId: uuid("source_profile_id").references(() => clubProfiles.id, { onDelete: "set null" }),
    sourceUserId: text("source_user_id"),
    /** The UTC day it was earned (the daily caps). */
    day: date("day").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_rp_events_profile_key_uidx").on(table.profileId, table.eventKey),
    index("club_rp_events_profile_created_idx").on(table.profileId, table.createdAt),
    index("club_rp_events_profile_kind_day_idx").on(table.profileId, table.kind, table.day),
    index("club_rp_events_day_idx").on(table.day, table.profileId),
    // 'collaboration' and 'weekly': the growth gap build (drizzle/0111_network_gaps.sql).
    check("club_rp_events_kind_check", sql`${table.kind} in ('milestone', 'vote', 'helpful', 'referral', 'collaboration', 'weekly')`),
    check("club_rp_events_amount_check", sql`${table.amount} > 0`),
  ],
);

/** A qualifying activity on a UTC day (the streak): one row per task and source. */
export const clubActivityDays = pgTable(
  "club_activity_days",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    /** "contribution" | "upvote" | "helpful" (REWARD_TASKS). */
    task: text("task").notNull(),
    sourceKey: text("source_key").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_activity_days_source_uidx").on(table.profileId, table.task, table.sourceKey),
    index("club_activity_days_profile_day_idx").on(table.profileId, table.day),
    check("club_activity_days_task_check", sql`${table.task} in ('contribution', 'upvote', 'helpful')`),
  ],
);

/** A claimed milestone reward: once per profile and milestone. */
export const clubRewardClaims = pgTable(
  "club_reward_claims",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** REWARD_MILESTONES id ("streak-7", "streak-14", "streak-30", "referral-5"). */
    milestone: text("milestone").notNull(),
    claimedByUserId: text("claimed_by_user_id"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("club_reward_claims_profile_milestone_uidx").on(table.profileId, table.milestone)],
);

/**
 * What a reward grants (promo credits, Network Pro days, a profile boost),
 * keyed by an idempotency key. Written by lib/club/promo-credits.ts and
 * lib/club/pro-grants.ts; `applied_at` is set by whatever applies it to the
 * wallet / membership (the monetisation wave).
 */
export const clubRewardGrants = pgTable(
  "club_reward_grants",
  {
    id: pk(),
    profileId: uuid("profile_id").references(() => clubProfiles.id, { onDelete: "set null" }),
    organizationId: text("organization_id"),
    /** "promo_credits" | "pro_trial_days" | "profile_boost_hours". */
    kind: text("kind").notNull(),
    amount: integer("amount").notNull(),
    reason: text("reason").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    appliedAt: timestamp("applied_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_reward_grants_key_uidx").on(table.idempotencyKey),
    index("club_reward_grants_profile_idx").on(table.profileId),
    check("club_reward_grants_kind_check", sql`${table.kind} in ('promo_credits', 'pro_trial_days', 'profile_boost_hours')`),
  ],
);

/** A sign-up that came through a profile's invitation link (/network/join/<handle>); one per referred account. */
export const clubReferrals = pgTable(
  "club_referrals",
  {
    id: pk(),
    referrerProfileId: uuid("referrer_profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    referredUserId: text("referred_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Verified email AND a website added (lib/club/engage-rules.ts referralOutcome). */
    validatedAt: timestamp("validated_at"),
    /** "self" when the account belongs to the referrer's own workspace. */
    rejectedReason: text("rejected_reason"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_referrals_referred_uidx").on(table.referredUserId),
    index("club_referrals_referrer_idx").on(table.referrerProfileId, table.validatedAt),
  ],
);

/** A comment on a post (one level of replies: parent_id is a top-level comment). */
export const clubComments = pgTable(
  "club_comments",
  {
    id: pk(),
    postId: uuid("post_id")
      .notNull()
      .references(() => clubPosts.id, { onDelete: "cascade" }),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    userId: text("user_id"),
    parentId: uuid("parent_id").references((): AnyPgColumn => clubComments.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    reportCount: integer("report_count").default(0).notNull(),
    reportedAt: timestamp("reported_at"),
    removedAt: timestamp("removed_at"),
    removedBy: text("removed_by"),
    deletedAt: timestamp("deleted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("club_comments_post_created_idx").on(table.postId, table.createdAt),
    index("club_comments_profile_created_idx").on(table.profileId, table.createdAt),
    index("club_comments_reported_idx").on(table.reportedAt).where(sql`${table.reportedAt} is not null`),
    check("club_comments_body_length_check", sql`char_length(${table.body}) between 1 and 1200`),
  ],
);

/** A helpful endorsement: one per voting profile and comment, or one per account that has none. */
export const clubCommentUpvotes = pgTable(
  "club_comment_upvotes",
  {
    id: pk(),
    commentId: uuid("comment_id")
      .notNull()
      .references(() => clubComments.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    /** The profile it was given as (0128); null: as the account. */
    voterProfileId: uuid("voter_profile_id").references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** Between profiles of one account (0128): shown and counted, worth nothing else. */
    sameAccount: boolean("same_account").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_comment_upvotes_comment_user_uidx").on(table.commentId, table.userId).where(sql`${table.voterProfileId} is null`),
    uniqueIndex("club_comment_upvotes_comment_profile_uidx").on(table.commentId, table.voterProfileId).where(sql`${table.voterProfileId} is not null`),
  ],
);

/** A member's saved post or profile (/network/saved). */
export const clubSaves = pgTable(
  "club_saves",
  {
    id: pk(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** "post" | "profile" | "collection" (club-redesign-tables.ts). */
    targetType: text("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_saves_user_target_uidx").on(table.userId, table.targetType, table.targetId),
    index("club_saves_user_created_idx").on(table.userId, table.createdAt),
    check("club_saves_target_type_check", sql`${table.targetType} in ('post', 'profile', 'collection')`),
  ],
);

/** A notification for a profile's owners (/network/notifications). */
export const clubNotifications = pgTable(
  "club_notifications",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** "post_upvote" | "comment" | "reply" | "message" | "level_up" | "reward" | "referral" | "verified". */
    kind: text("kind").notNull(),
    actorProfileId: uuid("actor_profile_id").references(() => clubProfiles.id, { onDelete: "set null" }),
    postId: uuid("post_id").references(() => clubPosts.id, { onDelete: "cascade" }),
    /** Small facts for the wording: { level, milestone, amount }. */
    data: jsonb("data").$type<Record<string, string | number>>(),
    /** One notification per key and profile (an upvote toggled twice notifies once). */
    dedupeKey: text("dedupe_key"),
    readAt: timestamp("read_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("club_notifications_profile_created_idx").on(table.profileId, table.createdAt),
    uniqueIndex("club_notifications_dedupe_uidx").on(table.profileId, table.dedupeKey),
  ],
);

/** A poll attached to a post: its options (the post's text is the question). Not editable (posts are not). */
export const clubPolls = pgTable("club_polls", {
  postId: uuid("post_id")
    .primaryKey()
    .references(() => clubPosts.id, { onDelete: "cascade" }),
  options: jsonb("options").$type<string[]>().notNull(),
  /** When voting closes (0125); null: a poll from before, which stays open. */
  endsAt: timestamp("ends_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/** One vote per profile and poll. */
export const clubPollVotes = pgTable(
  "club_poll_votes",
  {
    id: pk(),
    postId: uuid("post_id")
      .notNull()
      .references(() => clubPolls.postId, { onDelete: "cascade" }),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    userId: text("user_id"),
    optionIndex: integer("option_index").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_poll_votes_post_profile_uidx").on(table.postId, table.profileId),
    check("club_poll_votes_option_check", sql`${table.optionIndex} between 0 and 5`),
  ],
);

/** A profile's progress in a challenge (/network/challenges). */
export const clubChallengeProgress = pgTable(
  "club_challenge_progress",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    challengeId: text("challenge_id").notNull(),
    /** "joined" | "complete". */
    status: text("status").default("joined").notNull(),
    joinedAt: timestamp("joined_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
  },
  (table) => [
    uniqueIndex("club_challenge_progress_profile_challenge_uidx").on(table.profileId, table.challengeId),
    check("club_challenge_progress_status_check", sql`${table.status} in ('joined', 'complete')`),
  ],
);

/**
 * Domain ownership (/network/verify): the token to publish (DNS TXT, meta
 * tag or file) and the last check. Verified = `verified_at` set and
 * `domain` still the profile's website domain. Proof of ownership, never a
 * followed backlink.
 */
export const clubVerifications = pgTable(
  "club_verifications",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    domain: text("domain").notNull(),
    token: text("token").notNull(),
    /** "dns" | "meta" | "file" - how it was proven. */
    method: text("method"),
    verifiedAt: timestamp("verified_at"),
    lastCheckedAt: timestamp("last_checked_at"),
    /** Why the last check failed ("dns" | "meta" | "file" | "fetch"). */
    lastError: text("last_error"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [uniqueIndex("club_verifications_profile_uidx").on(table.profileId)],
);
