import { load } from "cheerio";

import { pathWords } from "@/lib/articles/link-words";
import { dataBlock } from "@/lib/ai/untrusted";
import type { BusinessFact, BusinessFactKind, BusinessSheet } from "@/lib/quality/facts";
import { normalizeLanguage } from "@/lib/websites/languages";

/**
 * The business facts sheet in the article writer (quality plan, Step 3.2):
 * which facts fit this article, how the writer is told about them, and which
 * of them the finished article states.
 *
 * Only for websites on the quality switch (lib/quality/switch.ts). The sheet
 * is empty until the site reader stores facts (lib/quality/facts.ts), and an
 * empty sheet gives the writer no facts block, only the rule against
 * inventing business facts.
 */

/** A facts-sheet entry as the writer and the evidence check see it: numbered so a check can name it. */
export type BriefFact = {
  id: string;
  kind: BusinessFactKind;
  text: string;
  sourceUrl: string | null;
  origin: BusinessFact["origin"];
};

/** What the article records about the facts it was given (articles.format_check, `businessFacts`). */
export type FactsRecord = {
  /** The facts the writer was given, in the order given. */
  given: BriefFact[];
  /** Ids of given facts the saved text appears to state (factsMentioned): an estimate from words and figures, not a model's judgement. */
  mentioned: string[];
};

/** At most this many facts per article: the relevant ones, not the whole sheet. */
export const MAX_FACTS = 10;
/** The same for an article written under the safer rules (lib/articles/article-guard.ts): its ranking is stricter, so a few more are worth their place. */
export const MAX_FACTS_GUARDED = 12;
const MAX_FACT_CHARS = 300;

/**
 * Facts about the whole business fit most articles; facts about one service,
 * package or price only an article about that service. The number is a
 * starting score; shared words with the topic add to it.
 */
const GENERAL: Partial<Record<BusinessFactKind, number>> = {
  location: 2,
  years_in_business: 2,
  team: 1.5,
  award: 1.5,
  client: 1,
  contact: 0.5,
};

/** Words that say nothing about a topic, in the languages customers write in. */
const STOP = new Set([
  "the", "and", "for", "with", "from", "your", "you", "our", "are", "how", "what", "why", "when", "best", "top", "guide", "tips",
  "per", "con", "del", "della", "delle", "dei", "degli", "come", "nel", "nella", "una", "uno", "che", "sono", "più",
  "los", "las", "para", "por", "con", "como", "una", "que", "mejor", "mejores",
  "les", "des", "pour", "avec", "une", "dans", "comment", "meilleur",
  "der", "die", "das", "und", "mit", "für", "wie", "ein", "eine",
  "pentru", "din", "cum", "sau", "cel", "cea", "este",
]);

