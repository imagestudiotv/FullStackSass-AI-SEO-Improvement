import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";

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

/** A post's photo: images only, at most 2 MB (design selectComposerMedia). */
export const POST_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
/** Stored as WebP, at most this wide (sharp), so a 2 MB photo becomes a few hundred KB. */
export const POST_IMAGE_MAX_WIDTH = 1600;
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
  videoUrl?: string | null;
  videoName?: string | null;
};

export type PostContent = { body: string; background: BackgroundKey | null; imageUrl: string | null; videoUrl: string | null; videoName: string | null };

export type ContentError = "empty" | "too_long" | "background" | "media";

/**
 * A post's content, checked and normalised: text up to 3,000 characters, or
 * empty when a photo or video carries the post; a background post is text
 * only (up to 500) - choosing a background clears any media, as in the
 * design; one photo OR one video.
 */
export function checkPostContent(input: PostContentInput): { ok: true; content: PostContent } | { ok: false; error: ContentError } {
  const body = String(input.body ?? "").replace(/\r\n/g, "\n").trim();
  const rawBackground = String(input.background ?? "").trim();
  if (rawBackground && !isBackgroundKey(rawBackground)) return { ok: false, error: "background" };
  const background = rawBackground ? (rawBackground as BackgroundKey) : null;
  const imageUrl = String(input.imageUrl ?? "").trim() || null;
  const videoUrl = String(input.videoUrl ?? "").trim() || null;
  if (imageUrl && videoUrl) return { ok: false, error: "media" };
  if (background && (imageUrl || videoUrl)) return { ok: false, error: "media" };
  if (background) {
    if (!body) return { ok: false, error: "empty" };
    if (body.length > BACKGROUND_TEXT_MAX) return { ok: false, error: "too_long" };
  }
  if (!body && !imageUrl && !videoUrl) return { ok: false, error: "empty" };
  if (body.length > POST_TEXT_MAX) return { ok: false, error: "too_long" };
  const videoName = videoUrl ? String(input.videoName ?? "").replace(/[\r\n\t]+/g, " ").trim().slice(0, VIDEO_NAME_MAX) || null : null;
  return { ok: true, content: { body, background, imageUrl, videoUrl, videoName } };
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

/** Media checks in the browser before an upload (design selectComposerMedia). */
export function mediaProblem(kind: "photo" | "video", file: { type: string; size: number }): "photo" | "video" | "video_size" | null {
  if (kind === "photo") return /^image\//.test(file.type) && file.size <= POST_IMAGE_MAX_BYTES ? null : "photo";
  if (!/^video\//.test(file.type) || !(POST_VIDEO_TYPES as readonly string[]).includes(file.type)) return "video";
  return file.size <= POST_VIDEO_MAX_BYTES ? null : "video_size";
}

/**
 * Where "See more" cuts a post (design postCopy): at 245 characters, or at
 * the 4th line break when there are more than 4, on a word boundary when
 * one is near; null when the whole text shows.
 */
export function previewCut(text: string): number | null {
  let end = Math.min(text.length, 245);
  const breaks = [...text.matchAll(/\n/g)];
  if (breaks.length > 4) end = Math.min(end, breaks[3].index ?? end);
  if (end >= text.length) return null;
  const space = text.lastIndexOf(" ", end);
  if (space > Math.max(30, end - 35)) end = space;
  while (end > 0 && /[\uD800-\uDBFF]/.test(text[end - 1])) end--;
  return end;
}

export const HASHTAG = /(^|[^\p{L}\p{N}_])#([\p{L}\p{N}_-]{1,30})/gu;

/** A post's topics (design postTopics): its #hashtags, de-duplicated ignoring case, in order. */
export function postTopics(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const match of String(text ?? "").matchAll(HASHTAG)) {
    const topic = match[2];
    const key = topic.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(topic);
  }
  return out;
}

function prefix(locale: Locale): string {
  return locale === DEFAULT_LOCALE ? "" : `/${locale}`;
}

/** A post's discussion page: /post/<id>, /it/post/<id> (design postPath). */
export function postPath(locale: Locale, id: string): string {
  return `${prefix(locale)}/post/${id}`;
}

/** A hashtag's page (design topicLink): the Trending page filtered by it. */
export function topicPath(locale: Locale, topic: string): string {
  return `${prefix(locale)}/network/trending?topic=${encodeURIComponent(topic)}`;
}

/** The public origin share links and embeds point at. */
export const SHARE_ORIGIN = "https://www.repget.com";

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
