import { effectiveMarket, labsMarket, type MarketIssue } from "@/lib/providers/dataforseo-markets";

/** The Google market a website's searches are read in, on the safer article rules. */
export type SearchMarket = {
  location: string;
  language: string;
  /** Set when these are another country's figures, as there are none for the website's own market: why. */
  substituteFor: MarketIssue | null;
};

/**
 * The website's own market, else the same language in its largest market,
 * marked as a substitute; null when there is none in its language. Never the
 * United States for want of a country or a language.
 *
 * A language RepGet's list does not name ("Ukrainian") is still the website's
 * own where Google has figures for it in the website's country.
 */
export function searchMarket(site: { country: string | null; language: string | null }, inferred: Parameters<typeof effectiveMarket>[1] = null): SearchMarket | null {
  const market = effectiveMarket(site, inferred);
  if (market.pair) return { ...market.pair, substituteFor: null };
  if (market.substitute) return { ...market.substitute, substituteFor: market.issue };
  if (!market.country || !market.language) return null;
  const own = labsMarket(market.country, market.language);
  return own.fallback === null ? { location: own.location, language: own.language, substituteFor: null } : null;
}
