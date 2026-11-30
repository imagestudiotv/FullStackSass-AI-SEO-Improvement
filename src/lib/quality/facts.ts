/**
 * The business facts sheet (REPORT.md Step 1.2): what the customer's own site
 * says about the business, each fact with the page it came from.
 *
 * Shared by three parts of the quality work:
 *  - the site reader writes the facts (analysis);
 *  - the topic check reads services and market;
 *  - the article writer uses the facts that fit the topic, and the evidence
 *    check treats them as a source.
 *
 * Stored in business_facts (one row per fact) and business_sheets (one row
 * per website: market, competitors, Google's view), written by the analysis
 * (lib/quality/sheet-store.ts) and edited by the customer on the Profile page.
 * A website the quality v2 analysis never read has an empty sheet, which
 * every reader must handle.
 */
import { asc, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { businessFacts, businessSheets } from "@/lib/db/schema";

export type BusinessFactKind =
  | "service"
  | "package"
  | "price"
  | "location"
  | "years_in_business"
  | "team"
  | "client"
  | "award"
  | "contact"
  | "other";

export type BusinessFact = {
  kind: BusinessFactKind;
  /** One short sentence in the site's language, e.g. "Wedding film packages from €1,900". */
  text: string;
  /** The page it came from; null when typed by the customer. */
  sourceUrl: string | null;
  /** "site": read from the site, not yet checked; "customer": typed or confirmed by the customer. */
  origin: "site" | "customer";
};

/** Where the business sells: what the topic and keyword checks compare against. */
export type BusinessMarket = {
  /** Country name or ISO code, as stored on the website profile. */
  country: string | null;
  /** City or region when the business is local; null when it sells nationally or online. */
  area: string | null;
  /** The site's language, e.g. "Italian". */
  language: string | null;
  /** True when it serves customers far beyond its area (online shop, travel work). */
  servesWidely: boolean;
};

export type BusinessSheet = {
  facts: BusinessFact[];
  market: BusinessMarket | null;
  /** Real local competitors, from Google's view (Step 1.3); empty without it. */
  competitors: { name: string; url: string | null }[];
  updatedAt: Date | null;
};

export const EMPTY_SHEET: BusinessSheet = { facts: [], market: null, competitors: [], updatedAt: null };

export const FACT_KIND_LIST: BusinessFactKind[] = [
  "service", "package", "price", "location", "years_in_business", "team", "client", "award", "contact", "other",
];

/** A stored kind, or "other" for anything unknown. */
export function factKind(value: unknown): BusinessFactKind {
  return FACT_KIND_LIST.includes(value as BusinessFactKind) ? (value as BusinessFactKind) : "other";
}

/** A stored market, checked: anything malformed reads as no market rather than reaching a prompt broken. */
export function readMarket(value: unknown): BusinessMarket | null {
  if (!value || typeof value !== "object") return null;
  const m = value as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const market = { country: text(m.country), area: text(m.area), language: text(m.language), servesWidely: m.servesWidely === true };
  return market.country || market.area || market.language || market.servesWidely ? market : null;
}

/** Stored competitors, checked the same way. */
export function readCompetitors(value: unknown): BusinessSheet["competitors"] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const { name, url } = item as Record<string, unknown>;
    return typeof name === "string" && name.trim() ? [{ name: name.trim(), url: typeof url === "string" && url.trim() ? url.trim() : null }] : [];
  });
}

/** The website's facts sheet: its facts in sheet order, the market and the competitors. Empty when never read. */
export async function businessFactsFor(websiteId: string): Promise<BusinessSheet> {
  const [facts, [sheet]] = await Promise.all([
    db
      .select({ kind: businessFacts.kind, text: businessFacts.text, sourceUrl: businessFacts.sourceUrl, origin: businessFacts.origin, updatedAt: businessFacts.updatedAt })
      .from(businessFacts)
      .where(eq(businessFacts.websiteId, websiteId))
      .orderBy(asc(businessFacts.position), asc(businessFacts.createdAt)),
    db
      .select({ market: businessSheets.market, competitors: businessSheets.competitors, updatedAt: businessSheets.updatedAt })
      .from(businessSheets)
      .where(eq(businessSheets.websiteId, websiteId))
      .limit(1),
  ]);
  if (facts.length === 0 && !sheet) return EMPTY_SHEET;
  const times = [sheet?.updatedAt, ...facts.map((f) => f.updatedAt)].filter((t): t is Date => t instanceof Date);
  return {
    facts: facts.map((f) => ({
      kind: factKind(f.kind),
      text: f.text,
      sourceUrl: f.sourceUrl,
      origin: f.origin === "customer" ? "customer" : "site",
    })),
    market: readMarket(sheet?.market),
    competitors: readCompetitors(sheet?.competitors),
    updatedAt: times.length ? new Date(Math.max(...times.map((t) => t.getTime()))) : null,
  };
}
