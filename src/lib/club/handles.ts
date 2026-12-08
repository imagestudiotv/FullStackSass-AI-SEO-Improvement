import { RESERVED_HANDLES } from "./config";

/**
 * Profile handles - the <handle> in repget.com/@<handle> - and which websites
 * get a profile at all. Pure (no database), so the backfill, the dashboard's
 * edit form and the tests agree.
 *
 * A HANDLE is lowercase letters, digits and single hyphens, 2-40 characters,
 * starting and ending with a letter or digit (the database checks the same
 * pattern, club_profiles_handle_check). It comes from the business name
 * ("Image Studio" -> "image-studio"), else the domain's first label.
 */

export const HANDLE_MIN = 2;
export const HANDLE_MAX = 40;
const HANDLE_RE = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

/** Whether a handle may be stored and taken (format, not taken-ness). */
export function isValidHandle(handle: string): boolean {
  return handle.length >= HANDLE_MIN && handle.length <= HANDLE_MAX && HANDLE_RE.test(handle) && !handle.includes("--") && !RESERVED_HANDLES.has(handle);
}

/** "Café Señor & Co." -> "cafe-senor-co"; "" when nothing usable is left. */
export function slugifyHandle(raw: string): string {
  const ascii = String(raw ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+|-+$/g, "");
  return ascii.slice(0, HANDLE_MAX).replace(/-+$/g, "");
}

/** The domain's first label: "www.image-studio.co.uk" -> "image-studio". */
export function domainLabel(domain: string | null | undefined): string {
  const host = String(domain ?? "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/\/.*$/, "")
    .replace(/^www\./, "");
  return host.split(".")[0] ?? "";
}

/** The handle a website asks for: from its business name, else its domain; null when neither gives one. */
export function handleFromName(name: string | null | undefined, domain?: string | null): string | null {
  for (const candidate of [slugifyHandle(name ?? ""), slugifyHandle(domainLabel(domain))]) {
    if (candidate.length >= HANDLE_MIN && !RESERVED_HANDLES.has(candidate)) return candidate;
    // A reserved word still gives a handle with the domain's help below, or a suffix.
    if (candidate.length >= HANDLE_MIN) return `${candidate}-site`;
  }
  return null;
}

/**
 * The first free variant of `base` - base, base-2, base-3... - given the
 * handles already taken. The database's unique index is the final word; a
 * caller that loses a race asks again.
 */
export function allocateHandle(base: string, taken: ReadonlySet<string>): string {
  const clean = isValidHandle(base) ? base : slugifyHandle(base) || "business";
  const root = clean.length >= HANDLE_MIN ? clean : `${clean}-business`;
  if (isValidHandle(root) && !taken.has(root)) return root;
  for (let n = 2; n < 10_000; n += 1) {
    const suffix = `-${n}`;
    const candidate = `${root.slice(0, HANDLE_MAX - suffix.length).replace(/-+$/g, "")}${suffix}`;
    if (isValidHandle(candidate) && !taken.has(candidate)) return candidate;
  }
  throw new Error(`No free handle for ${root}`);
}

/** Words that mark a website as a test, in its name or its domain. */
const TEST_WORDS = /(^|[^a-z])(test|testing|demo|sample|example|asdf|qwerty|dummy|fake|xxx)([^a-z]|$)/i;
const LOCAL_HOSTS = /(^|\.)(localhost|local|test|example|invalid|internal)$|^\d{1,3}(\.\d{1,3}){3}$/i;

/**
 * Social networks and platforms: an address there is a page on someone
 * else's site, not the member's own website (Daniel, 2026-12-08: a
 * "vm.tiktok.com" profile in the directory). The host itself and every
 * subdomain (vm.tiktok.com, m.facebook.com, apps.shopify.com). A shop on
 * its own subdomain of a store builder (name.myshopify.com) is the
 * member's site and stays.
 */
export const PLATFORM_HOSTS: readonly string[] = [
  "facebook.com", "fb.com", "fb.me", "instagram.com", "threads.net", "tiktok.com", "linkedin.com", "lnkd.in",
  "youtube.com", "youtu.be", "x.com", "twitter.com", "t.co", "pinterest.com", "pin.it", "snapchat.com", "reddit.com",
  "tumblr.com", "telegram.org", "t.me", "whatsapp.com", "wa.me", "discord.com", "discord.gg", "twitch.tv", "vimeo.com",
  "shopify.com", "amazon.com", "etsy.com", "ebay.com", "fiverr.com", "upwork.com", "linktr.ee", "bit.ly", "tinyurl.com",
  "google.com", "goo.gl", "g.page", "apple.com", "play.google.com", "medium.com", "github.com", "wikipedia.org",
];

/** Whether a host is a social network or platform (PLATFORM_HOSTS), with or without a subdomain. */
export function isPlatformHost(host: string): boolean {
  const clean = String(host ?? "").trim().toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
  if (!clean) return false;
  return PLATFORM_HOSTS.some((platform) => clean === platform || clean.endsWith(`.${platform}`));
}

/**
 * Whether a website gets a public profile (Daniel: "leave out obvious
 * test/broken ones - status failed, no domain, names like 'test',
 * '<h1>TEST</h1>'"; 2026-12-08: and no social network or platform page).
 */
export function isListableWebsite(site: { domain: string | null; brandName: string | null; status: string }): boolean {
  if (site.status === "failed") return false;
  const domain = String(site.domain ?? "").trim().toLowerCase();
  if (!domain || !domain.includes(".")) return false;
  if (LOCAL_HOSTS.test(domain)) return false;
  if (isPlatformHost(domain.replace(/^https?:\/\//, "").split(/[/?#:]/)[0])) return false;
  const name = String(site.brandName ?? "");
  if (/[<>]/.test(name)) return false;
  if (TEST_WORDS.test(name) || TEST_WORDS.test(domainLabel(domain))) return false;
  return true;
}

/** A website address for a profile: https:// added when missing; null for anything not http(s). */
export function profileWebsiteUrl(raw: string | null | undefined): string | null {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

/** The host shown for a website ("imagestudio.com"). */
export function displayHost(url: string | null | undefined): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** A name's initials for the avatar placeholder ("Mara Chen" -> "MC"). */
export function initialsOf(name: string): string {
  const words = String(name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 1).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

/** One of the design's eight avatar colours (a0-a7), stable per handle. */
export function avatarTone(handle: string): number {
  let hash = 0;
  for (const ch of handle) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return hash % 8;
}
