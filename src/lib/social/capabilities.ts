/**
 * What each platform takes through bundle.social, in one place (Daniel's
 * ticket of 2026-12-12: slides to more platforms, videos to Bluesky and
 * Threads, Pinterest alt text and boards). The publishing windows - slides,
 * videos and text posts - build their platform options from this map, and
 * the publishing code reads its limits from it.
 *
 * Every fact was checked against bundle.social's own documentation on
 * 2026-12-12; the source is noted beside it (SOURCES below). RepGet calls no
 * platform API itself: everything goes through bundle.social, and what it
 * cannot post is still offered as a full manual tab (copy the text, download
 * the files, open the platform).
 *
 * What bundle.social does NOT support (so RepGet does not promise it):
 *  - replies with pictures: its comments API takes text only (SOURCES.comments),
 *    and Bluesky and Threads posts have no thread field (SOURCES.openapi) - so a
 *    Bluesky carousel posts its first 4 slides and the customer adds the rest;
 *  - more than 10 pictures on Threads (SOURCES.limits; Threads' own API allows 20);
 *  - LinkedIn carousels as such: the documented way is a multi-image post of up to
 *    10 pictures (SOURCES.linkedin, SOURCES.limits) - a PDF "document" post needs a
 *    PDF RepGet does not make;
 *  - alt text on TikTok, YouTube, and LinkedIn videos or documents (SOURCES.params,
 *    SOURCES.linkedin); Bluesky has alt text for a video only (videoAlt);
 *  - YouTube community image posts (no such field in bundle.social's YOUTUBE data):
 *    slides go to YouTube as a slideshow Short instead (lib/video/slideshow.ts).
 *
 * No server imports: client components read it too.
 */

export const SOURCES = {
  /** Every platform's post fields (data.<TYPE>). */
  params: "https://info.bundle.social/api-reference/platform-parameters.md",
  /** Files per post, durations and sizes per platform. */
  limits: "https://info.bundle.social/api-reference/limits.md",
  /** The OpenAPI schema of POST /api/v1/post/ - data.TWITTER.thread, data.BLUESKY.videoAlt, data.PINTEREST.altText. */
  openapi: "https://api.bundle.social/swagger-json",
  pinterest: "https://info.bundle.social/api-reference/platforms/pinterest.md",
  threads: "https://info.bundle.social/api-reference/platforms/threads.md",
  bluesky: "https://info.bundle.social/api-reference/platforms/bluesky.md",
  linkedin: "https://info.bundle.social/api-reference/platforms/linkedin.md",
  twitter: "https://info.bundle.social/api-reference/platforms/twitter.md",
  /** Comments and replies: text only, no media field. */
  comments: "https://info.bundle.social/api-reference/comments.md",
  /** Pinterest's Save button / pin builder link: url, media, description. */
  pinBuilder: "https://developers.pinterest.com/docs/web-features/buttons/",
  /** Bluesky's video limit (3 minutes, 100 MB) - bundle.social gives none. */
  blueskyVideo: "https://bsky.social/about/blog/09-11-2024-video",
  /** Threads' video limit (5 minutes, 1 GB) - bundle.social gives none. */
  threadsVideo: "https://developers.facebook.com/docs/threads/overview",
} as const;

export const CAPABILITY_PLATFORMS = ["instagram", "tiktok", "youtube", "facebook", "pinterest", "linkedin", "x", "threads", "bluesky", "reddit", "quora"] as const;
export type CapabilityPlatform = (typeof CAPABILITY_PLATFORMS)[number];

export function isCapabilityPlatform(value: string): value is CapabilityPlatform {
  return (CAPABILITY_PLATFORMS as readonly string[]).includes(value);
}

/**
 * How a set of slides goes to a platform:
 *  - carousel: one swipeable post (Instagram, Facebook, TikTok photo mode);
 *  - multi_image: one post with several pictures (LinkedIn, Threads);
 *  - thread: the first `perPost` pictures in the post, the rest as replies in a thread (X);
 *  - first_only: the first `perPost` pictures in the post; the rest are added by hand (Bluesky, Pinterest);
 *  - slideshow: the slides made into a short video (YouTube).
 */
export type SlideMode = "carousel" | "multi_image" | "thread" | "first_only" | "slideshow";

