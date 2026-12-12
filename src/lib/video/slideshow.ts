import "server-only";

import { and, eq, isNull, lt, or } from "drizzle-orm";

import { db } from "@/lib/db";
import { videoIdeas } from "@/lib/db/schema";
import { splitSlides } from "@/lib/social/capabilities";
import type { SlidesShortProps } from "@/remotion/slides-short";

import { sandboxCost } from "./cost-math";
import { recordCost } from "./cost";
import { MUSIC_VOLUME, ideaTrack, musicUrl } from "./music";
import { renderSlidesShort, SLIDES_SHORT_LIFETIME_MS } from "./render";
import { storeVideoFile } from "./storage";
import { isCreativeDirection, type MusicDirection, type ShotPlan } from "./formats";
import { appUrl } from "./make";

/**
 * A carousel as a slideshow Short (Daniel, 2026-12-12: "YouTube: build the
 * slides into an automatic slideshow video"): YouTube takes no picture posts
 * through bundle.social, so the slides already made become a 1080x1920 video -
 * each slide whole on black (the slides are 4:5) for 3 seconds, a half-second
 * cross-fade into the next, and the post's music faded in and out.
 *
 * Rendered by Remotion like every other video - the "SlidesShort"
 * composition (src/remotion/SlidesShort.tsx) on the render machine
 * (render.ts renderSlidesShort): Remotion's own ffmpeg has no cross-fade or
 * padding filters. Made when first needed (publishing to YouTube, or the
 * manual tab's download) and kept in video_ideas.slideshow_url. Only while
 * the Admin switch social_formats_v2 is on: the callers check it.
 */

/** The composition's props: the slides YouTube's slideshow takes (capabilities.ts, at most 20), and the music. */
export function slideshowProps(slides: readonly string[], music: { url: string; volume: number } | null): SlidesShortProps {
  const kept = splitSlides("youtube", slides).first;
  if (kept.length === 0) throw new Error("A slideshow needs slides");
  return { slides: kept, music };
}

/** The track a carousel's slideshow gets: the post's own when it has one, none when the customer chose none. */
export function slideshowMusic(idea: {
  id: string;
  style: string;
  musicTrack: string | null;
  direction: string | null;
  production: unknown;
  plan: unknown;
}): { url: string; volume: number } | null {
  const production = (idea.production ?? {}) as { music?: MusicDirection };
  const track = ideaTrack({
    id: idea.id,
    style: idea.style,
    musicTrack: idea.musicTrack,
    direction: isCreativeDirection(idea.direction) ? idea.direction : "editorial",
    hasProduction: Boolean(idea.production),
    music: production.music ?? "auto",
    planMood: (idea.plan as ShotPlan | null)?.musicMood ?? null,
    websiteMusic: true,
  });
  return track ? { url: musicUrl(track, appUrl()), volume: MUSIC_VOLUME.alone } : null;
}

/**
 * A render's claim on the idea (video_ideas.slideshow_rendering_at): one
 * render per idea, so a manual click and a scheduled publish never pay for
 * two. It expires after the sandbox's own lifetime and a minute more - by
 * then a render whose function was stopped is surely gone.
 */
export const SLIDESHOW_CLAIM_MS = SLIDES_SHORT_LIFETIME_MS + 60 * 1000;
const WAIT_POLL_MS = 5000;

/** Another render of this slideshow is under way (its claim has not expired). */
export class SlideshowBusyError extends Error {
  constructor() {
    super("The slideshow video is being made");
    this.name = "SlideshowBusyError";
  }
}

export type SlideshowOptions = {
  /** How long to wait for a render already under way (the publishing job); 0 = not at all (the manual button). */
  waitMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
};

/**
 * The carousel's slideshow Short, made now if it is missing. Throws when the
 * idea is not a made carousel or the machine fails (the caller says so on
 * the YouTube destination; the other platforms are not held up), and
 * SlideshowBusyError when another render holds the claim past `waitMs`.
 */
export async function makeSlideshowVersion(ideaId: string, options: SlideshowOptions = {}): Promise<string> {
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  const [idea] = await db.select().from(videoIdeas).where(eq(videoIdeas.id, ideaId));
  if (!idea) throw new Error("The idea is gone");
  if (idea.slideshowUrl) return idea.slideshowUrl;
  if (idea.format !== "carousel" || !idea.slideUrls?.length) throw new Error("Only a made carousel has a slideshow");

  const claimed = await claimSlideshow(ideaId, now());
  if (!claimed) {
    // Another render is under way: its file, once it is there, else busy.
    const until = now() + (options.waitMs ?? 0);
    while (now() < until) {
      await sleep(WAIT_POLL_MS);
      const [state] = await db
        .select({ url: videoIdeas.slideshowUrl, at: videoIdeas.slideshowRenderingAt })
        .from(videoIdeas)
        .where(eq(videoIdeas.id, ideaId));
      if (state?.url) return state.url;
      if (!state?.at) throw new Error("The slideshow video could not be made");
    }
    throw new SlideshowBusyError();
  }

  try {
    const props = slideshowProps(idea.slideUrls, slideshowMusic(idea));
    let result;
    try {
      result = await renderSlidesShort(props);
    } catch (error) {
      await recordCost(ideaId, { kind: "render", provider: process.env.VERCEL ? "vercel-sandbox" : "local", usd: process.env.VERCEL ? null : 0, basis: process.env.VERCEL ? "unmeasured" : "estimated", note: "slideshow failed" }).catch(() => undefined);
      throw error;
    }
    await recordCost(
      ideaId,
      result.runtimeMs === null
        ? { kind: "render", provider: "local", usd: 0, basis: "estimated", note: "slideshow made on a development machine" }
        : { kind: "render", provider: "vercel-sandbox", usd: sandboxCost(result.runtimeMs, result.vcpus), basis: "estimated", note: `slideshow: ${Math.round(result.runtimeMs / 1000)} s of a ${result.vcpus}-vCPU sandbox` },
    ).catch(() => undefined);
    const url = await storeVideoFile(idea.websiteId, `ideas/${ideaId}`, result.file, "video/mp4");
    await db.update(videoIdeas).set({ slideshowUrl: url, slideshowRenderingAt: null, updatedAt: new Date() }).where(eq(videoIdeas.id, ideaId));
    return url;
  } catch (error) {
    // Given back at once: the next press or publish may try again.
    await db.update(videoIdeas).set({ slideshowRenderingAt: null }).where(eq(videoIdeas.id, ideaId)).catch(() => undefined);
    throw error;
  }
}

/** Takes the render claim when no slideshow exists and no unexpired claim is held. */
async function claimSlideshow(ideaId: string, at: number): Promise<boolean> {
  const rows = await db
    .update(videoIdeas)
    .set({ slideshowRenderingAt: new Date(at) })
    .where(
      and(
        eq(videoIdeas.id, ideaId),
        isNull(videoIdeas.slideshowUrl),
        or(isNull(videoIdeas.slideshowRenderingAt), lt(videoIdeas.slideshowRenderingAt, new Date(at - SLIDESHOW_CLAIM_MS))),
      ),
    )
    .returning({ id: videoIdeas.id });
  return rows.length > 0;
}
