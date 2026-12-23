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
  // Google Business Profile is no longer a channel (config.ts RETIRED_CHANNELS).
  "maps.app.goo.gl": "other",
  "maps.google.com": "other",
  "g.page": "other",
};

/** The channel a link belongs to; a website nobody knows is an article (the design's classify). */
export function channelOf(href: string): ImpactChannel {
  const url = new URL(href);
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const under = (domain: string) => host === domain || host.endsWith(`.${domain}`);
  if (host === "repget.com" && (/^\/(?:[a-z]{2}\/)?(?:network|community|post)(?:\/|$)/i.test(url.pathname) || url.pathname.includes("/@"))) return "network";
  if (/^google\.[a-z.]+$/.test(host) && url.pathname.startsWith("/maps")) return "other";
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

const DIGITS = /^\d{5,25}$/;
const FACEBOOK_ID = /^(?:\d{5,25}|pfbid[A-Za-z0-9]{10,80})$/;
const REDDIT_ID = /^[a-z0-9]{3,12}$/;
const BLUESKY_KEY = /^[a-z0-9]{5,20}$/;

/** The parts of an address's path, decoded. */
function pathParts(url: URL): string[] {
  return url.pathname
    .split("/")
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    });
}

/** The part after one of these words in a path. */
const after = (parts: readonly string[], words: readonly string[]): string[] =>
  parts.flatMap((part, at) => (words.includes(part.toLowerCase()) && parts[at + 1] ? [parts[at + 1]] : []));

/**
 * A platform's short link (lnkd.in, pin.it, vm.tiktok.com, fb.watch,
 * facebook.com/share/...): it opens the post, but has none of the post's id,
 * so a connected account's numbers can never be matched to it (Daniel, 22 Dec
 * 2026: a LinkedIn row stayed N/A). Adding one is refused for the platforms
 * RepGet reads (manage.ts), with how to copy the full address.
 */
export function isShortPostLink(raw: string | null | undefined): boolean {
  const href = publicUrl(raw);
  if (!href) return false;
  const url = new URL(href);
  const host = url.hostname.toLowerCase().replace(/^(?:www|m|web)\./, "");
  const first = pathParts(url)[0]?.toLowerCase() ?? "";
  if (["lnkd.in", "pin.it", "vm.tiktok.com", "vt.tiktok.com", "fb.watch"].includes(host)) return true;
  if (host === "tiktok.com" && first === "t") return true;
  return (host === "facebook.com" || host === "fb.com") && first === "share";
}

/**
 * The keys a post of a connected platform is known by (docs/impact.md,
 * "Connected accounts"): its id or code, read from the address people copy
 * from the browser. The same post written another way shares a key with it.
 * Empty: not a post's full address (a profile, a short link like
 * vm.tiktok.com or pin.it, another website).
 */
export function postKeys(channel: ImpactChannel, raw: string | null | undefined): string[] {
  const href = publicUrl(raw);
  if (!href) return [];
  const url = new URL(href);
  const host = url.hostname.toLowerCase().replace(/^(?:www|m|mobile|web|mbasic|old|new|np)\./, "");
  const parts = pathParts(url);
  const keys = (() => {
    switch (channel) {
      case "instagram": {
        const code = instagramCode(href);
        return code ? [code] : [];
      }
      case "tiktok":
        // /@name/video/123, /@name/photo/123, /embed/v2/123.
        return host === "tiktok.com" ? [...after(parts, ["video", "photo", "v2"]), ...after(parts, ["v"]).map((part) => part.replace(/\.html$/, ""))].filter((id) => DIGITS.test(id)) : [];
      case "threads":
        // /@name/post/CODE, /t/CODE.
        return host === "threads.net" || host === "threads.com" ? after(parts, ["post", "t"]).filter((code) => POST_CODE.test(code)) : [];
      case "pinterest":
        // /pin/123/ and /pin/some-title--123/, on every country's Pinterest.
        return /^(?:[a-z]{2}\.)?pinterest\.[a-z.]+$/.test(host) ? after(parts, ["pin"]).map((pin) => pin.replace(/^.*--/, "")).filter((id) => DIGITS.test(id)) : [];
      case "reddit":
        // /r/name/comments/abc123/title, /comments/abc123, redd.it/abc123.
        if (host === "redd.it") return parts.slice(0, 1).map((id) => id.toLowerCase()).filter((id) => REDDIT_ID.test(id));
        return host === "reddit.com" ? after(parts, ["comments"]).map((id) => id.toLowerCase()).filter((id) => REDDIT_ID.test(id)) : [];
      case "bluesky":
        // /profile/name/post/3kabc.
        return host === "bsky.app" ? after(parts, ["post"]).map((key) => key.toLowerCase()).filter((key) => BLUESKY_KEY.test(key)) : [];
      case "linkedin": {
        // /feed/update/urn:li:activity:123, /posts/name_title-activity-123-AbCd, /posts/name_activity-123-AbCd, /embed/feed/update/urn:li:share:123.
        if (host !== "linkedin.com") return [];
        const path = parts.join("/");
        return [...path.matchAll(/urn:li:(?:activity|share|ugcPost):(\d{5,25})/gi), ...path.matchAll(/(?:^|[-_/])(?:activity|share|ugcPost)-(\d{5,25})(?:-|$|\/)/gi)].map((match) => match[1]);
      }
      case "facebook": {
        // /page/posts/123 or pfbid..., /page/videos/title/123, /reel/123, /watch?v=123, permalink.php?story_fbid=..., photo.php?fbid=...
        if (host !== "facebook.com" && host !== "fb.com") return [];
        const words = after(parts, ["posts", "videos", "reel", "reels", "permalink"]);
        const videoTitle = parts.flatMap((part, at) => (part.toLowerCase() === "videos" && parts[at + 2] ? [parts[at + 2]] : []));
        const query = ["story_fbid", "fbid", "v"].map((name) => url.searchParams.get(name) ?? "");
        return [...words, ...videoTitle, ...query].filter((id) => FACEBOOK_ID.test(id));
      }
      default:
        return [];
    }
  })();
  return [...new Set(keys)];
}

