/**
 * A Network post's photos (12 Dec 2026, migration 0117): up to
 * NETWORK_POST_MAX_IMAGES per post (lib/club/post-rules.ts), in `position`
 * order, each the stored 1600 px WebP, its 640 px thumbnail, its size (so the
 * feed reserves the space) and optional alt text. club_posts.image_url keeps
 * the first photo. Re-exported by ./schema at its end; through ./table's
 * pgTable, so RLS is on with no policy (server-only access).
 */

import { sql } from "drizzle-orm";
import { check, integer, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { pk } from "./columns";
import { clubPosts } from "./schema";
import { pgTable } from "./table";

export const clubPostImages = pgTable(
  "club_post_images",
  {
    id: pk(),
    postId: uuid("post_id")
      .notNull()
      .references(() => clubPosts.id, { onDelete: "cascade" }),
    /** 0 is the first photo (the one in club_posts.image_url). */
    position: integer("position").notNull(),
    url: text("url").notNull(),
    thumbUrl: text("thumb_url"),
    width: integer("width"),
    height: integer("height"),
    alt: text("alt"),
    /** "photo", or "video" (22 Dec 2026, migration 0138: photos and videos in the same post; the still and size are the video's own, lib/club/post-video.ts). */
    kind: text("kind").default("photo").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_post_images_post_position_uidx").on(table.postId, table.position),
    check("club_post_images_position_check", sql`${table.position} between 0 and 9`),
    check("club_post_images_kind_check", sql`${table.kind} in ('photo', 'video')`),
  ],
);
