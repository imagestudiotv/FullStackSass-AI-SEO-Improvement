import "server-only";

import { createHash } from "node:crypto";

import { activeProvider, generateArticleImage, generateOpenAiImage } from "@/lib/images/generate";
import { track } from "@/lib/usage";

import { aiPrompt } from "./assets";
import {
  AI_PICTURE_PROVIDER,
  ideaWords,
  MIN_SHORT_SIDE,
  timesUsed,
  type PictureUse,
  type SitePicture,
} from "./editorial-images";
import { canCollectPictures, realDeps, searchStockPhotos } from "./editorial-pictures";
import type { StockCandidate } from "./footage";

/**
 * A picture of its own for an idea whose website has none left (client,
 * 2026-12-03: "Each content should have a different picture ... There is no
 * sense to post the same thing 10 times"). When every picture of the
 * website's pool (editorial-pictures.ts) is already in one of its ideas, the
 * idea gets a cover found for it alone:
 *
 *  1. a licensed stock photo searched with the idea's own words (its article's
 *     keyword, else its title), one no idea of the website has had;
 *  2. none found: one photograph RepGet makes for it with the image model the
 *     videos already use (lib/images/generate.ts; no text in it), at most
 *     MAX_AI_PER_BATCH a batch, its cost recorded like any other image.
 *
 * Copied into the video bucket like the pool's pictures (re-encoded JPEG,
 * shared/editorial/<website>/), so the preview and the render read our copy.
 * Bounded in time; every failure means no fresh picture (the idea keeps the
 * least-used ones), never a failed batch.
 */

/** Fresh pictures one batch may look for. */
export const MAX_FRESH_PER_BATCH = 10;
/** Pictures RepGet may make in one batch when no stock photo fits. */
export const MAX_AI_PER_BATCH = 4;
const FRESH_BUDGET_MS = 45_000;
/** Search words at most. */
const QUERY_WORDS = 4;
export const AI_PICTURE_LICENCE = "Original AI image generated for this video";

export type FreshRequest = {
  /** Whose picture it is (the batch's slot). */
  key: string;
  title: string;
  /** Its article's keyword, when it is about one. */
  keyword: string | null;
};

export type FreshSite = { id: string; organizationId: string; url: string; domain?: string | null; industry?: string | null };

/** Looks for the requests' pictures: each request's key -> its picture (a request without one is left out). */
export type FreshPictureSource = (site: FreshSite, requests: readonly FreshRequest[], used: PictureUse) => Promise<Map<string, SitePicture>>;

/** Pure: the stock search for an idea - its keyword, else its title's words worth a search - at most QUERY_WORDS words. */
export function freshQuery(request: Pick<FreshRequest, "title" | "keyword">): string {
  const keyword = ideaWords(request.keyword).slice(0, QUERY_WORDS);
  return (keyword.length > 0 ? keyword : ideaWords(request.title).slice(0, QUERY_WORDS)).join(" ");
}

const creditKey = (candidate: Pick<StockCandidate, "provider" | "providerId">) => `credit:${candidate.provider}:${candidate.providerId}`;

/**
 * Pure: the stock photo an idea gets from a search's results - a picture big
 * enough for a slide, never one a website's idea used or another idea of this
 * batch took; those sharing the most of the idea's words first, the
 * provider's order otherwise (the search was the idea's own words already).
 */
export function pickFreshStock(found: readonly StockCandidate[], request: Pick<FreshRequest, "title" | "keyword">, used: PictureUse, taken: ReadonlySet<string>): StockCandidate | null {
  const topic = new Set(ideaWords(`${request.title} ${request.keyword ?? ""}`));
  const usable = found
    .map((candidate, order) => ({ candidate, order }))
    .filter(({ candidate }) => candidate.kind === "image" && Math.min(candidate.width, candidate.height) >= MIN_SHORT_SIDE)
    .filter(({ candidate }) => !taken.has(creditKey(candidate)) && timesUsed({ url: candidate.downloadUrl, credit: candidate }, used) === 0)
    .map((entry) => ({ ...entry, hits: new Set(ideaWords(entry.candidate.tags.join(" ")).filter((word) => topic.has(word))).size }))
    .sort((a, b) => b.hits - a.hits || a.order - b.order);
  return usable[0]?.candidate ?? null;
}

