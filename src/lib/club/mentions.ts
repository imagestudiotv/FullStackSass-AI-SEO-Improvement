import "server-only";

import { and, asc, eq, ilike, inArray, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { listedProfileSql } from "./listing";
import { mentionIds, MENTIONS_MAX, rewriteMentions } from "./mention-rules";
import { notify } from "./notifications";
import { sameAccount } from "./ownership";

/**
 * @mentions on the server (mention-rules.ts has the token and the pure rules; docs/network.md, "@mentions").
 * cleanMentions runs before a post or comment is saved; notifyMentions after, once per post or comment and
 * profile (club_notifications dedupe key), never to the writer's own profiles. Only visible, listed profiles
 * can be mentioned (not hidden, not removed by an administrator, no empty workspace). The Network has no
 * blocking between businesses; if it gets one, leave the blocked profiles out in `mentionable`.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const visibleListed = and(eq(clubProfiles.visibility, "visible"), listedProfileSql);

/** The mentionable profiles among these ids: id -> current name. */
export async function mentionable(ids: string[], executor: Executor = db): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.map((id) => id.toLowerCase()))].filter((id) => UUID.test(id));
  if (wanted.length === 0) return new Map();
  const rows = await executor.select({ id: clubProfiles.id, name: clubProfiles.businessName }).from(clubProfiles).where(and(inArray(clubProfiles.id, wanted), visibleListed));
  return new Map(rows.map((row) => [row.id.toLowerCase(), row.name]));
}

/** The text as it may be saved: each token names its profile's real name; one for a profile that cannot be mentioned, or past MENTIONS_MAX, becomes plain "@name". */
export async function cleanMentions(text: string, executor: Executor = db): Promise<string> {
  const source = String(text ?? "");
  const ids = mentionIds(source);
  if (ids.length === 0) return source;
  const names = await mentionable(ids, executor);
  return rewriteMentions(source, (id) => names.get(id) ?? null, MENTIONS_MAX);
}

/**
 * Tells each business mentioned in a saved post or comment, once: an edit that keeps a mention does not tell it
 * again (dedupe key per post or comment and profile). Not the writer's own profiles (same account). Returns how
 * many were told. Never fails the save.
 */
export async function notifyMentions(
  input: { text: string; userId: string; authorProfileId: string; postId: string; commentId?: string | null; now?: Date },
  executor: Executor = db,
): Promise<number> {
  try {
    const ids = mentionIds(input.text).slice(0, MENTIONS_MAX);
    if (ids.length === 0) return 0;
    const names = await mentionable(ids, executor);
    let told = 0;
    for (const id of ids) {
      if (!names.has(id)) continue;
      if (await sameAccount({ userId: input.userId, profileId: input.authorProfileId }, id, executor)) continue;
      const where = input.commentId ? `comment:${input.commentId}` : `post:${input.postId}`;
      const sent = await notify(
        { profileId: id, kind: "mention", actorProfileId: input.authorProfileId, postId: input.postId, data: { on: input.commentId ? "comment" : "post" }, dedupeKey: `mention:${where}`, now: input.now },
        executor,
      );
      if (sent) told += 1;
    }
    return told;
  } catch (error) {
    console.error("[club] mention notifications not recorded", error);
    return 0;
  }
}

export type MentionSuggestion = { id: string; handle: string; businessName: string; logoUrl: string | null; category: string | null };

function escapeLike(word: string): string {
  return word.replace(/[\\%_]/g, (c) => `\\${c}`);
}

/**
 * The suggestions while "@name" is typed: visible, listed businesses whose name starts with what was typed
 * (or has a word starting with it), or whose handle does; names that start with it first, then by name.
 */
export async function suggestMentions(query: string, limit = 8, executor: Executor = db): Promise<MentionSuggestion[]> {
  const q = String(query ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
  if (!q) return [];
  const like = escapeLike(q);
  const rows = await executor
    .select({ id: clubProfiles.id, handle: clubProfiles.handle, businessName: clubProfiles.businessName, logoUrl: clubProfiles.logoUrl, category: clubProfiles.category })
    .from(clubProfiles)
    .where(and(visibleListed, or(ilike(clubProfiles.businessName, `${like}%`), ilike(clubProfiles.businessName, `% ${like}%`), ilike(clubProfiles.handle, `${escapeLike(q.replace(/\s+/g, "-").toLowerCase())}%`))))
    .orderBy(sql`case when ${clubProfiles.businessName} ilike ${`${like}%`} then 0 else 1 end`, asc(clubProfiles.businessName))
    .limit(Math.max(1, Math.min(10, limit)));
  return rows;
}

/** The current handle of a mentioned profile, for /network/m/<id>; null when it cannot be shown. */
export async function mentionedProfileHandle(id: string, executor: Executor = db): Promise<string | null> {
  if (!UUID.test(id)) return null;
  const [row] = await executor.select({ handle: clubProfiles.handle }).from(clubProfiles).where(and(eq(clubProfiles.id, id.toLowerCase()), visibleListed)).limit(1);
  return row?.handle ?? null;
}