function fold(text: string): string {
  return text.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** A word's comparable form: its first five letters, so "wedding" meets "weddings" and "matrimonio" meets "matrimoni". */
const stem = (word: string) => (word.length > 5 ? word.slice(0, 5) : word);

/** The distinctive words of a text, as stems. */
export function topicStems(text: string): Set<string> {
  const words = fold(text).match(/\p{L}{3,}/gu) ?? [];
  return new Set(words.filter((word) => !STOP.has(word)).map(stem));
}

/** Figures in a text, separators removed: "€1,900" and "1.900" are both "1900". */
function figures(text: string): string[] {
  return (text.match(/\d[\d.,' ]*\d|\d/g) ?? []).map((value) => value.replace(/[^\d]/g, ""));
}

/* ------------------------------------------------------------------------ */
/* Matching words in nine languages (guarded articles, lib/quality/offers.ts) */
/* ------------------------------------------------------------------------ */

const list = (text: string) => text.split(" ");

/**
 * Words that say nothing about a subject, per article language
 * (lib/websites/languages.ts), folded. Scoped, because one language's small
 * word is another's noun: "care" is "which" in Romanian only.
 */
const STOP_BY_LANGUAGE: Record<string, readonly string[]> = {
  English: list("the and for with from your you our are how what why when where which who this that these those best top guide tips per new all any can does much many more most their its into about than then will get"),
  Spanish: list("los las del para por con como una uno unos unas que mejor mejores guia consejos cual cuales cuando donde cuanto cuanta mas sus tus sin sobre entre desde hasta este esta estos estas son ser muy"),
  French: list("les des pour avec une dans comment meilleur meilleure meilleurs meilleures guide conseils quel quelle quels quelles quand combien plus vos votre nos notre sans sur entre depuis chez par aux est sont ses leur leurs cette ces"),
  Italian: list("per con del della delle dello dei degli come nel nella nelle una uno che sono piu migliore migliori guida consigli quale quali quando dove quanto quanta quanti tuo tua suo sua senza sulla dal dalla alla alle agli gli tra fra questo questa"),
  German: list("der die das den dem des und mit fur wie ein eine einen einem einer eines was wann warum welche welcher welches beste besten guide tipps ratgeber ihr ihre ihren sie wir uns unsere bei von vom zum zur aus auf ohne uber nach oder ist sind wird auch viel viele"),
  Portuguese: list("para por com como uma uns umas que melhor melhores guia dicas qual quais quando onde quanto quanta mais seu sua seus suas sem sobre entre desde ate dos das nos nas pelo pela este esta sao ser muito"),
  Dutch: list("het een van voor met hoe wat waar wanneer waarom welke beste gids tips uw jouw ons onze bij naar uit aan door zonder over tot zijn wordt veel meer deze dit die dat als"),
  Polish: list("dla jak jaki jaka jakie jakich czy oraz lub ktory ktora ktore kiedy gdzie ile najlepszy najlepsza najlepsze poradnik porady twoj twoja nasz nasza bez pod nad przez przed jest sa byc to ten tej tego ich sie wiecej"),
  Romanian: list("pentru din cum sau cel cea cei cele este sunt care cand unde cat cati cate cata mai bun buna bune buni ghid sfaturi idei tau dumneavoastra voastra nostru noastra fara despre intre pana catre prin dupa peste acest aceasta aceste unei unui unor lui lor ale sai spre"),
};
const ALL_STOP = new Set(Object.values(STOP_BY_LANGUAGE).flat());

/** Words of buying and selling: true of every offer, so they never show what an offer is. */
const COMMERCE = new Set(list(
  "price prices pricing cost costs product products service services offer offers package packages buy order orders online shop store person persons people euro euros eur ron lei leu pln gbp usd " +
  "precio precios coste costes producto productos servicio servicios oferta ofertas paquete paquetes comprar pedido pedidos tienda persona personas " +
  "prix tarif tarifs cout couts produit produits prestation prestations offre offres forfait forfaits acheter commande commander commandes boutique personne personnes " +
  "prezzo prezzi costo costi prodotto prodotti servizio servizi offerta offerte pacchetto pacchetti comprare acquistare ordine ordinare negozio persone " +
  "preis preise kosten produkt produkte dienstleistung dienstleistungen angebot angebote paket pakete kaufen bestellen bestellung personen " +
  "preco precos custo custos produto produtos servico servicos pacote pacotes encomenda encomendar loja pessoa pessoas " +
  "prijs prijzen producten dienst diensten aanbod aanbieding aanbiedingen pakket pakketten kopen bestelling winkel persoon " +
  "cena ceny cennik koszt koszty produkty usluga uslugi oferty pakiet pakiety kupic zamowienie zamow sklep osoba osoby osob zlotych " +
  "pret pretul preturi preturile costuri produs produse produsele servicii serviciul serviciile pachet pachete cumpara comanda comenzi comandat magazin persoane persoana",
));

/** Lower case without accents, with the letters that do not decompose written out ("półmisek" -> "polmisek", "Größe" -> "grosse"). */
export function foldWords(text: string): string {
  return fold(text).replace(/ł/g, "l").replace(/ß/g, "ss").replace(/æ/g, "ae").replace(/ø/g, "o").replace(/đ/g, "d");
}

/** The distinctive words of a text, whole: no stop words, no words of buying and selling, at least three letters. */
export function distinctiveWords(text: string, language: string | null = null): string[] {
  const known = normalizeLanguage(language);
  const small = known ? new Set([...STOP_BY_LANGUAGE.English, ...(STOP_BY_LANGUAGE[known] ?? [])]) : ALL_STOP;
  const words = foldWords(text).match(/\p{L}{3,}/gu) ?? [];
  return [...new Set(words.filter((word) => !small.has(word) && !COMMERCE.has(word)))];
}

/**
 * Whether two folded words are forms of one word. The inflected languages
 * change endings, so what counts is how much of the beginning is shared:
 * "platou" meets "platouri" and "mancare" meets "mancaruri", "platou" does
 * not meet "plata" (payment). A long German compound also meets its last
 * part ("Schnittchenplatte", "Platten").
 */
export function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length < 4) return false;
  if (long.startsWith(short)) return short.length >= 6 || long.length - short.length <= 3;
  let shared = 0;
  while (shared < short.length && short[shared] === long[shared]) shared += 1;
  const ratio = shared / long.length;
  if ((shared === 4 && ratio >= 0.8) || (shared === 5 && ratio >= 0.7) || (shared >= 6 && ratio >= 0.65)) return true;
  if (short.length >= 6 && long.length >= 10) {
    const root = short.slice(0, -1);
    const at = long.lastIndexOf(root);
    return at >= 3 && long.length - at - root.length <= 3;
  }
  return false;
}

export type Topic = { title: string; targetKeyword: string; relatedKeywords: string[] };
/** A word of the topic and how much it says: 1 and more for the subject itself, less for a related word or a place. */
export type TopicTerm = {
  word: string;
  weight: number;
  /** From the title or the target keyword, and not a place: it can match on its own. */
  subject: boolean;
};

/** The topic's distinctive words, weighed. `places`: the business's own area and country, shared by everything it sells. */
export function topicTerms(topic: Topic, options: { language?: string | null; places?: string } = {}): TopicTerm[] {
  const language = options.language ?? null;
  const places = distinctiveWords(options.places ?? "", language);
  const terms: TopicTerm[] = [];
  const add = (text: string, weight: number, subject: boolean) => {
    for (const word of distinctiveWords(text, language)) {
      if (terms.some((term) => sameWord(term.word, word))) continue;
      const place = places.some((name) => sameWord(name, word));
      terms.push({ word, weight: place ? 0.25 : weight, subject: subject && !place });
    }
  };
  add(topic.targetKeyword, 1.25, true);
  add(topic.title, 1, true);
  for (const related of topic.relatedKeywords) add(related, 0.6, false);
  return terms;
}

/** The terms a list of words contains. */
export function termsIn(terms: TopicTerm[], words: string[]): TopicTerm[] {
  return terms.filter((term) => words.some((word) => sameWord(term.word, word)));
}

/**
 * The terms with those that nearly every text of `texts` shares (the
 * industry's own word: "video" in a video studio's sheet) weighing half.
 */
export function withoutCommon(terms: TopicTerm[], texts: string[][]): TopicTerm[] {
  if (texts.length < 3) return terms;
  return terms.map((term) => {
    const found = texts.filter((words) => words.some((word) => sameWord(word, term.word))).length;
    return found >= 2 && found > texts.length / 3 ? { ...term, weight: Math.min(term.weight, 0.5) } : term;
  });
}

/**
 * How well a text's words fit the topic, 0 when they do not: two shared
 * words, or ONE that is the subject itself ("platou") and stands first in the
 * text, or makes up a third of it when the word is not the industry's own.
 * "Drone filming for real estate" shares "film" with a wedding film article
 * and is still about something else.
 */
export function topicFit(terms: TopicTerm[], words: string[]): number {
  const found = termsIn(terms, words);
  const sum = found.reduce((total, term) => total + term.weight, 0);
  if (found.length >= 2 && sum >= 1) return sum;
  if (found.length === 1 && found[0].subject && found[0].word.length >= 4) {
    if (sameWord(words[0], found[0].word) || (found[0].weight >= 1 && words.length <= 3)) return sum;
  }
  return 0;
}

/* ------------------------------------------------------------------------ */
/* Amounts of money                                                         */
/* ------------------------------------------------------------------------ */

const NUMBER = String.raw`(?:\d{1,3}(?:[.,'’\u00a0\u202f ]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)(?!\d)`;
const CURRENCY_FIRST = String.raw`€|£|R\$|US\$|\$|(?<!\p{L})(?:EUR|GBP|USD|CHF|RON|PLN)`;
const CURRENCY_LAST = String.raw`€|£|\$|(?:lei|leu|ron|euros?|eur|gbp|usd|chf|pln|zł|zl|złotych|zlotych)(?!\p{L})`;
const AMOUNT = new RegExp(
  String.raw`(?<![\p{L}\d.,])(?:(${NUMBER})(?:,[-–—])?\s?(${CURRENCY_LAST}))|(${CURRENCY_FIRST})\s?(${NUMBER})(?:,[-–—])?`,
  "giu",
);

export type Amount = { start: number; end: number; value: number; currency: string; text: string };

/** "1.900,50" and "1,900.50" as 1900.5: a last separator with one or two digits after it is the decimal one. */
export function numberValue(written: string): number {
  const decimal = written.match(/[.,](\d{1,2})$/);
  const whole = (decimal ? written.slice(0, -decimal[0].length) : written).replace(/\D/g, "");
  return Number(decimal ? `${whole}.${decimal[1]}` : whole);
}

function currencyCode(written: string): string {
  const key = written.toLowerCase();
  if (key === "€" || key.startsWith("eur")) return "EUR";
  if (key === "£" || key === "gbp") return "GBP";
  if (key === "lei" || key === "leu" || key === "ron") return "RON";
  if (key === "pln" || key.startsWith("z")) return "PLN";
  if (key === "r$") return "BRL";
  return key === "chf" ? "CHF" : "USD";
}

/** Every amount of money written in a text, in order: "180 lei", "€1.900", "1 900 zł". An amount of zero is not a price. */
export function amountsIn(text: string): Amount[] {
  return [...text.matchAll(AMOUNT)].flatMap((match) => {
    const value = numberValue(match[1] ?? match[4]);
    if (!(value > 0)) return [];
    return [{ start: match.index, end: match.index + match[0].length, value, currency: currencyCode(match[2] ?? match[3]), text: match[0] }];
  });
}

/** What an offer is apart from its price: its words and its other figures (persons, weight), so two variants never look alike. */
export function offerKey(text: string): string {
  let rest = text;
  for (const amount of amountsIn(text).reverse()) rest = `${rest.slice(0, amount.start)} ${rest.slice(amount.end)}`;
  const tokens = (rest.match(/\p{L}+|\d+(?:[.,]\d+)?/gu) ?? []).flatMap((token) => {
    const folded = foldWords(token);
    if (/^\d/.test(token)) return [folded];
    // A size written in capitals ("M", "XL") tells two variants apart; other short words are only grammar.
    if (token.length <= 2) return token === token.toUpperCase() ? [folded] : [];
    return ALL_STOP.has(folded) || COMMERCE.has(folded) ? [] : [folded];
  });
  return [...new Set(tokens)].sort().join(" ");
}

/**
 * Two facts that give ONE offer different prices cannot both be told. The
 * owner's own word wins, then the page that is about the offer; when neither
 * decides, the price is uncertain and both are left out. Different sizes or
 * variants are different offers and stay.
 */
export function withoutPriceConflicts<T extends Pick<BusinessFact, "text" | "sourceUrl" | "origin">>(facts: T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const fact of facts) {
    const key = amountsIn(fact.text).length ? offerKey(fact.text) : "";
    if (key) groups.set(key, [...(groups.get(key) ?? []), fact]);
  }
  const prices = (fact: T) => amountsIn(fact.text).map((amount) => `${amount.currency}${amount.value}`).sort().join("|");
  const dropped = new Set<T>();
  for (const group of groups.values()) {
    if (new Set(group.map(prices)).size < 2) continue;
    const own = group.filter((fact) => fact.origin === "customer");
    const about = (fact: T) => {
      const words = distinctiveWords(pathWords(fact.sourceUrl ?? ""));
      return distinctiveWords(fact.text).filter((word) => words.some((other) => sameWord(word, other))).length;
    };
    const best = Math.max(...group.map(about));
    const keep = own.length ? own : group.filter((fact) => about(fact) === best);
    const certain = new Set(keep.map(prices)).size === 1 ? new Set(keep) : new Set<T>();
    for (const fact of group) if (!certain.has(fact)) dropped.add(fact);
  }
  return facts.filter((fact) => !dropped.has(fact));
}

/** factsForTopic under the safer rules: see there. */
function guardedFacts(sheet: BusinessSheet, topic: Topic, max: number): BriefFact[] {
  const language = sheet.market?.language ?? null;
  const facts = withoutPriceConflicts(sheet.facts.map((fact) => ({ ...fact, text: fact.text.replace(/\s+/g, " ").trim() })).filter((fact) => fact.text));
  const own = facts.filter((fact) => GENERAL[fact.kind] === undefined).map((fact) => distinctiveWords(fact.text, language));
  const terms = withoutCommon(topicTerms(topic, { language, places: [sheet.market?.area, sheet.market?.country].filter(Boolean).join(" ") }), own);

  const scored = new Map<string, { fact: BusinessFact; score: number; order: number }>();
  facts.forEach((fact, order) => {
    const words = distinctiveWords(fact.text, language);
    // The page's address speaks for a fact that names nothing itself ("6 persons, from 180 lei" on /party-platters), never against the fact's own words.
    const page = distinctiveWords(pathWords(fact.sourceUrl ?? ""), language);
    const base = GENERAL[fact.kind];
    const fit = topicFit(terms, words) || (words.length === 0 ? topicFit(terms, page) * 0.6 : 0);
    if (base === undefined && fit === 0) return;
    const shared = base === undefined ? fit : termsIn(terms, words).reduce((sum, term) => sum + term.weight, 0);
    const commercial = fact.kind === "price" || fact.kind === "package" ? 3 : 0;
    const score = (base ?? 2) + shared * 2 + commercial + (fact.origin === "customer" ? 1 : 0);
    const key = foldWords(fact.text);
    // The same sentence read from the site and confirmed by the owner is told once, as the owner's.
    if ((scored.get(key)?.score ?? -1) >= score) return;
    scored.set(key, { fact: { ...fact, text: fact.text.slice(0, MAX_FACT_CHARS) }, score, order });
  });
  return numbered([...scored.values()], max);
}

const numbered = (scored: { fact: BusinessFact; score: number; order: number }[], max: number): BriefFact[] =>
  scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, max)
    .map(({ fact }, index) => ({ id: `F${index + 1}`, kind: fact.kind, text: fact.text, sourceUrl: fact.sourceUrl, origin: fact.origin }));

