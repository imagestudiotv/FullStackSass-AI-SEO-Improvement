import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";

import { findLinks, HASHTAG, textPieces } from "./linkify";
import { mentionRanges } from "./mention-rules";
import { videoStill } from "./post-video";

export { HASHTAG };

/**
 * The feed's post rules, pure and browser-safe (the composer, the server
 * and the tests all read them): the background palette, the text limits per
 * mode, the media limits, the poll editor's check, the "See more" cut, a
 * post's topics, its addresses and its share links and embed code. Ported
 * from repget-network-rewards-edition.html (BG_OPTIONS, composeModal,
 * selectComposerMedia, pollDraftValid, postCopy, postTopics, shareToChannel,
 * shareEmbedCode).
 */

/** Text limits: a normal post, a post with background, a poll question (design composeModal `limit`). */
export const POST_TEXT_MAX = 3000;
export const BACKGROUND_TEXT_MAX = 500;
export const POLL_TEXT_MAX = 300;

/**
 * A post's photos (Daniel, 12 Dec 2026: "more than one photo"): up to 10,
 * photos OR one video, never both - until 22 Dec 2026, when the list took
 * videos too (NETWORK_POST_MAX_VIDEOS below).
 */
export const NETWORK_POST_MAX_IMAGES = 10;
/**
 * The photo a member may choose: images only, up to 20 MB (a phone's
 * original). The browser shrinks it first (POST_IMAGE_COMPRESS: WebP, the
 * longest side 2048 px) so the upload stays far under Vercel's 4.5 MB
 * request limit; the server accepts at most POST_IMAGE_UPLOAD_MAX_BYTES.
 */
export const POST_IMAGE_MAX_BYTES = 20 * 1024 * 1024;
export const POST_IMAGE_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;
export const POST_IMAGE_COMPRESS = { edge: 2048, quality: 0.85 } as const;
/** Stored as WebP (sharp): the photo at most 1600 px on its longest side (q80), a 1080 px copy of a larger one (16 Dec 2026, lib/images/small-copy.ts) and a 640 px thumbnail (q75) for the feed. */
export const POST_IMAGE_MAX_WIDTH = 1600;
export const POST_IMAGE_MIDDLE_EDGE = 1080;
export const POST_IMAGE_THUMB_EDGE = 640;
export const POST_IMAGE_ALT_MAX = 300;

/**
 * Photos and videos in the same post (Daniel, 22 Dec 2026): the list holds
 * up to NETWORK_POST_MAX_IMAGES items in the order chosen, at most
 * NETWORK_POST_MAX_VIDEOS of them videos. Both are numbers Daniel may change.
 */
export const NETWORK_POST_MAX_VIDEOS = 2;

/**
 * One stored item of a post's list (club_post_images): a photo, or (22 Dec
 * 2026, `kind` "video") a video, whose `thumbUrl` and size are its still's,
 * read from the video's own address (post-video.ts videoStill). No `kind`
 * is a photo, as every item before 22 Dec 2026.
 */
export type PostImage = { url: string; thumbUrl: string | null; width: number | null; height: number | null; alt: string | null; kind?: "photo" | "video" };

/** Whether an item of a post's list is a video. */
export function isVideoItem(image: Pick<PostImage, "kind"> | null | undefined): boolean {
  return image?.kind === "video";
}

/** The first photo of a list (club_posts.image_url keeps it; a video's address never goes there). */
export function firstPhoto<T extends Pick<PostImage, "kind">>(images: readonly T[] | null | undefined): T | null {
  return (images ?? []).find((image) => !isVideoItem(image)) ?? null;
}

