import { eq, isNotNull } from "drizzle-orm";

import { db } from "@/lib/db";
import { blogPosts, businessSheets, pages, successStories, websites } from "@/lib/db/schema";
import { businessFactsFor, readMarket, type BusinessFact } from "@/lib/quality/facts";
import type { CoverLocal } from "@/lib/images/generate";
import { readVideoSettings } from "@/lib/video/settings";

import { normalHex } from "./look";
import type { PlanFact } from "./plan";

/**
 * What the visual blocks and the local cover read about a website: its
 * three settings (Article Settings, migration 0102, carried on the brief), its name, language and
 * brand colour, its logo, the facts sheet and Google's view of it
 * (business_sheets.google: the Maps listing's address and the city).
 *
 * The logo (graphicLogoUrl): the one the customer uploaded for their videos
 * (video_settings.logo_url, "The customer's logo"), else the business's logo
 * from its customer story, else the site's own logo picture as the audit
 * read it; without any the graphic has no logo - never a favicon fetched
 * from their site, which would be tiny and blurry at this size.
 */

export type BlockSettings = { graphic: boolean; map: boolean; contact: boolean };

export type BlocksContext = {
  settings: BlockSettings;
  brandName: string;
  brandColor: string | null;
  logoUrl: string | null;
  language: string | null;
  facts: PlanFact[];
  /** City or area: the facts sheet's market, else Google's view. */
  area: string | null;
  country: string | null;
  /** The address on the business's Google Maps listing, when Google's view found one. */
  googleAddress: string | null;
  /** The name on that listing: a guarded article uses its address only when it is the business's own. */
  googleName?: string | null;
};

type GoogleStored = { listing?: { name?: unknown; address?: unknown } | null; city?: unknown } | null;

const text = (value: unknown, max: number) => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);

async function sheetExtras(websiteId: string): Promise<{ google: GoogleStored; market: ReturnType<typeof readMarket> }> {
  const [row] = await db
    .select({ google: businessSheets.google, market: businessSheets.market })
    .from(businessSheets)
    .where(eq(businessSheets.websiteId, websiteId))
    .limit(1);
  return { google: (row?.google ?? null) as GoogleStored, market: readMarket(row?.market) };
}


