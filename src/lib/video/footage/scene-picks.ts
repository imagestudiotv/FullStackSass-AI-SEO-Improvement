import type { CreativeDirection, ScenePick, ShotPlan } from "../formats";
import { candidateScore, FOOTAGE_LIMITS, type StockCandidate } from "./types";

/**
 * The stock footage of an idea's scenes, chosen when the idea is written
 * (client, 2026-12-03: "On this kind of videos there is anything here in the
 * middle, only writing footage, but which footage no one knows"): each scene
 * of a footage-led idea (meme, footage, storytelling, voiceover) that asks for
 * stock gets one clip - or a photo when no clip fits - from a free provider
 * (Pixabay, Pexels), stored in the plan (ShotScene.pick) with a still of it
 * copied into RepGet's storage. The idea's preview shows the stills; the make
 * downloads the same files (assets.ts), so the preview is the video.
 *
 * Never the same clip twice in a batch; clips the website's other ideas hold
 * come last (client, 2026-11-26: "We don't want same client to having same
 * clips"). Bounded: at most MAX_PICKS_PER_IDEA scenes an idea, a few searches
 * at a time, one time budget for the batch. A search or still that fails
 * means no pick for that scene - chosen at make time as before - never a
 * failed batch. The logic here takes its network as arguments (tests); the
 * real IO is in footage/scene-picks-io.ts.
 */

/** Directions whose look is the footage (assets.ts FOOTAGE_LED). */
const PICKED: readonly CreativeDirection[] = ["meme", "footage", "storytelling", "voiceover"];

/** Scenes an idea gets picks for: a video downloads at most this many stock files (FOOTAGE_LIMITS.maxAssetsPerVideo). */
export const MAX_PICKS_PER_IDEA = FOOTAGE_LIMITS.maxAssetsPerVideo;
/** Searches or stills at a time (Pixabay allows 100 requests a minute; searches are cached a day). */
export const PICK_CONCURRENCY = 6;
/** The whole batch's time for picks; what does not fit is chosen at make time. 45 s left a real batch of 24 scenes without 8 of its stills (2026-12-03). */
export const PICK_BUDGET_MS = 90_000;

/* ------------------------------------------------------------- relevance */

/**
 * A clip must show what its scene is about (2026-12-03, a real batch: the
 * writer's whole sentence as the search found a castle for "blog post
 * published no views", a lipstick for "dashboard", a green-screen
 * SUBSCRIBE banner for "content shared across platforms"). So the search is
 * the scene's key words, shorter ones after, and a result counts only when
 * its own tags share enough of them; none that fits = no pick (the scene's
 * clean design), never a wrong one.
 */

/** Words that say nothing about what a clip shows. */
const VAGUE = new Set(
  (
    "a an the and or but for nor of on in at to by up as is are be been being it its this that these those with without into onto from over under " +
    "between across around about after before during while then than very just same other another some many each every next last first " +
    "their your our his her my them they you we he she one two three no not new old big small single multiple " +
    "person people man woman someone somebody guy girl close closeup showing shows shown going looking using getting being doing " +
    "late early owner business team group background concept stock video footage shot view scene image photo picture thing things"
  ).split(" "),
);

/** A word's plain stem, so "platforms" meets "platform" and "working" meets "work". */
const stem = (word: string) => (word.length > 4 ? word.replace(/ies$/, "y").replace(/(ing|ed|es|s)$/, "") : word);

/** A text's words worth matching, in order, each once (lower case, 3 letters or more, not VAGUE). */
export function keyWords(text: string): string[] {
  const out: string[] = [];
  for (const word of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (word.length < 3 || VAGUE.has(word) || out.includes(word)) continue;
    out.push(word);
  }
  return out;
}

/** The searches for a scene, best first: its first four key words, its last three, its first two. */
export function footageQueries(query: string): string[] {
  const words = keyWords(query);
  const variants = [words.slice(0, 4), words.slice(-3), words.slice(0, 2)].map((list) => list.join(" ")).filter(Boolean);
  return [...new Set(variants)];
}

/** Results that are a sign, a title or a green screen, never a scene's footage. */
const NOT_FOOTAGE = /\b(green ?screen|chroma|subscribe|like button|logo|lettering|typography|text|font|intro|title|countdown|watermark|lower third)\b/i;

