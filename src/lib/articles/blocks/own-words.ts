import type { ExcludedSeller, SellerContext, VerifiedOffer, VoicePlan } from "@/lib/articles/guard-types";
import { sellersNamedIn } from "@/lib/articles/source-policy";
import { personsIn } from "@/lib/articles/voice-plan";

import { comparable, graphicAltText, groundGraphic, type GraphicCandidate, type GraphicSpec } from "./graphic";

/**
 * What a banner, a card or the graphic may say about the business in a
 * guarded article (lib/articles/article-guard.ts): only what the business
 * itself states, in its offers (lib/quality/offers.ts) and its own facts.
 * Pure: no database, no model. Nothing here corrects a text: it is right or
 * it is left out, and the caller uses a plainer line.
 *
 *  - FIGURES: every number is in ONE own statement, with the same currency
 *    or measure and the same qualifier ("from", "up to", a range, "per
 *    person"). A text that gives a price also gives the quantity the price is for.
 *  - CLAIMS: no word about delivery, free, discounts, guarantees, stock,
 *    urgency, a holiday or being the best, unless one own sentence says it -
 *    and then with that sentence's own figures, and never out of a sentence
 *    that denies it ("we do not deliver").
 *  - No other seller's name, and one grammatical person.
 *
 * The article's title and keyword are never a source: a search phrase with
 * "free delivery" in it is what people look for, not what the business does.
 */

export type OwnWords = {
  offers: readonly VerifiedOffer[];
  /** Everything else the business states about itself, one statement each. */
  statements: readonly string[];
  seller: SellerContext | null;
  /** Sellers research found and refused, when known. */
  excluded?: readonly ExcludedSeller[];
  voice: VoicePlan | null;
  language: string | null;
};

