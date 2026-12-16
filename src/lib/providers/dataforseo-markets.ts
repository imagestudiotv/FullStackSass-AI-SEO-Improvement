import { SUPPORTED_LANGUAGES, normalizeLanguage } from "@/lib/websites/languages";

/**
 * The country and language pairs DataForSEO Labs has keyword data for, and how
 * to pick one when a website's own pair is not among them.
 *
 * WHY. Labs rejects any other pair outright - "40501 Invalid Field:
 * 'language_name'" - and it only knows a country's own languages. Italy is
 * Italian only; English exists for 27 countries. So imagestudio.com, an
 * Italian studio writing in English, failed at this call on every keyword
 * research run, and its plan was built from AI-suggested terms with no search
 * volume or difficulty at all.
 *
 * The website profile is NOT restricted to these pairs, deliberately: the same
 * language setting decides what language articles are written in, and "an
 * Italian business writing in English" is a perfectly good profile. Only the
 * keyword lookup needs a pair Labs accepts.
 *
 * SNAPSHOT of /v3/dataforseo_labs/locations_and_languages, taken 2026-09-25.
 * DataForSEO adds markets rarely; a missing new one only means a fallback
 * where the real pair would have worked, never a failed request.
 */
const LABS_MARKETS: Record<string, string[]> = {
  "Albania": ["Albanian"],
  "Algeria": ["French","Arabic"],
  "Angola": ["Portuguese"],
  "Argentina": ["Spanish"],
  "Armenia": ["Armenian"],
  "Australia": ["English"],
  "Austria": ["German"],
  "Azerbaijan": ["Azeri"],
  "Bahrain": ["Arabic"],
  "Bangladesh": ["Bengali"],
  "Belgium": ["French","Dutch","German"],
  "Bolivia": ["Spanish"],
  "Bosnia and Herzegovina": ["Bosnian"],
  "Brazil": ["Portuguese"],
  "Bulgaria": ["Bulgarian"],
  "Burkina Faso": ["French"],
  "Cambodia": ["English"],
  "Cameroon": ["French"],
  "Canada": ["English","French"],
  "Chile": ["Spanish"],
  "Colombia": ["Spanish"],
  "Costa Rica": ["Spanish"],
  "Cote d'Ivoire": ["French"],
  "Croatia": ["Croatian"],
  "Cyprus": ["Greek","English"],
  "Czechia": ["Czech"],
  "Denmark": ["Danish"],
  "Ecuador": ["Spanish"],
  "Egypt": ["Arabic","English"],
  "El Salvador": ["Spanish"],
  "Estonia": ["Estonian"],
  "Finland": ["Finnish"],
  "France": ["French"],
  "Germany": ["German"],
  "Ghana": ["English"],
  "Greece": ["Greek","English"],
  "Guatemala": ["Spanish"],
  "Hong Kong": ["English","Chinese (Traditional)"],
  "Hungary": ["Hungarian"],
  "India": ["English","Hindi"],
  "Indonesia": ["English","Indonesian"],
  "Ireland": ["English"],
  "Israel": ["Hebrew","Arabic"],
  "Italy": ["Italian"],
  "Japan": ["Japanese"],
  "Jordan": ["Arabic"],
  "Kazakhstan": ["Russian"],
  "Kenya": ["English"],
  "Latvia": ["Latvian"],
  "Lithuania": ["Lithuanian"],
  "Malaysia": ["English","Malay"],
  "Malta": ["English"],
  "Mexico": ["Spanish"],
  "Moldova": ["Romanian"],
  "Monaco": ["French"],
  "Morocco": ["Arabic","French"],
  "Myanmar (Burma)": ["English"],
  "Netherlands": ["Dutch"],
  "New Zealand": ["English"],
  "Nicaragua": ["Spanish"],
  "Nigeria": ["English"],
  "North Macedonia": ["Macedonian"],
  "Norway": ["Norwegian (Bokmål)"],
  "Pakistan": ["English","Urdu"],
  "Panama": ["Spanish"],
  "Paraguay": ["Spanish"],
  "Peru": ["Spanish"],
  "Philippines": ["English","Tagalog"],
  "Poland": ["Polish"],
  "Portugal": ["Portuguese"],
  "Romania": ["Romanian"],
  "Saudi Arabia": ["Arabic","English"],
  "Senegal": ["French"],
  "Serbia": ["Serbian"],
  "Singapore": ["English","Chinese (Simplified)"],
  "Slovakia": ["Slovak"],
  "Slovenia": ["Slovenian"],
  "South Africa": ["English"],
  "South Korea": ["Korean"],
  "Spain": ["Spanish"],
  "Sri Lanka": ["English"],
  "Sweden": ["Swedish"],
  "Switzerland": ["German","French","Italian"],
  "Taiwan": ["Chinese (Traditional)"],
  "Thailand": ["Thai"],
  "Tunisia": ["Arabic"],
  "Turkiye": ["Turkish"],
  "Ukraine": ["Ukrainian","Russian"],
  "United Arab Emirates": ["Arabic","English"],
  "United Kingdom": ["English"],
  "United States": ["English","Spanish"],
  "Uruguay": ["Spanish"],
  "Venezuela": ["Spanish"],
  "Vietnam": ["English","Vietnamese"],};

