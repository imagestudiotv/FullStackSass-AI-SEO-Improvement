import "server-only";

import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { videoIdeas } from "@/lib/db/schema";
import { SLIDESHOW, slideshowTiming } from "@/lib/social/capabilities";

import { sandboxCost } from "./cost-math";
import { recordCost } from "./cost";
import { MUSIC_VOLUME, ideaTrack, musicUrl } from "./music";
import { runFfJob, type FfJob } from "./render";
import { storeVideoFile } from "./storage";
import { isCreativeDirection, type MusicDirection, type ShotPlan } from "./formats";
import { appUrl } from "./make";

/**
 * A carousel as a slideshow Short (Daniel, 2026-12-12: "YouTube: build the
 * slides into an automatic slideshow video"): YouTube takes no picture posts
 * through bundle.social, so the slides already made become a 1080x1920 video -
 * each slide SLIDESHOW.secondsPerSlide on a plain background (the slides are
 * 4:5), a short cross-fade between them, and the post's music when it has one.
 *
 * Made with the same Remotion ffmpeg on the same render machine as the
 * version without music (render.ts runFfJob): no second render of the
 * templates, a minute of a small sandbox. Made when first needed (publishing
 * to YouTube, or the manual tab's download) and kept in
 * video_ideas.slideshow_url. Only while the Admin switch social_formats_v2 is
 * on: the callers check it.
 */

const OUTPUT = "/tmp/slideshow.mp4";

/** The background the 4:5 slides sit on, inside the 9:16 frame. */
const BACKGROUND = "black";

/**
 * The ffmpeg job: each slide looped for its seconds, scaled to the frame's
 * width and centred on the background, cross-faded into the next at the times
 * slideshowTiming gives; the music trimmed to the length and faded in and out,
 * or no sound at all.
 */
export function slideshowJob(slides: readonly string[], music: { url: string; volume: number } | null): FfJob {
  if (slides.length === 0) throw new Error("A slideshow needs slides");
  const { secondsPerSlide, fadeSeconds, width, height, fps } = SLIDESHOW;
  const { starts, totalSeconds } = slideshowTiming(slides.length);
  const inputs: FfJob["inputs"] = slides.map((url, index) => ({ path: `/tmp/slide-${index}.png`, url }));
  const args: string[] = ["-y"];
  for (const input of inputs) args.push("-loop", "1", "-framerate", String(fps), "-t", String(secondsPerSlide), "-i", input.path);
  if (music) {
    inputs.push({ path: "/tmp/slideshow-music.mp3", url: music.url });
    args.push("-i", "/tmp/slideshow-music.mp3");
  }
  const filters: string[] = slides.map(
    (_, index) =>
      `[${index}:v]scale=${width}:-2,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=${BACKGROUND},setsar=1,fps=${fps},format=yuv420p[v${index}]`,
  );
  let last = "v0";
  for (let index = 1; index < slides.length; index += 1) {
    const out = `x${index}`;
    filters.push(`[${last}][v${index}]xfade=transition=fade:duration=${fadeSeconds}:offset=${starts[index]}[${out}]`);
    last = out;
  }
  if (music) {
    const fadeOut = Math.max(0, totalSeconds - 1);
    filters.push(`[${slides.length}:a]atrim=0:${totalSeconds},asetpts=PTS-STARTPTS,volume=${music.volume},afade=t=in:d=0.5,afade=t=out:st=${fadeOut}:d=1[a]`);
  }
  args.push("-filter_complex", filters.join(";"), "-map", `[${last}]`);
  if (music) args.push("-map", "[a]", "-c:a", "aac", "-b:a", "192k", "-ar", "48000");
  else args.push("-an");
  args.push("-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", String(fps), "-t", String(totalSeconds), "-movflags", "+faststart", OUTPUT);
  return { inputs, args };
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
  const job = slideshowJob(idea.slideUrls, slideshowMusic(idea));
  let result;
  try {
    result = await runFfJob(job);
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
