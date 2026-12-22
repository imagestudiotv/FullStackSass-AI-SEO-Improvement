import "server-only";

import { and, eq, gte, inArray, ne, or, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { articles, socialAccounts, socialTeams, videoIdeas, websites } from "@/lib/db/schema";
import { liveArticleUrl } from "@/lib/publishing/live-address";
import { inWarmup } from "@/lib/social/accounts";
import { CAPABILITIES, pinAltText, splitSlides, SWITCHES_OFF, takesSlides, videoPlatformOffered, type SocialFormatSwitches } from "@/lib/social/capabilities";
import { readSocialFormatSwitches } from "@/lib/social/format-switches";
import { createMultiPost, findPostByReference, getPost, isBundleConfigured, tiktokPostSettings, uploadFromUrl, uploadMediaFromUrl, type BundlePost } from "@/lib/social/bundle";
import { deliver, type Delivery } from "@/lib/social/deliver";
import { countsAsRefusal, mayBeLive, pausesAccount, refusalKind } from "@/lib/social/refusal";
import { notePublished, noteRefusal } from "@/lib/social/streak";

import { captionFor, compatibility, emptyDestination, postedPlatforms, readDestinations, type DestinationCode } from "./destinations";
import {
  isVideoFormat,
  isVideoPlatform,
  MAX_POSTS_PER_DAY,
  VIDEO_PLATFORM_SPECS,
  type DestinationState,
  type NativeAudioSelection,
  type VideoFormat,
  type VideoPlatform,
  type VideoScript,
} from "./formats";
import { plainText } from "./editorial-images";
import { makeNoMusicVersion } from "./make";
import { isAudioRefusal, musicSoundInfo, nativeAudioApplies, readNativeAudio } from "./native-audio";
import { nextPublishTime, releaseScheduleSlot, reviewBlocksAutoPublish } from "./schedule";
import { chosenFor } from "./setting-marks";
import { readVideoSettings } from "./settings";
import { slideUploader } from "./slide-pictures";
import { makeSlideshowVersion, SLIDESHOW_CLAIM_MS } from "./slideshow";
import { chargeXSpend, releaseXSpend, reserveXSpend, trackXPost, xPostCostUsd, xSpendKey, xVideoStatus } from "./x-spend";

/**
 * Publishing a ready video through bundle.social to the website's connected
 * Instagram, TikTok, YouTube, Facebook, Pinterest, LinkedIn and X - each
 * platform in its own format: a Reel (or a real Story), a TikTok video, a
 * YouTube Short, a Facebook Reel (or Story), a video Pin on the board the
 * social Pins use, a LinkedIn video post on the chosen profile or page, an X
 * post; a carousel as a photo post where one is taken (VIDEO_PLATFORM_SPECS).
 *
 * One bundle.social post carries every platform but X. Refused as a whole, it
 * is sent again platform by platform, so only the one at fault fails
 * (2026-12-16). X goes as its own post, after its cost is reserved against
 * the monthly limit (lib/video/x-spend.ts): a refusal or a used-up budget
 * there never blocks or repeats the others.
 *
 * Nothing is sent twice: every send has its own reference key, saved on the
 * destination before it goes, and an answer that never came is looked up by
 * that key at the next check (lib/social/deliver.ts) - never sent again.
 *
 * Each destination's result is kept in video_ideas.destinations
 * (DestinationState): posted with its link, failed with the reason, or
 * skipped with a code (lib/video/destinations.ts). Publishing again only
 * sends to the destinations not posted yet.
 *
 * A Pin needs its board. Without one, Pinterest is left out (the others still
 * go) and the video says why - NO_BOARD in its error, which the page shows in
 * the reader's language with where to choose the board.
 *
 * The anti-ban rules (client, 2026-10-29) are the social ones: at most
 * MAX_POSTS_PER_DAY videos a platform a day (more wait for the next good
 * hour), and a platform that refuses the ACCOUNT (its login, permissions, a
 * suspension, spam) pauses that account's automatic posting until the
 * customer resumes it - a refusal repeated daily is how accounts get banned.
 * A refusal of the video itself (its size, its text) fails only that video
 * (lib/social/refusal.ts); the third in a row nobody can read pauses the
 * account too (lib/social/streak.ts). RepGet's own provider limits (bundle.social's
 * monthly posts, the X balance) pause it too, and the daily job starts it again
 * by itself (lib/social/pause.ts, recover.ts).
 *
 * A publish that fails everywhere stays "failed" with its errors for the
 * team; the customer sees the video Ready to publish (customer-view.ts,
 * Daniel 2026-11-24). Every write after the claim holds only while the video
 * is still "posting".
 */

export type VideoPublishOutcome = "posting" | "posted" | "partly" | "skipped" | "failed" | "later";

const DAY_MS = 24 * 60 * 60 * 1000;

const short = (text: string) => text.replace(/\s+/g, " ").trim().slice(0, 300);

/** A video's error when Pinterest was chosen without a board (the code VideoError and the page share). */
export const NO_BOARD = "no_board";
/** A video scheduled automatically whose content needs a person's review first: back to ready. */
export const REVIEW_REQUIRED = "review_required";
/** 2026-12-16: slides of a website whose only network for them was TikTok, which takes no slides from RepGet any more: back to ready, and said why. */
export const SLIDES_NO_TIKTOK = "slides_no_tiktok";
/** The same when no network is ticked for slides. */
export const SLIDES_NO_NETWORK = "slides_no_network";
/** A platform was cut off before it answered: the post may be there (also the destination's code). */
export const UNCONFIRMED = "unconfirmed";

type Account = typeof socialAccounts.$inferSelect;
type Idea = typeof videoIdeas.$inferSelect;
type Destinations = Partial<Record<VideoPlatform, DestinationState>>;

export type PublishTarget = {
  platform: VideoPlatform;
  board: string | null;
  /** The account is in its first days: no links yet (the same warm-up as the social posts). */
  warmup: boolean;
  account: Account;
};

const formatOf = (row: Pick<Idea, "format">): VideoFormat => (isVideoFormat(row.format) ? row.format : "reel");

/**
 * The platforms a video can go to now - chosen, connected through
 * bundle.social, not paused, taking the format and length (X: configured
 * with a spending limit) - and why each other one is left out.
 */
export async function publishTargets(
  websiteId: string,
  wanted: string[],
  video: { format: VideoFormat; durationSeconds: number | null },
  now: Date = new Date(),
  /** The Admin switches (lib/social/capabilities.ts): off, Bluesky and Threads are no destinations and slides go where they went before. */
  switches: SocialFormatSwitches = SWITCHES_OFF,
): Promise<{ targets: PublishTarget[]; noBoard: VideoPlatform[]; skipped: Partial<Record<VideoPlatform, DestinationCode>>; connected: string[] }> {
  const accounts = await db.select().from(socialAccounts).where(eq(socialAccounts.websiteId, websiteId));
  const valid = [...new Set(wanted)].filter(isVideoPlatform);
  const chosen = valid.filter((platform) => videoPlatformOffered(platform, switches.formatsV2));
  // X with its limit used up is still a destination: its reservation says so (x_limit_reached), not "not configured".
  const x = chosen.includes("x") ? await xVideoStatus(now) : null;
  const xAvailable = Boolean(x && (x.available || x.reason === "limit_reached"));
  const { problems } = compatibility({ format: video.format, duration: video.durationSeconds, platforms: chosen, xAvailable, formatsV2: switches.formatsV2 });
  const targets: PublishTarget[] = [];
  const noBoard: VideoPlatform[] = [];
  const skipped: Partial<Record<VideoPlatform, DestinationCode>> = {};
  // Chosen while social_formats_v2 was on (Threads, Bluesky), and it is off now: left out with the reason, not silently.
  for (const platform of valid.filter((item) => !chosen.includes(item))) skipped[platform] = "not_available";
  for (const platform of chosen) {
    const account = accounts.find((row) => row.platform === platform);
    const spec = VIDEO_PLATFORM_SPECS[platform];
    if (!account?.bundleAccountId) skipped[platform] = "not_connected";
    else if (account.pausedAt) skipped[platform] = "paused";
    else if (problems[platform]) skipped[platform] = problems[platform];
    else if (spec.board && !account.target?.trim()) {
      noBoard.push(platform);
      skipped[platform] = "no_board";
    } else if (platform === "linkedin" && !account.target) skipped[platform] = "linkedin_no_target";
    else targets.push({ platform, board: spec.board ? account.target!.trim() : null, warmup: inWarmup(account, now), account });
  }
  return { targets, noBoard, skipped, connected: accounts.filter((row) => row.bundleAccountId).map((row) => row.platform) };
}

/** Videos the website published (or is publishing) on a platform in the last day - one deleted from RepGet since is still on it. */
async function postedToday(websiteId: string, platform: VideoPlatform, now: Date, exceptId: string): Promise<number> {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(videoIdeas)
    .where(
      and(
        eq(videoIdeas.websiteId, websiteId),
        ne(videoIdeas.id, exceptId),
        or(eq(videoIdeas.status, "posting"), and(inArray(videoIdeas.status, ["posted", "deleted"]), gte(videoIdeas.postedAt, new Date(now.getTime() - DAY_MS)))),
        sql`${videoIdeas.platforms} ? ${platform}`,
      ),
    );
  return Number(n);
}

export type PlatformDataInput = {
  teamId: string;
  uploadIds: string[];
  caption: string;
  title: string;
  format: VideoFormat;
  language: string;
  board: string | null;
  /** Where a Pin leads (Pinterest only); null during the account's warm-up. */
  link: string | null;
  /** Instagram Reels only: the native track (the upload is then the version without RepGet's music). */
  nativeAudio: NativeAudioSelection | null;
  /**
   * A video's cover still, its opening text fully drawn (video_ideas.cover_url;
   * client, 2026-12-02: the feed and the profile grid showed no text): `url`
   * is the public file, `hosted` the same file uploaded to bundle.social
   * (TikTok takes only that, and LinkedIn's field asks for it). Null for a carousel, a Story, or no cover.
   */
  cover?: VideoCover | null;
  /**
   * The Pin's alt text (Pinterest, any Pin) and a Bluesky video's (videoAlt):
   * only while the Admin switch allows it; null or absent sends none, as before.
   */
  altText?: string | null;
};

export type VideoCover = { url: string; hosted: string | null };

/**
 * Each platform's settings for the post (bundle.social's `data`;
 * https://info.bundle.social/api-reference/platform-parameters.md).
 */
export async function platformData(platform: VideoPlatform, input: PlatformDataInput): Promise<Record<string, unknown>> {
  const { uploadIds, caption, format } = input;
  const carousel = format === "carousel";
  // A cover only on a single video (bundle.social: thumbnail; a carousel opens on its first slide).
  const cover = format === "reel" && input.cover?.url ? input.cover : null;
  switch (platform) {
    case "pinterest":
      // A video Pin, or (slides, social_formats_v2, 22 Dec 2026) a carousel Pin of the first 5 slides - one slide is an image Pin.
      // Never a Story (VIDEO_PLATFORM_SPECS). bundle.social takes the board by its name.
      return {
        boardName: input.board,
        text: input.title.slice(0, VIDEO_PLATFORM_SPECS.pinterest.titleMax ?? 100),
        description: caption.slice(0, VIDEO_PLATFORM_SPECS.pinterest.captionMax),
        uploadIds: carousel ? splitSlides("pinterest", uploadIds).first : uploadIds,
        ...(input.link ? { link: input.link } : {}),
        ...(input.altText ? { altText: [...input.altText].slice(0, CAPABILITIES.pinterest.altText.max).join("") } : {}),
        ...(cover ? { thumbnail: cover.url } : {}),
      };
    case "instagram":
      // A Story is one file and no caption; native music only on a Reel.
      if (format === "story") return { type: "STORY", uploadIds: uploadIds.slice(0, 1) };
      if (carousel) return { type: "POST", text: caption, uploadIds };
      return {
        type: "REEL",
        text: caption,
        uploadIds,
        shareToFeed: true,
        ...(input.nativeAudio ? { musicSoundInfo: musicSoundInfo(input.nativeAudio) } : {}),
        ...(cover ? { thumbnail: cover.url } : {}),
      };
    case "facebook":
      // "Stories have no text" (bundle.social's Facebook page).
      if (format === "story") return { type: "STORY", uploadIds: uploadIds.slice(0, 1) };
      return carousel ? { type: "POST", text: caption, uploadIds } : { type: "REEL", text: caption, uploadIds, ...(cover ? { thumbnail: cover.url } : {}) };
    case "youtube":
      // No cover: bundle.social's custom thumbnail is for a long VIDEO, not a SHORT (a Short opens on its first frame, which now carries the text).
      return {
        type: "SHORT",
        // YouTube refuses a title with < or > ("invalid title").
        text: input.title.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 100),
        description: caption.slice(0, 4900),
        uploadIds,
        privacy: "PUBLIC",
        madeForKids: false,
        defaultLanguage: input.language,
        defaultAudioLanguage: input.language,
      };
    case "tiktok": {
      // TikTok refuses a privacy level or an interaction the account does not allow.
      const settings = await tiktokPostSettings(input.teamId).catch(() => null);
      const options = settings?.privacyLevelOptions ?? [];
      const privacy = options.includes("PUBLIC_TO_EVERYONE") ? "PUBLIC_TO_EVERYONE" : (options[0] ?? "PUBLIC_TO_EVERYONE");
      return {
        type: carousel ? "IMAGE" : "VIDEO",
        text: caption.slice(0, 2200),
        uploadIds,
        privacy,
        disableComments: settings?.commentDisabled ?? false,
        disableDuet: settings?.duetDisabled ?? false,
        disableStitch: settings?.stitchDisabled ?? false,
        ...(carousel ? { photoCoverIndex: 0, autoAddMusic: true } : {}),
        // TikTok takes only a file hosted by bundle.social as the cover ("other URLs are rejected with 400").
        ...(!carousel && cover?.hosted ? { thumbnail: cover.hosted } : {}),
      };
    }
    case "linkedin":
      // Slides (2026-12-12): a multi-image post of up to 10 pictures (bundle.social's documented way; no document post).
      if (carousel) return { text: captionFor("linkedin", caption), uploadIds: splitSlides("linkedin", uploadIds).first, privacy: "PUBLIC" };
      // One video (LinkedIn: 3 s to 30 min, 2 GB), text up to 3,000; no link with media; public.
      return {
        text: captionFor("linkedin", caption),
        uploadIds: uploadIds.slice(0, 1),
        mediaTitle: input.title.slice(0, 200),
        privacy: "PUBLIC",
        ...(cover ? { thumbnail: cover.hosted ?? cover.url } : {}),
      };
    case "x": {
      // One video, 280 characters with the hashtags, and never a link: X bills a post with a URL about 13 times more.
      const text = captionFor("x", stripLinks(caption));
      if (!carousel) return { text, uploadIds: uploadIds.slice(0, 1) };
      // Slides (2026-12-12): 4 pictures a post, the rest as a thread of replies, numbered (bundle.social data.TWITTER.thread).
      const { first, replies } = splitSlides("x", uploadIds);
      const total = replies.length + 1;
      return replies.length > 0 ? { text, uploadIds: first, thread: replies.map((ids, index) => ({ text: xThreadText(index + 2, total), uploadIds: ids })) } : { text, uploadIds: first };
    }
    case "threads":
      // Threads (2026-12-12): one video, or up to 10 pictures (bundle.social); 500 characters.
      return { text: captionFor("threads", caption), uploadIds: carousel ? splitSlides("threads", uploadIds).first : uploadIds.slice(0, 1) };
    case "bluesky":
      // Bluesky (2026-12-12): one video with its alt text, or the first 4 pictures (no thread through bundle.social); 300 characters.
      return carousel
        ? { text: captionFor("bluesky", caption), uploadIds: splitSlides("bluesky", uploadIds).first }
        : {
            text: captionFor("bluesky", caption),
            uploadIds: uploadIds.slice(0, 1),
            ...(input.altText ? { videoAlt: input.altText } : {}),
          };
  }
}

