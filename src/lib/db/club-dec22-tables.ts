/**
 * The Network tables of Daniel's 22 December 2026 ticket (docs/network.md, "Daniel's ticket of 22 Dec 2026"),
 * re-exported by ./schema at its end. Every table goes through ./table's pgTable, so RLS is on with no policy
 * (server-only access).
 *
 * - club_post_tags (0137): the businesses tagged on a post ("Image Studio & Dumitru Culiuc").
 */

import { index, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { pk } from "./columns";
// Lazy references only: a cycle with ./schema that never reads a value at load.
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
