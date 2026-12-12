/**
 * A profile's social profiles and "other website links" (the design's
 * SOCIAL_PLATFORMS, editSocials, profileModal "links"). Pure and
 * browser-safe: the forms check with these before sending, the server
 * checks again with the same functions.
 */

export const SOCIAL_PLATFORMS = [
  { key: "linkedin", label: "LinkedIn", domains: ["linkedin.com"] },
  { key: "facebook", label: "Facebook", domains: ["facebook.com", "fb.com"] },
  { key: "instagram", label: "Instagram", domains: ["instagram.com"] },
  { key: "x", label: "X", domains: ["x.com", "twitter.com"] },
  { key: "youtube", label: "YouTube", domains: ["youtube.com", "youtu.be"] },
  { key: "tiktok", label: "TikTok", domains: ["tiktok.com"] },
  { key: "threads", label: "Threads", domains: ["threads.net", "threads.com"] },
  { key: "pinterest", label: "Pinterest", domains: ["pinterest.com", "pin.it"] },
  // 12 Dec 2026: Bluesky in the edit form's "Social network links".
  { key: "bluesky", label: "Bluesky", domains: ["bsky.app"] },
] as const;

export type SocialKey = (typeof SOCIAL_PLATFORMS)[number]["key"];
export type Socials = Partial<Record<SocialKey, string>>;
export type ProfileLink = { label: string; url: string };

/** Profile links a plan may have, the website included (the design: Free 4, Pro 8). */
export const PROFILE_LINK_LIMIT = { free: 4, pro: 8 } as const;
export const LINK_LABEL_MAX = 45;
export const URL_MAX = 500;

/** An http(s) address (https:// added when there is no scheme), or null. */
export function safeUrl(raw: string | null | undefined): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (!url.hostname.includes(".") || url.username || url.password) return null;
    const href = url.href;
    return href.length <= URL_MAX ? href : null;
  } catch {
    return null;
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

/** The platform an address belongs to (www.linkedin.com -> linkedin), or null. */
export function socialKeyFor(url: string): SocialKey | null {
  const host = hostOf(url);
  if (!host) return null;
  for (const platform of SOCIAL_PLATFORMS) if (platform.domains.some((domain) => host === domain || host.endsWith(`.${domain}`))) return platform.key;
  return null;
}

/** The edit-socials form: each filled field must be its platform's address. */
export function cleanSocials(input: Record<string, unknown>): { ok: true; socials: Socials } | { ok: false; key: SocialKey } {
  const socials: Socials = {};
  for (const platform of SOCIAL_PLATFORMS) {
    const raw = String(input[platform.key] ?? "").trim();
    if (!raw) continue;
    const url = safeUrl(raw);
    if (!url || socialKeyFor(url) !== platform.key) return { ok: false, key: platform.key };
    socials[platform.key] = url;
  }
  return { ok: true, socials };
}

/** Saved socials read back from the database, keeping only known platforms with valid addresses. */
export function readSocials(value: unknown): Socials {
  if (!value || typeof value !== "object") return {};
  const result = cleanSocials(value as Record<string, unknown>);
  if (result.ok) return result.socials;
  const out: Socials = {};
  for (const platform of SOCIAL_PLATFORMS) {
    const url = safeUrl(String((value as Record<string, unknown>)[platform.key] ?? ""));
    if (url && socialKeyFor(url) === platform.key) out[platform.key] = url;
  }
  return out;
}

export function readLinks(value: unknown): ProfileLink[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => ({ label: String((item as ProfileLink)?.label ?? "").trim().slice(0, LINK_LABEL_MAX), url: safeUrl((item as ProfileLink)?.url) }))
    .filter((item): item is ProfileLink => Boolean(item.label && item.url));
}

/** The textarea's text for saved links: "Label | https://..." per line. */
export function formatLinks(links: ProfileLink[]): string {
  return links.map((link) => `${link.label} | ${link.url}`).join("\n");
}

export type LinksError = { error: "format" } | { error: "limit"; limit: number };

/**
 * The "Other website links" text (older screens): one "Label | https://..."
 * per line, or - 12 Dec 2026, Daniel's pasted list was refused - plain
 * addresses, one or several per line, named from their path
 * (pageNameFromUrl). The website counts as one of the plan's links. A link
 * on a social network fills that platform's empty Socials field instead
 * (the design absorbs them into Socials).
 */