export type PlatformCapability = {
  name: string;
  /** bundle.social's account type; null without an API (Quora). */
  bundleType: string | null;
  /** A text-only post. */
  text: boolean;
  /** A single picture. */
  image: boolean;
  /** Slides: how they go, and the most pictures one post (or one reply) takes. null: no slides there. */
  slides: { mode: SlideMode; perPost: number; max: number } | null;
  /** A video: its longest and shortest length in seconds and largest file in MB. null: no videos. */
  video: { maxSeconds: number; minSeconds: number; maxMb: number } | null;
  /** Alt text through bundle.social: the field for a picture and for a video (null: none), and its longest length. */
  altText: { image: string | null; video: string | null; max: number };
  /** Posts go to a board (Pinterest's boardName). */
  boards: boolean;
  captionMax: number;
  titleMax: number | null;
  /** Hashtags: in the text, or a separate field (Bluesky's tags, at most 8). */
  hashtags: { field: string | null; max: number | null };
  /**
   * Links: a field of their own (Pinterest's link), in the text, or taken out
   * (X bills a post with a URL more: lib/video/publish.ts stripLinks).
   */
  link: "field" | "inline" | "strip";
  /** What RepGet can post automatically there; everything else has a manual tab. */
  auto: { text: boolean; image: boolean; slides: boolean; video: boolean };
  /** Where these facts were checked (SOURCES, 2026-12-12); the comments on each field name which one says what. */
  sources: SourceKey[];
};

export type SourceKey = keyof typeof SOURCES;

