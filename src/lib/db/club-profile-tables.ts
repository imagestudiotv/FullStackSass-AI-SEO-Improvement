/**
 * The Network profile's own tables (the design's profile feedback threads,
 * repget-network-rewards-edition.html feedbackBranch), re-exported by
 * ./schema at its end. Every table goes through ./table's pgTable, so RLS
 * is on with no policy (server-only access).
 *
 * Feedback is a thread under a profile, written as one of the member's
 * profiles (never on one's own, except a reply), upvoted once per member,
 * reported once per member (club_reports target "feedback") and removed by
 * an administrator; its author deletes their own (a deleted item with
 * replies stays as "Comment removed").
 */

import { sql } from "drizzle-orm";
import { type AnyPgColumn, check, index, integer, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { pk } from "./columns";
// Lazy references only: a cycle with ./schema that never reads a value at load.
import { clubProfiles } from "./schema";
import { pgTable } from "./table";

export const clubProfileFeedback = pgTable(
  "club_profile_feedback",
  {
    id: pk(),
    /** The profile the feedback is about. */
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** Who wrote it (one of the writer's profiles). */
    authorProfileId: uuid("author_profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    userId: text("user_id"),
    parentId: uuid("parent_id").references((): AnyPgColumn => clubProfileFeedback.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    reportCount: integer("report_count").default(0).notNull(),
    reportedAt: timestamp("reported_at"),
    removedAt: timestamp("removed_at"),
    removedBy: text("removed_by"),
    deletedAt: timestamp("deleted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("club_profile_feedback_profile_created_idx").on(table.profileId, table.createdAt),
    index("club_profile_feedback_author_idx").on(table.authorProfileId, table.createdAt),
    index("club_profile_feedback_reported_idx").on(table.reportedAt).where(sql`${table.reportedAt} is not null`),
    check("club_profile_feedback_body_length_check", sql`char_length(${table.body}) between 1 and 1200`),
  ],
);

/** One upvote per member and feedback item. */
export const clubProfileFeedbackVotes = pgTable(
  "club_profile_feedback_votes",
  {
    id: pk(),
    feedbackId: uuid("feedback_id")
      .notNull()
      .references(() => clubProfileFeedback.id, { onDelete: "cascade" }),
    userId: text("user_id").notNull(),
    /** The profile it was given as (0128); null: as the account. */
    voterProfileId: uuid("voter_profile_id").references(() => clubProfiles.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_profile_feedback_votes_feedback_user_uidx").on(table.feedbackId, table.userId).where(sql`${table.voterProfileId} is null`),
    uniqueIndex("club_profile_feedback_votes_feedback_profile_uidx").on(table.feedbackId, table.voterProfileId).where(sql`${table.voterProfileId} is not null`),
  ],
);