/** How many of the scene's key words a result's tags share (by stem). */
export function sharedWords(candidate: Pick<StockCandidate, "tags">, query: string): number {
  const tags = new Set(keyWords(candidate.tags.join(" ")).map(stem));
  return new Set(keyWords(query).map(stem).filter((word) => tags.has(word))).size;
}

/** Whether a result fits a scene: not a sign or a green screen, and sharing two of its key words (one, when it has one). */
export function fitsScene(candidate: Pick<StockCandidate, "tags">, query: string): boolean {
  if (NOT_FOOTAGE.test(candidate.tags.join(", "))) return false;
  return sharedWords(candidate, query) >= Math.min(2, keyWords(query).length);
}

/** One scene to pick for: the idea (its row in the batch), the scene, what to search. */
export type PickRequest = { idea: number; scene: number; query: string; kind: "video" | "image" };

export const pickKey = (pick: { provider: string; providerId: string }) => `${pick.provider}:${pick.providerId}`;

/**
 * The scenes of a batch's plans that get a pick: footage-led, not a POV clip
 * video (its one scene is its clip), not the opening when a hook clip opens
 * the video, only scenes asking for stock (the customer's own media and the
 * article's pictures keep their places), with search words. Pure.
 */
export function pickRequests(plans: (ShotPlan | null | undefined)[]): PickRequest[] {
  const out: PickRequest[] = [];
  plans.forEach((plan, idea) => {
    if (!plan || !PICKED.includes(plan.direction) || plan.povClip || !Array.isArray(plan.scenes)) return;
    let count = 0;
    plan.scenes.forEach((scene, index) => {
      if (count >= MAX_PICKS_PER_IDEA) return;
      if (index === 0 && plan.hookClip) return;
      const query = scene?.visual?.query?.trim() ?? "";
      if (!scene || scene.visual?.source !== "stock" || !query || scene.pick) return;
      out.push({ idea, scene: index, query, kind: scene.visual.kind === "image" ? "image" : "video" });
      count += 1;
    });
  });
  return out;
}

/**
 * The best search result for a scene: never one already taken (this batch,
 * this idea), a file the website has not used before when there is one, then
 * the reel's own ranking (candidateScore: vertical HD, 4-15 s). Pure.
 */
export function choosePick(candidates: StockCandidate[], taken: ReadonlySet<string>, siteUsed: ReadonlySet<string>, query?: string): StockCandidate | null {
  const usable = candidates
    .filter((c) => !taken.has(pickKey(c)) && !(c.kind === "video" && c.durationMs !== null && c.durationMs < FOOTAGE_LIMITS.minClipMs))
    // With the scene's words given, only a result that fits it, the closest first.
    .filter((c) => query === undefined || fitsScene(c, query))
    .map((c, order) => ({ c, order, used: siteUsed.has(pickKey(c)) ? 1 : 0, shared: query === undefined ? 0 : sharedWords(c, query), score: candidateScore(c) }))
    // The same floor as the make's choice (types.ts bestCandidate).
    .filter((entry) => entry.score > -50);
  usable.sort((a, b) => a.used - b.used || b.shared - a.shared || b.score - a.score || a.order - b.order);
  return usable[0]?.c ?? null;
}

/** The pick stored with the scene, from a search result and our still of it. */
export function toPick(candidate: StockCandidate, stillUrl: string | null): ScenePick {
  return {
    provider: candidate.provider,
    providerId: candidate.providerId,
    kind: candidate.kind,
    downloadUrl: candidate.downloadUrl,
    width: candidate.width,
    height: candidate.height,
    durationMs: candidate.durationMs,
    sizeBytes: candidate.sizeBytes,
    licence: candidate.licence,
    sourceUrl: candidate.sourceUrl,
    author: candidate.author,
    stillUrl,
  };
}

/** A pick as the search result the make stores (footage/store.ts storeCandidate). */
export function pickCandidate(pick: ScenePick): StockCandidate {
  return {
    provider: pick.provider,
    providerId: pick.providerId,
    kind: pick.kind,
    downloadUrl: pick.downloadUrl,
    width: pick.width,
    height: pick.height,
    durationMs: pick.durationMs,
    sizeBytes: pick.sizeBytes,
    licence: pick.licence,
    sourceUrl: pick.sourceUrl,
    author: pick.author,
    tags: [],
  };
}