/**
 * The facts that fit this article, most relevant first, at most MAX_FACTS.
 * A fact about a service, package or price must share two words with the topic
 * (title, keyword, related keywords); a fact about the whole business fits
 * any article. Facts the customer typed or confirmed come before facts only
 * read from the site when the rest is equal.
 *
 * `guarded` (lib/articles/article-guard.ts): whole words matched across their
 * endings, the subject's own words over the industry's, one strong product
 * word enough, prices of the matching offer first, and conflicting prices of
 * one offer left out. Off, the selection is exactly the one above.
 */
export function factsForTopic(sheet: BusinessSheet, topic: Topic, max?: number, options: { guarded?: boolean } = {}): BriefFact[] {
  if (options.guarded) return guardedFacts(sheet, topic, max ?? MAX_FACTS_GUARDED);
  const wanted = topicStems([topic.title, topic.targetKeyword, ...topic.relatedKeywords].join(" "));
  const seen = new Set<string>();
  const scored: { fact: BusinessFact; score: number; order: number }[] = [];
  sheet.facts.forEach((fact, order) => {
    const text = fact.text.replace(/\s+/g, " ").trim();
    const key = fold(text);
    if (!text || seen.has(key)) return;
    seen.add(key);
    const shared = [...topicStems(text)].filter((word) => wanted.has(word)).length;
    const base = GENERAL[fact.kind];
    // A service, package or price fact must match the topic on two words (one industry word such as "video" is not enough).
    if (base === undefined && shared < Math.min(2, wanted.size)) return;
    scored.push({ fact: { ...fact, text: text.slice(0, MAX_FACT_CHARS) }, score: (base ?? 2) + shared * 2 + (fact.origin === "customer" ? 0.5 : 0), order });
  });
  return numbered(scored, max ?? MAX_FACTS);
}