/** Lower case, no accents, one kind of dash and apostrophe. */
const fold = (text: string) =>
  comparable(text)
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/ł/g, "l")
    .replace(/ß/g, "ss")
    .replace(/[’‘`´]/g, "'");

/* ----------------------------- figures ----------------------------- */

const CURRENCIES: readonly [code: string, words: string][] = [
  ["eur", "€|eur|euro|euros|eura"],
  ["usd", "us\\$|\\$|usd|dollars?"],
  ["gbp", "£|gbp"],
  ["ron", "lei|leu|ron"],
  ["pln", "zl|zloty|zlotych|zlote|pln"],
  ["chf", "chf"],
  ["kr", "kr|sek|nok|dkk"],
  ["aed", "aed"],
  ["mdl", "mdl"],
  ["pct", "%|percent|per cent|procent|procente|por ciento|pour cent|per cento|prozent|por cento"],
];
const CURRENCY = CURRENCIES.map(([, words]) => words).join("|");
const currencyCode = (written: string) => CURRENCIES.find(([, words]) => new RegExp(`^(?:${words})$`, "u").test(written))?.[0] ?? null;

const AFTER_CURRENCY = new RegExp(`^\\s*(${CURRENCY})(?![\\p{L}\\d])`, "u");
const BEFORE_CURRENCY = new RegExp(`(?:^|[^\\p{L}])(${CURRENCY})\\s*$`, "u");
/** The sign belongs to the number before it: "180 € 200 g". */
const TAKEN_CURRENCY = new RegExp(`\\d\\s*(?:${CURRENCY})\\s+$`, "u");
const MEASURE = /^\s*(kg|gr?|mg|l|ml|cl|cm|mm|m2|m|km|min|h)(?![\p{L}\d])/u;

const JOIN = "(?:-|to|a|bis|do|la|ate|tot)";
const RANGE_BEFORE = new RegExp(`\\d\\s*(?:${CURRENCY})?\\s*${JOIN}\\s*$`, "u");
const RANGE_AFTER = new RegExp(`^\\s*(?:${CURRENCY})?\\s*${JOIN}\\s*(?:${CURRENCY})?\\s*\\d`, "u");
const UP_TO = /(?<!\p{L})(?:up to|pana la|maxim(?:um|o)?|max\.?|hasta|jusqu'a|fino a|bis zu|bis|ate|tot|do|less than|under|sub)\s*$/u;
const FROM = /(?<!\p{L})(?:from|starting (?:at|from)|starts (?:at|from)|de la|incepand (?:de la|cu)|desde|a partir de|des|a partire da|da|dal|ab|vanaf|od|minim(?:um|o)?|min\.?)\s*$/u;
const ABOUT = /(?<!\p{L})(?:about|around|approximately|approx\.?|circa|cca\.?|ca\.?|etwa|environ|aproximativ|aproximadamente|aprox\.?|ongeveer|okolo)\s*$|~\s*$/u;
const PER = /^\s*(?:\/|per|pe|pro|por|par|za|al|alla|a|je|cada|each)\s*(\d*\s?(?:pers|osob|os\b|kg|kilo|g\b|hour|or[ae]\b|hora|heure|stund|uur|godz|h\b|day|zi\b|dia\b|jour|giorn|tag\b|dag\b|dzien|night|noapte|noche|nuit|notte|nacht|noite|noc\b|month|luna|mes\b|mois|mese|monat|maand|mies|mp\b|m2|sqm|km|piece|buc|piez|pezz|stuck|stuk|peca|szt|guest|invitat|invite|gast|year))/u;

type Figure = { n: string; currency: string | null; key: string };

function figuresIn(text: string): Figure[] {
  const t = fold(text);
  return [...t.matchAll(/\d(?:[\d.,]*\d)?/g)].map((match) => {
    const start = t.slice(0, match.index);
    const after = t.slice(match.index + match[0].length);
    const behind = AFTER_CURRENCY.exec(after);
    const ahead = behind || TAKEN_CURRENCY.test(start) ? null : BEFORE_CURRENCY.exec(start);
    const currency = currencyCode(behind?.[1] ?? ahead?.[1] ?? "");
    const before = ahead ? start.slice(0, start.length - ahead[0].length + ahead[0].indexOf(ahead[1]!)) : start;
    const qualifier = RANGE_BEFORE.test(before) || RANGE_AFTER.test(after) ? "range" : UP_TO.test(before) ? "up_to" : FROM.test(before) ? "from" : ABOUT.test(before) ? "about" : "";
    const per = currency ? (PER.exec(behind ? after.slice(behind[0].length) : after)?.[1]?.replace(/\s/g, "").slice(0, 3) ?? "") : "";
    const measure = currency ? "" : (MEASURE.exec(after)?.[1] ?? "");
    return { n: match[0], currency, key: [match[0], currency ?? "", qualifier, per, measure].join("|") };
  });
}

/** Every figure of `text` is in `source` as the source writes it; with a price, the source's quantities are all there too. */
export function figuresFrom(text: string, source: string): boolean {
  const said = figuresIn(text);
  if (said.length === 0) return true;
  const own = figuresIn(source);
  const known = new Set(own.map((figure) => figure.key));
  if (!said.every((figure) => known.has(figure.key))) return false;
  if (!said.some((figure) => figure.currency)) return true;
  const numbers = new Set(said.map((figure) => figure.n));
  return own.every((figure) => figure.currency || numbers.has(figure.n));
}

/* ------------------------------ claims ------------------------------ */

/** On folded text, whole words, the nine languages articles are written in (lib/websites/languages.ts). */
const CLAIMS: Record<string, string[]> = {
  free: [
    "(?<!-)(?<!feel )free", "complimentary", "no charge", "gratis\\p{L}*", "gratuit\\p{L}*", "offert[es]?", "omaggio", "kostenlos\\p{L}*", "kostenfrei\\p{L}*", "umsonst",
    "kosteloo?[sz]\\p{L}*", "darmow\\p{L}*", "bezplatn\\p{L}*",
  ],
  guarantee: ["risk-free", "money[- ]back", "warranty", "garant\\p{L}*", "guarant\\p{L}*", "garanz\\p{L}*", "gwaran\\p{L}*"],
  discount: [
    "discount\\p{L}*", "half[- ]price", "(?:on|flash|special|clearance) (?:sale|offers?)", "promo", "promos", "promotions?", "coupons?", "vouchers?", "deals?", "savings?",
    "descuentos?", "rebaj\\p{L}*", "oferta especial", "promocion(?:es)?", "reductions?", "remises?", "soldes?", "scont\\p{L}*", "offerta speciale", "promozion[ei]", "\\p{L}*rabatt\\p{L}*",
    "ermassig\\p{L}*", "sonderangebot\\p{L}*", "descontos?", "promoc(?:ao|oes)", "korting\\p{L}*", "aanbieding\\p{L}*", "znizk\\p{L}*", "rabat\\p{L}*", "przecen\\p{L}*",
    "wyprzedaz\\p{L}*", "promocj\\p{L}*", "reducer\\p{L}*", "oferta speciala", "promoti[ei]\\p{L}*",
  ],
  cheap: ["cheap\\p{L}*", "lowest", "barat\\p{L}*", "moins cher\\p{L}*", "economic[oaie]", "convenient[ei]", "gunstig\\p{L}*", "billig\\p{L}*", "goedko\\p{L}*", "tani[oae]?", "tansz\\p{L}*", "najtan\\p{L}*", "ieftin\\p{L}*"],
  best: [
    "best", "number one", "#1", "no\\.? ?1", "top[- ]rated", "mejor(?:es)?", "meilleur\\p{L}*", "miglior[ei]?", "beste[nrsm]?", "melhor(?:es)?", "najleps\\p{L}*",
    "ce(?:l|a|i|le) mai bun\\p{L}*", "award\\p{L}*", "premiat\\p{L}*", "premiad\\p{L}*", "preisgekron\\p{L}*", "bekroond\\p{L}*", "nagradz\\p{L}*", "certifi\\p{L}*", "zertifi\\p{L}*", "gecertific\\p{L}*", "certyfik\\p{L}*",
  ],
  delivery: [
    "deliver\\p{L}*", "shipping", "shipped", "couriers?", "envios?", "entreg\\p{L}*", "domicilio", "livrais\\p{L}*", "livrer", "livrons", "livree?s", "consegn\\p{L}*", "spedizion\\p{L}*",
    "\\p{L}*liefer\\p{L}*", "\\p{L}*versand\\p{L}*", "zustell\\p{L}*", "fretes?", "\\p{L}*bezorg\\p{L}*", "levering\\p{L}*", "leveren", "verzend\\p{L}*", "dostaw\\p{L}*", "dostarcz\\p{L}*",
    "wysylk\\p{L}*", "przesylk\\p{L}*", "livrar\\p{L}*", "livram", "livreaza", "livrat[aei]?", "curier\\p{L}*", "transport\\p{L}*",
  ],
  speed: [
    "same[- ]day", "next[- ]day", "overnight", "24/7", "mismo dia", "jour meme", "in giornata", "stesso giorno", "am selben tag", "am gleichen tag", "mesmo dia", "dezelfde dag",
    "tego samego dnia", "aceeasi zi", "express",
  ],
  urgency: [
    "limited(?:[- ]time)?", "(?:today|now) only", "only today", "last chance", "last (?:places|spots|seats)", "hurry", "don't miss", "ends (?:soon|today|tomorrow)", "while (?:stocks?|supplies) last",
    "limitad[oa]s?", "solo hoy", "ultima oportunidad", "ultimas (?:plazas|vagas)", "date prisa", "no te (?:lo |la )?pierdas",
    "limitee?s?", "aujourd'hui seulement", "derniere chance", "dernieres places", "depechez-vous", "ne (?:manquez|ratez) pas",
    "limitat[oaie]?", "solo (?:per )?oggi", "ultima occasione", "ultimi posti", "affrett\\p{L}*", "non perdere",
    "begrenzt\\p{L}*", "nur heute", "nur (?:fur )?kurze zeit", "letzte (?:chance|platze)", "nicht verpassen",
    "(?:so|somente|apenas) hoje", "ultima chance", "nao perca", "beperkt\\p{L}*", "tijdelijk\\p{L}*", "alleen vandaag", "laatste (?:kans|plaatsen)", "mis (?:het|dit) niet",
    "ograniczon\\p{L}*", "tylko dzis(?:iaj)?", "ostatni\\p{L}* (?:szans\\p{L}*|miejsc\\p{L}*)", "nie przegap", "pospiesz\\p{L}*",
    "(?:doar|numai) (?:astazi|azi)", "ultima sansa", "ultimele locuri", "grabi[tn]\\p{L}*", "grabeste", "nu rata(?:ti)?",
  ],
  stock: [
    "stocks?", "existencias", "in magazzino", "pronta consegna", "auf lager", "vorratig", "sofort verfugbar", "estoque", "op voorraad", "voorraad", "w magazynie", "od reki", "stoc", "stocul", "stocului",
    "immediately available", "available now",
  ],
  season: [
    "christmas", "xmas", "new year\\p{L}*", "easter", "valentin\\p{L}*", "black friday", "cyber monday", "halloween", "thanksgiving", "holidays?",
    "navidad\\p{L}*", "ano nuevo", "pascua", "noel", "nouvel an", "paques", "natale", "natalizi\\p{L}*", "capodanno", "pasqua\\p{L}*", "festivita",
    "weihnacht\\p{L}*", "silvester\\p{L}*", "neujahr\\p{L}*", "ostern", "oster(?:angebot|menu|brunch|fest|ferien)\\p{L}*", "advent", "advents\\p{L}*", "natal", "ano novo", "pascoa", "dia dos namorados",
    "kerst\\p{L}*", "nieuwjaar\\p{L}*", "sinterklaas", "pasen", "paas\\p{L}*", "swiateczn\\p{L}*", "swieta", "boze(?:go)? narodzeni\\p{L}*", "wigili\\p{L}*", "nowy rok", "wielkanoc\\p{L}*", "walentyn\\p{L}*", "sylwest\\p{L}*",
    "craciun\\p{L}*", "revelion\\p{L}*", "anul nou", "pasti", "pastelui", "de paste", "sarbator\\p{L}*",
  ],
  terms: ["minimum order", "in advance", "pedido minimo", "commande minimum", "ordine minimo", "mindestbestell\\p{L}*", "minimale bestelling", "minimalne zamowienie", "comanda minima", "in avans"],
};
const CLAIM_PATTERNS = Object.entries(CLAIMS).map(([group, words]) => [group, new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.join("|")})(?![\\p{L}\\p{N}])`, "u")] as const);
const DENIES = /(?<!\p{L})(?:not|no|never|without|don't|doesn't|nu|fara|non|senza|sin|ne|pas|sans|nicht|kein\p{L}*|ohne|nao|sem|niet|geen|zonder|nie|bez)(?!\p{L})/u;

