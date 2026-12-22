/**
 * The Network tables of Daniel's 22 December 2026 ticket (docs/network.md, "Daniel's ticket of 22 Dec 2026"),
 * re-exported by ./schema at its end. Every table goes through ./table's pgTable, so RLS is on with no policy
 * (server-only access).
 *
 * - club_post_tags (0137): the businesses tagged on a post ("Image Studio & Dumitru Culiuc").
 * - club_team_comments (0139): the automatic comments of RepGet's team profiles on a new post, planned and posted.
 */

import { sql } from "drizzle-orm";
import { check, index, integer, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { pk } from "./columns";
// Lazy references only: a cycle with ./schema that never reads a value at load.
import { clubComments } from "./club-engage-tables";
import { clubPosts, clubProfiles } from "./schema";
import { pgTable } from "./table";

/**
 * A business tagged on a post by its author (lib/club/post-tags.ts). `removed_at`: the tagged business took its
 * tag off; the row stays so an edit of the post does not put it back.
 */
export const clubPostTags = pgTable(
  "club_post_tags",
  {
    id: pk(),
    postId: uuid("post_id")
      .notNull()
      .references(() => clubPosts.id, { onDelete: "cascade" }),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    taggedByProfileId: uuid("tagged_by_profile_id").references(() => clubProfiles.id, { onDelete: "set null" }),
    removedAt: timestamp("removed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("club_post_tags_post_profile_uidx").on(table.postId, table.profileId), index("club_post_tags_profile_idx").on(table.profileId)],
);

/**
 * The automatic comments of RepGet's team profiles on a new post (Daniel, 22 Dec 2026; lib/club/team-comments.ts):
 * one row per comment, slot 1-3, each from a different team profile, planned with its time when the job starts.
 * `body` is written once (one AI call for the three); `comment_id` is set when it is posted, `skipped` says
 * why it was not (the post gone, the switch off, the profile hidden). The unique keys make the job idempotent:
 * a retried or replayed step finds the row and posts nothing twice.
 */
export const clubTeamComments = pgTable(
  "club_team_comments",
  {
    id: pk(),
    postId: uuid("post_id")
      .notNull()
      .references(() => clubPosts.id, { onDelete: "cascade" }),
    slot: integer("slot").notNull(),
    teamProfileId: uuid("team_profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    dueAt: timestamp("due_at").notNull(),
    body: text("body"),
    commentId: uuid("comment_id").references(() => clubComments.id, { onDelete: "set null" }),
    skipped: text("skipped"),
    doneAt: timestamp("done_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_team_comments_post_slot_uidx").on(table.postId, table.slot),
    uniqueIndex("club_team_comments_post_profile_uidx").on(table.postId, table.teamProfileId),
    check("club_team_comments_slot_check", sql`${table.slot} between 1 and 3`),
  ],
);