/** The warning on X when its first post is live and a reply of its thread of slides was refused. */
export const X_THREAD_PARTLY = "Posted, but part of the thread was not";

/** A reply in an X thread of slides: its place, "2/3" (X wants some text with the pictures). */
export const xThreadText = (position: number, total: number) => `${position}/${total}`;

/** What an X post costs to reserve: one post, or the post and each reply of a thread of slides. */
export function xPostsCostUsd(text: string, format: VideoFormat, slides: number): number {
  if (format !== "carousel") return xPostCostUsd(text);
  const { replies } = splitSlides("x", Array.from({ length: slides }, (_, index) => index));
  return xPostCostUsd(text) + replies.reduce((sum, _, index) => sum + xPostCostUsd(xThreadText(index + 2, replies.length + 1)), 0);
}

/**
 * A caption without web addresses, bare domains included - X turns
 * "example.com" into a link, and a post with a URL is billed at the higher
 * rate (anything left is reserved at that rate: x-spend.ts mayCarryLink).
 */
export const stripLinks = (text: string) =>
  text
    .replace(/\bhttps?:\/\/\S+/gi, "")
    .replace(/\bwww\.\S+/gi, "")
    .replace(/\b[a-z0-9-]+(\.[a-z0-9-]+)*\.(com|net|org|io|co|ai|app|dev|uk|de|fr|es|it|ro|eu|us|ca|au|in|info|biz|shop|store|online|site|me|tv|ly)\b(\/\S*)?/gi, "")
    .replace(/[ \t]{2,}/g, " ")
    .trim();

