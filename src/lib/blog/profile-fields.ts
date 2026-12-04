import type { TeamBadgeRole } from "@/lib/i18n/blog-page-blocks";

/**
 * A blog profile's fields as an administrator types them (Admin -> Blog ->
 * Blog profiles, lib/admin/blog-profiles.ts), checked and cleaned. Pure: no
 * database, so the checks are the same wherever they run.
 */

export const PROFILE_ROLES: readonly TeamBadgeRole[] = ["team", "partner"];
export const PROFILE_NAME_MAX = 80;
export const PROFILE_SLUG_MAX = 60;
const URL_MAX = 500;

export type ProfileFields = {
  name: string;
  slug: string;
  role: TeamBadgeRole;
  /** The founder's profile: its comments say "RepGet Founder" whatever the role (client, 2026-12-04). */
  founder: boolean;
  pictureUrl: string | null;
  linkUrl: string | null;
  sortOrder: number;
  active: boolean;
};

export type ProfileFieldsInput = {
  name?: unknown;
  slug?: unknown;
  role?: unknown;
  founder?: unknown;
  pictureUrl?: unknown;
  linkUrl?: unknown;
  sortOrder?: unknown;
  active?: unknown;
};

/** The future profile page's address part ("Growth Club"): lower-case letters, digits and single hyphens. */
export function isProfileSlug(value: string): boolean {
  return value.length > 0 && value.length <= PROFILE_SLUG_MAX && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value);
}

/** A path on this site ("/images/x.webp"): one leading slash, no scheme, no "//", no "..", no spaces or backslashes. */
function sitePath(value: string): string | null {
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (/[\s\\]/.test(value) || value.split(/[/?#]/).includes("..")) return null;
  return value;
}

/** An absolute http(s) address without credentials, normalised; null for anything else. */
function webAddress(value: string, httpsOnly: boolean): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && (httpsOnly || url.protocol !== "http:")) return null;
  if (url.username || url.password || !url.hostname.includes(".")) return null;
  return url.href;
}

/** The picture: a site path or an https address. Empty is no picture (null); anything else is refused (undefined). */
export function cleanProfilePicture(raw: unknown): string | null | undefined {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (value.length > URL_MAX) return undefined;
  return sitePath(value) ?? webAddress(value, true) ?? undefined;
}

/** Where the name links: a site path or an http(s) address. Empty is no link (null); anything else is refused (undefined). */
export function cleanProfileLink(raw: unknown): string | null | undefined {
  const value = String(raw ?? "").trim();
  if (!value) return null;
  if (value.length > URL_MAX) return undefined;
  return sitePath(value) ?? webAddress(value, false) ?? undefined;
}

/** Every field checked: the cleaned fields, or the first problem in words an administrator reads. */
export function cleanProfileFields(input: ProfileFieldsInput): { ok: true; fields: ProfileFields } | { ok: false; error: string } {
  const name = String(input.name ?? "").trim().replace(/\s+/g, " ");
  if (!name) return { ok: false, error: "Give the profile a name" };
  if (name.length > PROFILE_NAME_MAX) return { ok: false, error: `The name is longer than ${PROFILE_NAME_MAX} characters` };
  const slug = String(input.slug ?? "").trim().toLowerCase();
  if (!isProfileSlug(slug)) return { ok: false, error: "The address name may use only lower-case letters, digits and single hyphens (for example image-studio)" };
  const role = String(input.role ?? "");
  if (!PROFILE_ROLES.includes(role as TeamBadgeRole)) return { ok: false, error: "Choose the label: RepGet team or Partner" };
  const pictureUrl = cleanProfilePicture(input.pictureUrl);
  if (pictureUrl === undefined) return { ok: false, error: "The picture must be a path on this site (/images/...) or an https address" };
  const linkUrl = cleanProfileLink(input.linkUrl);
  if (linkUrl === undefined) return { ok: false, error: "The link must be a path on this site or an http(s) address" };
  const order = Number(input.sortOrder ?? 0);
  if (!Number.isInteger(order) || order < 0 || order > 9999) return { ok: false, error: "The order is a whole number from 0 to 9999" };
  return { ok: true, fields: { name, slug, role: role as TeamBadgeRole, founder: input.founder === true, pictureUrl, linkUrl, sortOrder: order, active: input.active !== false } };
}

/**
 * Where a profile's name leads: its Network profile, /@<handle> (Daniel,
 * 2026-12-04: "when I click on Repget, Image Studio and other names it
 * should open their profile and not the website"), once it has one
 * (lib/club/profiles.ts handlesForBlogProfiles); until then its link.
 */
export function profileHref(profile: { slug: string; linkUrl: string | null; clubHandle?: string | null }): string | null {
  if (profile.clubHandle) return clubProfilePath(profile.clubHandle);
  return profile.linkUrl || null;
}

/** A Network profile's address (lib/club/links.ts profilePath, English: the comment list has no locale). */
export function clubProfilePath(handle: string): string {
  return `/@${handle}`;
}