/** A picture's address made absolute against the page it was on; https only (the graphic fetches it), never data:. */
function httpsPicture(src: unknown, base?: string): string | null {
  if (typeof src !== "string" || !src.trim() || /^\s*data:/i.test(src)) return null;
  try {
    const url = new URL(src.trim(), base);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

const bareHost = (value: string | null | undefined): string | null => {
  if (!value) return null;
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
};

/** A picture on the site that names itself a logo: in its file name or its alt text. */
const LOGO_WORD = /(^|[^a-z])logo([^a-z]|$)/i;

/**
 * The logo for the branded graphic, from what RepGet already has - no new
 * request to anyone here (make-graphic.ts fetches the chosen address, as it
 * always has):
 *  1. the logo the customer uploaded for their videos (video_settings.logo_url);
 *  2. the business's logo the team chose for its customer story (Admin ->
 *     Blog "Business", or Admin -> Success stories), matched by the story's
 *     website address;
 *  3. the site's own logo picture, as the audit read the site's pages
 *     (pages.images: a picture whose file name or alt text says "logo"),
 *     the homepage's first;
 *  4. none: the graphic is drawn without a logo.
 * Never the favicon: tiny and blurry at this size. https only.
 */
export async function graphicLogoUrl(websiteId: string, site: { domain: string; url?: string | null; brandName?: string | null }): Promise<string | null> {
  const uploaded = httpsPicture((await readVideoSettings(websiteId)).logoUrl);
  if (uploaded) return uploaded;

  const host = bareHost(site.domain);
  if (host) {
    const [stories, posts] = await Promise.all([
      db.select({ websiteUrl: successStories.websiteUrl, logoUrl: successStories.logoUrl }).from(successStories).where(isNotNull(successStories.logoUrl)),
      db.select({ websiteUrl: blogPosts.businessWebsiteUrl, logoUrl: blogPosts.businessLogoUrl }).from(blogPosts).where(isNotNull(blogPosts.businessLogoUrl)),
    ]);
    for (const story of [...stories, ...posts]) {
      const logo = bareHost(story.websiteUrl) === host ? httpsPicture(story.logoUrl) : null;
      if (logo) return logo;
    }
  }

  const read = await db.select({ url: pages.url, images: pages.images }).from(pages).where(eq(pages.websiteId, websiteId));
  const home = bareHost(site.url ?? site.domain);
  // The homepage first (its path is "/"), then the shortest addresses.
  const ordered = [...read].sort((a, b) => {
    const rank = (url: string) => {
      try {
        const parsed = new URL(url);
        return (parsed.pathname === "/" || parsed.pathname === "" ? 0 : 1) * 10_000 + parsed.pathname.length;
      } catch {
        return 20_000;
      }
    };
    return rank(a.url) - rank(b.url);
  });
  /*
    The business's own logo, not a client's in a "logos" strip: a picture
    whose FILE is named logo, or whose alt text says logo next to the
    business's name or domain. The first such picture of the first page
    (the header's, as a rule) wins.
  */
  const label = (host ?? "").split(".")[0];
  const names = [label, site.brandName ?? ""].map((name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "")).filter((name) => name.length >= 3);
  const namesBusiness = (text: string) => names.some((name) => text.toLowerCase().replace(/[^a-z0-9]+/g, "").includes(name));
  for (const page of ordered) {
    if (home && bareHost(page.url) !== home) continue;
    const images = Array.isArray(page.images) ? (page.images as { src?: unknown; alt?: unknown }[]) : [];
    for (const image of images) {
      const src = typeof image?.src === "string" ? image.src : "";
      const alt = typeof image?.alt === "string" ? image.alt : "";
      const file = src.split(/[?#]/)[0].split("/").pop() ?? "";
      const isLogo = LOGO_WORD.test(file.replace(/[_-]/g, " ")) || (LOGO_WORD.test(alt) && namesBusiness(alt));
      if (!isLogo) continue;
      const logo = httpsPicture(src, page.url);
      if (logo) return logo;
    }
  }
  return null;
}

/**
 * The data for a website's blocks, with the settings the article's brief
 * carries (ArticleBrief articleGraphic, articleMap, articleContactCard);
 * null when the website is gone.
 */
export async function blocksContext(websiteId: string, settings: BlockSettings): Promise<BlocksContext | null> {
  const [site] = await db
    .select({
      brandName: websites.brandName,
      domain: websites.domain,
      url: websites.url,
      language: websites.language,
      country: websites.country,
      brandColor: websites.brandColor,
    })
    .from(websites)
    .where(eq(websites.id, websiteId))
    .limit(1);
  if (!site) return null;

  const none = !settings.graphic && !settings.map && !settings.contact;
  // Nothing switched on: nothing else is read.
  const [sheet, extras, logoUrl] = none
    ? [null, { google: null, market: null }, null]
    : await Promise.all([businessFactsFor(websiteId), sheetExtras(websiteId), settings.graphic ? graphicLogoUrl(websiteId, site) : null]);
  const listing = extras.google?.listing ?? null;
  return {
    settings,
    brandName: text(site.brandName, 120) ?? text(listing?.name, 120) ?? site.domain.replace(/^www\./, ""),
    brandColor: normalHex(site.brandColor),
    logoUrl: logoUrl ?? null,
    language: site.language,
    facts: (sheet?.facts ?? []).map((fact: BusinessFact) => ({ kind: fact.kind, text: fact.text })),
    area: extras.market?.area ?? text(extras.google?.city, 120),
    country: extras.market?.country ?? site.country,
    googleAddress: text(listing?.address, 300),
    googleName: text(listing?.name, 120),
  };
}

/**
 * Where the cover is set and its brand colour (CoverLocal), for a website on
 * the quality switch; null when neither is known - the cover is then made as
 * it is today.
 */
export async function coverLocalFor(websiteId: string): Promise<CoverLocal | null> {
  const [[site], extras] = await Promise.all([
    db.select({ country: websites.country, brandColor: websites.brandColor }).from(websites).where(eq(websites.id, websiteId)).limit(1),
    sheetExtras(websiteId),
  ]);
  if (!site) return null;
  const area = extras.market?.area ?? text(extras.google?.city, 120);
  const country = extras.market?.country ?? site.country;
  const place = area ? [area, country].filter(Boolean).join(", ") : null;
  const brandColor = normalHex(site.brandColor);
  return place || brandColor ? { place, brandColor } : null;
}
