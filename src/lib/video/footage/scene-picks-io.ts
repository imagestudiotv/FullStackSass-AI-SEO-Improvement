import "server-only";

import { createHash } from "node:crypto";

import { and, eq, gte, ne, sql } from "drizzle-orm";
import sharp from "sharp";

import { db } from "@/lib/db";
import { providerCache, videoIdeas } from "@/lib/db/schema";
import { safeFetch } from "@/lib/net/safe-fetch";

import { isVideoStorageConfigured, storeSharedFile } from "../storage";
import { configuredProviders, searchProvider, STOCK_PROVIDERS } from "./index";
import { pickKey, pickRequests, pickSceneFootage, PICK_BUDGET_MS, withPicks, type PickDeps } from "./scene-picks";
import type { StockCandidate } from "./types";
import type { ShotPlan } from "../formats";

/**
 * The real network and storage for the scene picks (footage/scene-picks.ts):
 * the free stock providers' searches (cached a day, footage/index.ts), each
 * pick's still downloaded once, made a small JPEG and stored under
 * shared/footage-stills/ (shared by every website, like the stock files) -
 * remembered in provider_cache, so a clip another idea picked before is not
 * copied again. Nothing at all without a configured free provider or video
 * storage (tests, a production without storage).
 */

const STILL_CACHE = "video-footage-still";
const STILL_DAYS = 180;
const STILL_BYTES = 4 * 1024 * 1024;
const STILL_TIMEOUT_MS = 8_000;
/** The still's long side: a phone preview is about 300 px wide, sharp up to 2x. */
const STILL_LONG_SIDE = 960;
/** Ideas whose picks count as the website's (older ones are free again). */
const SITE_PICKS_DAYS = 120;

const freeProviders = () => configuredProviders(STOCK_PROVIDERS).filter((provider) => provider.free);

/** Whether picks can be made here: a free stock provider and somewhere to keep the stills. */
export function canPickFootage(): boolean {
  return freeProviders().length > 0 && (isVideoStorageConfigured() || process.env.NODE_ENV === "development");
}

const stillHash = (key: string) => createHash("sha256").update(`${STILL_CACHE}|${key}`).digest("hex");

async function cachedStill(key: string): Promise<string | null> {
  const [row] = await db.select({ response: providerCache.response }).from(providerCache).where(and(eq(providerCache.provider, STILL_CACHE), eq(providerCache.paramsHash, stillHash(key))));
  const url = (row?.response as { url?: unknown } | null | undefined)?.url;
  return typeof url === "string" ? url : null;
}

async function rememberStill(key: string, url: string): Promise<void> {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + STILL_DAYS * 86_400_000);
  await db
    .insert(providerCache)
    .values({ provider: STILL_CACHE, endpoint: key, paramsHash: stillHash(key), response: { url }, expiresAt })
    .onConflictDoUpdate({ target: providerCache.paramsHash, set: { response: { url }, expiresAt, createdAt: now } });
}

/** Our copy of a search result's still: its poster frame (a photo: its smaller size), a JPEG of at most STILL_LONG_SIDE. */
export async function copyStill(candidate: StockCandidate): Promise<string | null> {
  const source = candidate.thumbnailUrl || (candidate.kind === "image" ? candidate.downloadUrl : null);
  if (!source) return null;
  const key = `${candidate.provider}:${candidate.kind}:${candidate.providerId}`;
  const known = await cachedStill(key).catch(() => null);
  if (known) return known;
  const response = await safeFetch(source, { headers: { accept: "image/jpeg,image/webp,image/png;q=0.9,*/*;q=0.1" }, timeoutMs: STILL_TIMEOUT_MS, maxBytes: STILL_BYTES });
  const type = response.headers.get("content-type") ?? "";
  if (response.status !== 200 || !/^image\//i.test(type) || /svg/i.test(type)) {
    await response.arrayBuffer().catch(() => null);
    return null;
  }
  const data = await sharp(Buffer.from(await response.arrayBuffer()), { limitInputPixels: 40_000_000 })
    .rotate()
    .resize({ width: STILL_LONG_SIDE, height: STILL_LONG_SIDE, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();
  const url = await storeSharedFile("footage-stills", data, "image/jpeg");
  await rememberStill(key, url).catch(() => undefined);
  return url;
}

/** The free providers in turn (Pixabay, then Pexels): the first with results. */
async function searchFree(query: string, kind: "video" | "image"): Promise<StockCandidate[]> {
  for (const provider of freeProviders()) {
    const found = await searchProvider(provider, { query, kind }).catch(() => [] as StockCandidate[]);
    if (found.length > 0) return found;
  }
  return [];
}

/**
 * The stock files the website's ideas picked for their scenes lately (any
 * idea not skipped or deleted), one idea left out (the one being rewritten).
 */
export async function readSitePicks(websiteId: string, exceptIdeaId?: string): Promise<Set<string>> {
  const since = new Date(Date.now() - SITE_PICKS_DAYS * 86_400_000);
  const rows = await db
    .select({ provider: sql<string>`s.value->'pick'->>'provider'`, providerId: sql<string>`s.value->'pick'->>'providerId'` })
    .from(sql`${videoIdeas}, jsonb_array_elements(case when jsonb_typeof(${videoIdeas.plan}->'scenes') = 'array' then ${videoIdeas.plan}->'scenes' else '[]'::jsonb end) as s(value)`)
    .where(
      and(
        eq(videoIdeas.websiteId, websiteId),
        exceptIdeaId ? ne(videoIdeas.id, exceptIdeaId) : undefined,
        gte(videoIdeas.createdAt, since),
        sql`${videoIdeas.status} not in ('skipped', 'deleted')`,
        sql`s.value->'pick'->>'providerId' is not null`,
      ),
    );
  return new Set(rows.map((row) => pickKey(row)));
}

/**
 * A batch's rows with their scenes' picks (footage/scene-picks.ts), or the
 * rows as they were when picks cannot be made here or anything fails.
 */
export async function withScenePicks<T extends { plan?: unknown }>(rows: T[], websiteId: string, exceptIdeaId?: string): Promise<T[]> {
  if (!canPickFootage()) return rows;
  const requests = pickRequests(rows.map((row) => row.plan as ShotPlan | null | undefined));
  if (requests.length === 0) return rows;
  try {
    const started = Date.now();
    const deps: PickDeps = { search: searchFree, still: copyStill, expired: () => Date.now() - started > PICK_BUDGET_MS };
    const siteUsed = await readSitePicks(websiteId, exceptIdeaId).catch(() => new Set<string>());
    const picks = await pickSceneFootage(requests, siteUsed, deps);
    return withPicks(rows, picks);
  } catch (error) {
    console.error("[video] the scenes' footage was not picked", { websiteId, error: error instanceof Error ? error.message : error });
    return rows;
  }
}

/** For the ideas: picks made by footage/scene-picks-io.ts, or a test's own. */
export type FootagePicker = <T extends { plan?: unknown }>(rows: T[], websiteId: string, exceptIdeaId?: string) => Promise<T[]>;