export function parseOtherLinks(
  text: string,
  input: { hasWebsite: boolean; pro: boolean; socials?: Socials },
): ({ ok: true; links: ProfileLink[]; socials: Socials }) | ({ ok: false } & LinksError) {
  const lines = String(text ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const rows: ProfileLink[] = [];
  for (const line of lines) {
    const bar = line.indexOf("|");
    if (bar < 0) {
      const urls = splitPastedUrls(line);
      if (urls.length === 0) return { ok: false, error: "format" };
      for (const url of urls) rows.push({ label: "", url });
      continue;
    }
    const url = safeUrl(line.slice(bar + 1).trim());
    if (!url) return { ok: false, error: "format" };
    rows.push({ label: line.slice(0, bar).trim(), url });
  }
  const result = cleanProfileLinks(rows, input);
  return result.ok ? result : result.error === "limit" ? result : { ok: false, error: "format" };
}

/**
 * Edit profile's "Additional website pages" rows (12 Dec 2026): each a page
 * name and an address; empty rows are skipped, a missing name is made from
 * the address, the plan's limit counts the website as one, and a social
 * network's address fills that platform's empty Socials field instead.
 */
export function cleanProfileLinks(
  rows: readonly { label?: unknown; url?: unknown }[],
  input: { hasWebsite: boolean; pro: boolean; socials?: Socials },
): ({ ok: true; links: ProfileLink[]; socials: Socials }) | ({ ok: false } & (LinksError | { error: "url"; index: number })) {
  const links: ProfileLink[] = [];
  for (const [index, row] of rows.entries()) {
    const rawUrl = String(row?.url ?? "").trim();
    const rawLabel = String(row?.label ?? "").replace(/\s+/g, " ").trim();
    if (!rawUrl && !rawLabel) continue;
    const url = safeUrl(rawUrl);
    if (!url) return { ok: false, error: "url", index };
    links.push({ label: (rawLabel || pageNameFromUrl(url)).slice(0, LINK_LABEL_MAX), url });
  }
  const socials: Socials = { ...(input.socials ?? {}) };
  const kept: ProfileLink[] = [];
  for (const link of links) {
    const key = socialKeyFor(link.url);
    if (key && !socials[key]) socials[key] = link.url;
    else kept.push(link);
  }
  const limit = input.pro ? PROFILE_LINK_LIMIT.pro : PROFILE_LINK_LIMIT.free;
  if (kept.length + (input.hasWebsite ? 1 : 0) > limit) return { ok: false, error: "limit", limit };
  return { ok: true, links: kept, socials };
}

/** Every web address in a pasted text (spaces, commas, semicolons or new lines between them), cleaned. */
export function splitPastedUrls(text: string): string[] {
  return String(text ?? "")
    .split(/[\s,;]+/)
    .map((part) => part.replace(/^[<("'\[]+|[>)"'\].]+$/g, ""))
    .filter((part) => /^(https?:\/\/)?[^\s/]+\.[^\s/]{2,}/i.test(part))
    .map((part) => safeUrl(part))
    .filter((url): url is string => Boolean(url));
}

/**
 * A page's name from its address (Daniel: "/film-production" -> "Film
 * production"): the last part of the path, without a file ending, its
 * dashes and underscores as spaces, the first letter capital; the site's
 * name ("imagestudio.com") for a home page.
 */
export function pageNameFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split("/").filter(Boolean);
    const last = parts.length ? safeDecode(parts[parts.length - 1]) : "";
    const words = last
      .replace(/\.(html?|php|aspx?)$/i, "")
      .replace(/[-_+]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!words) return parsed.hostname.replace(/^www\./, "").slice(0, LINK_LABEL_MAX);
    const name = words.toLowerCase() === words || words.toUpperCase() === words ? words.toLowerCase() : words;
    return (name.charAt(0).toUpperCase() + name.slice(1)).slice(0, LINK_LABEL_MAX);
  } catch {
    return "";
  }
}

function safeDecode(part: string): string {
  try {
    return decodeURIComponent(part);
  } catch {
    return part;
  }
}

function bareHost(url: string | null | undefined): string {
  try {
    return new URL(String(url ?? "")).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Whether an address is on the profile's own website (its host or a subdomain of it, www ignored). */
export function onWebsite(url: string, websiteUrl: string | null | undefined): boolean {
  const site = bareHost(websiteUrl);
  const host = bareHost(url);
  return Boolean(site && host && (host === site || host.endsWith(`.${site}`)));
}

/**
 * The short address shown beside a page's name on the public profile (not
 * the same host seven times, Daniel 12 Dec 2026): its path on the profile's
 * own website ("/film-production"), else host and path; shortened in the
 * middle past `max` characters.
 */
export function shortLinkPath(url: string, websiteUrl: string | null | undefined, max = 34): string {
  let text: string;
  try {
    const parsed = new URL(url);
    const path = `${safeDecode(parsed.pathname)}${parsed.search}`.replace(/\/$/, "") || "/";
    text = onWebsite(url, websiteUrl) ? path : `${parsed.hostname.replace(/^www\./, "")}${path === "/" ? "" : path}`;
  } catch {
    text = url;
  }
  if (text.length <= max) return text;
  const head = Math.ceil((max - 1) * 0.6);
  return `${text.slice(0, head)}…${text.slice(text.length - (max - 1 - head))}`;
}
