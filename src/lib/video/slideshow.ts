import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { videoIdeas } from "@/lib/db/schema";
import { splitSlides } from "@/lib/social/capabilities";
import type { SlidesShortProps } from "@/remotion/slides-short";

import { sandboxCost } from "./cost-math";
import { recordCost } from "./cost";
import { MUSIC_VOLUME, ideaTrack, musicUrl } from "./music";
import { renderSlidesShort } from "./render";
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
 * The carousel's slideshow Short, made now if it is missing. Throws when the
 * idea is not a made carousel or the machine fails (the caller says so on
 * the YouTube destination; the other platforms are not held up).
 */
export async function makeSlideshowVersion(ideaId: string): Promise<string> {
  const [idea] = await db.select().from(videoIdeas).where(eq(videoIdeas.id, ideaId));
  if (!idea) throw new Error("The idea is gone");
  if (idea.slideshowUrl) return idea.slideshowUrl;
  if (idea.format !== "carousel" || !idea.slideUrls?.length) throw new Error("Only a made carousel has a slideshow");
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
  await db.update(videoIdeas).set({ slideshowUrl: url, updatedAt: new Date() }).where(eq(videoIdeas.id, ideaId));
  return url;
}