/** The rule every quality-switch article gets, facts or not. */
export const NO_INVENTED_BUSINESS_FACTS =
  "Never state facts about this business that are not given in this brief: no prices, packages, years in business, team size, client names, awards, locations or results of your own. Where a figure about the business would help and none is given, describe what it depends on instead.";

/** The facts block for the writer, or null for an empty list. */
export function factsInstruction(facts: BriefFact[] | undefined): string | null {
  if (!facts?.length) return null;
  const lines = facts.map((fact) => `[${fact.id}] (${fact.kind.replace(/_/g, " ")}) ${fact.text}`);
  return [
    "Facts about this business, from its own website or confirmed by its owner (they count as the business profile). Use the ones that fit this article where they help the reader, stated as given; leave out the rest. A fact about one service, package or price is not a fact about another, and a business-wide figure is not a figure for one service. Never show the [F1]-style labels.",
    dataBlock("business_profile", lines.join("\n")),
  ].join("\n");
}

/** The facts as the evidence check and the correction read them. */
export function factsForCheck(facts: BriefFact[] | undefined): { id: string; kind: string; fact: string; page: string | null }[] {
  return (facts ?? []).map((fact) => ({ id: fact.id, kind: fact.kind, fact: fact.text, page: fact.sourceUrl }));
}

/**
 * The given facts the saved article appears to state: every figure of the
 * fact is in the article, and enough of its words (most of them for a fact
 * without figures). An estimate for the admin view and the before/after test,
 * never a gate.
 */
export function factsMentioned(html: string, facts: BriefFact[]): string[] {
  if (!facts.length || !html) return [];
  const text = load(`<div>${html}</div>`)("div").text();
  const articleStems = topicStems(text);
  const articleFigures = new Set(figures(text));
  return facts
    .filter((fact) => {
      const numbers = figures(fact.text);
      if (numbers.some((value) => !articleFigures.has(value))) return false;
      const words = [...topicStems(fact.text)];
      if (words.length === 0) return numbers.length > 0;
      const found = words.filter((word) => articleStems.has(word)).length / words.length;
      return found >= (numbers.length > 0 ? 0.4 : 0.6);
    })
    .map((fact) => fact.id);
}