const claimsIn = (text: string): string[] => {
  const t = fold(text);
  return CLAIM_PATTERNS.filter(([, pattern]) => pattern.test(t)).map(([group]) => group);
};

const sentences = (text: string) => text.split(/(?<=[.!?])\s+|[\n;|•]+/u).map((part) => part.trim()).filter(Boolean);

/** Every claim of `text` is made by ONE sentence of the business, with that sentence's figures (in `shownWith`, when they stand beside the text). */
function claimsFrom(text: string, statements: readonly string[], shownWith: string = text): boolean {
  const said = claimsIn(text);
  if (said.length === 0) return true;
  const numbers = new Set(figuresIn(shownWith).map((figure) => figure.n));
  return statements.flatMap(sentences).some((sentence) => {
    const own = new Set(claimsIn(sentence));
    if (!said.every((group) => own.has(group))) return false;
    if (DENIES.test(fold(sentence)) && !DENIES.test(fold(text))) return false;
    return figuresIn(sentence).every((figure) => numbers.has(figure.n));
  });
}

/* --------------------------- the whole check --------------------------- */

/** An offer as one statement: its name, and its page's own words. */
export function offerStatement(offer: VerifiedOffer): string {
  const quote = offer.quote.replace(/\s+/g, " ").trim();
  const named = fold(quote).includes(fold(offer.name)) ? quote : `${offer.name}: ${quote}`;
  // The price is in the page's words as a rule; added only when they leave it out.
  const price = offer.price?.trim();
  const inQuote = new Set(figuresIn(named).map((figure) => figure.n));
  return price && !figuresIn(price).every((figure) => inQuote.has(figure.n)) ? `${named}, ${price}` : named;
}

