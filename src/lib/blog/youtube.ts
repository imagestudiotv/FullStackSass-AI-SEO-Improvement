import type { Locale } from "@/lib/i18n/config";

/**
 * YouTube videos in RepGet's blog posts (client, 2026-12-08). A paragraph
 * holding nothing but a YouTube address - typed, or a link to one - is shown
 * as a player that loads only when pressed (components/blog-blocks/
 * blog-youtube.tsx): YouTube's thumbnail and a play button until then, then
 * the youtube-nocookie player, the one video host the CSP frames
 * (lib/security-headers.ts). Nothing is stored differently: the post keeps
 * its paragraph, so a post without JavaScript, a feed or a search engine
 * still sees the link.
 *
 * Pure (no DOM, no React), shared by the page (server) and the admin
 * editor's preview (browser).
 */

export type YouTubeVideo = { id: string; start: number | null };

const ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"]);

/** "90", "1m30s", "1h2m3s" -> seconds; null for anything else. */
function seconds(value: string | null): number | null {
  if (!value) return null;
  if (/^\d{1,6}s?$/.test(value)) return Number.parseInt(value, 10) || null;
  const parts = /^(?:(\d{1,2})h)?(?:(\d{1,3})m)?(?:(\d{1,5})s)?$/.exec(value);
  if (!parts || !parts[0]) return null;
  const total = Number(parts[1] ?? 0) * 3600 + Number(parts[2] ?? 0) * 60 + Number(parts[3] ?? 0);
  return total > 0 ? total : null;
}

/** The video a YouTube address shows (watch, youtu.be, shorts, embed, live), or null. */
export function youTubeVideo(address: string): YouTubeVideo | null {
  let url: URL;
  try {
    url = new URL(address.trim().replace(/^\/\//, "https://"));
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const host = url.hostname.toLowerCase();
  let id: string | null = null;
  if (host === "youtu.be" || host === "www.youtu.be") {
    id = url.pathname.split("/")[1] ?? null;
  } else if (HOSTS.has(host)) {
    const [, first, second] = url.pathname.split("/");
    if (first === "watch") id = url.searchParams.get("v");
    else if (first === "shorts" || first === "embed" || first === "live" || first === "v") id = second ?? null;
  }
  if (!id || !ID.test(id)) return null;
  return { id, start: seconds(url.searchParams.get("t") ?? url.searchParams.get("start")) };
}

/** The player's address: no-cookie host, starts on the press, no other channels' videos after. */
export function youTubeEmbedUrl(video: YouTubeVideo, lang: string): string {
  const params = new URLSearchParams({ autoplay: "1", playsinline: "1", rel: "0", hl: lang });
  if (video.start) params.set("start", String(video.start));
  return `https://www.youtube-nocookie.com/embed/${video.id}?${params}`;
}

/** YouTube's own thumbnail: hqdefault exists for every video (480x360, letterboxed to 16:9 by object-cover). */
export function youTubePoster(id: string): string {
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

export type BodyPiece = { kind: "html"; html: string } | { kind: "video"; video: YouTubeVideo; title: string | null };

const decode = (text: string) =>
  text
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;|&#160;/g, " ");

/*
  A paragraph that is only a link (its text the link's text, nothing around
  it) or only an address. The body is the sanitiser's output
  (lib/articles/sanitize.ts): attributes double-quoted, entities escaped, no
  nested <a> - so this reads its own well-formed markup, never raw input.
*/
const PARAGRAPH = /<p>\s*(?:<a\s[^>]*?href="([^"]+)"[^>]*>([\s\S]*?)<\/a>|(https?:\/\/[^\s<]+))\s*(?:<br\s*\/?>)?\s*<\/p>/gi;

const CONTAINERS = /<(\/?)(blockquote|ul|ol|li|table|div|figure|aside|section|details)\b[^>]*>/gi;

/** Whether `at` is outside every container element (the body's own level). */
function atTopLevel(html: string, at: number): boolean {
  let depth = 0;
  for (const tag of html.slice(0, at).matchAll(CONTAINERS)) depth += tag[1] ? -1 : 1;
  return depth <= 0;
}

/**
 * The body cut around its video paragraphs, in order. A body with none is
 * one html piece, unchanged.
 */
export function splitYouTube(html: string): BodyPiece[] {
  const pieces: BodyPiece[] = [];
  let last = 0;
  for (const match of html.matchAll(PARAGRAPH)) {
    const [whole, href, inner, bare] = match;
    // Only a paragraph of the body itself: one in a quote, a list, a table or a block stays as it is.
    if (!atTopLevel(html, match.index ?? 0)) continue;
    const address = decode(href ?? bare ?? "");
    const video = youTubeVideo(address);
    if (!video) continue;
    // A link whose words say something (not the address again) names the video.
    const text = inner === undefined ? "" : decode(inner.replace(/<[^>]+>/g, "")).trim();
    const title = text && !/^https?:\/\//i.test(text) ? text : null;
    const at = match.index ?? 0;
    if (at > last) pieces.push({ kind: "html", html: html.slice(last, at) });
    pieces.push({ kind: "video", video, title });
    last = at + whole.length;
  }
  if (last < html.length || pieces.length === 0) pieces.push({ kind: "html", html: html.slice(last) });
  return pieces;
}

/** The player's words, in the post's language. */
export const YOUTUBE_WORDS: Record<Locale, { play: string; playNamed: string; frame: string }> = {
  en: { play: "Play the video", playNamed: "Play the video: {title}", frame: "YouTube video" },
  es: { play: "Reproducir el vídeo", playNamed: "Reproducir el vídeo: {title}", frame: "Vídeo de YouTube" },
  fr: { play: "Lire la vidéo", playNamed: "Lire la vidéo : {title}", frame: "Vidéo YouTube" },
  it: { play: "Riproduci il video", playNamed: "Riproduci il video: {title}", frame: "Video di YouTube" },
  de: { play: "Video abspielen", playNamed: "Video abspielen: {title}", frame: "YouTube-Video" },
  ro: { play: "Redă videoclipul", playNamed: "Redă videoclipul: {title}", frame: "Videoclip YouTube" },
};