/**
 * Where a video Pin leads (client, 2026-11-03: "yes" to linking video Pins,
 * after the warm-up like the social Pins): the published article the idea
 * came from, else the website itself. A Pin without a link is a dead end on
 * Pinterest, where people tap through to the source.
 */
async function pinTarget(row: { websiteId: string; articleId: string | null }): Promise<string | null> {
  if (row.articleId) {
    const [article] = await db
      .select({ id: articles.id })
      .from(articles)
      .where(and(eq(articles.id, row.articleId), eq(articles.websiteId, row.websiteId)));
    // Where the article lives now (lib/publishing/live-address.ts); a page that is gone leads to the website instead.
    const url = article ? await liveArticleUrl(article.id) : null;
    if (url) return url;
  }
  const [site] = await db.select({ url: websites.url }).from(websites).where(eq(websites.id, row.websiteId));
  return site?.url ?? null;
}

async function pause(websiteId: string, platform: string, reason: string, now: Date) {
  await db
    .update(socialAccounts)
    .set({ pausedAt: now, pausedReason: short(reason), updatedAt: now })
    .where(and(eq(socialAccounts.websiteId, websiteId), eq(socialAccounts.platform, platform)));
}

/** A write by the job that claimed the video: only while it is still being published. */
const stillPosting = (id: string) => and(eq(videoIdeas.id, id), eq(videoIdeas.status, "posting"));