/** The keys of a post bundle.social imported: from its address, and from the platform's own id where people's links carry it. */
export function importedKeys(channel: ImpactChannel, permalink: string | null | undefined, externalId: string | null | undefined): string[] {
  const link = String(permalink ?? "").trim();
  // Reddit gives the path only.
  const absolute = link.startsWith("/") && channel === "reddit" ? `https://www.reddit.com${link}` : link;
  const keys = postKeys(channel, absolute);
  const id = String(externalId ?? "").trim();
  if (id) {
    if ((channel === "tiktok" || channel === "pinterest") && DIGITS.test(id)) keys.push(id);
    if (channel === "reddit") {
      const own = id.toLowerCase().replace(/^t3_/, "");
      if (REDDIT_ID.test(own)) keys.push(own);
    }
    if (channel === "bluesky") {
      const own = /app\.bsky\.feed\.post\/([a-z0-9]+)$/i.exec(id)?.[1]?.toLowerCase();
      if (own && BLUESKY_KEY.test(own)) keys.push(own);
    }
    if (channel === "linkedin") for (const match of id.matchAll(/urn:li:(?:activity|share|ugcPost):(\d{5,25})/gi)) keys.push(match[1]);
    if (channel === "facebook") {
      // A Page's post is "pageId_postId".
      const own = id.includes("_") ? id.slice(id.lastIndexOf("_") + 1) : id;
      if (FACEBOOK_ID.test(own)) keys.push(own);
    }
  }
  return [...new Set(keys)];
}

/**
 * The moment a LinkedIn post was made, from one of its numbers: an activity,
 * share or ugcPost id carries it in its top bits (id >> 22 = ms since 1970).
 * Null for a number that is not such an id.
 */
export function linkedinIdTime(id: string): number | null {
  if (!/^\d{15,25}$/.test(id)) return null;
  const ms = Number(BigInt(id) >> BigInt(22));
  // 2010 to 2100: anything else is not one of these ids.
  return ms > 1_262_304_000_000 && ms < 4_102_444_800_000 ? ms : null;
}

/** How close a link's post time must be to an imported post's. */
export const LINKEDIN_TIME_WINDOW_MS = 5_000;

/**
 * A LinkedIn link no key matched (Daniel, 23 Dec 2026): the link people copy
 * has the post's activity number, while the connected account can give the
 * same post by another number (share, ugcPost). Both carry the moment the
 * post was made, and bundle.social gives when it was published, so the post
 * made at the same moment is the one. Only when exactly one post of the
 * connected account is that close; otherwise none.
 */
export function linkedinByTime<T>(linkKeys: readonly string[], posts: readonly { item: T; permalink: string | null; externalId: string | null; publishedAt?: string | null }[], windowMs: number = LINKEDIN_TIME_WINDOW_MS): T | null {
  const wanted = linkKeys.map(linkedinIdTime).filter((ms): ms is number => ms !== null);
  if (wanted.length === 0) return null;
  const near = posts.filter((post) => {
    const published = post.publishedAt ? Date.parse(post.publishedAt) : NaN;
    const times = [...importedKeys("linkedin", post.permalink, post.externalId).map(linkedinIdTime), Number.isFinite(published) ? published : null].filter((ms): ms is number => ms !== null);
    return times.some((ms) => wanted.some((want) => Math.abs(ms - want) <= windowMs));
  });
  return near.length === 1 ? near[0].item : null;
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