/** The business's own name taken out, as written: "Best Catering" or "Studio 54" claims nothing. */
function withoutOwnName(text: string, seller: SellerContext | null): string {
  return (seller?.ownNames ?? []).filter((name) => name.trim().length > 2).reduce((rest, name) => rest.split(name).join(" "), text);
}

export function namesOtherSeller(text: string, own: Pick<OwnWords, "seller" | "excluded">): boolean {
  return own.seller ? sellersNamedIn(text, own.seller, own.excluded ? [...own.excluded] : undefined).length > 0 : false;
}

function voiceFits(text: string, own: OwnWords): boolean {
  if (!own.voice) return true;
  const { i, we } = personsIn(text, own.language);
  return own.voice.person === "i" ? we === 0 : own.voice.person === "we" ? i === 0 : i + we === 0;
}

/** What is wrong with a text as the business's own words, or null when nothing is. */
export function ownWordsProblem(text: string, own: OwnWords): "figure" | "claim" | "seller" | "voice" | null {
  const bare = withoutOwnName(text, own.seller);
  const statements = [...own.offers.map(offerStatement), ...own.statements].map((statement) => withoutOwnName(statement, own.seller));
  if (figuresIn(bare).length > 0 && ![...statements, ...statements.flatMap(sentences)].some((statement) => figuresFrom(bare, statement))) return "figure";
  if (!claimsFrom(bare, statements)) return "claim";
  if (namesOtherSeller(text, own)) return "seller";
  return voiceFits(text, own) ? null : "voice";
}