export const CAPABILITIES: Record<CapabilityPlatform, PlatformCapability> = {
  instagram: {
    name: "Instagram",
    bundleType: "INSTAGRAM",
    text: false,
    image: true,
    // carouselItems, 1-20 files (limits); per-slide altText (params, openapi).
    slides: { mode: "carousel", perPost: 20, max: 20 },
    // Reels 3 s - 15 min (limits); RepGet's own limit stays 90 s (formats.ts).
    video: { maxSeconds: 90, minSeconds: 3, maxMb: 1000 },
    altText: { image: "altText", video: null, max: 1000 },
    boards: false,
    captionMax: 2200,
    titleMax: null,
    hashtags: { field: null, max: 30 },
    link: "inline",
    auto: { text: false, image: true, slides: true, video: true },
    sources: ["params", "limits", "openapi"],
  },
  tiktok: {
    name: "TikTok",
    bundleType: "TIKTOK",
    text: false,
    image: true,
    // Photo mode 1-35 images (limits). Not offered for slides from 2026-12-12 (Daniel): kept here for the old behaviour.
    slides: { mode: "carousel", perPost: 35, max: 35 },
    video: { maxSeconds: 600, minSeconds: 3, maxMb: 1000 },
    // No alt text field (params).
    altText: { image: null, video: null, max: 0 },
    boards: false,
    captionMax: 2200,
    titleMax: null,
    hashtags: { field: null, max: null },
    link: "inline",
    auto: { text: false, image: true, slides: true, video: true },
    sources: ["params", "limits"],
  },
  youtube: {
    name: "YouTube Shorts",
    bundleType: "YOUTUBE",
    text: false,
    image: false,
    // No image or community posts in bundle.social's YOUTUBE data (openapi): slides become a slideshow Short.
    slides: { mode: "slideshow", perPost: 1, max: 20 },
    // Shorts up to 180 s (limits).
    video: { maxSeconds: 180, minSeconds: 1, maxMb: 2000 },
    altText: { image: null, video: null, max: 0 },
    boards: false,
    captionMax: 5000,
    titleMax: 100,
    hashtags: { field: null, max: 15 },
    link: "inline",
    auto: { text: false, image: false, slides: true, video: true },
    sources: ["limits", "openapi"],
  },
  facebook: {
    name: "Facebook",
    bundleType: "FACEBOOK",
    text: true,
    image: true,
    // Page posts: up to 20 images (limits); per-image altText in mediaItems (params, openapi).
    slides: { mode: "carousel", perPost: 20, max: 20 },
    // Reels 3 s - 20 min (limits).
    video: { maxSeconds: 90, minSeconds: 3, maxMb: 1000 },
    altText: { image: "mediaItems", video: null, max: 1000 },
    boards: false,
    captionMax: 5000,
    titleMax: null,
    hashtags: { field: null, max: null },
    link: "inline",
    auto: { text: false, image: true, slides: true, video: true },
    sources: ["params", "limits", "openapi"],
  },
  pinterest: {
    name: "Pinterest",
    bundleType: "PINTEREST",
    text: false,
    image: true,
    // A carousel Pin takes 2-5 images of one ratio, no video (pinterest, limits; checked 2026-12-22). RepGet's
    // slides are one size: the first 5 go in the Pin, the rest are added by hand (client, 22 Dec 2026: Pinterest for slides).
    slides: { mode: "first_only", perPost: 5, max: 5 },
    // 4 s - 15 min, 2 GB (pinterest).
    video: { maxSeconds: 900, minSeconds: 4, maxMb: 2000 },
    // altText, at most 500 characters (pinterest). Sent with a video Pin too: the field is the Pin's.
    altText: { image: "altText", video: "altText", max: 500 },
    boards: true,
    captionMax: 800,
    titleMax: 100,
    hashtags: { field: null, max: null },
    link: "field",
    auto: { text: false, image: true, slides: true, video: true },
    sources: ["pinterest", "params", "openapi", "pinBuilder"],
  },
  linkedin: {
    name: "LinkedIn",
    bundleType: "LINKEDIN",
    text: true,
    image: true,
    // Up to 10 images a post; images, videos and documents are not mixed (limits, linkedin).
    slides: { mode: "multi_image", perPost: 10, max: 10 },
    // 3 s - 30 min, 2 GB (limits, linkedin).
    video: { maxSeconds: 1800, minSeconds: 3, maxMb: 2000 },
    // mediaItems altText for images only; on a video or document it is a 400 (linkedin).
    altText: { image: "mediaItems", video: null, max: 4086 },
    boards: false,
    captionMax: 3000,
    titleMax: null,
    hashtags: { field: null, max: null },
    link: "inline",
    auto: { text: true, image: true, slides: true, video: true },
    sources: ["limits", "linkedin", "openapi"],
  },
  x: {
    name: "X",
    bundleType: "TWITTER",
    text: true,
    image: true,
    // 4 images a post (limits, twitter); data.TWITTER.thread takes up to 25 more posts, each with uploadIds (openapi).
    slides: { mode: "thread", perPost: 4, max: 4 * 26 },
    // 140 s on Free and Basic accounts, 512 MB (twitter).
    video: { maxSeconds: 140, minSeconds: 1, maxMb: 512 },
    // mediaItems altText up to 1,000, images only (openapi).
    altText: { image: "mediaItems", video: null, max: 1000 },
    boards: false,
    captionMax: 280,
    titleMax: null,
    hashtags: { field: null, max: 2 },
    link: "strip",
    auto: { text: true, image: true, slides: true, video: true },
    sources: ["limits", "twitter", "openapi"],
  },
  threads: {
    name: "Threads",
    bundleType: "THREADS",
    text: true,
    image: true,
    // 0-10 images and/or videos a post (limits, threads).
    slides: { mode: "multi_image", perPost: 10, max: 10 },
    // No length in bundle.social's pages; Threads' own: 5 minutes, 1 GB (threadsVideo).
    video: { maxSeconds: 300, minSeconds: 1, maxMb: 1000 },
    // mediaItems altText for images (threads).
    altText: { image: "mediaItems", video: null, max: 1000 },
    boards: false,
    captionMax: 500,
    titleMax: null,
    hashtags: { field: null, max: 1 },
    link: "inline",
    auto: { text: true, image: true, slides: true, video: true },
    sources: ["limits", "threads", "threadsVideo"],
  },
  bluesky: {
    name: "Bluesky",
    bundleType: "BLUESKY",
    text: true,
    image: true,
    // 0-4 files a post (limits, bluesky); no thread field and comments carry no media (openapi, comments).
    slides: { mode: "first_only", perPost: 4, max: 4 },
    // No length in bundle.social's pages; Bluesky's own: 3 minutes, 100 MB (blueskyVideo).
    video: { maxSeconds: 180, minSeconds: 1, maxMb: 100 },
    // videoAlt only, up to 10,000 (openapi, bluesky); no per-image alt field.
    altText: { image: null, video: "videoAlt", max: 10000 },
    boards: false,
    captionMax: 300,
    titleMax: null,
    // tags: up to 8, without "#" (bluesky, openapi).
    hashtags: { field: "tags", max: 8 },
    link: "inline",
    auto: { text: true, image: true, slides: true, video: true },
    sources: ["limits", "bluesky", "openapi", "comments", "blueskyVideo"],
  },
  reddit: {
    name: "Reddit",
    bundleType: "REDDIT",
    text: true,
    image: false,
    slides: null,
    video: null,
    altText: { image: null, video: null, max: 0 },
    boards: false,
    captionMax: 4000,
    titleMax: 300,
    hashtags: { field: null, max: 0 },
    link: "inline",
    auto: { text: true, image: false, slides: false, video: false },
    sources: ["params"],
  },
  quora: {
    name: "Quora",
    bundleType: null,
    text: true,
    image: false,
    slides: null,
    video: null,
    altText: { image: null, video: null, max: 0 },
    boards: false,
    captionMax: 4000,
    titleMax: null,
    hashtags: { field: null, max: 0 },
    link: "inline",
    auto: { text: false, image: false, slides: false, video: false },
    // No API: nothing to check; posted by hand only.
    sources: [],
  },
};