/** A stored pick read back from a plan (anything malformed: none). */
export function scenePickOf(value: unknown): ScenePick | null {
  const pick = value as ScenePick | null | undefined;
  if (!pick || typeof pick !== "object") return null;
  if (typeof pick.provider !== "string" || typeof pick.providerId !== "string" || typeof pick.downloadUrl !== "string") return null;
  if (pick.kind !== "video" && pick.kind !== "image") return null;
  return pick;
}

export type PickDeps = {
  /** Free providers' results for a search (cached a day); [] when none is configured or it fails. */
  search(query: string, kind: "video" | "image"): Promise<StockCandidate[]>;
  /** Our copy of a result's still (null: none). */
  still(candidate: StockCandidate): Promise<string | null>;
  /** True once the batch's time for picks is up. */
  expired(): boolean;
};

/** Runs `work` over `items`, `limit` at a time, results in order. */
async function inTurn<T, R>(items: T[], limit: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        out[index] = await work(items[index]);
      }
    }),
  );
  return out;
}

/**
 * The batch's picks, by "idea:scene": for each scene its searches in turn
 * (footageQueries; each distinct search once for the batch) until one finds
 * results that fit it (fitsScene) - clips first, then photos - then each
 * scene its choice in order (so no two scenes share a file), then the stills.
 * A scene nothing fits gets no pick. A scene whose still could not be made
 * keeps its pick (the video still uses that file).
 */
export async function pickSceneFootage(requests: PickRequest[], siteUsed: ReadonlySet<string>, deps: PickDeps): Promise<Map<string, ScenePick>> {
  const picks = new Map<string, ScenePick>();
  if (requests.length === 0) return picks;
  const searches = new Map<string, Promise<StockCandidate[]>>();
  const search = (query: string, kind: "video" | "image") => {
    const key = `${kind}|${query.toLowerCase()}`;
    if (!searches.has(key)) searches.set(key, deps.search(query, kind).catch(() => [] as StockCandidate[]));
    return searches.get(key)!;
  };
  const fitting = new Map<PickRequest, StockCandidate[]>();
  await inTurn(requests, PICK_CONCURRENCY, async (request) => {
    const kinds: ("video" | "image")[] = request.kind === "video" ? ["video", "image"] : ["image"];
    for (const kind of kinds) {
      for (const query of footageQueries(request.query)) {
        if (deps.expired()) return;
        const fit = (await search(query, kind)).filter((candidate) => fitsScene(candidate, request.query));
        if (fit.length > 0) {
          fitting.set(request, fit);
          return;
        }
      }
    }
  });

  const taken = new Set<string>();
  const chosen: { request: PickRequest; candidate: StockCandidate }[] = [];
  for (const request of requests) {
    const candidate = choosePick(fitting.get(request) ?? [], taken, siteUsed, request.query);
    if (!candidate) continue;
    taken.add(pickKey(candidate));
    chosen.push({ request, candidate });
  }

  const stills = new Map<string, string | null>();
  await inTurn([...new Map(chosen.map((entry) => [pickKey(entry.candidate), entry.candidate])).values()], PICK_CONCURRENCY, async (candidate) => {
    stills.set(pickKey(candidate), deps.expired() ? null : await deps.still(candidate).catch(() => null));
  });
  for (const { request, candidate } of chosen) picks.set(`${request.idea}:${request.scene}`, toPick(candidate, stills.get(pickKey(candidate)) ?? null));
  return picks;
}

/** The plans with their picks set on their scenes (new objects; the others as they were). */
export function withPicks<T extends { plan?: unknown }>(rows: T[], picks: ReadonlyMap<string, ScenePick>): T[] {
  if (picks.size === 0) return rows;
  return rows.map((row, idea) => {
    const plan = row.plan as ShotPlan | null | undefined;
    if (!plan || !Array.isArray(plan.scenes)) return row;
    let changed = false;
    const scenes = plan.scenes.map((scene, index) => {
      const pick = picks.get(`${idea}:${index}`);
      if (!pick) return scene;
      changed = true;
      return { ...scene, pick };
    });
    return changed ? { ...row, plan: { ...plan, scenes } } : row;
  });
}
