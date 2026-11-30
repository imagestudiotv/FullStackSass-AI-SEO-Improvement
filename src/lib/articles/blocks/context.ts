import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { businessSheets, websites } from "@/lib/db/schema";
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
 * The logo is the one the customer uploaded for their videos
 * (video_settings.logo_url, "The customer's logo"); RepGet stores no other.
 * Without one the graphic has no logo - never a favicon fetched from their
 * site, which would be tiny and blurry at this size.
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
  const [sheet, extras, video] = none
    ? [null, { google: null, market: null }, null]
    : await Promise.all([businessFactsFor(websiteId), sheetExtras(websiteId), settings.graphic ? readVideoSettings(websiteId) : null]);
  const listing = extras.google?.listing ?? null;
  return {
    settings,
    brandName: text(site.brandName, 120) ?? text(listing?.name, 120) ?? site.domain.replace(/^www\./, ""),
    brandColor: normalHex(site.brandColor),
    logoUrl: video?.logoUrl && /^https:\/\//i.test(video.logoUrl) ? video.logoUrl : null,
    language: site.language,
    facts: (sheet?.facts ?? []).map((fact: BusinessFact) => ({ kind: fact.kind, text: fact.text })),
    area: extras.market?.area ?? text(extras.google?.city, 120),
    country: extras.market?.country ?? site.country,
    googleAddress: text(listing?.address, 300),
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