/* ------------------------------------------------------------- switches */

/**
 * The Admin switches (platform_controls; a missing row is OFF), on Admin ->
 * Social posting. Off, everything is sent exactly as before 2026-12-12.
 *  - social_formats_v2: slides go to Instagram, Facebook, Pinterest (since 22 Dec 2026), LinkedIn, Threads, X,
 *    Bluesky and YouTube (a slideshow Short) - no longer TikTok - and videos to
 *    Bluesky and Threads too;
 *  - pinterest_alt_text: the Pin's alt text (written by the AI with the post) and the
 *    board picker in Review & publish, and the alt text sent with every Pin.
 */
export const SOCIAL_FORMATS_CONTROL_KEY = "social_formats_v2";
export const PINTEREST_ALT_CONTROL_KEY = "pinterest_alt_text";
export const SOCIAL_FORMAT_CONTROL_KEYS = [SOCIAL_FORMATS_CONTROL_KEY, PINTEREST_ALT_CONTROL_KEY] as const;
export type SocialFormatControlKey = (typeof SOCIAL_FORMAT_CONTROL_KEYS)[number];

export type SocialFormatSwitches = { formatsV2: boolean; pinterestAlt: boolean };
export const SWITCHES_OFF: SocialFormatSwitches = { formatsV2: false, pinterestAlt: false };

/* ------------------------------------------------------------ platforms */

/** Slides before 2026-12-12: the three carousel platforms. */
const LEGACY_SLIDE_PLATFORMS = ["instagram", "tiktok", "facebook"] as const;
/**
 * Slides from 2026-12-12 (Daniel: "remove TikTok"), in the order the window
 * shows them - the client's own list of 22 Dec 2026: Instagram, Facebook,
 * Pinterest (a carousel Pin of the first 5), YouTube (a slideshow Short), X,
 * Bluesky, LinkedIn, Threads.
 */
const SLIDE_PLATFORMS_V2 = ["instagram", "facebook", "pinterest", "youtube", "x", "bluesky", "linkedin", "threads"] as const;

/**
 * The networks that take slides only since the switch (2026-12-16): offered
 * in the window and in the settings, and used automatically once the customer
 * ticks them for slides - never because they were ticked for videos
 * (lib/video/setting-marks.ts chosenFor).
 */
export const TICKED_SLIDE_PLATFORMS = ["pinterest", "youtube", "x", "bluesky", "linkedin", "threads"] as const;

/** The platforms a set of slides is offered for. */
export function slidePlatforms(formatsV2: boolean): readonly CapabilityPlatform[] {
  return formatsV2 ? SLIDE_PLATFORMS_V2 : LEGACY_SLIDE_PLATFORMS;
}

/** The video platforms that are new with the switch: until it is on they are not offered anywhere. */
export const NEW_VIDEO_PLATFORMS = ["threads", "bluesky"] as const;

/** Whether a video platform is offered (the new ones only with the switch on). */
export function videoPlatformOffered(platform: string, formatsV2: boolean): boolean {
  return formatsV2 || !(NEW_VIDEO_PLATFORMS as readonly string[]).includes(platform);
}

/** Whether slides can go to a platform (automatically or by hand). */
export function takesSlides(platform: string, formatsV2: boolean): boolean {
  return (slidePlatforms(formatsV2) as readonly string[]).includes(platform);
}

/* ---------------------------------------------------------------- slides */

export type SlideSplit = {
  /** The pictures in the post itself. */
  first: string[];
  /** The rest, a reply each (X's thread), in order. */
  replies: string[][];
  /** Pictures that cannot go automatically: the customer posts them by hand (Bluesky past 4). */
  manual: string[];
};

/**
 * How a platform's post carries the slides: all of them in one post, the
 * first `perPost` and the rest as a thread (X), or the first `perPost` and the
 * rest by hand (Bluesky: no thread through bundle.social). Never more than the
 * platform's maximum: what is over it is left for the manual tab.
 */