/** Platforms in a reference key: short, as a key has at most 128 characters. */
const KEY_CODES: Record<VideoPlatform, string> = { instagram: "ig", tiktok: "tt", youtube: "yt", facebook: "fb", pinterest: "pi", linkedin: "li", x: "x", threads: "th", bluesky: "bs" };

/**
 * The reference key of one send: the video, the platforms it goes to and which
 * try of each it is. The same send has the same key however often it is made,
 * and no other send has it - so bundle.social keeps it once, and a platform
 * added later is not mistaken for the first post.
 */
export const sendKey = (id: string, sends: { platform: VideoPlatform; tries: number }[]): string =>
  `video:${id}:${sends
    .map(({ platform, tries }) => `${KEY_CODES[platform]}${tries}`)
    .sort()
    .join("-")}`;

/**
 * The Instagram Reel without RepGet's music, for a native track: made by
 * makeNoMusicVersion (an audio-only remux, lib/video/make.ts) when it is missing.
 */
async function noMusicVersion(row: Idea): Promise<string | null> {
  if (row.altVideoUrl) return row.altVideoUrl;
  if (row.musicTrack === "none" && row.videoUrl) return row.videoUrl;
  try {
    const made = await makeNoMusicVersion(row.id);
    if (typeof made === "string" && made) return made;
    const [fresh] = await db.select({ url: videoIdeas.altVideoUrl }).from(videoIdeas).where(eq(videoIdeas.id, row.id));
    return fresh?.url ?? null;
  } catch (error) {
    console.error("[video] the version without music failed", { id: row.id, error });
    return null;
  }
}

/**
 * The cover sent with a single video: its stored still (made with the reel,
 * video_ideas.cover_url), and for TikTok and LinkedIn the same file uploaded
 * to bundle.social. Best effort: without it the platform picks a frame, and
 * the first frame now carries the opening text.
 */