/**
 * Where a language's keywords are looked up when the website's own country
 * does not offer it: the largest search market for that language, which for a
 * business writing in a foreign language is usually the audience it is
 * writing for - an Italian wedding studio writing in English is selling to
 * American and British couples.
 */
const LANGUAGE_HOME: Record<string, string> = {
  English: "United States",
  Spanish: "Spain",
  French: "France",
  German: "Germany",
  Portuguese: "Brazil",
  Italian: "Italy",
  Dutch: "Netherlands",
  Polish: "Poland",
  // Without it the first country listed with the language won, which was Moldova.
  Romanian: "Romania",
  Arabic: "Saudi Arabia",
};

export type LabsMarket = {
  location: string;
  language: string;
  /** Why the website's own pair was not used, or null when it was. */
  fallback: string | null;
};

const canonical = (value: string, options: string[]) =>
  options.find((option) => option.toLowerCase() === value.trim().toLowerCase());

const foldCountry = (name: string) =>
  name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^\p{L}]+/gu, " ").trim();

/** Names people use that no list of country names has. */
const COUNTRY_NICKNAMES: Record<string, string> = {
  usa: "United States", "u s a": "United States", "u s": "United States", america: "United States", "the united states": "United States",
  "united states of america": "United States", uk: "United Kingdom", "u k": "United Kingdom", "great britain": "United Kingdom", britain: "United Kingdom",
  england: "United Kingdom", scotland: "United Kingdom", wales: "United Kingdom", holland: "Netherlands", "the netherlands": "Netherlands",
  "czech republic": "Czechia", turkey: "Turkiye", "hong kong sar china": "Hong Kong", uae: "United Arab Emirates", "ivory coast": "Cote d'Ivoire",
};

let countryNames: Map<string, string> | null = null;

/** Every name of a listed country in the nine article languages, and its two-letter code, folded. Built once, on first use. */
function countriesByName(): Map<string, string> {
  if (countryNames) return countryNames;
  const listed = new Map(Object.keys(LABS_MARKETS).map((name) => [foldCountry(name), name]));
  const names = new Map([...listed, ...Object.entries(COUNTRY_NICKNAMES)]);
  const namesIn = (tag: string) => new Intl.DisplayNames([tag], { type: "region", fallback: "none" });
  const english = namesIn("en");
  const others = ["es", "fr", "it", "de", "pt", "nl", "pl", "ro"].map(namesIn);
  const letters = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"];
  for (const code of letters.flatMap((first) => letters.map((second) => first + second))) {
    const name = names.get(foldCountry(english.of(code) ?? ""));
    if (!name) continue;
    names.set(code.toLowerCase(), name);
    for (const language of others) {
      const translated = foldCountry(language.of(code) ?? "");
      if (translated && !names.has(translated)) names.set(translated, name);
    }
  }
  countryNames = names;
  return names;
}

/** The listed country behind "Germany", "Deutschland", "DE" or "UK"; undefined when it is none of them. */
function listedCountry(value: string): string | undefined {
  return canonical(value, Object.keys(LABS_MARKETS)) ?? countriesByName().get(foldCountry(value));
}

