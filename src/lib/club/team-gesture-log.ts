import "server-only";

import { and, eq, isNotNull } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles, clubTeamGestures } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * Remembers that a RepGet team profile has given its follow or its post
 * upvote (club_team_gestures), so the automatic rounds (team-gestures.ts)
 * never give it again. Called when a person takes one back, whoever gave it;
 * any other profile is ignored.
 */
export async function rememberTeamGesture(teamProfileId: string, target: { profileId: string } | { postId: string }, executor: Executor = db): Promise<void> {
  const [team] = await executor
    .select({ id: clubProfiles.id })
    .from(clubProfiles)
    .where(and(eq(clubProfiles.id, teamProfileId), isNotNull(clubProfiles.blogProfileId)))
    .limit(1);
  if (team) await executor.insert(clubTeamGestures).values({ teamProfileId, ...target }).onConflictDoNothing();
}