/** A video file of ours ends in one of the accepted types (lib/video/storage.ts names them). */
const VIDEO_FILE = /\.(?:mp4|mov|webm)(?:[?#].*)?$/i;

/** The longest side of a photo after shrinking to `edge` (never enlarged): the browser's and the server's resize. */
export function fitWithin(width: number, height: number, edge: number): { width: number; height: number } {
  if (!(width > 0) || !(height > 0)) return { width: 0, height: 0 };
  const scale = Math.min(1, edge / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * A picture inside a frame of another shape (width / height), nothing cut off: the frame's size and where the picture
 * goes. A video's own cover (19 Dec 2026) gets the video's shape, so the player does not change size when it starts.
 */
export function frameAround(width: number, height: number, shape: number, edge: number): { width: number; height: number; x: number; y: number; w: number; h: number } {
  const full = { width: Math.max(width, height * shape), height: Math.max(height, width / shape) };
  const frame = fitWithin(Math.round(full.width), Math.round(full.height), edge);
  const scale = frame.width / full.width;
  const w = Math.min(frame.width, Math.round(width * scale));
  const h = Math.min(frame.height, Math.round(height * scale));
  return { ...frame, x: Math.round((frame.width - w) / 2), y: Math.round((frame.height - h) / 2), w, h };
}

/**
 * The photos of a post, cleaned: addresses kept as given (the caller checks
 * they are ours), at most `max` (NETWORK_POST_MAX_IMAGES), sizes positive
 * whole numbers or null, alt text one line of up to 300 characters.
 * A video item (22 Dec 2026) must be a video file; its still and size are
 * read from its address, never taken from the browser; at most
 * NETWORK_POST_MAX_VIDEOS of them.
 */
export function cleanPostImages(value: unknown, max: number = NETWORK_POST_MAX_IMAGES): PostImage[] | null {
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value)) return null;
  if (value.length > max) return null;
  const out: PostImage[] = [];
  for (const raw of value) {
    const item = (raw ?? {}) as Record<string, unknown>;
    const url = String(item.url ?? "").trim();
    if (!/^https?:\/\//i.test(url)) return null;
    const alt = String(item.alt ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, POST_IMAGE_ALT_MAX);
    if (item.kind === "video") {
      if (!VIDEO_FILE.test(url)) return null;
      const still = videoStill(url);
      out.push({ url, thumbUrl: still?.url ?? null, width: still?.width ?? null, height: still?.height ?? null, alt: alt || null, kind: "video" });
      continue;
    }
    if (item.kind !== undefined && item.kind !== null && item.kind !== "photo") return null;
    const thumb = String(item.thumbUrl ?? "").trim();
    const size = (n: unknown) => (Number.isFinite(Number(n)) && Number(n) > 0 && Number(n) < 100000 ? Math.round(Number(n)) : null);
    out.push({ url, thumbUrl: /^https?:\/\//i.test(thumb) ? thumb : null, width: size(item.width), height: size(item.height), alt: alt || null });
  }
  if (out.filter(isVideoItem).length > NETWORK_POST_MAX_VIDEOS) return null;
  return out;
}

/**
 * How the feed lays a post's photos out (Daniel, 12 Dec 2026, natural
 * layout): one photo whole at its own proportions, whatever they are
 * (16 Dec 2026: a tall one was cropped), at most SINGLE_MAX_HEIGHT px high
 * on a quiet background; two side by side; three as one large and two small;
 * four or more as a 2 x 2 grid with "+N" on the last tile.
 */
export const SINGLE_MAX_HEIGHT = { desktop: 680, phone: 520 } as const;

/**
 * Whether an edited photo list may be saved with the current limit (1 with
 * Admin's multi-photo switch off, 10 on). Within the limit always; past it
 * only a post's own photos (`existing`, its stored addresses), so a post
 * made while the switch was on can still be edited (text, order, removing a
 * photo, alt text) after it is turned off - but nothing new is added while
 * it is over the limit.
 */
export function editedImagesAllowed(images: readonly PostImage[], limit: number, existing: readonly string[] = []): boolean {
  if (images.length <= limit) return true;
  if (images.length > NETWORK_POST_MAX_IMAGES || images.length > existing.length) return false;
  const kept = new Set(existing);
  return images.every((image) => kept.has(image.url));
}

/** A single photo's own ratio (width / height), never bent; 4:3 until the size of a photo from before sizes were stored is known. */
export function singleRatio(width: number | null | undefined, height: number | null | undefined): number {
  if (!width || !height || width <= 0 || height <= 0) return 4 / 3;
  return width / height;
}

/**
 * The `sizes` of a post's photos: how wide they are drawn, so the browser
 * takes the smallest file that is sharp there (16 Dec 2026). The photos'
 * column is the card less its padding and indents (network-dec16.css): all
 * but 101 px of a phone, about 660 px on a computer, 830 px in the widest
 * layout. A tall single photo is narrower: its height limit by its ratio.
 */
export function photoSizes(kind: "single" | "pair" | "trio" | "grid", index: number, ratio: number): string {
  if (kind === "single") {
    const desktop = Math.round(SINGLE_MAX_HEIGHT.desktop * ratio);
    const phone = Math.round(SINGLE_MAX_HEIGHT.phone * ratio);
    return `(max-width: 740px) min(100vw - 101px, ${phone}px), (max-width: 1050px) min(100vw - 250px, ${desktop}px), (max-width: 1699px) ${Math.min(660, desktop)}px, ${Math.min(830, desktop)}px`;
  }
  if (kind === "trio" && index === 0) return "(max-width: 740px) 66vw, (max-width: 1699px) 440px, 550px";
  if (kind === "trio") return "(max-width: 740px) 33vw, (max-width: 1699px) 220px, 280px";
  return "(max-width: 740px) 50vw, (max-width: 1699px) 330px, 415px";
}

export function galleryLayout(count: number): { kind: "none" | "single" | "pair" | "trio" | "grid"; shown: number; more: number } {
  if (count <= 0) return { kind: "none", shown: 0, more: 0 };
  if (count === 1) return { kind: "single", shown: 1, more: 0 };
  if (count === 2) return { kind: "pair", shown: 2, more: 0 };
  if (count === 3) return { kind: "trio", shown: 3, more: 0 };
  return { kind: "grid", shown: 4, more: count - 4 };
}
/**
 * A post's video: at most 50 MB, MP4 / MOV / WebM - the same limit and types
 * as the customers' clips in the Videos tool (lib/video/storage.ts
 * MAX_CLIP_BYTES, CLIP_TYPES), uploaded straight to storage from the
 * browser. The design leaves the size open.
 */
export const POST_VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const POST_VIDEO_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;
export const VIDEO_NAME_MAX = 120;

/** The report reasons (design report-post), the first is the default; the context is optional. */
export const REPORT_REASONS = ["spam", "misleading", "harassment", "impersonation", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_CONTEXT_MAX = 600;

/**
 * "Post with background": the design's first 14 BG_OPTIONS - plain, then a
 * dark tone and 12 gradients. Stored as a key (bg1..bg13), never as CSS from
 * the browser; plain is "no background".
 */
export const POST_BACKGROUNDS = {
  bg1: "#20242e",
  bg2: "linear-gradient(145deg,#0093cf,#0068a9)",
  bg3: "linear-gradient(145deg,#f65c39,#c91d58)",
  bg4: "linear-gradient(145deg,#7042f5,#4530bb)",
  bg5: "linear-gradient(145deg,#0babb1,#076979)",
  bg6: "linear-gradient(145deg,#18b86b,#087633)",
  bg7: "linear-gradient(145deg,#1b1234,#53137b)",
  bg8: "linear-gradient(145deg,#ed5da3,#a42598)",
  bg9: "linear-gradient(145deg,#db7c00,#a84f00)",
  bg10: "linear-gradient(145deg,#09b5bf,#087696)",
  bg11: "linear-gradient(145deg,#b73ed7,#ba126c)",
  bg12: "linear-gradient(145deg,#d03f39,#912418)",
  bg13: "linear-gradient(145deg,#3389e8,#474ec8)",
} as const;

export type BackgroundKey = keyof typeof POST_BACKGROUNDS;

/** The swatches in order: "" (plain) first, as the design draws them. */
export const BACKGROUND_SWATCHES: readonly ("" | BackgroundKey)[] = ["", ...(Object.keys(POST_BACKGROUNDS) as BackgroundKey[])];

export function isBackgroundKey(value: unknown): value is BackgroundKey {
  return typeof value === "string" && Object.hasOwn(POST_BACKGROUNDS, value);
}

/** The CSS of a stored background key; null for none or an unknown key. */
export function backgroundCss(key: string | null | undefined): string | null {
  return isBackgroundKey(key) ? POST_BACKGROUNDS[key] : null;
}

export type ComposeMode = "normal" | "background" | "poll";

/** The text limit of a composer mode (design: 3000 / 500 background / 300 poll). */
export function textLimit(mode: ComposeMode): number {
  return mode === "poll" ? POLL_TEXT_MAX : mode === "background" ? BACKGROUND_TEXT_MAX : POST_TEXT_MAX;
}

export type PostContentInput = {
  body: string;
  background?: string | null;
  imageUrl?: string | null;
  /** The post's photos in order (12 Dec 2026); when given, imageUrl becomes the first one's address. */
  images?: PostImage[] | null;
  videoUrl?: string | null;
  videoName?: string | null;
  /** The cover chosen for the video (19 Dec 2026); null: the automatic still. */
  videoCoverUrl?: string | null;
};

export type PostContent = { body: string; background: BackgroundKey | null; imageUrl: string | null; videoUrl: string | null; videoName: string | null; videoCoverUrl: string | null; images: PostImage[] };

export type ContentError = "empty" | "too_long" | "background" | "media";

/**
 * A post's content, checked and normalised: text up to 3,000 characters, or
 * empty when a photo or video carries the post; a background post is text
 * only (up to 500) - choosing a background clears any media, as in the
 * design; a list of photos and videos (up to NETWORK_POST_MAX_IMAGES, at most
 * NETWORK_POST_MAX_VIDEOS videos, 22 Dec 2026) OR the Video format's one video.
 */
export function checkPostContent(input: PostContentInput): { ok: true; content: PostContent } | { ok: false; error: ContentError } {
  const body = String(input.body ?? "").replace(/\r\n/g, "\n").trim();
  const rawBackground = String(input.background ?? "").trim();
  if (rawBackground && !isBackgroundKey(rawBackground)) return { ok: false, error: "background" };
  const background = rawBackground ? (rawBackground as BackgroundKey) : null;
  const listed = Array.isArray(input.images) ? input.images.filter((image) => image && String(image.url ?? "").trim()) : [];
  if (listed.length > NETWORK_POST_MAX_IMAGES) return { ok: false, error: "media" };
  const given = cleanPostImages(listed, NETWORK_POST_MAX_IMAGES);
  if (!given) return { ok: false, error: "media" };
  // The first photo of the list (a list of videos only has none).
  const imageUrl = given.length ? (firstPhoto(given)?.url ?? null) : String(input.imageUrl ?? "").trim() || null;
  // A post from before the photo list (one imageUrl) reads as one photo of unknown size.
  const images: PostImage[] = given.length ? given : imageUrl ? [{ url: imageUrl, thumbUrl: null, width: null, height: null, alt: null }] : [];
  const videoUrl = String(input.videoUrl ?? "").trim() || null;
  // Photos and videos mix inside the list (22 Dec 2026); the Video format's one video (with its cover) still stands alone.
  if (videoUrl && images.length) return { ok: false, error: "media" };
  if (background && (images.length || videoUrl)) return { ok: false, error: "media" };
  if (background) {
    if (!body) return { ok: false, error: "empty" };
    if (body.length > BACKGROUND_TEXT_MAX) return { ok: false, error: "too_long" };
  }
  if (!body && !images.length && !videoUrl) return { ok: false, error: "empty" };
  if (body.length > POST_TEXT_MAX) return { ok: false, error: "too_long" };
  const videoName = videoUrl ? String(input.videoName ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, VIDEO_NAME_MAX) || null : null;
  const videoCoverUrl = videoUrl ? String(input.videoCoverUrl ?? "").trim() || null : null;
  return { ok: true, content: { body, background, imageUrl, videoUrl, videoName, videoCoverUrl, images } };
}

/** The poll editor's check (design pollDraftValid): a question, 2-6 filled, distinct (any case) options of up to 100 characters. */
export function pollDraftValid(question: string, options: readonly string[]): boolean {
  const list = options.map((option) => option.trim());
  return (
    question.trim().length > 0 &&
    question.length <= POLL_TEXT_MAX &&
    list.length >= 2 &&
    list.length <= 6 &&
    list.every((option) => option.length > 0 && option.length <= 100) &&
    new Set(list.map((option) => option.toLowerCase())).size === list.length
  );
}

/** Media checks in the browser before an upload (design selectComposerMedia); a photo up to 20 MB, shrunk before it is sent. */
export function mediaProblem(kind: "photo" | "video", file: { type: string; size: number }): "photo" | "video" | "video_size" | null {
  if (kind === "photo") return /^image\//.test(file.type) && file.size <= POST_IMAGE_MAX_BYTES ? null : "photo";
  if (!/^video\//.test(file.type) || !(POST_VIDEO_TYPES as readonly string[]).includes(file.type)) return "video";
  return file.size <= POST_VIDEO_MAX_BYTES ? null : "video_size";
}

/**
 * Where "See more" cuts a post (design postCopy): at 245 characters, or at
 * the 4th line break when there are more than 4, on a word boundary when
 * one is near; null when the whole text shows. Never inside a link
 * (12 Dec 2026): a cut that would fall in one moves to before it, or after
 * it when the link starts the text.
 */
export function previewCut(text: string): number | null {
  let end = Math.min(text.length, 245);
  const breaks = [...text.matchAll(/\n/g)];
  if (breaks.length > 4) end = Math.min(end, breaks[3].index ?? end);
  if (end >= text.length) return null;
  const space = text.lastIndexOf(" ", end);
  if (space > Math.max(30, end - 35)) end = space;
  const inside = [...findLinks(text), ...mentionRanges(text)].find((link) => link.start < end && end < link.end);
  if (inside) end = inside.start > 30 ? inside.start : inside.end;
  if (end >= text.length) return null;
  while (end > 0 && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
  return end;
}

/** A post's topics (design postTopics): its #hashtags (not a "#part" inside a link), de-duplicated ignoring case, in order. */
export function postTopics(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const piece of textPieces(String(text ?? ""))) {
    if (piece.kind !== "tag") continue;
    const topic = piece.topic;
    const key = topic.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(topic);
  }
  return out;
}

/**
 * The topic chips under a post's text: the hashtags behind "See more", and only while they are hidden. A hashtag
 * the text shows is a link in it already and is never repeated below (15 and 19 Dec 2026). `cut`: where the text
 * shown ends (previewCut), null when it shows whole.
 */
export function hiddenTopics(text: string, cut: number | null): string[] {
  if (cut === null) return [];
  const shown = new Set(postTopics(text.slice(0, cut)).map((topic) => topic.toLocaleLowerCase()));
  return postTopics(text).filter((topic) => !shown.has(topic.toLocaleLowerCase()));
}

function prefix(locale: Locale): string {
  return locale === DEFAULT_LOCALE ? "" : `/${locale}`;
}

/** A post's discussion page: /post/<id>, /it/post/<id> (design postPath). */
export function postPath(locale: Locale, id: string): string {
  return `${prefix(locale)}/post/${id}`;
}

/**
 * Whether this address is the post's own discussion page (/post/<id>, /it/post/<id>): deleting
 * the post there leaves for the feed (15 Dec 2026: it stayed on a page that no longer exists);
 * in a list (the feed, a profile) only the card leaves.
 */
export function isPostPage(pathname: string, postId: string): boolean {
  if (!postId) return false;
  return String(pathname ?? "").replace(/\/+$/, "").endsWith(`/post/${postId}`);
}

/** A hashtag's page (design topicLink): the Trending page filtered by it. */
export function topicPath(locale: Locale, topic: string): string {
  return `${prefix(locale)}/network/trending?topic=${encodeURIComponent(topic)}`;
}

/** The public origin share links and embeds point at. */
export const SHARE_ORIGIN = "https://www.repget.com";

/**
 * The absolute public address of a site path, for Share (copy, LinkedIn, Facebook, X, WhatsApp, embed).
 * An address that already is absolute is kept. The profile's Share got "/@handle" and LinkedIn opened
 * share-offsite/?url=%2F%40handle (15 Dec 2026).
 */
export function absoluteShareUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  return `${SHARE_ORIGIN}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}

export type ShareChannel = "gmail" | "linkedin" | "facebook" | "x" | "whatsapp" | "telegram" | "email";

/** The share target of a channel (design shareToChannel). */
export function shareChannelUrl(channel: ShareChannel, url: string, message: string, emailSubject: string): string {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(message.slice(0, 200));
  switch (channel) {
    case "gmail":
      return `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(message.slice(0, 100))}&body=${encodeURIComponent(`${message.slice(0, 500)}\n\n${url}`)}`;
    case "linkedin":
      return `https://www.linkedin.com/sharing/share-offsite/?url=${u}`;
    case "facebook":
      return `https://www.facebook.com/sharer/sharer.php?u=${u}`;
    case "x":
      return `https://twitter.com/intent/tweet?url=${u}&text=${t}`;
    case "whatsapp":
      return `https://wa.me/?text=${encodeURIComponent(`${message.slice(0, 200)}\n${url}`)}`;
    case "telegram":
      return `https://t.me/share/url?url=${u}&text=${t}`;
    case "email":
      return `mailto:?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(`${message.slice(0, 500)}\n\n${url}`)}`;
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

/**
 * The embed code (design shareEmbedCode): a static blockquote with an
 * orange left border, "<Name> on RepGet Network", up to 1,200 characters of
 * the text and a link to the original. Every value is escaped.
 */
export function shareEmbedCode(input: { url: string; name: string; text: string; kind: "post" | "profile"; onNetwork: string; viewLabel: string }): string {
  const { url, name, text, kind } = input;
  return `<blockquote class="repget-network-${kind}" cite="${escapeHtml(url)}" style="border-left:3px solid #ff783d;padding:16px;margin:16px 0;font-family:system-ui,sans-serif;line-height:1.55"><p><strong>${escapeHtml(name)}</strong> ${escapeHtml(input.onNetwork)}</p><p style="white-space:pre-wrap">${escapeHtml(text.slice(0, 1200))}</p><p><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(input.viewLabel)}</a></p></blockquote>`;
}

/** The infinite scroll loads this many posts at a time (design loadFeedBatch). */
export const FEED_BATCH = 5;

/**
 * A feed position gets the ad after it: the first after the `first`-th post
 * (Daniel, 2026-12-11: AD_FIRST = 3, so a short feed shows one), then one
 * every `every` posts (design renderFeedStream) - never after the very last
 * post, except in a short feed that ends before its first ad place: the
 * unit closes it, so every feed with posts carries one (the feed had 6
 * posts and none, because the 5th was the carousel's place).
 */
export function adAfter(index: number, total: number, more: boolean, every: number, first: number = every): boolean {
  const position = index + 1;
  const due = position >= first && (position - first) % every === 0;
  if (due && (more || index < total - 1)) return true;
  return !more && total > 0 && total <= first && index === total - 1;
}

/** "Businesses you might like" comes after this many posts (Daniel, 2026-12-08: "After 5 posts"). */
export const BUSINESSES_AFTER = 5;

/**
 * What follows the post at `index` (0-based, across the whole feed): the
 * businesses carousel once, after the BUSINESSES_AFTER-th post (when there
 * are businesses to show), and the AdSense unit (adAfter) - never both at
 * one place: the unit that would sit with the carousel moves one post down
 * (still never after the very last post).
 */
export function feedSlots(index: number, total: number, more: boolean, every: number, businesses: boolean, first: number = every): { businesses: boolean; ad: boolean } {
  const carousel = businesses && index === BUSINESSES_AFTER - 1;
  const moved = businesses && index === BUSINESSES_AFTER && adAfter(BUSINESSES_AFTER - 1, total, more, every, first) && (more || index < total - 1);
  return { businesses: carousel, ad: (adAfter(index, total, more, every, first) && !carousel) || moved };
}
