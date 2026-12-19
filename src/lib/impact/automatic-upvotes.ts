import { sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

import { clubProfiles } from "@/lib/db/schema";

/**
 * Whether an upvote on a Network post is one of RepGet's automatic ones
 * (Daniel, 19 Dec 2026: three on every post, from RepGet's own three
 * profiles). A report must not count them: nobody liked anything.
 *
 * THE ONE PLACE that decides it for RepGet Impact. Today a post's upvote
 * carries no mark, so every upvote given AS one of RepGet's own (team)
 * profiles counts as automatic - also the few a team member gives by hand.
 * That can make a report's likes slightly too low, never too high. Once the
 * automatic upvotes carry a mark of their own, this condition becomes that
 * mark, and nothing else changes.
 */
export function isAutomaticUpvote(vote: { voterProfileId: AnyPgColumn }): SQL<boolean> {
  return sql<boolean>`exists (select 1 from ${clubProfiles} team where team.id = ${vote.voterProfileId} and team.blog_profile_id is not null)`;
}
