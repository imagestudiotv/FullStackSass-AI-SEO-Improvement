import { sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import { clubProfiles } from "@/lib/db/schema";

/**
 * Whether an upvote on a Network post is one of RepGet's automatic ones
 * (Daniel, 19 Dec 2026: three on every post, from RepGet's own three
 * profiles). A report must not count them: nobody liked anything.
 *
 * THE ONE PLACE that decides it for RepGet Impact. Here every upvote given AS
 * one of RepGet's own (team) profiles counts as automatic - also the few a
 * team member gives by hand. That can make a report's likes slightly too low,
 * never too high. Migration 0131 (the Network part of the same ticket) marks
 * the automatic ones in club_post_upvotes.automatic; once both are merged
 * this can become that column, and nothing else changes.
 */
export function isAutomaticUpvote(vote: { voterProfileId: AnyPgColumn }): SQL<boolean> {
  return sql<boolean>`exists (select 1 from ${clubProfiles} team where team.id = ${vote.voterProfileId} and team.blog_profile_id is not null)`;
}