/** Pure: what RepGet's own picture for an idea shows (a photograph, no words in it: aiPrompt). */
export function freshPicturePrompt(request: Pick<FreshRequest, "title">, industry: string | null | undefined): string {
  const context = industry?.trim() ? ` for a ${industry.trim()} business` : "";
  return aiPrompt(`A photograph illustrating "${request.title.trim().slice(0, 160)}"${context}`);
}

export type FreshDeps = {
  search(query: string): Promise<StockCandidate[]>;
  /** A stock photo's bytes, copied as the pool's are: our address and real size, or null. */
  copy(url: string): Promise<{ url: string; width: number; height: number; graphic: boolean } | null>;
  /** One picture made for an idea (null: no image model set up). */
  make(prompt: string): Promise<{ data: Buffer; costUsd: number } | null>;
  /** Stores a made picture as the pool's are (null: unusable). */
  keep(data: Buffer): Promise<{ url: string; width: number; height: number } | null>;
  recordCost(costUsd: number): Promise<void>;
  expired(): boolean;
};

/** The requests' pictures (see FreshPictureSource), one request after another. */
export async function findFreshPictures(site: FreshSite, requests: readonly FreshRequest[], used: PictureUse, deps: FreshDeps): Promise<Map<string, SitePicture>> {
  const out = new Map<string, SitePicture>();
  const taken = new Set<string>();
  let made = 0;
  for (const request of requests.slice(0, MAX_FRESH_PER_BATCH)) {
    if (deps.expired()) break;
    const query = freshQuery(request);
    const found = query ? await deps.search(query).catch(() => [] as StockCandidate[]) : [];
    const pick = pickFreshStock(found, request, used, taken);
    if (pick) {
      taken.add(creditKey(pick));
      const copy = await deps.copy(pick.downloadUrl).catch(() => null);
      if (copy) {
        out.set(request.key, {
          url: copy.url,
          // The provider's tags, as the pool's stock photos keep them.
          alt: pick.tags.slice(0, 6).join(", ") || null,
          source: "stock",
          pageUrl: pick.sourceUrl,
          width: copy.width,
          height: copy.height,
          ...(copy.graphic ? { graphic: true } : {}),
          articleId: null,
          credit: { provider: pick.provider, providerId: pick.providerId, author: pick.author, licence: pick.licence },
        });
        continue;
      }
    }
    if (made >= MAX_AI_PER_BATCH || deps.expired()) continue;
    try {
      const image = await deps.make(freshPicturePrompt(request, site.industry));
      if (!image) continue;
      made += 1;
      await deps.recordCost(image.costUsd).catch(() => undefined);
      const kept = await deps.keep(image.data);
      if (!kept) continue;
      out.set(request.key, {
        url: kept.url,
        alt: request.title,
        source: "stock",
        pageUrl: null,
        width: kept.width,
        height: kept.height,
        articleId: null,
        credit: { provider: AI_PICTURE_PROVIDER, providerId: createHash("sha1").update(kept.url).digest("hex").slice(0, 16), author: null, licence: AI_PICTURE_LICENCE },
      });
    } catch (error) {
      console.error("[video] a fresh picture could not be made", { websiteId: site.id, error: error instanceof Error ? error.message : error });
    }
  }
  return out;
}

/** The real searches, copies and image model (see above); nothing at all where pictures cannot be copied. */
export const collectFreshPictures: FreshPictureSource = async (site, requests, used) => {
  if (!canCollectPictures() || requests.length === 0) return new Map();
  const io = realDeps(site);
  const started = Date.now();
  const store = async (data: Buffer) => {
    const picture = await io.normalize(data);
    if ("rejected" in picture) return null;
    return { url: await io.store(picture.data), width: picture.width, height: picture.height, graphic: picture.graphic === true };
  };
  return findFreshPictures(site, requests, used, {
    search: searchStockPhotos,
    async copy(url) {
      const bytes = await io.download(url);
      return bytes ? store(bytes) : null;
    },
    async make(prompt) {
      const provider = activeProvider();
      if (!provider) return null;
      // The cheapest quality that still looks photographic, as the videos' own AI images (make.ts).
      if (provider === "openai") return generateOpenAiImage(prompt, "low");
      const image = await generateArticleImage("", null, prompt);
      return { data: image.data, costUsd: image.costUsd };
    },
    keep: store,
    recordCost: (costUsd) =>
      track(site.organizationId, { kind: "image", websiteId: site.id, provider: activeProvider() ?? "image", costUsd, metadata: { purpose: "video_idea_picture" } }),
    expired: () => Date.now() - started > FRESH_BUDGET_MS,
  });
};

