/**
 * The feed's own tables (repget-network-rewards-edition.html hide-post and
 * the post footer's views), re-exported by ./schema at its end. Through
 * ./table's pgTable, so RLS is on with no policy (server-only access).
 */

import { date, index, integer, timestamp, uniqueIndex, uuid, text } from "drizzle-orm/pg-core";

import { user } from "./auth-tables";
import { pk } from "./columns";
import { clubPosts } from "./schema";
import { pgTable } from "./table";

/** "Hide from feed": a member's hidden posts, left out of their feed (lib/club/feed.ts listFeed). */
export const clubHiddenPosts = pgTable(
  "club_hidden_posts",
  {
    id: pk(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    postId: uuid("post_id")
      .notNull()
      .references(() => clubPosts.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("club_hidden_posts_user_post_uidx").on(table.userId, table.postId)],
);

/** A post's impressions per UTC day: shown in a feed or opened, bots and its own authors left out (lib/club/post-stats.ts). */
export const clubPostStats = pgTable(
  "club_post_stats",
  {
    id: pk(),
    postId: uuid("post_id")
      .notNull()
      .references(() => clubPosts.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    impressions: integer("impressions").default(0).notNull(),
  },
  (table) => [uniqueIndex("club_post_stats_post_day_uidx").on(table.postId, table.day), index("club_post_stats_day_idx").on(table.day)],
);
