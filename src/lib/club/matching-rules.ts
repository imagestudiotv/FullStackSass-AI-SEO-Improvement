import { languageCode } from "@/lib/keywords/variants";

import { WORLDWIDE } from "./countries";
import { fold } from "./network-search-rules";
import { cleanOpenTo, type OpenToKey } from "./post-kinds";

/**
 * Business Match (16 Dec 2026 design, #discovery): who could work well with
 * a business, from what both say about themselves. Four facts count, and
 * each one that does is a reason the page can state:
 *
 *  - fields that complement each other (4 points): a category is put in one
 *    or more FIELDS by its words, and COMPLEMENTS says which fields often
 *    work together;
 *  - the same thing both are open to - partnerships, collaborations,
 *    affiliates, networking (2 points each, 4 at most). "New clients" does
 *    not count: two businesses looking for clients is not a match;
 *  - the same country (2) and the same website language (1).
 *
 * The first or the second is needed: the same country alone is no match. No
 * AI, no hidden score. Pure.
 */

export const FIELDS = ["visual", "marketing", "software", "retail", "hospitality", "events", "property", "health", "professional", "education", "trades"] as const;
export type Field = (typeof FIELDS)[number];

/** How a category's words (without accents, in the Network's languages) name a field; each at the start of a word, "x$" a whole one. */
const FIELD_WORDS: Record<Field, readonly string[]> = {
  visual: ["photo", "foto", "film", "video", "cinema", "design", "diseno", "grafi", "graphi", "creativ", "kreativ", "illustrat", "ilustr", "animat", "branding"],
  marketing: ["marketing", "seo$", "advertis", "publicid", "pubblicit", "publicit", "werbung", "social media", "media$", "copywrit", "public relations"],
  software: ["software", "saas", "app$", "apps$", "web$", "web dev", "website", "technolog", "tehnolog", "tecnolog", "tech$", "informat", "cloud", "ai$", "it services", "hosting", "digital product"],
  retail: ["shop", "store", "ecommerce", "e commerce", "commerce", "comert", "retail", "boutique", "fashion", "moda$", "mode$", "jewel", "gioiell", "bijout", "bijuter", "joyer", "schmuck", "clothing", "magazin", "tienda", "negozi", "handel", "furniture", "cosmetic"],
  hospitality: ["hotel", "hospitality", "restaurant", "ristorant", "travel", "touris", "turism", "viagg", "viaj", "voyage", "reise", "bar$", "cafe", "catering", "food", "villa", "vacation", "accommodation", "cazare"],
  events: ["event", "wedding", "nunt", "matrimon", "boda", "mariage", "hochzeit", "conference", "entertainment", "music"],
  property: ["real estate", "immobil", "inmobil", "imobil", "property", "architect", "arhitect", "arquitect", "architett", "construc", "construct", "costruz", "interior", "renovat"],
  health: ["health", "healthcare", "sanit", "gesund", "sanat", "medic", "dental", "dentist", "clinic", "beauty", "wellness", "fitness", "sport", "spa$", "pharma", "farmac"],
  professional: ["legal", "law$", "lawyer", "avocat", "abogad", "avvocat", "anwalt", "account", "contab", "comptab", "steuer", "financ", "finanz", "insur", "asigur", "consult", "beratung", "recruit", "human resources"],
  education: ["educat", "educa", "school", "scoala", "scuola", "escuela", "ecole", "schule", "training", "course", "coaching", "universit"],
  trades: ["cleaning", "curaten", "plumb", "electric", "repair", "reparat", "automotive", "car$", "cars$", "garage", "garden", "transport", "logist", "moving"],
};

/** Fields that often work together; read in both directions. */
const COMPLEMENTS: readonly (readonly [Field, Field])[] = [
  ["visual", "marketing"],
  ["visual", "software"],
  ["visual", "retail"],
  ["visual", "hospitality"],
  ["visual", "events"],
  ["visual", "property"],
  ["marketing", "software"],
  ["marketing", "retail"],
  ["marketing", "hospitality"],
  ["marketing", "events"],
  ["marketing", "property"],
  ["marketing", "health"],
  ["marketing", "professional"],
  ["marketing", "education"],
  ["marketing", "trades"],
  ["software", "retail"],
  ["software", "hospitality"],
  ["software", "health"],
  ["software", "professional"],
  ["software", "education"],
  ["hospitality", "events"],
  ["property", "professional"],
  ["property", "trades"],
];

export function fieldsOf(category: string | null | undefined): Field[] {
  const text = ` ${fold(category).replace(/[^a-z0-9]+/g, " ").trim()} `;
  return FIELDS.filter((field) => FIELD_WORDS[field].some((word) => text.includes(word.endsWith("$") ? ` ${word.slice(0, -1)} ` : ` ${word}`)));
}

export function complementary(a: string | null | undefined, b: string | null | undefined): boolean {
  const [mine, theirs] = [fieldsOf(a), fieldsOf(b)];
  // The same field in both: colleagues or competitors, not complements.
  if (mine.some((field) => theirs.includes(field))) return false;
  return COMPLEMENTS.some(([x, y]) => (mine.includes(x) && theirs.includes(y)) || (mine.includes(y) && theirs.includes(x)));
}

export type MatchFacts = { category: string | null; country: string | null; openTo: unknown; language: string | null };

export type MatchReason =
  | { kind: "fields"; mine: string; theirs: string }
  | { kind: "open"; keys: OpenToKey[] }
  | { kind: "country"; country: string }
  /** The language's two-letter code. */
  | { kind: "language"; language: string };

const OTHER_LANGUAGES: Record<string, string> = {
  ro: "ro", romanian: "ro", romana: "ro", pt: "pt", portuguese: "pt", nl: "nl", dutch: "nl", pl: "pl", polish: "pl", uk: "uk", ukrainian: "uk", ru: "ru", russian: "ru",
};

/** A website's stored language ("Italian", "it", "it-IT") as a code; null when it is not one we know. */
export function websiteLanguage(language: string | null | undefined): string | null {
  return languageCode(language) ?? OTHER_LANGUAGES[fold(language).trim().split(/[-_\s(]/)[0]] ?? null;
}

const countryKey = (country: string | null) => {
  const value = fold(country).trim();
  return value && value !== fold(WORLDWIDE) ? value : null;
};

/** Why two businesses match, strongest first; [] when they do not. */
export function matchReasons(mine: MatchFacts, theirs: MatchFacts): MatchReason[] {
  const reasons: MatchReason[] = [];
  if (mine.category?.trim() && theirs.category?.trim() && complementary(mine.category, theirs.category)) reasons.push({ kind: "fields", mine: mine.category.trim(), theirs: theirs.category.trim() });
  const others = cleanOpenTo(theirs.openTo);
  const open = cleanOpenTo(mine.openTo).filter((key) => key !== "new_clients" && others.includes(key));
  if (open.length) reasons.push({ kind: "open", keys: open });
  if (reasons.length === 0) return [];
  const country = countryKey(mine.country);
  if (country && country === countryKey(theirs.country)) reasons.push({ kind: "country", country: theirs.country!.trim() });
  const language = websiteLanguage(mine.language);
  if (language && language === websiteLanguage(theirs.language)) reasons.push({ kind: "language", language });
  return reasons;
}

export function matchScore(reasons: readonly MatchReason[]): number {
  return reasons.reduce((sum, reason) => sum + (reason.kind === "fields" ? 4 : reason.kind === "open" ? Math.min(4, reason.keys.length * 2) : reason.kind === "country" ? 2 : 1), 0);
}
