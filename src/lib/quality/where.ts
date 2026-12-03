import { MARKETS, MARKET_GLOBAL } from "@/lib/websites/markets";

/**
 * "Where are your customers?", read as a market: a country RepGet offers
 * (named in any of the six dashboard languages, or in English), "everywhere"
 * in any of them, or else a place - a city or region - kept as the
 * customer wrote it.
 */

const REGIONS: Record<string, string> = {
  IT: "Italy", ES: "Spain", FR: "France", DE: "Germany", NL: "Netherlands", PT: "Portugal", PL: "Poland",
  GB: "United Kingdom", IE: "Ireland", US: "United States", CA: "Canada", AU: "Australia",
};

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[.,;!?]+$/g, "").replace(/\s+/g, " ").trim();

let names: Map<string, string> | null = null;

/** Country names in English, Spanish, French, Italian, German and Romanian, folded, to the stored English name. */
function countryNames(): Map<string, string> {
  if (names) return names;
  names = new Map();
  for (const market of MARKETS) if (market.value !== MARKET_GLOBAL) names.set(fold(market.value), market.value);
  for (const locale of ["en", "es", "fr", "it", "de", "ro"]) {
    const display = new Intl.DisplayNames([locale], { type: "region" });
    for (const [code, value] of Object.entries(REGIONS)) {
      const name = display.of(code);
      if (name) names.set(fold(name), value);
    }
  }
  for (const [alias, value] of Object.entries({ uk: "United Kingdom", usa: "United States", "u.s.": "United States", us: "United States", england: "United Kingdom" })) {
    names.set(alias, value);
  }
  return names;
}

const WIDELY = /\b(everywhere|worldwide|world ?wide|global(ly)?|international(ly)?|online|all over|ovunque|tutto il mondo|in tutto il mondo|internazionale|todo el mundo|en todo el mundo|en linea|partout|monde entier|dans le monde entier|en ligne|weltweit|uberall|international|peste tot|in toata lumea|in intreaga lume|la nivel mondial|la nivel international|pe internet)\b/;

export function parseWhere(answer: string): { country: string | null; area: string | null; servesWidely: boolean } {
  const text = fold(answer);
  if (!text) return { country: null, area: null, servesWidely: false };
  const servesWidely = WIDELY.test(text);
  const known = countryNames();
  const whole = known.get(text);
  if (whole) return { country: whole, area: null, servesWidely };
  // "Milan, Italy" / "Milano e Lombardia, Italia": a country at the end names the market, the rest is the area.
  const parts = text.split(/,|\s-\s/).map((p) => p.trim()).filter(Boolean);
  const last = parts.length > 1 ? known.get(parts[parts.length - 1]) : undefined;
  if (last) return { country: last, area: answer.split(/,|\s-\s/).slice(0, -1).join(",").trim().slice(0, 120) || null, servesWidely };
  return { country: null, area: servesWidely ? null : answer.trim().slice(0, 120), servesWidely };
}
