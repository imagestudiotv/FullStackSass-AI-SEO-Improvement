import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";

import { CHANNEL_LOOK, IMPACT_CHANNELS, RESERVED_SLUGS, SLUG_PATTERN, type ImpactChannel, type ReportSection } from "./config";

/** RepGet Impact's addresses, and what it does with the addresses people enter. Pure and browser-safe. */

const prefix = (locale: Locale) => (locale === DEFAULT_LOCALE ? "" : `/${locale}`);

/** /impact/hora, /it/impact/hora; `section` opens it on one of the report's sections. */
export function impactPath(locale: Locale, slug: string, section?: ReportSection): string {
  return `${prefix(locale)}/impact/${slug}${section && section !== "overview" ? `?section=${section}` : ""}`;
}

/** /network/impact: the public reports. */
export function impactListPath(locale: Locale, page = 1): string {
  return `${prefix(locale)}/network/impact${page > 1 ? `?page=${page}` : ""}`;
}

/** A name as an address: "HORA • Arta care ne unește" -> "hora-arta-care-ne-uneste". "" when nothing is left of it. */
export function slugFrom(name: string): string {
  return String(name ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 70)
    .replace(/^-+|-+$/g, "");
}

/** The slug to try first; a word the site needs itself, or no usable letter, gets "project" added. */
export function slugBase(name: string): string {
  const slug = slugFrom(name);
  if (!slug) return "project";
  return RESERVED_SLUGS.has(slug) ? `${slug}-project` : slug;
}

export function isImpactSlug(slug: string): boolean {
  return SLUG_PATTERN.test(slug) && !RESERVED_SLUGS.has(slug);
}

/** "RGI-HORA-2026": the reference printed on a report. */
export function referenceBase(name: string, year: number): string {
  const word = slugFrom(name).replaceAll("-", "").slice(0, 12).toUpperCase() || "PROJECT";
  return `RGI-${word}-${year}`;
}

/** Names that are never a public website. Safe for the browser; nothing is looked up. */
const PRIVATE_SUFFIXES = /\.(?:localhost|internal|local|localdomain|home\.arpa|intranet|private|corp|lan|test|invalid)$/;

/** Not a public website: this computer, a private network, a name without a dot, or a bare IP address. */
export function isPrivateHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/, "");
  return !host.includes(".") || host.startsWith("[") || /^[\d.]+$/.test(host) || PRIVATE_SUFFIXES.test(host);
}

/** Parameters that can open something private: access tokens, signatures, sessions, passwords. */
const SECRET_PARAMETER = /^(?:(?:access|auth|id|refresh|session|api|csrf|xsrf|bearer|login|magic|reset|share)?[_-]?token|(?:access|api|secret|private)[_-]?key|apikey|auth(?:orization)?|password|passwd|pwd|secret|client[_-]?secret|session(?:[_-]?id)?|sid|phpsessid|jsessionid|jwt|sig|signature|otp|x-(?:amz|goog)-.+)$/i;