export function splitSlides<T>(platform: CapabilityPlatform, slides: readonly T[]): { first: T[]; replies: T[][]; manual: T[] } {
  const spec = CAPABILITIES[platform].slides;
  if (!spec) return { first: [], replies: [], manual: [...slides] };
  const kept = slides.slice(0, spec.max);
  const over = slides.slice(spec.max);
  if (spec.mode === "slideshow") return { first: kept, replies: [], manual: over };
  const first = kept.slice(0, spec.perPost);
  const rest = kept.slice(spec.perPost);
  if (spec.mode === "thread") {
    const replies: T[][] = [];
    for (let at = 0; at < rest.length; at += spec.perPost) replies.push(rest.slice(at, at + spec.perPost));
    return { first, replies, manual: over };
  }
  return { first, replies: [], manual: [...rest, ...over] };
}

/**
 * The largest picture a slide is sent as (lib/video/slide-pictures.ts), from
 * SOURCES.limits: Facebook 4 MB, LinkedIn and X 5 MB, Instagram and Threads
 * 8 MB, and no wider than Threads' 1440 px - one set for them all. Bluesky takes
 * about 1 MB a picture (errors.md: "BSKY:400 ... 1 Mb max"), so it has its own.
 * A little under each limit, as they are counted in more than one way.
 */
export const PICTURE_LIMITS = {
  shared: { maxBytes: 3_800_000, maxWidth: 1440 },
  bluesky: { maxBytes: 950_000, maxWidth: 1440 },
} as const;

/* ------------------------------------------------------------- slideshow */

/** A slideshow Short (YouTube): each slide this long, with a short cross-fade between them, at the Shorts size. */
export const SLIDESHOW = { secondsPerSlide: 3, fadeSeconds: 0.5, width: 1080, height: 1920, fps: 30 } as const;

/**
 * When each slide starts and how long the whole slideshow is: every slide is
 * shown SLIDESHOW.secondsPerSlide, the next fading in over the last
 * fadeSeconds of it (so the total is count x seconds - (count - 1) x fade).
 */
export function slideshowTiming(count: number, seconds: number = SLIDESHOW.secondsPerSlide, fade: number = SLIDESHOW.fadeSeconds): { starts: number[]; totalSeconds: number } {
  const n = Math.max(0, Math.floor(count));
  if (n === 0) return { starts: [], totalSeconds: 0 };
  const step = seconds - fade;
  const starts = Array.from({ length: n }, (_, index) => Number((index * step).toFixed(3)));
  return { starts, totalSeconds: Number((n * seconds - (n - 1) * fade).toFixed(3)) };
}

/* -------------------------------------------------------------- Pinterest */

/** Pinterest's longest alt text (SOURCES.pinterest). */
export const ALT_TEXT_MAX = 500;

export type AltTextProblem = "empty" | "too_long" | "has_link";

/** Tidies an alt text as typed: one line, single spaces, at most ALT_TEXT_MAX characters. */
export function cleanAltText(raw: string | null | undefined): string {
  const text = (raw ?? "").replace(/\s+/g, " ").trim();
  return [...text].slice(0, ALT_TEXT_MAX).join("");
}

/** What is wrong with an alt text as typed, or null. A link is not a description of a picture. */
export function altTextProblem(raw: string | null | undefined): AltTextProblem | null {
  const text = (raw ?? "").replace(/\s+/g, " ").trim();
  if (!text) return "empty";
  if ([...text].length > ALT_TEXT_MAX) return "too_long";
  if (/\bhttps?:\/\/|\bwww\./i.test(text)) return "has_link";
  return null;
}

/**
 * The alt text a Pin is sent with: the one written or edited for it, else a
 * plain description from its title (what RepGet sent before, and what an older
 * post without an AI alt text still gets).
 */
export function pinAltText(altText: string | null | undefined, fallback: string | null | undefined): string | null {
  const own = altText && !altTextProblem(altText) ? cleanAltText(altText) : "";
  if (own) return own;
  const plain = cleanAltText((fallback ?? "").replace(/\*/g, ""));
  return plain || null;
}

/**
 * Pinterest's pin builder with the Pin filled in: the picture, where it
 * leads and its description (SOURCES.pinBuilder: /pin/create/button/ with
 * url, media and description). Without a picture the builder cannot fill
 * anything, so it opens empty.
 */
export function pinBuilderUrl(pin: { media: string | null; link: string | null; description: string }): string {
  if (!pin.media) return "https://www.pinterest.com/pin-creation-tool/";
  const params = new URLSearchParams();
  if (pin.link) params.set("url", pin.link);
  params.set("media", pin.media);
  params.set("description", [...pin.description.trim()].slice(0, 500).join(""));
  return `https://www.pinterest.com/pin/create/button/?${params.toString()}`;
}
