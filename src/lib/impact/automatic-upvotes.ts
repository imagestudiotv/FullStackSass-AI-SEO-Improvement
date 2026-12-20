import { sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";

/**
 * Whether an upvote on a Network post is one of RepGet's automatic ones
 * (Daniel, 19 Dec 2026: three on every post, from RepGet's own three
 * profiles). A report must not count them: nobody liked anything.
 *
 * THE ONE PLACE that decides it for RepGet Impact: the mark the daily round
 * sets (club_post_upvotes.automatic, migration 0131, lib/club/team-gestures.ts).
 * An upvote a team member gives by hand has no mark and counts like anybody's.
 */
export function isAutomaticUpvote(vote: { automatic: AnyPgColumn }): SQL<boolean> {
  return sql<boolean>`${vote.automatic}`;
}
