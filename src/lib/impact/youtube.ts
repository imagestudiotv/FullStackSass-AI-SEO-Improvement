import "server-only";

import { and, asc, eq, inArray, isNotNull, isNull, lt, max, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { impactProjects, impactPublications } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { titleFromUrl, youtubeId } from "./links";

/**
 * YouTube's own numbers for the videos people link (docs/impact.md,
 * "YouTube"): the official Data API v3, videos.list, with the key in
 * YOUTUBE_API_KEY. One call asks for up to 50 videos and costs 1 of the
 * 10,000 units a key has per day.
 *
 * - Read: views, likes and comments. Shares and saves are not public, so
 *   those two stay what the owner entered.
 * - A number YouTube does not give (likes hidden, comments off, the video
 *   private or deleted) never replaces one that is there.
 * - Without a key, or when YouTube refuses, nothing changes and the owner
 *   enters numbers by hand.
 */

const ENDPOINT = "https://www.googleapis.com/youtube/v3/videos";
const VIDEOS_PER_CALL = 50;

/** "Refresh": the videos of one press, the ones asked longest ago first, and how long until the next press. */
export const REFRESH_VIDEOS = 200;
export const REFRESH_MINUTES = 15;

const key = () => process.env.YOUTUBE_API_KEY?.trim() || null;

export const youtubeConfigured = (): boolean => key() !== null;

export type VideoNumbers = { title: string | null; counts: [views: number | null, likes: number | null, comments: number | null] };
type Videos = { ok: true; videos: Map<string, VideoNumbers> } | { ok: false; why: "no_key" | "refused" };

const number = (value: unknown): number | null => {
  const count = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(count) ? count : null;
};

/** Asks YouTube about these videos. A video that is not in the answer is private or gone. */
export async function fetchVideos(ids: readonly string[], fetcher: typeof fetch = fetch): Promise<Videos> {
  const apiKey = key();
  if (!apiKey) return { ok: false, why: "no_key" };
  const videos = new Map<string, VideoNumbers>();
  const wanted = [...new Set(ids)];
  for (let at = 0; at < wanted.length; at += VIDEOS_PER_CALL) {
    const query = new URLSearchParams({ part: "snippet,statistics", id: wanted.slice(at, at + VIDEOS_PER_CALL).join(","), maxResults: String(VIDEOS_PER_CALL), fields: "items(id,snippet(title),statistics(viewCount,likeCount,commentCount))" });
    try {
      // The key goes in a header, so it is in no log of addresses.
      const response = await fetcher(`${ENDPOINT}?${query}`, { headers: { "X-goog-api-key": apiKey }, cache: "no-store", signal: AbortSignal.timeout(15_000) });
      if (!response.ok) {
        console.warn("[impact] YouTube refused", response.status);
        return { ok: false, why: "refused" };
      }
      const body = (await response.json()) as { items?: { id?: string; snippet?: { title?: string }; statistics?: { viewCount?: string; likeCount?: string; commentCount?: string } }[] };
      for (const item of body.items ?? []) {
        if (!item.id) continue;
        videos.set(item.id, { title: item.snippet?.title?.trim().slice(0, 220) || null, counts: [number(item.statistics?.viewCount), number(item.statistics?.likeCount), number(item.statistics?.commentCount)] });
      }
    } catch (error) {
      console.warn("[impact] YouTube did not answer", error instanceof Error ? error.name : "error");
      return { ok: false, why: "refused" };
    }
  }
  return { ok: true, videos };
}

type Due = { id: string; url: string | null; title: string };
export type VideoRefresh = { state: "done" | "no_key" | "refused" | "wait" | "none"; checked: number; updated: number; missing: number };

const none = (state: VideoRefresh["state"]): VideoRefresh => ({ state, checked: 0, updated: 0, missing: 0 });

const isVideo = and(eq(impactPublications.channel, "youtube"), isNotNull(impactPublications.url), isNull(impactPublications.networkPostId));

/** Asks about the given rows and writes what YouTube knows, in one statement per row. The rows are marked as asked already. */
async function refreshRows(rows: readonly Due[], executor: Executor, now: Date, fetcher: typeof fetch): Promise<VideoRefresh> {
  const videos = rows.flatMap((row) => {
    const id = youtubeId(row.url);
    return id ? [{ ...row, video: id }] : [];
  });
  if (videos.length === 0) return none("none");
  const answer = await fetchVideos(videos.map((row) => row.video), fetcher);
  if (!answer.ok) return none(answer.why);
  let updated = 0;
  let missing = 0;
  for (const row of videos) {
    const found = answer.videos.get(row.video);
    if (!found) missing += 1;
    if (!found || found.counts.every((value) => value === null)) continue;
    const [views, likes, comments] = found.counts;
    const written = await executor
      .update(impactPublications)
      .set({
        ...(views === null ? {} : { views }),
        ...(likes === null ? {} : { likes }),
        ...(comments === null ? {} : { comments }),
        // A title nobody wrote yet becomes the video's own.
        ...(found.title && row.url && row.title === titleFromUrl(row.url) ? { title: found.title } : {}),
        source: "youtube",
        recordedOn: now.toISOString().slice(0, 10),
      })
      // Not when its owner changed the link meanwhile.
      .where(and(eq(impactPublications.id, row.id), eq(impactPublications.url, row.url ?? "")))
      .returning({ id: impactPublications.id });
    updated += written.length;
  }
  return { state: "done", checked: videos.length, updated, missing };
}

/**
 * One project's videos. "new": the ones never asked about, after links were
 * added. "all": the Refresh button, at most once in REFRESH_MINUTES. The
 * rows are marked as asked first, under the project's lock, so two presses
 * at once ask once.
 */
export async function refreshProjectVideos(input: { projectId: string; which: "new" | "all" }, executor: Executor = db, now: Date = new Date(), fetcher: typeof fetch = fetch): Promise<VideoRefresh> {
  if (!youtubeConfigured()) return none("no_key");
  const due = await executor.transaction(async (tx) => {
    const [project] = await tx.select({ sample: impactProjects.isSample }).from(impactProjects).where(eq(impactProjects.id, input.projectId)).for("update");
    if (!project || project.sample) return [];
    const mine = and(isVideo, eq(impactPublications.projectId, input.projectId));
    if (input.which === "all") {
      const [last] = await tx.select({ at: max(impactPublications.checkedAt) }).from(impactPublications).where(mine);
      if (last?.at && now.getTime() - last.at.getTime() < REFRESH_MINUTES * 60_000) return "wait" as const;
    }
    const rows = await tx
      .select({ id: impactPublications.id, url: impactPublications.url, title: impactPublications.title })
      .from(impactPublications)
      .where(and(mine, input.which === "new" ? isNull(impactPublications.checkedAt) : undefined))
      .orderBy(sql`${impactPublications.checkedAt} asc nulls first`, asc(impactPublications.id))
      .limit(REFRESH_VIDEOS);
    if (rows.length) {
      await tx
        .update(impactPublications)
        .set({ checkedAt: now })
        .where(
          inArray(
            impactPublications.id,
            rows.map((row) => row.id),
          ),
        );
    }
    return rows;
  });
  return due === "wait" ? none("wait") : refreshRows(due, executor, now, fetcher);
}

/** One step of the daily job: videos of every project, the ones asked longest ago first. `more`: another step is worth it. */
export async function refreshVideoBatch(limit = 500, executor: Executor = db, now: Date = new Date(), fetcher: typeof fetch = fetch): Promise<VideoRefresh & { more: boolean }> {
  if (!youtubeConfigured()) return { ...none("no_key"), more: false };
  const rows = await executor
    .select({ id: impactPublications.id, url: impactPublications.url, title: impactPublications.title })
    .from(impactPublications)
    .innerJoin(impactProjects, eq(impactProjects.id, impactPublications.projectId))
    .where(and(isVideo, eq(impactProjects.isSample, false), or(isNull(impactPublications.checkedAt), lt(impactPublications.checkedAt, new Date(now.getTime() - 12 * 3_600_000)))))
    .orderBy(sql`${impactPublications.checkedAt} asc nulls first`, asc(impactPublications.id))
    .limit(limit);
  if (rows.length === 0) return { ...none("none"), more: false };
  const result = await refreshRows(rows, executor, now, fetcher);
  if (result.state === "no_key" || result.state === "refused") return { ...result, more: false };
  await executor
    .update(impactPublications)
    .set({ checkedAt: now })
    .where(
      inArray(
        impactPublications.id,
        rows.map((row) => row.id),
      ),
    );
  return { ...result, more: rows.length === limit };
}