export async function videoCover(teamId: string, row: Pick<Idea, "id" | "coverUrl">, format: VideoFormat, targets: { platform: VideoPlatform }[]): Promise<VideoCover | null> {
  if (format !== "reel" || !row.coverUrl) return null;
  let hosted: string | null = null;
  if (targets.some((target) => target.platform === "tiktok" || target.platform === "linkedin")) {
    try {
      hosted = (await uploadMediaFromUrl(teamId, row.coverUrl)).url;
    } catch (error) {
      console.warn("[video] the cover was not uploaded to bundle.social", { id: row.id, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return { url: row.coverUrl, hosted };
}

async function organizationOf(websiteId: string): Promise<string | null> {
  const [site] = await db.select({ organizationId: websites.organizationId }).from(websites).where(eq(websites.id, websiteId));
  return site?.organizationId ?? null;
}

/** What is said on the video itself (video_ideas.error): the codes the page translates, then each refusal by platform. */
function summary(destinations: Destinations, extraNotes: string[] = []): string[] {
  const notes = new Set(extraNotes);
  if (destinations.pinterest?.status === "skipped" && destinations.pinterest.error === NO_BOARD) notes.add(NO_BOARD);
  if (destinations.x?.status === "skipped" && destinations.x.error === "x_limit_reached") notes.add("x_limit_reached");
  if (Object.values(destinations).some((state) => state?.status === "failed" && state.error === UNCONFIRMED)) notes.add(UNCONFIRMED);
  const failures = (Object.keys(destinations) as VideoPlatform[])
    .filter((platform) => destinations[platform]?.status === "failed")
    .map((platform) => `${VIDEO_PLATFORM_SPECS[platform].name}: ${destinations[platform]?.error ?? "not published"}`);
  // X posted with part of its thread refused (settle): said, though the post is live.
  const warnings = destinations.x?.status === "posted" && destinations.x.error ? [`X: ${destinations.x.error}`] : [];
  return [...notes, ...failures, ...warnings];
}

/**
 * Hands a scheduled video to bundle.social. "posting" means it was accepted
 * and checkVideoPublished follows it; "later" that the day's posts are used
 * up and it moved to the next good hour (the job is queued again).
 *
 * `manual`: the customer pressed Publish (publish-actions.ts). Without it the
 * video was scheduled automatically, and a review that became required
 * meanwhile holds it (back to ready, REVIEW_REQUIRED). A customer's Publish
 * counts as their go-ahead for that publish only; it never marks the review
 * approved.
 */
export async function publishVideo(
  id: string,
  now: Date = new Date(),
  options: { manual?: boolean } = {},
): Promise<{ outcome: VideoPublishOutcome; at?: string }> {
  const claimed = await db.transaction(async (tx) => {
    const [row] = await tx.select().from(videoIdeas).where(eq(videoIdeas.id, id)).for("update");
    // Taken by a run that died before saying so, handed over or not: followed, never sent again.
    if (row?.status === "posting") return { outcome: "posting" as const };
    if (!row || row.status !== "scheduled") return { outcome: "skipped" as const };
    if (!options.manual && reviewBlocksAutoPublish(row)) {
      await tx.update(videoIdeas).set({ status: "ready", scheduledFor: null, error: REVIEW_REQUIRED, updatedAt: now }).where(eq(videoIdeas.id, id));
      return { outcome: "released" as const };
    }
    const [team] = await tx.select().from(socialTeams).where(eq(socialTeams.websiteId, row.websiteId));
    if (!isBundleConfigured() || !team) {
      await tx.update(videoIdeas).set({ status: "ready", scheduledFor: null, error: "no_accounts", updatedAt: now }).where(eq(videoIdeas.id, id));
      return { outcome: "released" as const };
    }
    await tx.update(videoIdeas).set({ status: "posting", updatedAt: now }).where(eq(videoIdeas.id, id));
    return { outcome: "claimed" as const, row, teamId: team.teamId };
  });
  if (claimed.outcome === "released") {
    await releaseScheduleSlot(id);
    return { outcome: "skipped" };
  }
  if (claimed.outcome !== "claimed") return { outcome: claimed.outcome };
  const { row, teamId } = claimed;
  const format = formatOf(row);
  const destinations = readDestinations(row.destinations);
  const already = postedPlatforms(destinations);
  // Never posted twice: only the destinations not on the platform yet.
  const wanted = (row.platforms ?? []).filter(isVideoPlatform).filter((platform) => !already.includes(platform));

  if (wanted.length === 0 && already.length > 0) {
    await db.update(videoIdeas).set({ status: "posted", scheduledFor: null, updatedAt: now }).where(stillPosting(id));
    return { outcome: "skipped" };
  }

  const durationSeconds = row.durationMs ? row.durationMs / 1000 : null;
  const switches = await readSocialFormatSwitches();
  /*
    Slides going out by themselves (2026-12-16): only to the networks ticked
    for slides. This also holds a post scheduled before social_formats_v2 was
    switched on, which carries the platforms ticked for videos. A network
    marked "scheduled" is the customer's own pick (publish-actions.ts
    publishVideoIdea), whichever job gets here first: never unasked.
  */
  const slidesV2 = format === "carousel" && switches.formatsV2;
  const settings = slidesV2 ? await readVideoSettings(row.websiteId) : null;
  const unasked =
    settings && !options.manual
      ? wanted.filter((platform) => destinations[platform]?.status !== "scheduled" && takesSlides(platform, true) && !chosenFor(format, settings, true).includes(platform))
      : [];
  const { targets, noBoard, skipped, connected } = await publishTargets(
    row.websiteId,
    wanted.filter((platform) => !unasked.includes(platform)),
    { format, durationSeconds },
    now,
    switches,
  );
  for (const platform of unasked) skipped[platform] = "not_chosen";
  for (const [platform, code] of Object.entries(skipped) as [VideoPlatform, DestinationCode][]) {
    destinations[platform] = { ...(destinations[platform] ?? emptyDestination()), status: "skipped", error: code };
  }
  const open: PublishTarget[] = [];
  const full: VideoPlatform[] = [];
  for (const target of targets) {
    if ((await postedToday(row.websiteId, target.platform, now, id)) < MAX_POSTS_PER_DAY) open.push(target);
    else full.push(target.platform);
  }

  if (targets.length === 0) {
    // TikTok was where this website's slides went, and it takes none from RepGet any more (Daniel, 2026-12-12).
    const tiktok = Boolean(settings && connected.includes("tiktok") && (wanted.includes("tiktok") || settings.platforms.includes("tiktok")));
    const error = noBoard.length > 0 ? NO_BOARD : tiktok ? SLIDES_NO_TIKTOK : unasked.length > 0 ? SLIDES_NO_NETWORK : "no_accounts";
    await db
      .update(videoIdeas)
      .set({ status: already.length > 0 ? "posted" : "ready", scheduledFor: null, error, destinations, updatedAt: now })
      .where(stillPosting(id));
    await releaseScheduleSlot(id);
    return { outcome: "skipped" };
  }
  if (open.length === 0) {
    const at = await nextPublishTime(row.websiteId, new Date(now.getTime() + DAY_MS / 2), id);
    await db.update(videoIdeas).set({ status: "scheduled", scheduledFor: at, destinations, updatedAt: now }).where(stillPosting(id));
    return { outcome: "later", at: at.toISOString() };
  }
  // Some platforms had their videos today: the others go now, these are said to be left out.
  for (const platform of full) destinations[platform] = { ...(destinations[platform] ?? emptyDestination()), status: "skipped", error: "daily_limit" };

  const script = row.script as VideoScript;
  // An editorial hook's *highlight* marks are for the screen only.
  const title = row.title || plainText(script.hook);
  const files = format === "carousel" ? (row.slideUrls ?? []) : row.videoUrl ? [row.videoUrl] : [];
  const nativeAudio = readNativeAudio(row.nativeAudio);
  const posts = new Map<string, BundlePost>();
  // Which try this is, counted once: the count is saved before sending.
  const tried = new Map(open.map((target) => [target.platform, (destinations[target.platform]?.attempts ?? 0) + 1]));
  const attempt = (platform: VideoPlatform) => tried.get(platform) ?? 1;
  const mark = (platform: VideoPlatform, state: Partial<DestinationState>) => {
    destinations[platform] = { ...(destinations[platform] ?? emptyDestination()), ...state };
  };

  // Instagram with a native track: the Reel without RepGet's music, from an account on Facebook Login.
  let instagramFile: string | null = null;
  const instagram = open.find((target) => target.platform === "instagram");
  const useNative = Boolean(instagram && nativeAudio && nativeAudioApplies("instagram", format));
  if (instagram && useNative) {
    if (instagram.account.target !== "facebook_login") {
      mark("instagram", { status: "failed", error: "native_audio_login", attempts: attempt("instagram") });
    } else {
      instagramFile = await noMusicVersion(row);
      if (!instagramFile) mark("instagram", { status: "failed", error: "native_audio_file", attempts: attempt("instagram") });
    }
  }
  // Slides to YouTube (2026-12-12): the slideshow Short, made now when missing; without it YouTube alone fails.
  let slideshowFile: string | null = null;
  if (format === "carousel" && open.some((target) => target.platform === "youtube")) {
    slideshowFile =
      row.slideshowUrl ??
      // A render already under way (the manual button) is waited for, not repeated (slideshow.ts claim).
      (await makeSlideshowVersion(row.id, { waitMs: SLIDESHOW_CLAIM_MS }).catch((error) => {
        console.error("[video] the slideshow could not be made", { id, error });
        return null;
      }));
    if (!slideshowFile) mark("youtube", { status: "failed", error: "The slideshow video could not be made", attempts: attempt("youtube") });
  }
  const sendable = open.filter(
    (target) => !(target.platform === "instagram" && useNative && !instagramFile) && !(target.platform === "youtube" && format === "carousel" && !slideshowFile),
  );
  const together = sendable.filter((target) => target.platform !== "x");
  // A Pin's alt text and a Bluesky video's, only with the switch pinterest_alt_text: the one the window shows (written, edited, or from the title).
  const altText = switches.pinterestAlt ? pinAltText(row.altText, title) : null;

  // Each file is uploaded once, however many platforms and posts share it.
  const uploads = new Map<string, Promise<string>>();
  const upload = (url: string) => {
    if (!uploads.has(url)) uploads.set(url, uploadFromUrl(teamId, url));
    return uploads.get(url)!;
  };
  const slides = slidesV2 ? slideUploader(teamId, files) : null;
  const filesFor = async (platform: VideoPlatform): Promise<string[]> => {
    if (files.length === 0) throw new Error("The video file is missing");
    if (platform === "instagram" && instagramFile) return [await upload(instagramFile)];
    if (platform === "youtube" && slideshowFile) return [await upload(slideshowFile)];
    if (slides) return slides(platform);
    const ids: string[] = [];
    for (const file of files) ids.push(await upload(file));
    return ids;
  };
  /*
    Saved before anything is sent (2026-12-16): a run that dies while waiting
    for the answer leaves the key behind, and the next check finds the post.
  */
  const send = async (platforms: VideoPlatform[], ref: string, data: Record<string, Record<string, unknown>>): Promise<Delivery> => {
    for (const platform of platforms) mark(platform, { status: "posting", bundlePostId: null, error: null, url: null, attempts: attempt(platform), ref });
    await db.update(videoIdeas).set({ destinations, updatedAt: now }).where(stillPosting(id));
    const delivery = await deliver(ref, () => createMultiPost({ teamId, data, title: row.title, referenceKey: ref, now }));
    if (delivery.kind === "accepted") {
      posts.set(delivery.post.id, delivery.post);
      for (const platform of platforms) mark(platform, { bundlePostId: delivery.post.id });
    }
    if (delivery.kind === "unknown") console.warn("[video] no answer about a post; it is looked up at the next check", { id, ref, reason: delivery.reason });
    return delivery;
  };
  const failed = (platform: VideoPlatform, error: unknown) =>
    mark(platform, { status: "failed", error: short(error instanceof Error ? error.message : String(error)), attempts: attempt(platform) });
  const x = sendable.find((target) => target.platform === "x");

  let mainPostId: string | null = null;
  if (together.length > 0) {
    const pinLink = together.some((target) => target.platform === "pinterest" && !target.warmup) ? await pinTarget(row) : null;
    const cover = await videoCover(teamId, row, format, together);
    const prepared: { target: PublishTarget; uploadIds: string[] }[] = [];
    for (const target of together) {
      // A file that could not be prepared is nothing the platform said: that platform alone fails, and nothing is paused.
      try {
        prepared.push({ target, uploadIds: await filesFor(target.platform) });
      } catch (error) {
        failed(target.platform, error);
      }
    }
    const dataFor = async (group: typeof prepared, withCover: boolean) => {
      const data: Record<string, Record<string, unknown>> = {};
      for (const { target, uploadIds } of group) {
        const { platform, board, warmup } = target;
        data[VIDEO_PLATFORM_SPECS[platform].bundleType] = await platformData(platform, {
          teamId,
          uploadIds,
          caption: row.caption,
          title,
          format,
          language: row.language,
          board,
          link: platform === "pinterest" && !warmup ? pinLink : null,
          nativeAudio: platform === "instagram" && instagramFile ? nativeAudio : null,
          // A platform trying again goes without the cover, in case the cover was what it refused.
          cover: withCover && attempt(platform) === 1 ? cover : null,
          altText: platform === "pinterest" || platform === "bluesky" ? altText : null,
        });
      }
      return data;
    };
    const sendGroup = async (group: typeof prepared): Promise<void> => {
      const platforms = group.map(({ target }) => target.platform);
      const ref = sendKey(id, platforms.map((platform) => ({ platform, tries: attempt(platform) })));
      const data = await dataFor(group, true);
      let delivery = await send(platforms, ref, data);
      const kindOf = (error: { message: string; status?: number; type?: string }) => refusalKind(error.message, { status: error.status, type: error.type });
      const aboutPost = () => delivery.kind === "refused" && kindOf(delivery.error) === "post" && delivery.error.status !== undefined && ![401, 403, 429].includes(delivery.error.status);
      // The cover is a bonus: refused, the video goes without it (as before 2026-12-02).
      if (aboutPost() && Object.values(data).some((item) => item.thumbnail)) {
        console.warn("[video] the post was refused with its cover; sending it without", { id, ref });
        delivery = await send(platforms, `${ref}:nocover`, await dataFor(group, false));
      }
      if (delivery.kind === "accepted") mainPostId ??= delivery.post.id;
      if (delivery.kind !== "refused") return;
      const { error } = delivery;
      const kind = kindOf(error);
      /*
        Refused as a whole, nothing was made: each platform goes alone, so the
        one at fault is the only one left out (2026-12-16). Not when the refusal
        is ours - the key, the month's posts, too many requests: every platform
        would be told the same.
      */
      if (group.length > 1 && (kind === "account" || aboutPost())) {
        console.warn("[video] the shared post was refused; sending to each platform alone", { id, ref, reason: short(error.message) });
        for (const one of group) await sendGroup([one]);
        return;
      }
      for (const platform of platforms) {
        if (pausesAccount(kind)) await pause(row.websiteId, platform, error.message, now);
        if (countsAsRefusal(error.message, { status: error.status, type: error.type })) await noteRefusal(row.websiteId, platform, error.message, now);
        failed(platform, error);
      }
    };
    if (prepared.length > 0) await sendGroup(prepared);
  }

  let xPostId: string | null = null;
  if (x) {
    const tries = attempt("x");
    const key = xSpendKey(id, tries);
    const xText = captionFor("x", stripLinks(row.caption));
    // A thread of slides is a post and its replies: each one is billed (2026-12-12).
    const reservation = await reserveXSpend({ key, websiteId: row.websiteId, ideaId: id, amountUsd: xPostsCostUsd(xText, format, files.length), now });
    if (!reservation.ok) {
      mark("x", { status: "skipped", error: reservation.reason === "limit_reached" ? "x_limit_reached" : "x_not_configured" });
    } else {
      // Given back when nothing was sent; kept for a post whose answer is still to be looked up.
      const refused = async (error: unknown) => {
        const reason = short(error instanceof Error ? error.message : String(error));
        await releaseXSpend(key, reason);
        const organizationId = await organizationOf(row.websiteId);
        if (organizationId) {
          await trackXPost({ organizationId, websiteId: row.websiteId, ideaId: id, key, amountUsd: 0, outcome: "failed", attempt: tries }).catch(() => undefined);
        }
        failed("x", error);
      };
      let uploadIds: string[] | null = null;
      try {
        uploadIds = await filesFor("x");
      } catch (error) {
        await refused(error);
      }
      if (uploadIds) {
        const data = { TWITTER: await platformData("x", { teamId, uploadIds, caption: row.caption, title, format, language: row.language, board: null, link: null, nativeAudio: null }) };
        const delivery = await send(["x"], `video:${id}:x:${tries}`, data);
        if (delivery.kind === "accepted") xPostId = delivery.post.id;
        if (delivery.kind === "refused") {
          const { error } = delivery;
          if (pausesAccount(refusalKind(error.message, { status: error.status, type: error.type }))) await pause(row.websiteId, "x", error.message, now);
          if (countsAsRefusal(error.message, { status: error.status, type: error.type })) await noteRefusal(row.websiteId, "x", error.message, now);
          await refused(error);
        }
      }
    }
  }

  const sent = (Object.keys(destinations) as VideoPlatform[]).filter((platform) => ["posting", "posted"].includes(destinations[platform]?.status ?? ""));
  const notes = summary(destinations);
  await db
    .update(videoIdeas)
    .set({
      bundlePostId: mainPostId ?? xPostId ?? row.bundlePostId,
      platforms: sent.length > 0 ? sent : (row.platforms ?? []),
      destinations,
      error: notes.length > 0 ? short(notes.join(" · ")) : null,
      updatedAt: now,
    })
    .where(stillPosting(id));
  return { outcome: await settle(id, now, posts, { lookUp: false }) };
}

/** Follows a video bundle.social accepted. */
export async function checkVideoPublished(id: string, now: Date = new Date()): Promise<VideoPublishOutcome> {
  const [row] = await db.select().from(videoIdeas).where(eq(videoIdeas.id, id));
  if (!row || row.status !== "posting") return row?.status === "posted" ? "posted" : "skipped";
  return settle(id, now, new Map(), { lookUp: true });
}

/**
 * Reads each destination still on its way from its bundle.social post (the
 * ones given, else fetched) and settles the video once none is left: posted
 * when any destination is, failed otherwise. A refusal of the account pauses
 * it (lib/social/refusal.ts); X's reservation is charged when it is posted and
 * released when it is not.
 *
 * `lookUp`: a destination sent without an answer is looked for by its
 * reference key (2026-12-16). Found, it is followed like any other; not there,
 * it was never made and can be published again. Not asked right after sending:
 * bundle.social may still be making it.
 */
async function settle(id: string, now: Date, posts: Map<string, BundlePost>, options: { lookUp: boolean }): Promise<VideoPublishOutcome> {
  const [row] = await db.select().from(videoIdeas).where(eq(videoIdeas.id, id));
  if (row?.status !== "posting") return row?.status === "posted" ? "posted" : "skipped";
  const destinations = readDestinations(row.destinations);
  // A video handed over before per-destination results (2026-11-12): its platforms all ride on bundlePostId.
  if (Object.keys(destinations).length === 0 && row.bundlePostId) {
    for (const platform of (row.platforms ?? []).filter(isVideoPlatform)) {
      destinations[platform] = { ...emptyDestination("posting"), bundlePostId: row.bundlePostId, attempts: 1 };
    }
  }
  const nativeAudio = readNativeAudio(row.nativeAudio);
  const pending = (Object.keys(destinations) as VideoPlatform[]).filter((platform) => destinations[platform]?.status === "posting");
  // Told to the account's count once this is saved (lib/social/streak.ts): what went out, and what was refused without a reason anybody can read.
  const published: VideoPlatform[] = [];
  const unclear: { platform: VideoPlatform; reason: string }[] = [];
  const tell = async () => {
    for (const platform of published) await notePublished(row.websiteId, platform);
    for (const { platform, reason } of unclear) await noteRefusal(row.websiteId, platform, reason, now);
  };
  const unanswered = pending.filter((platform) => !destinations[platform]!.bundlePostId && destinations[platform]!.ref);
  for (const ref of options.lookUp ? new Set(unanswered.map((platform) => destinations[platform]!.ref!)) : []) {
    let found: BundlePost | null;
    try {
      found = await findPostByReference(ref);
    } catch (error) {
      console.warn("[video] a post could not be looked up; asked again later", { id, ref, error: error instanceof Error ? error.message : String(error) });
      continue;
    }
    if (found?.id) posts.set(found.id, found);
    for (const platform of unanswered.filter((item) => destinations[item]!.ref === ref)) {
      const state = destinations[platform]!;
      if (found?.id) destinations[platform] = { ...state, bundlePostId: found.id };
      else {
        destinations[platform] = { ...state, status: "failed", error: "The post did not reach the platform" };
        if (platform === "x") await settleXSpend(row, destinations[platform]!, true);
      }
    }
  }
  for (const postId of new Set(pending.map((platform) => destinations[platform]?.bundlePostId).filter((value): value is string => Boolean(value)))) {
    const post = posts.get(postId) ?? (await getPost(postId));
    if (post.status !== "POSTED" && post.status !== "ERROR" && post.status !== "DELETED") continue;
    for (const platform of pending.filter((item) => destinations[item]?.bundlePostId === postId)) {
      const type = VIDEO_PLATFORM_SPECS[platform].bundleType;
      const external = post.externalData?.[type];
      const refusal = post.errors?.[type] ?? null;
      const state = destinations[platform]!;
      /*
        X with its first post live (2026-12-12): a thread of slides whose reply
        was refused is still posted - bundle.social reports the post's own id in
        externalData.TWITTER and the refusal in errors.TWITTER, nothing per
        reply - so it is kept as posted with a warning, charged, and never sent
        again (a retry would post the first tweet twice).
      */
      const partial = platform === "x" && post.status !== "POSTED" && Boolean(external?.id) && Boolean(refusal);
      // On a POSTED post with the platform's id, its error is a warning (bundle.social: Instagram's dropped tags).
      const failed = partial ? false : post.status === "POSTED" ? !external?.id && Boolean(refusal) : Boolean(refusal) || !external?.id;
      if (failed) {
        const detail = post.errorsVerbose?.[type];
        const reason = refusal ?? detail?.errorMessage ?? post.error ?? "The platform did not publish this video";
        const audio = platform === "instagram" && nativeAudio && isAudioRefusal(reason);
        const unsure = mayBeLive(detail?.code, `${reason} ${detail?.userFacingMessage ?? ""}`);
        if (unsure) console.warn("[video] a publish was cut off; it may be live", { id, platform, reason: short(reason) });
        const about = { code: detail?.code, userFacing: detail?.userFacingMessage };
        if (!audio && !unsure && pausesAccount(refusalKind(reason, about))) await pause(row.websiteId, platform, reason, now);
        if (!audio && !unsure && countsAsRefusal(reason, about)) unclear.push({ platform, reason });
        destinations[platform] = { ...state, status: "failed", error: unsure ? UNCONFIRMED : short(reason) };
      } else {
        published.push(platform);
        destinations[platform] = { ...state, status: "posted", url: external?.permalink ?? null, error: partial ? short(`${X_THREAD_PARTLY}: ${refusal}`) : null };
      }
      if (platform === "x") await settleXSpend(row, destinations[platform]!, failed);
    }
  }

  const all = Object.keys(destinations) as VideoPlatform[];
  // Still waiting for its turn in a run that died on the way: never sent, so it can be published again.
  for (const platform of all.filter((item) => destinations[item]?.status === "scheduled")) {
    const state = destinations[platform]!;
    if (platform === "x") await releaseXSpend(xSpendKey(id, state.attempts + 1), "abandoned");
    destinations[platform] = { ...state, status: "failed", error: "Publishing did not finish" };
  }
  if (all.some((platform) => destinations[platform]?.status === "posting")) {
    await db.update(videoIdeas).set({ destinations, updatedAt: now }).where(stillPosting(id));
    await tell();
    return "posting";
  }
  const posted = all.filter((platform) => destinations[platform]?.status === "posted");
  const urls: Record<string, string> = {};
  for (const platform of posted) urls[platform] = destinations[platform]?.url ?? "";
  const notes = summary(destinations);
  const any = posted.length > 0;
  await db
    .update(videoIdeas)
    .set({
      status: any ? "posted" : "failed",
      postedUrls: urls,
      postedAt: any ? (row.postedAt ?? now) : null,
      scheduledFor: any ? row.scheduledFor : null,
      destinations,
      error: notes.length > 0 ? short(notes.join(" · ")) : null,
      updatedAt: now,
    })
    .where(stillPosting(id));
  await tell();
  if (!any) await releaseScheduleSlot(id);
  return !any ? "failed" : notes.length > 0 ? "partly" : "posted";
}

/** X's reservation for this attempt: charged when posted, released when refused; the metered call recorded. */
async function settleXSpend(row: Idea, state: DestinationState, failed: boolean) {
  const key = xSpendKey(row.id, Math.max(1, state.attempts));
  const amount = failed ? await releaseXSpend(key, state.error) : await chargeXSpend(key);
  if (amount === null) return;
  const organizationId = await organizationOf(row.websiteId);
  if (!organizationId) return;
  await trackXPost({
    organizationId,
    websiteId: row.websiteId,
    ideaId: row.id,
    key,
    amountUsd: failed ? 0 : amount,
    outcome: failed ? "failed" : "accepted",
    attempt: state.attempts,
  }).catch((error) => console.error("[video] X usage not recorded", { id: row.id, error }));
}

/**
 * A job that died while publishing: back to the customer (ready, or posted
 * where some destinations already are), so they can try again; an X
 * reservation the attempt never used is released. Not when bundle.social has
 * any destination on its way - checkVideoPublished settles those.
 */
export async function abandonVideoPublishing(id: string, now: Date = new Date()): Promise<void> {
  const [row] = await db.select().from(videoIdeas).where(eq(videoIdeas.id, id));
  if (row?.status !== "posting") return;
  const destinations = readDestinations(row.destinations);
  const handedOver = Object.values(destinations).some((state) => state?.status === "posting");
  // Before per-destination results: the video's one post.
  if (handedOver || (Object.keys(destinations).length === 0 && row.bundlePostId)) return;
  // A reservation made for the attempt that never got handed over (releasing is once per key, so this is safe to repeat).
  if (destinations.x?.status !== "posted") await releaseXSpend(xSpendKey(id, (destinations.x?.attempts ?? 0) + 1), "abandoned");
  const already = postedPlatforms(destinations);
  await db
    .update(videoIdeas)
    .set({ status: already.length > 0 ? "posted" : "ready", error: "Publishing did not finish", updatedAt: now })
    .where(and(eq(videoIdeas.id, id), eq(videoIdeas.status, "posting")));
  if (already.length === 0) await releaseScheduleSlot(id);
}