/** The language's largest market: where its searches are looked up when the business's own country has none. */
function homeOf(language: string): string | undefined {
  return LANGUAGE_HOME[language] ?? Object.keys(LABS_MARKETS).find((name) => LABS_MARKETS[name].includes(language));
}

const listedLanguage = (value: string) =>
  canonical(normalizeLanguage(value) ?? value, [...new Set(Object.values(LABS_MARKETS).flat())]);

/**
 * The pair to send to Labs for a website's country and language.
 *
 * In order: the website's own pair; the same language in its home market; the
 * website's country in its own first language; English in the United States.
 * Every result is a pair Labs accepts.
 */
export function labsMarket(country: string, language: string): LabsMarket {
  const location = listedCountry(country);
  const lang = listedLanguage(language);

  if (location && lang && LABS_MARKETS[location].includes(lang)) {
    return { location, language: lang, fallback: null };
  }

  if (lang) {
    const home = homeOf(lang);
    if (home && LABS_MARKETS[home]?.includes(lang)) {
      return {
        location: home,
        language: lang,
        fallback: `${lang} keywords are not available for ${country}; using ${home}`,
      };
    }
  }

  if (location) {
    return {
      location,
      language: LABS_MARKETS[location][0],
      fallback: `${language} keywords are not available anywhere; using ${location}'s own language`,
    };
  }

  return {
    location: "United States",
    language: "English",
    fallback: `${country} / ${language} is not a supported market; using United States / English`,
  };
}

/** Why a business has no search data of its own market. Fixed words, for the pipeline events and the customer's notice. */
export type MarketIssue =
  /** No country: the business chose "all countries", or nobody knows it yet. */
  | "no_country"
  /** No article language, or one RepGet does not write in. */
  | "no_language"
  /** A country Google data is not offered for. */
  | "country_unlisted"
  /** A listed country without data in this language: English in Germany. */
  | "pair_unsupported";

type Pair = { location: string; language: string };

export type EffectiveMarket = {
  /** Where the business sells, as set: the owner's word before what was read on the site. */
  country: string | null;
  area: string | null;
  servesWidely: boolean;
  /** The language its articles are written in. Never changed to fit the search data. */
  language: string | null;
  /** The market whose search data describes this business; null when there is none. */
  pair: Pair | null;
  /**
   * Set only together with `issue`: the same language in its largest market.
   * Good for ideas and wording. Its volumes and rankings are another
   * country's, so whoever uses it says so.
   */
  substitute: Pair | null;
  issue: MarketIssue | null;
};

/**
 * THE one place that decides a website's market (ticket of 2026-12-16). The
 * country, the area and the article language are separate facts: an Italian
 * studio may write in English. The website's own settings win over the market
 * the analysis read (`inferred`, the facts sheet), and a pair without data is
 * reported, never replaced by the United States without a word - which is what
 * labsMarket, still used where the safer rules are off, does for English.
 */
export function effectiveMarket(
  site: { country: string | null; language: string | null },
  inferred: { country: string | null; area: string | null; language: string | null; servesWidely: boolean } | null = null,
): EffectiveMarket {
  const text = (value: string | null | undefined) => value?.trim() || null;
  const named = text(site.country) ?? text(inferred?.country);
  const location = named ? listedCountry(named) : undefined;
  const spoken = text(site.language) ?? text(inferred?.language);
  const language = spoken ? normalizeLanguage(spoken) : null;
  const written = SUPPORTED_LANGUAGES.some((entry) => entry.value === language) ? language : null;
  const base = {
    country: location ?? named,
    area: text(inferred?.area),
    servesWidely: inferred?.servesWidely ?? false,
    language: written ?? spoken,
  };
  if (!written) return { ...base, pair: null, substitute: null, issue: "no_language" };
  if (location && LABS_MARKETS[location].includes(written)) return { ...base, pair: { location, language: written }, substitute: null, issue: null };
  const home = homeOf(written);
  return {
    ...base,
    pair: null,
    substitute: home ? { location: home, language: written } : null,
    issue: !named ? "no_country" : location ? "pair_unsupported" : "country_unlisted",
  };
}