/** The offer's words make no claim of their own, so they can stand in an article that stays online for years. */
export const claimsNothing = (text: string) => claimsIn(text).length === 0;

/* ----------------------------- the graphic ----------------------------- */

const longWords = (text: string) => fold(text).match(/\p{L}{4,}/gu) ?? [];

/** How many of the label's words are in the text, "transfer" and "transfers" being one word. */
function sharedWords(label: string, text: string): { of: number; shared: number } {
  const wanted = longWords(label);
  const there = new Set(longWords(text).map((word) => word.slice(0, 5)));
  return { of: wanted.length, shared: wanted.filter((word) => there.has(word.slice(0, 5))).length };
}

/** The label says what the fact is about: most of its words are the fact's. */
function labelFrom(label: string, fact: string): boolean {
  const { of, shared } = sharedWords(label, fact);
  return of === 0 ? fold(fact).includes(fold(label)) : shared * 2 >= of;
}

/**
 * The branded graphic of a guarded article: groundGraphic's checks, and each
 * row must say what its own fact says, with the fact's unit and qualifier
 * ("from 180 lei" is never drawn as "180 lei"), no claim of its own, no other
 * seller and one voice. Rows are left out from the end until the alt text
 * names every row that is drawn, so what the picture says can be read and
 * checked. Null: no graphic.
 */
export function ownGraphic(candidate: GraphicCandidate | null | undefined, facts: readonly string[], own: OwnWords): GraphicSpec | null {
  const spec = groundGraphic(candidate, facts);
  if (!candidate || !spec) return null;
  const used = candidate.items.map((item) => facts[item.fact] ?? "");
  for (const [i, item] of spec.items.entries()) {
    const fact = used[i]!;
    const row = item.value ? `${item.label}: ${item.value}` : item.label;
    if (!labelFrom(item.label, fact)) return null;
    // A fact with several prices: the part that gives this one must be about this row.
    const prices = figuresIn(fact).filter((figure) => figure.currency);
    const several = prices.length > 1 && !prices.every((figure) => figure.key.includes("|range|"));
    const sources = several ? fact.split(/,\s|[;|•\n]|\.\s/u).filter((part) => sharedWords(item.label, part).shared > 0) : [fact];
    if (!sources.some((source) => figuresFrom(row, source))) return null;
    if (!claimsFrom(row, [fact])) return null;
  }
  if (!claimsFrom(spec.title, used, graphicAltText(spec))) return null;
  const shown = [spec.title, ...spec.items.map((item) => item.label)].join("\n");
  if (namesOtherSeller(shown, own) || !voiceFits(shown, own)) return null;

  const items = [...spec.items];
  // Steps are a sequence: one left out would be wrong, so a long one is no graphic.
  while (spec.kind === "bars" && items.length > 2 && graphicAltText({ ...spec, items }).length > 300) items.pop();
  const fitted = { ...spec, items };
  return graphicAltText(fitted).length <= 300 ? fitted : null;
}
