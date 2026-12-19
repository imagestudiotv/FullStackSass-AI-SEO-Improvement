import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/config";

import { RESERVED_SLUGS, SLUG_PATTERN, type ReportSection } from "./config";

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

/** An http(s) address without a login in it, tracking parameters removed; null for anything else (javascript:, mailto:, text). */
export function publicUrl(raw: string | null | undefined): string | null {
  const value = String(raw ?? "").trim();
  if (!value || /\s/.test(value)) return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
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