/** Whether a link carries something that should not be in a report. */
export function hasSecret(raw: string | null | undefined): boolean {
  try {
    const url = new URL(String(raw ?? "").trim());
    return [...url.searchParams.keys()].some((key) => SECRET_PARAMETER.test(key)) || /(?:^|[#&])(?:access_token|id_token|token)=/i.test(url.hash);
  } catch {
    return false;
  }
}

/**
 * A link as it is kept: a public address (publicUrl) without secrets.
 * `secret`: something was taken out, so the person is told to check that the
 * link still opens. "https://" may be left out. Null: not a public address.
 */
export function keptLink(raw: string | null | undefined): { url: string; secret: boolean } | null {
  const value = String(raw ?? "").trim();
  if (!value || /\s/.test(value) || (/^[a-z][a-z\d+.-]*:/i.test(value) && !/^https?:\/\//i.test(value) && !/^[^/]+\.[^/]+:\d/.test(value))) return null;
  const href = publicUrl(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  if (!href) return null;
  if (!hasSecret(href)) return { url: href, secret: false };
  const url = new URL(href);
  for (const key of [...url.searchParams.keys()]) if (SECRET_PARAMETER.test(key)) url.searchParams.delete(key);
  if (/token=/i.test(url.hash)) url.hash = "";
  return { url: url.href, secret: true };
}

/** Addresses that are not "<channel>.com". */
const CHANNEL_HOSTS: Record<string, ImpactChannel> = {
  "youtu.be": "youtube",
  "youtube-nocookie.com": "youtube",
  "twitter.com": "x",
  "threads.net": "threads",
  "fb.watch": "facebook",
  "fb.com": "facebook",
  "redd.it": "reddit",
  "bsky.app": "bluesky",
  "bsky.social": "bluesky",
  "pin.it": "pinterest",
  "lnkd.in": "linkedin",
  "maps.app.goo.gl": "google_business",
  "maps.google.com": "google_business",
  "g.page": "google_business",
};

/** The channel a link belongs to; a website nobody knows is an article (the design's classify). */
export function channelOf(href: string): ImpactChannel {
  const url = new URL(href);
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const under = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  if (host === "repget.com" && (/^\/(?:[a-z]{2}\/)?(?:network|community|post)(?:\/|$)/i.test(url.pathname) || url.pathname.includes("/@"))) return "network";
  if (/^google\.[a-z.]+$/.test(host) && url.pathname.startsWith("/maps")) return "google_business";
  if (/^(?:[a-z]+\.)?pinterest\.[a-z.]+$/.test(host)) return "pinterest";
  for (const [domain, channel] of Object.entries(CHANNEL_HOSTS)) if (under(domain)) return channel;
  return IMPACT_CHANNELS.find((channel) => !["network", "google_business", "article", "other"].includes(channel) && under(`${CHANNEL_LOOK[channel].name.toLowerCase()}.com`)) ?? "article";
}

/** A title to start with: the last part of the address as words, else the website's name. */
export function titleFromUrl(href: string): string {
  const url = new URL(href);
  const host = url.hostname.replace(/^www\./, "");
  let word = url.pathname.split("/").filter(Boolean).pop() ?? "";
  try {
    word = decodeURIComponent(word);
  } catch {
    // Kept as it is written.
  }
  word = word.replace(/\.(?:html?|php)$/i, "").replace(/[-_]+/g, " ").trim();
  // "dQw4w9WgXcQ" is an id, not words: the address says more.
  if (!word.includes(" ") && /\d|[a-z][A-Z]/.test(word)) return `${host}${url.pathname.replace(/\/+$/, "")}`.slice(0, 220);
  return (word ? word[0].toUpperCase() + word.slice(1) : host).slice(0, 220);
}

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;

/** The video a YouTube link opens: watch, youtu.be, Shorts, live, embed. Null for a channel, a playlist or another website. */
export function youtubeId(raw: string | null | undefined): string | null {
  const href = publicUrl(raw);
  if (!href) return null;
  const url = new URL(href);
  const host = url.hostname.replace(/^(?:www|m|music)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | null | undefined = null;
  if (host === "youtu.be") id = parts[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") id = ["shorts", "live", "embed", "v"].includes(parts[0] ?? "") ? parts[1] : parts[0] === "watch" ? url.searchParams.get("v") : null;
  return id && VIDEO_ID.test(id) ? id : null;
}

const POST_CODE = /^[A-Za-z0-9_-]{5,40}$/;

/**
 * The post an Instagram link opens, by its code: /p/, /reel/, /reels/, /tv/,
 * also under a username (instagram.com/<name>/p/<code>/). Null for a profile,
 * a story or another website. The same post's links give the same code, so a
 * link typed in Impact meets the permalink bundle.social imported.
 */
export function instagramCode(raw: string | null | undefined): string | null {
  const href = publicUrl(raw);
  if (!href) return null;
  const url = new URL(href);
  const host = url.hostname.toLowerCase().replace(/^(?:www|m)\./, "");
  if (host !== "instagram.com" && host !== "instagr.am") return null;
  const parts = url.pathname.split("/").filter(Boolean);
  const at = parts.findIndex((part) => ["p", "reel", "reels", "tv"].includes(part.toLowerCase()));
  // The kind is first, or second after a username.
  if (at < 0 || at > 1) return null;
  const code = parts[at + 1];
  return code && POST_CODE.test(code) ? code : null;
}

/** An uploaded evidence picture's address on this site; it opens only for who may see it (app/api/impact/evidence). */
export const EVIDENCE_PATH = /^\/api\/impact\/evidence\/([0-9a-f-]{36})\/([0-9a-z-]{8,60}\.webp)$/;

/** A publication's evidence: an https address, or a picture uploaded here. */
export function evidenceOf(raw: string | null | undefined): string | null {
  const value = String(raw ?? "").trim();
  if (EVIDENCE_PATH.test(value)) return value;
  return publicUrl(value);
}

/** An http(s) address of a public website without a login in it, tracking parameters removed; null for anything else (javascript:, mailto:, text, this computer). */
export function publicUrl(raw: string | null | undefined): string | null {
  const value = String(raw ?? "").trim();
  if (!value || /\s/.test(value)) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || isPrivateHost(url.hostname) || value.length > 2000) return null;
    for (const key of [...url.searchParams.keys()]) if (/^utm_|^(?:fbclid|igsh|si)$/i.test(key)) url.searchParams.delete(key);
    return url.href;
  } catch {
    return null;
  }
}

/** The same address written in another way gives the same key, so one link is added to a project once. */
export function urlKey(raw: string | null | undefined): string | null {
  const href = publicUrl(raw);
  if (!href) return null;
  // One video has several addresses: watch, youtu.be, Shorts, live.
  const video = youtubeId(href);
  if (video) return `youtube.com/watch?v=${video}`;
  // And an Instagram post: /p/, /reel/, under the username.
  const post = instagramCode(href);
  if (post) return `instagram.com/p/${post}`;
  const url = new URL(href);
  url.hash = "";
  url.searchParams.sort();
  return `${url.hostname.replace(/^www\./, "")}${url.pathname.replace(/\/+$/, "")}${url.search}`;
}

const POST_ADDRESS = /^\/(?:[a-z]{2}\/)?post\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i;

/** The RepGet Network post an address is, or null. A post linked by hand and collected by its hashtag is one publication. */
export function networkPostIdOf(raw: string | null | undefined): string | null {
  const href = publicUrl(raw);
  if (!href) return null;
  const url = new URL(href);
  if (url.hostname.replace(/^www\./, "") !== "repget.com") return null;
  return POST_ADDRESS.exec(url.pathname)?.[1]?.toLowerCase() ?? null;
}

/** A project's cover: a file of this site or an https address. */
export function coverOf(raw: string | null | undefined): string | null {
  const value = String(raw ?? "").trim();
  if (/^\/(?!\/)[^\s"'()\\]+$/.test(value)) return value;
  const url = publicUrl(value);
  return url?.startsWith("https://") ? url.replace(/["'()\\]/g, (sign) => `%${sign.charCodeAt(0).toString(16)}`) : null;
}
