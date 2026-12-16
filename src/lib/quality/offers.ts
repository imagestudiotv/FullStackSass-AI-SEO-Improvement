import { load, type CheerioAPI } from "cheerio";
import type { AnyNode } from "domhandler";
import { and, eq, isNotNull } from "drizzle-orm";

import { amountsIn, distinctiveWords, foldWords, numberValue, offerKey, topicFit, topicTerms, withoutCommon } from "@/lib/articles/business-facts";
import type { VerifiedOffer } from "@/lib/articles/guard-types";
import { inScope, siteScope, type SiteScope } from "@/lib/articles/link-guard";
import { pageTitle } from "@/lib/articles/link-inventory";
import { cachedPages, fetchWithinScope } from "@/lib/articles/link-verify";
import { pathWords } from "@/lib/articles/link-words";
import { extractLocs, isSitemapIndex } from "@/lib/backlinks/sitemap";
import { db } from "@/lib/db";
import { articles, pages, sitePosts, websites } from "@/lib/db/schema";
import type { BusinessSheet } from "@/lib/quality/facts";
import { normalizeLanguage } from "@/lib/websites/languages";

/**
 * What the customer sells on the subject of one article, in the words of its
 * own pages: name, size, price as written, each with the passage that says
 * so. The article writer states these and nothing else as the business's
 * offers; the checks compare the finished text with them.
 *
 * NO MODEL CALL. The pages are found by their address and title, read with
 * the same safe fetch as the link checks (own host only, also after a
 * redirect), and the offers are taken out by code: from the page's text and
 * from its Product data (JSON-LD).
 *
 * A PRICE IS NEVER GUESSED. It belongs to an offer only when the page leaves
 * no doubt: the same line, or a card, row or section with one name in it.
 * Two prices for one name, a crossed-out price, a delivery fee, a discount or
 * a minimum order give no price. An offer without a certain price is still an
 * offer, with price null.
 *
 * Bounded: at most MAX_READ pages, a few sitemap files, TOTAL_MS in all.
 * Never throws: an article is written without offers rather than not at all.
 */

export type OfferOutcome = "found" | "no_prices" | "no_match" | "no_pages" | "unreadable";
export type OfferPage = { url: string; title: string; description: string | null };
export type OffersResult = { offers: VerifiedOffer[]; pages: OfferPage[]; outcome: OfferOutcome };
export type OffersInput = {
  website: { id: string; url: string; domain: string };
  language: string | null;
  topic: { title: string; targetKeyword: string; relatedKeywords: string[] };
  sheet: BusinessSheet;
};

/** A page we already know of. `verified`: it answered as a real page lately, so it may be linked without another look. */
export type KnownPage = { url: string; title: string | null; description: string | null; verified: boolean };
export type KnownPages = {
  pages: KnownPage[];
  /** Addresses of blog posts and articles: never a source of offers, they also write about other sellers. */
  posts: string[];
  sitemapUrl: string | null;
};

export type OffersDeps = {
  knownPages?: (websiteId: string, now: Date) => Promise<KnownPages>;
  sitemapPages?: (scope: SiteScope, configured: string | null, stopAt: number) => Promise<string[]>;
  fetchPage?: (url: string, scope: SiteScope) => Promise<{ url: string; html: string } | null>;
  now?: () => Date;
};

const MAX_OFFERS = 6;
const MAX_PAGES = 6;
/** Pages read per article. */
const MAX_READ = 4;
/** Enough for a shop's product page with its scripts; the rest is never downloaded. */
const MAX_PAGE_BYTES = 1_500_000;
const TOTAL_MS = 24_000;
/** The page list and the sitemap together; the rest of the time is for reading. */
const FIND_MS = 12_000;
/** The last sitemap request starts this long before FIND_MS is over. */
const LAST_REQUEST_MS = 4_000;
const MAX_SITEMAP_FILES = 6;
const MAX_SITEMAP_BYTES = 2 * 1024 * 1024;
const MAX_LISTED = 5_000;
const MAX_NAME = 120;
const MAX_QUOTE = 240;

const flat = (text: string) => text.replace(/\s+/g, " ").trim();

/* ------------------------------------------------------------------------ */
/* Prices in a line of text                                                 */
/* ------------------------------------------------------------------------ */

/** Between two table cells, or two figures that only the markup keeps apart. */
const CELL = " | ";

const FROM =
  /(?:^|[^\p{L}])((?:de la|[îi]ncep[âa]nd (?:de la|cu)|starting (?:at|from)|from|as low as|a partire da|a partir de|à partir de|desde|dès|da|od|vanaf|ab)\s*:?\s*)$/iu;
const UP_TO = /(?:^|[^\p{L}])(?:pana la|up to|fino a|hasta|jusqu['’ ]?a|bis(?: zu)?|tot|do|ate)\s*:?\s*$/u;
const BETWEEN = /(?:^|[^\p{L}])(?:intre|between|tra|fra|entre|zwischen|tussen|miedzy|od|de|from)\s+(\d[\d.,]*)\s+(?:si|and|e|et|y|und|en|i|a|la|to|do)\s*$/u;
const JOINS_RANGE = /^\s*(?:[-–—]|to|la|pana la|a|al|bis|tot|do|ate|hasta|fino a)\s*$/u;
const NUMBER_THEN_DASH = /(?<![\p{L}\d.,])(\d[\d.,]*)\s*(?:[-–—]|to|bis|à|tot)\s*$/iu;
const OTHER_CURRENCY = /^\s*[(/≈~-]?\s*(?:sau|or|ou|oder|of|lub|o)?\s*$/iu;
const UNIT =
  /^\s*(?:\/|pe|per|pro|la|por|par|za|a)\s*(?:persoan[aă]|pers\.?|person[ae]?|persoon|personne|pessoa|osob[aeęy]|100\s?g|kg|gr?|lit(?:ru|re|ro|er)|l|buc(?:at[aă]|\.)?|piece|pezzo|pi[eè]ce|pieza|peça|stück|stuk|szt(?:uk[aęi]|\.)?|unit|or[aă]|hour|heure|hora|stunde|uur|godz(?:in[aęy]|\.)?|h|noapte|night|notte|nuit|noche|noite|nacht|noc|zi|day|giorno|jour|d[ií]a|tag|dag|dzie[nń]|lun[aă]|month|mese|mois|m[eê]s|monat|maand|miesi[aą]c|an|year|anno|ann[eé]e|a[nñ]o|jahr|jaar|rok|m²|m2|mp|ml)(?![\p{L}\d])/iu;
const TAX = /^\s*\(?\s*(?:(?:\+|plus|excl\.?|exkl\.?|zzgl\.?|incl\.?|inkl\.?|f[aă]r[aă]|cu|hors)\s*(?:tva|vat|iva|mwst\.?|btw)|iva\s+(?:esclusa|inclusa|incluida)|HT|TTC)(?!\p{L})\)?/iu;

/** Before an amount, in the same sentence: a delivery fee, a saving, a deposit. Not the price of what the line names. */
const OTHER_AMOUNT =
  /(?:^|[^\p{L}])(?:livrar\p{L}*|deliver\p{L}*|shipping|spedizion\p{L}*|consegn\p{L}*|envio\p{L}*|entreg\p{L}*|livraison|versand\p{L}*|lieferung|lieferkosten|liefergebuhr\p{L}*|verzend\p{L}*|bezorg\p{L}*|dostaw\p{L}*|frete|reducer\p{L}*|discount|sconto|descuento|desconto|remise|rabat\p{L}*|korting|economis\p{L}*|save|saving\p{L}*|risparmi\p{L}*|ahorr\p{L}*|sparen|ersparnis|avans|acconto|anzahlung|deposit|caparra|zaliczk\p{L}*|cupon|coupon)(?!\p{L})/u;
/** Right before an amount: a minimum order, or a fee named alone. */
const THRESHOLD =
  /(?:^|[^\p{L}])(?:(?:peste|minim[aeo]?|minimum|min\.|over|above|at least|oltre|superior[ei]? a|almeno|mas de|plus de|uber|mindest\p{L}*|boven|minimaal|powyzej|acima de)(?:\s+\p{L}+){0,2}|transport\p{L}*|garanti\p{L}*)\s*:?\s*$/u;
const THEN_OFF = /^\s*(?:off|reducere|discount|de sconto|di sconto|rabatt|rabat|korting|de remise|de descuento|de desconto)(?!\p{L})/iu;
/** "The lowest price of the last 30 days": a legal notice under the price, not the price. */
const LOWEST_NOTICE = /(?:^|[^\p{L}])(?:ultim\p{L}*|last|past|previous|letzt\p{L}*|dernier\p{L}*|laatste|z)\s+30\s*(?:de\s+)?(?:zile|days|giorni|jours|tage\p{L}*|dni|dias|dagen)(?!\p{L})/u;

export type WrittenPrice = {
  start: number;
  end: number;
  /** As written, with its "from", unit and tax words: "de la 180 lei", "35 lei / persoană". */
  text: string;
  values: number[];
};

/** The prices written in one line, in order. An amount that is not the price of something is left out (see OTHER_AMOUNT). */
export function pricesIn(line: string): WrittenPrice[] {
  if (LOWEST_NOTICE.test(foldWords(line))) return [];
  const amounts = amountsIn(line);
  const prices: WrittenPrice[] = [];
  let previousEnd = 0;
  for (let index = 0; index < amounts.length; index += 1) {
    const first = amounts[index];
    const startedAfter = previousEnd;
    let { start, end } = first;
    const values = [first.value];

    const next = amounts[index + 1];
    if (next && next.currency === first.currency && next.value > first.value && JOINS_RANGE.test(foldWords(line.slice(end, next.start)))) {
      end = next.end;
      values.push(next.value);
      index += 1;
    }
    // The same price again in another currency: the first one written counts.
    const twin = amounts[index + 1];
    let close = end;
    if (twin && twin.currency !== first.currency && OTHER_CURRENCY.test(line.slice(end, twin.start))) {
      close = twin.end;
      index += 1;
    }
    previousEnd = close;

    const before = line.slice(startedAfter, start);
    const between = foldWords(before).match(BETWEEN);
    const written = (between ?? before.match(NUMBER_THEN_DASH))?.[1] ?? "";
    const low = numberValue(written);
    // "100 - 250 lei" is a range; in "Platou 6 - 180 lei" the 6 belongs to the name.
    if (values.length === 1 && low > 0 && low < first.value && (between || low >= first.value * 0.2)) {
      // "între 180 și 290 lei": with the word that opens it.
      const opened = between ? before.match(/\p{L}+\s+[\d.,]+\s+\p{L}+\s*$/u) : null;
      start = startedAfter + (opened?.index ?? before.lastIndexOf(written));
      values.unshift(low);
    }

    const lead = line.slice(startedAfter, start);
    const from = lead.match(FROM);
    if (from) start -= from[1].length;
    else if (UP_TO.test(foldWords(lead))) continue;
    const sentence = foldWords(line.slice(startedAfter, start)).split(/[;•]|\.\s/).at(-1) ?? "";
    if (OTHER_AMOUNT.test(sentence) || THRESHOLD.test(sentence)) continue;
    if (THEN_OFF.test(line.slice(end)) || /(?:^|\s)[-−]$/.test(line.slice(0, start))) continue;

    for (const suffix of [UNIT, TAX]) end += line.slice(end).match(suffix)?.[0].length ?? 0;
    previousEnd = Math.max(end, close);
    prices.push({ start, end: previousEnd, text: flat(line.slice(start, end)), values });
  }
  return prices;
}

/* ------------------------------------------------------------------------ */
/* Offers on a page                                                         */
/* ------------------------------------------------------------------------ */

export type PageOffer = { name: string; quote: string; price: string | null; values: number[] };
export type PageRead = {
  title: string | null;
  description: string | null;
  headline: string | null;
  /** A blog post: it may quote other sellers, so nothing on it is read as an offer. */
  post: boolean;
  offers: PageOffer[];
};

/** Words that tell sizes of one product apart and never name a product. */
const VARIANT = new Set(
  (
    "mic mica mici mare mari mediu medie small medium large big mini maxi standard basic premium piccolo piccola grande grandi medio media pequeno pequena mediano petit petite grand moyen moyenne " +
    "klein kleine kleiner gross grosse grosser mittel groot grote middel maly mala duzy duza sredni srednia varianta variant variante versione version marime size taglia taille portie porzione portion " +
    "bucati bucata pieces pezzi piese gramaj greutate peso weight"
  ).split(" "),
);
const LABEL =
  /^(?:(?:pre[țţt](?:ul)?|price|prezzo|precio|prix|preis|prijs|cena|pre[çc]o)(?:\s+(?:pentru|for|per|para|pour|für|voor|za))?(?:\s+(?:un|o|a|an|une|uno|una|ein|eine|een))?|doar|only|solo|nur|tylko|seulement|slechts)(?!\p{L})\s*:?\s*/iu;
const LABEL_END = /(?<!\p{L})(?:pre[țţt](?:ul)?|price|prezzo|precio|prix|preis|prijs|cena|pre[çc]o|doar|only|solo|nur|tylko|cost[aă]|costs|kostet|kosztuje|coûte|[îi]ncepe|starts|parte)\s*$/iu;
/** A button or a note beside a price, not the name of what is sold. */
const ACTION =
  /^(?:(?:adaug|comand|cump|aggiung|acquist|scopr|dettagl|ajout|anadir|compr|adicion|toevoeg|bekijk|dodaj|zobacz|livrar|deliver|disponib|rezerv|prenot|reserv|detali|detail)\p{L}*|add|order|buy|shop|vezi|view|see|read|voir|ver|jetzt|mehr|in den|stoc|in stock|book|kup|suna|call|contact)(?!\p{L})/u;

/** A piece of a line as a name: list marks, price labels and loose punctuation off its ends. */
function asName(text: string): string {
  let name = flat(text.replaceAll("|", " "));
  for (let round = 0; round < 3; round += 1) {
    name = name
      .replace(/^[\s:;,.•·*✓✔)–—-]+|[\s:;,•·*=(–—-]+$/gu, "")
      .replace(LABEL, "")
      .replace(LABEL_END, "")
      .trim();
  }
  return name;
}

const namesSomething = (name: string) => distinctiveWords(name).some((word) => !VARIANT.has(word));
const isName = (name: string) => name.length <= MAX_NAME && name.split(" ").length <= 16 && namesSomething(name) && !ACTION.test(foldWords(name));

type Line = {
  text: string;
  /** The block element it stands in. */
  el: AnyNode;
  /** 3: a heading; 2: a title by its class, or a term of a list; 1: all bold or a link; 0: plain text. */
  rank: number;
  /** "h2": the heading's level, when it is one. */
  level: string;
};

const BLOCK = new Set(
  "address article aside blockquote body caption dd details dialog div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr li main ol p pre section summary table tbody tfoot thead tr ul".split(" "),
);
const TITLE_CLASS = /(?:^|[\s_-])(?:title|name|titlu|nume|heading)(?:[\s_-]|$)/i;
/** Spaces on one line, but not the non-breaking ones: they hold "1 900 zł" together. */
const SPACES = /[^\S  ]+/g;

type Text = { lines: Line[]; span: Map<AnyNode, [number, number]> };

/** The page's readable text as lines, and which lines each block holds. */
function linesOf(root: AnyNode): Text {
  const lines: Line[] = [];
  const span: Text["span"] = new Map();
  let text = "";
  let el = root;
  let rank = Infinity;
  let level = "";

  const flush = () => {
    // A row ends with the mark of its last cell.
    const clean = text.replace(SPACES, " ").replace(/^(?:\s*\|)+|(?:\|\s*)+$/g, "").trim();
    if (clean) lines.push({ text: clean, el, rank: Number.isFinite(rank) ? rank : 0, level });
    text = "";
    rank = Infinity;
    level = "";
  };
  const append = (raw: string, own: number, tag: string, small: boolean, block: AnyNode) => {
    const piece = raw.replace(SPACES, " ");
    if (!piece.trim()) {
      if (text) text += " ";
      return;
    }
    if (!text.trim()) el = block;
    const last = text.at(-1) ?? " ";
    const first = piece[0];
    // Two elements side by side touch only in the markup: "6" and "180 lei" are not 6180 lei, and "180" with a small "99" is 180,99.
    let join = "";
    if (/\d/.test(last) && /\d/.test(first)) join = small && /^\d{2}(?!\d)/.test(piece) ? "," : CELL;
    else if ((/\d/.test(last) && /\p{L}/u.test(first)) || (/\p{L}/u.test(last) && /\d/.test(first)) || (/\p{Ll}/u.test(last) && /\p{Lu}/u.test(first))) join = " ";
    text += join + piece;
    rank = Math.min(rank, own);
    if (own === 3) level = tag;
  };
  const walk = (node: AnyNode, inherited: number, inheritedTag: string, small: boolean, block: AnyNode) => {
    if (lines.length > 4_000) return;
    if (node.type === "text") return append(node.data, inherited, inheritedTag, small, block);
    if (node.type !== "tag") return;
    const name = node.name;
    if (name === "br") return flush();
    const isBlock = BLOCK.has(name);
    if (isBlock) flush();
    const startLine = lines.length;
    let own = inherited;
    let tag = inheritedTag;
    if (/^h[1-6]$/.test(name)) {
      own = 3;
      tag = name;
    } else if (name === "dt" || TITLE_CLASS.test(node.attribs.class ?? "")) own = Math.max(own, 2);
    else if (name === "strong" || name === "b" || name === "a") own = Math.max(own, 1);
    for (const child of node.children) walk(child, own, tag, small || name === "sup" || name === "sub" || name === "small", isBlock ? node : block);
    if ((name === "td" || name === "th") && text.trim()) text += CELL;
    if (isBlock) {
      flush();
      span.set(node, [startLine, lines.length]);
    }
  };
  walk(root, 0, "", false, root);
  flush();
  return { lines, span };
}

/** The parts of a line that hold one price each: a sentence, or an entry between list marks. */
function pieces(line: string, prices: WrittenPrice[]): { start: number; end: number; price: WrittenPrice }[] {
  const cuts = [...line.matchAll(/[;•]|\.\s+(?=\p{Lu})/gu)].map((match) => match.index + 1);
  return prices.flatMap((price) => {
    const start = Math.max(0, ...cuts.filter((cut) => cut <= price.start));
    const end = Math.min(line.length, ...cuts.filter((cut) => cut >= price.end));
    return prices.filter((other) => other.start >= start && other.end <= end).length === 1 ? [{ start, end, price }] : [];
  });
}

/** Offers read from the page's text. */
function offersInText({ lines, span }: Text): PageOffer[] {
  const priced = new Map<number, WrittenPrice[]>();
  lines.forEach((line, index) => {
    const prices = pricesIn(line.text);
    if (prices.length) priced.set(index, prices);
  });
  const out: PageOffer[] = [];
  const add = (name: string, quote: string, price: WrittenPrice | null) => {
    // The passage must hold the price whole and stay short; a long one is cut to the price itself.
    const kept = quote.length <= MAX_QUOTE ? quote : (price?.text ?? name);
    out.push({ name: name.slice(0, MAX_NAME).trim(), quote: kept.slice(0, MAX_QUOTE), price: price?.text ?? null, values: price?.values ?? [] });
  };

  for (const [index, prices] of [...priced].slice(0, 200)) {
    const line = lines[index].text;

    // The line itself names what costs that much.
    let settled = false;
    let beside = "";
    for (const piece of pieces(line, prices)) {
      const before = asName(line.slice(piece.start, piece.price.start));
      const after = asName(line.slice(piece.price.end, piece.end));
      const name = isName(before) ? before : !namesSomething(before) && isName(after) ? after : null;
      if (name) {
        const whole = flat(line.slice(piece.start, piece.end));
        add(name, whole.length <= MAX_QUOTE ? whole : flat(line.slice(piece.start, piece.price.end)), piece.price);
        settled = true;
      } else if (namesSomething(before) && !ACTION.test(foldWords(before))) settled = true; // A long sentence: whose price it is takes reading, not guessing.
      else if (prices.length === 1) beside = [before, after].find((part) => part !== "" && !namesSomething(part)) ?? "";
    }
    if (settled) continue;
    const price = prices.length === 1 ? prices[0] : null;

    // Otherwise the nearest box around it that holds exactly one name.
    for (let node: AnyNode | null = lines[index].el; node; node = node.parent) {
      const range = span.get(node);
      if (!range) continue;
      const inside = Array.from({ length: range[1] - range[0] }, (_, at) => range[0] + at);
      const money = inside.filter((at) => priced.has(at));
      const candidates = inside.filter((at) => !priced.has(at) && isName(asName(lines[at].text)));
      const rank = Math.max(0, ...candidates.map((at) => lines[at].rank));
      const names = candidates.filter((at) => lines[at].rank === rank);
      if (names.length === 0) continue;
      // Plain text is a name only when the box holds nothing else but the price.
      if (rank === 0 && (names.length > 1 || money.length > 1)) continue;

      let owner = names[0];
      let first = range[0];
      let last = range[1] - 1;
      if (names.length > 1) {
        /*
          Several names in one box are pairs only when the box starts with a
          name and every name is followed by its own price. A price above its
          name, a heading without a price or headings of two levels: not sure.
        */
        const order = [...names, ...money].sort((a, b) => a - b);
        const paired = !priced.has(order[0]) && order.every((at, place) => priced.has(at) || (place + 1 < order.length && priced.has(order[place + 1])));
        const oneLevel = new Set(names.map((at) => lines[at].level)).size === 1;
        const nearest = names.filter((at) => at < index).at(-1);
        if (!paired || !oneLevel || nearest === undefined) break;
        owner = nearest;
        first = owner;
        last = (names.find((at) => at > nearest) ?? range[1]) - 1;
      }

      const title = asName(lines[owner].text);
      const owned = money.filter((at) => at >= first && at <= last);
      const amounts = (at: number) => (priced.get(at) ?? []).map((item) => item.values.join("-")).join("|");
      if (new Set(owned.map(amounts)).size > 1 || price === null) {
        // Sizes of one product: told apart by the words beside each price, or not at all.
        const rest = (at: number) => flat(foldWords((priced.get(at) ?? []).reduce((text, item) => text.replace(item.text, ""), lines[at].text)));
        const told = price !== null && beside !== "" && owned.every((at) => at === index || rest(at) !== rest(index));
        if (told) add(`${title}, ${beside}`, flat(line), price);
        else add(title, flat(lines[owner].text), null);
      } else {
        // The whole card when it is short (it holds the weight and the persons), else from the name to the price.
        const box = flat(lines.slice(first, last + 1).map((item) => item.text).join(" "));
        const near = flat(lines.slice(Math.min(owner, index), Math.max(owner, index) + 1).map((item) => item.text).join(" "));
        const onlyItsOwn = amountsIn(box).length === owned.reduce((sum, at) => sum + amountsIn(lines[at].text).length, 0);
        add(beside ? `${title}, ${beside}` : title, box.length <= MAX_QUOTE && onlyItsOwn ? box : near, price);
      }
      break;
    }
  }
  return out;
}

type Data = Record<string, unknown>;
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);
const asData = (value: unknown): Data | null => (value && typeof value === "object" && !Array.isArray(value) ? (value as Data) : null);
const dataList = (value: unknown): Data[] => asList(value).flatMap((item): Data[] => {
  const data = asData(item);
  return data ? [data] : [];
});
const typesOf = (data: Data) => asList(data["@type"]).map((type) => String(type).replace(/^.*[/:]/, ""));
const SOLD = new Set(["Product", "ProductGroup", "IndividualProduct", "ProductModel", "Service", "MenuItem"]);
const POST_TYPES = new Set(["BlogPosting", "NewsArticle"]);
/** Where a page's own products stand in its data. Never "isRelatedTo", "isSimilarTo" or the subject of a review. */
const INTO = ["@graph", "mainEntity", "itemListElement", "item", "hasOfferCatalog", "makesOffer", "hasVariant", "hasMenu", "hasMenuSection", "hasMenuItem"];

type DataPrice = { text: string; values: number[] };

/** The price one schema.org Offer states now, or null: none, expired, or only the list price it is reduced from. */
function dataPrice(offer: Data, now: Date): DataPrice | null {
  const until = typeof offer.priceValidUntil === "string" ? Date.parse(offer.priceValidUntil) : Number.NaN;
  if (until + 24 * 60 * 60 * 1000 < now.getTime()) return null;
  const amount = (value: unknown): { written: string; value: number } | null => {
    const written = typeof value === "number" ? String(value) : typeof value === "string" ? value.trim() : "";
    // schema.org writes a plain decimal, "1900.00": anything else is not read.
    return /^\d+(?:\.\d+)?$/.test(written) && Number(written) > 0 ? { written: written.replace(/\.0+$/, ""), value: Number(written) } : null;
  };
  const specs = dataList(offer.priceSpecification).filter((item) => !/ListPrice|StrikethroughPrice|SRP|MSRP/i.test(String(item.priceType ?? "")));
  const spec = specs.length === 1 ? specs[0] : null;
  const currency = offer.priceCurrency ?? spec?.priceCurrency;
  if (typeof currency !== "string" || !/^[A-Za-z]{3}$/.test(currency)) return null;
  const low = amount(offer.lowPrice);
  const high = amount(offer.highPrice);
  if (low && high && high.value > low.value) return { text: `${low.written} - ${high.written} ${currency}`, values: [low.value, high.value] };
  if (low && !high) return { text: `from ${low.written} ${currency}`, values: [low.value] };
  const price = amount(offer.price) ?? low ?? amount(spec?.price);
  return price ? { text: `${price.written} ${currency}`, values: [price.value] } : null;
}

/** Offers in the page's structured data. The quote is made of the data's own fields. */
function offersInData($: CheerioAPI, now: Date): { offers: PageOffer[]; post: boolean } {
  const offers: PageOffer[] = [];
  let post = false;
  let left = 2_000;
  const plain = (value: unknown) => (typeof value === "string" ? flat(load(`<p>${value.replace(/</g, "&lt;")}</p>`)("p").text()) : "");
  const add = (name: string, price: DataPrice | null) => {
    if (!name || name.length > MAX_NAME || !namesSomething(name)) return;
    offers.push({ name, quote: price ? `${name}: ${price.text}` : name, price: price?.text ?? null, values: price?.values ?? [] });
  };
  const visit = (value: unknown, depth: number): void => {
    left -= 1;
    if (depth > 10 || left < 0) return;
    if (Array.isArray(value)) return value.forEach((item) => visit(item, depth + 1));
    const data = asData(value);
    if (!data) return;
    const types = typesOf(data);
    if (types.some((type) => POST_TYPES.has(type))) post = true;
    const stated = dataList(data.offers);
    if (types.some((type) => SOLD.has(type)) && !stated.some((offer) => /Discontinued/i.test(String(offer.availability ?? "")))) {
      const name = plain(data.name);
      const variants = stated.map((offer) => ({ name: plain(offer.name), price: dataPrice(offer, now) }));
      if (new Set(variants.map((variant) => variant.price?.text ?? "")).size <= 1) add(name, variants[0]?.price ?? null);
      // Several prices: each with its own variant name, or none that is certain.
      else if (variants.every((variant) => variant.name && variant.name !== name) && new Set(variants.map((variant) => variant.name)).size === variants.length) {
        for (const variant of variants) add(foldWords(variant.name).includes(foldWords(name)) ? variant.name : `${name}, ${variant.name}`, variant.price);
      } else add(name, null);
    } else if (types.includes("Offer")) {
      add(plain(asData(data.itemOffered)?.name) || plain(data.name), dataPrice(data, now));
    }
    for (const key of INTO) if (data[key] !== undefined) visit(data[key], depth + 1);
  };
  $('script[type="application/ld+json"]').each((_, element) => {
    try {
      visit(JSON.parse($(element).text()), 0);
    } catch {
      // Broken data on the page: its text still counts.
    }
  });
  return { offers, post: post && offers.length === 0 };
}

const OLD_PRICE = /(?:^|[\s_-])(?:old|was|before|compare|regular|original|crossed|strike|strikethrough|rrp|uvp|vechi|barrato|tachado|barre)(?:[\s_-]|$)/i;

/** Takes off the page what is not its own offer at today's price: menus, forms, hidden text, related products and crossed-out prices. */
function strip($: CheerioAPI): void {
  $("script, style, noscript, template, svg, nav, footer, aside, select, option, button, textarea, iframe, [hidden], [role=navigation], [role=banner], [role=button], [role=dialog]").remove();
  $('body > header:not(:has(h1)), header:has(nav), .screen-reader-text, .sr-only, .visually-hidden, a.button, a.btn, [style*="display:none"], [style*="display: none"]').remove();
  $('[class*="related"], [id*="related"], [class*="upsell"], [class*="up-sell"], [class*="cross-sell"], [class*="recently-viewed"], [class*="cookie"], [id*="cookie"], [class*="mini-cart"], [class*="cart-drawer"]')
    .not("html, body, main, article")
    .remove();
  $('del, s, strike, [style*="line-through"]').remove();
  $("[class]").each((_, element) => {
    const node = $(element);
    if (!OLD_PRICE.test(node.attr("class") ?? "")) return;
    const text = node.text();
    if (text.length > 60 || amountsIn(text).length !== 1) return;
    // Called the old price only when a current one stands beside it.
    const others = (box: typeof node) => box.contents().toArray().some((child) => child !== element && !$(child).find(element).length && amountsIn($(child).text()).length > 0);
    if (others(node.parent()) || others(node.parent().parent())) node.remove();
  });
}

/** Offers whose price was taken away because the page gives two: a third mention does not bring one back. */
const uncertain = new WeakSet<PageOffer>();
/** The same price, or one end of a range that the other mention gives in full. */
const sameAmount = (a: number[], b: number[]) => a.some((value) => b.includes(value));

/** One entry per offer, the first mention keeping its words. Two different prices for one name and size are no price. */
function agreed(offers: PageOffer[]): PageOffer[] {
  const byKey = new Map<string, PageOffer>();
  for (const offer of offers) {
    const key = offerKey(offer.name) || foldWords(offer.name);
    const known = byKey.get(key);
    if (!known) byKey.set(key, offer);
    else if (uncertain.has(known) || offer.values.length === 0) continue;
    else if (known.values.length === 0) byKey.set(key, offer);
    else if (!sameAmount(known.values, offer.values)) {
      const unpriced: PageOffer = { name: known.name, quote: known.name, price: null, values: [] };
      uncertain.add(unpriced);
      byKey.set(key, unpriced);
    }
  }
  return [...byKey.values()];
}

/** A page's offers, from its own text and Product data. Pure. */
export function offersOnPage(html: string, now: Date = new Date()): PageRead {
  const $ = load(html);
  const meta = flat($('meta[name="description"]').attr("content") ?? "");
  const data = offersInData($, now);
  const post = data.post || $("body").hasClass("single-post");
  const title = flat($("title").first().text()) || null;
  strip($);
  const body = $("body").get(0);
  return {
    title,
    description: meta ? meta.slice(0, 160) : null,
    headline: flat($("h1").first().text()) || null,
    post,
    offers: post || !body ? [] : agreed([...offersInText(linesOf(body)), ...data.offers]),
  };
}

/* ------------------------------------------------------------------------ */
/* Which pages to read                                                      */
/* ------------------------------------------------------------------------ */

/** Never read: baskets, accounts, search and filter pages, archives, files, the site's own machinery and legal pages. */
const NEVER = [
  /(^|\/)(feed|rss|atom|tag|tags|author|autor|page|wp-content|wp-admin|wp-json|admin|administrator|api|cdn-cgi)(\/|$)/i,
  /(^|\/)(cart|basket|bag|cos|cosul|cosul-meu|cos-de-cumparaturi|carrello|carrito|cesta|panier|warenkorb|winkelwagen|winkelmand|koszyk|carrinho|checkout|finalizare|finalizare-comanda|cassa|kasse|afrekenen|caisse)(\/|$)/i,
  /(^|\/)(account|my-account|customer|contul-meu|cont|mein-konto|mon-compte|mi-cuenta|minha-conta|moje-konto|login|log-in|signin|sign-in|signup|sign-up|register|autentificare|inregistrare|wishlist|favorite|compare)(\/|$)/i,
  /(^|\/)(search|cautare|cerca|buscar|recherche|suche|zoeken|szukaj|pesquisa|filter|filtru|filtre|filtro)(\/|$)/i,
  /(^|\/)(privacy|cookies?|gdpr|rgpd|terms|termeni|politica-|politique-|polityka|regulamin|agb|impressum|datenschutz|mentions-legales|aviso-legal|note-legali|informativa|condizioni|condiciones-|conditions-|algemene-voorwaarden|voorwaarden|refund|retur|widerruf)/i,
  /\.(xml|json|txt|pdf|jpe?g|png|gif|webp|avif|svg|css|js|zip|mp4|mp3)$/i,
];
const POST_PATH = /^\/(?:[a-z]{2}\/)?(?:blog|news|stiri|noutati|articole|articles|article|journal|notizie|noticias|actualites|aktuelles|ratgeber|nieuws|aktualnosci|wiadomosci|retete)(?:\/|$)|^\/\d{4}\/\d{1,2}\//i;
/** Beginnings of the address words of pages that sell: product, category, menu, collection, service and price pages. */
const SELLS =
  /^(?:product|produs|prodott|produit|produkt|produto|shop|store|magazin|negozio|tienda|boutique|loja|sklep|winkel|collection|colect|collezion|colec|categor|kategor|meniu|menu|speisekarte|carta|carte|cardapio|service|servic|serviz|leistung|dienst|uslug|ofert|offer|angebot|pachet|packag|pacchett|paquet|paket|pret|pric|prezz|preci|tarif|preis|prijz|cennik|prec|listin|plans|catering)/;
const PRICE_LIST = /^(?:pret|preturi|prices|pricing|prezzi|listino|precios|tarifas?|tarifs?|preise|preisliste|prijzen|cennik|precos|meniu|menu|speisekarte|cardapio|oferta|oferte)$/;

const LANGUAGE_CODE: Record<string, string> = { English: "en", Spanish: "es", French: "fr", Italian: "it", German: "de", Portuguese: "pt", Dutch: "nl", Polish: "pl", Romanian: "ro" };
const LANGUAGE_CODES = new Set(Object.values(LANGUAGE_CODE));

/** The page's address without fragment, or null when it must not be read. An address with a query is a filter, a search or a tracking link. */
function readableUrl(url: string, scope: SiteScope): string | null {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  parsed.hash = "";
  if (parsed.search || !inScope(parsed, scope)) return null;
  let path = parsed.pathname;
  try {
    path = decodeURIComponent(path);
  } catch {
    // A malformed escape: judged as written.
  }
  return NEVER.some((pattern) => pattern.test(path)) ? null : parsed.toString();
}

const pathOf = (url: string) => new URL(url).pathname.replace(/\/+$/, "");
/** One page, however its address is written: with or without "www." and the last slash. */
const pageKey = (url: string) => `${new URL(url).hostname.replace(/^www\./, "")}${pathOf(url)}`;
const addressWords = (url: string) => foldWords(pathWords(url)).split(" ").filter(Boolean);
const sellsSomething = (url: string) => addressWords(url).some((word) => SELLS.test(word));

const termsFor = (input: OffersInput) =>
  topicTerms(input.topic, { language: input.language, places: [input.sheet.market?.area, input.sheet.market?.country].filter(Boolean).join(" ") });
/** Figures in the topic, such as the 6 of "for 6 persons". */
const topicFigures = (input: OffersInput) => new Set(`${input.topic.title} ${input.topic.targetKeyword}`.match(/\d+/g) ?? []);

type Candidate = KnownPage & {
  /** How well its address and title match the topic; 0 when they do not. */
  fit: number;
  score: number;
  sells: boolean;
  priceList: boolean;
  /** It stands in another language's part of the site. */
  otherLanguage: boolean;
};

function rankPages(known: KnownPage[], posts: ReadonlySet<string>, input: OffersInput): Candidate[] {
  const code = LANGUAGE_CODE[normalizeLanguage(input.language) ?? ""] ?? null;
  const folderLanguage = (url: string) => {
    const first = pathOf(url).split("/")[1]?.toLowerCase().split("-")[0] ?? "";
    return LANGUAGE_CODES.has(first) ? first : null;
  };
  const list = known.filter((page) => pathOf(page.url) !== "" && !posts.has(pageKey(page.url)) && !POST_PATH.test(pathOf(page.url)));
  const ownFolder = code !== null && list.some((page) => folderLanguage(page.url) === code);
  const words = list.map((page) => distinctiveWords(`${pageTitle(page.title) ?? ""} ${pathWords(page.url)}`, input.language));
  const terms = withoutCommon(termsFor(input), words);
  const figures = topicFigures(input);
  return list
    .map((page, index) => {
      const address = addressWords(page.url);
      const fit = topicFit(terms, words[index]);
      const folder = folderLanguage(page.url);
      const sells = sellsSomething(page.url);
      return {
        ...page,
        fit,
        score: fit * 2 + (sells ? 1.5 : 0) + (address.some((word) => figures.has(word)) ? 0.5 : 0),
        sells,
        priceList: PRICE_LIST.test(address.at(-1) ?? ""),
        otherLanguage: code !== null && (folder !== null ? folder !== code : ownFolder),
      };
    })
    .sort((a, b) => b.score - a.score || a.url.length - b.url.length);
}

/** The pages about the topic, then a price list or menu, then the home page of a small site. Pages in another language only when there is none in the article's. */
function pagesToRead(ranked: Candidate[], home: string): string[] {
  const inLanguage = (list: Candidate[]) => (list.some((page) => !page.otherLanguage) ? list.filter((page) => !page.otherLanguage) : list);
  const urls = inLanguage(ranked.filter((page) => page.fit > 0)).slice(0, MAX_READ).map((page) => page.url);
  const lists = inLanguage(ranked.filter((page) => page.priceList && page.fit === 0));
  urls.push(...lists.slice(0, Math.min(2, MAX_READ - urls.length)).map((page) => page.url));
  if (urls.length < 2) urls.push(home);
  return urls;
}

async function knownPagesOf(websiteId: string, now: Date): Promise<KnownPages> {
  const [verified, crawled, published, posts, [site]] = await Promise.all([
    cachedPages(websiteId, now),
    db.select({ url: pages.url, title: pages.title, description: pages.metaDescription, status: pages.statusCode }).from(pages).where(eq(pages.websiteId, websiteId)).limit(1_000),
    db.select({ url: articles.publishedUrl }).from(articles).where(and(eq(articles.websiteId, websiteId), isNotNull(articles.publishedUrl))).limit(2_000),
    db.select({ url: sitePosts.url }).from(sitePosts).where(and(eq(sitePosts.websiteId, websiteId), eq(sitePosts.postType, "posts"))).limit(5_000),
    db.select({ sitemapUrl: websites.sitemapUrl }).from(websites).where(eq(websites.id, websiteId)).limit(1),
  ]);
  return {
    pages: [
      ...verified.filter((page) => page.isHtml).map((page) => ({ url: page.finalUrl ?? page.url, title: page.title, description: page.description ?? null, verified: true })),
      ...crawled
        .filter((page) => page.status !== null && page.status >= 200 && page.status < 300)
        .map((page) => ({ url: page.url, title: page.title, description: page.description, verified: false })),
    ],
    posts: [...published, ...posts].flatMap((row) => row.url ?? []),
    sitemapUrl: site?.sitemapUrl ?? null,
  };
}

/** A shop's categories and products first, then its pages; posts, pictures, tags and authors never (null). */
function childOrder(loc: string): number | null {
  const sells = /(product|produs|prodott|produit|produkt|collection|categor|service|servic)/i.test(loc);
  if (/(post|blog|news|tag|author|user|image|video|attachment)/i.test(loc) && !/(product|collection)/i.test(loc)) return null;
  return sells ? (/(cat|collection)/i.test(loc) ? 0 : 1) : /page/i.test(loc) ? 2 : 3;
}

/**
 * The site's own list of pages, for finding the ones about this subject. Not
 * link-inventory.ts's reader: that one takes a site's first few hundred
 * pages and posts, and a shop's products come last in them.
 */
async function sitemapPagesOf(scope: SiteScope, configured: string | null, stopAt: number): Promise<string[]> {
  let left = MAX_SITEMAP_FILES;
  const read = async (url: string, wanted: RegExp): Promise<string> => {
    if (left <= 0 || Date.now() >= stopAt || !inScope(url, scope)) return "";
    left -= 1;
    const file = await fetchWithinScope(url, scope, { maxBytes: MAX_SITEMAP_BYTES, readBody: () => true });
    return file.ok && file.body && wanted.test(file.body) ? file.body : "";
  };
  const MAP = /<(?:urlset|sitemapindex)\b/i;
  const locs = (xml: string) => extractLocs(xml).map((entry) => entry.loc);
  const robots = configured ? "" : await read(`${scope.origin}/robots.txt`, /sitemap/i);
  const named = [...robots.matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((match) => match[1]).slice(0, 2);
  const usual = ["/sitemap.xml", "/sitemap_index.xml", "/wp-sitemap.xml"].map((path) => `${scope.origin}${path}`);
  for (const source of configured ? [configured] : new Set([...named, ...usual])) {
    const xml = await read(source, MAP);
    if (!xml) continue;
    if (!isSitemapIndex(xml)) return locs(xml).slice(0, MAX_LISTED);
    const children = locs(xml)
      .flatMap((loc) => {
        const order = childOrder(loc);
        return order === null ? [] : [{ loc, order }];
      })
      .sort((a, b) => a.order - b.order)
      .slice(0, left);
    const files = await Promise.all(children.map((child) => read(child.loc, MAP)));
    return files.flatMap((file) => (file && !isSitemapIndex(file) ? locs(file) : [])).slice(0, MAX_LISTED);
  }
  return [];
}

async function readPage(url: string, scope: SiteScope): Promise<{ url: string; html: string } | null> {
  const page = await fetchWithinScope(url, scope, { maxBytes: MAX_PAGE_BYTES, readBody: (type) => /html/i.test(type) });
  return page.ok && page.body ? { url: page.finalUrl, html: page.body } : null;
}

/** `work`, or `fallback` when it fails or is not done in time. */
async function within<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), Math.max(0, ms));
  });
  try {
    return await Promise.race([work.catch(() => fallback), late]);
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------------ */
/* The offers of one topic                                                  */
/* ------------------------------------------------------------------------ */

type Found = PageOffer & {
  url: string | null;
  pageTitle: string | null;
  origin: VerifiedOffer["origin"];
  observedAt: string;
  /** The page is about this very offer (its headline names it), not a list that mentions it. */
  ownPage: boolean;
  /** How well the page's headline fits the topic. */
  pageFit: number;
};

/** What the owner typed or confirmed about its services, packages and prices. */
function ownerOffers(sheet: BusinessSheet, now: Date): Found[] {
  const stored = sheet.updatedAt ? new Date(sheet.updatedAt) : now;
  const observedAt = (Number.isNaN(stored.getTime()) ? now : stored).toISOString();
  return sheet.facts
    .filter((fact) => fact.origin === "customer" && (fact.kind === "price" || fact.kind === "package" || fact.kind === "service"))
    .flatMap((fact) => {
      const quote = flat(fact.text).slice(0, MAX_QUOTE);
      if (!quote) return [];
      const prices = pricesIn(quote);
      const price = prices.length === 1 ? prices[0] : null;
      const around = price ? [asName(quote.slice(0, price.start)), asName(quote.slice(price.end))] : [];
      const name = (around.find(isName) ?? quote).slice(0, MAX_NAME);
      return [{ name, quote, price: price?.text ?? null, values: price?.values ?? [], url: null, pageTitle: null, origin: "customer" as const, observedAt, ownPage: false, pageFit: 0 }];
    });
}

/** One entry per offer across the pages: the owner's word first, then the offer's own page; no price where two equal sources disagree. */
function merged(found: Found[]): Found[] {
  const groups = new Map<string, Found[]>();
  for (const offer of found) {
    const key = offerKey(offer.name) || foldWords(offer.name);
    groups.set(key, [...(groups.get(key) ?? []), offer]);
  }
  const trust = (offer: Found) => (offer.origin === "customer" ? 2 : offer.ownPage ? 1 : 0);
  return [...groups.values()].map((group) => {
    const priced = group.filter((offer) => offer.values.length > 0).sort((a, b) => trust(b) - trust(a));
    const best = priced[0];
    if (!best) return group[0];
    const sure = priced.filter((offer) => trust(offer) === trust(best)).every((offer) => sameAmount(offer.values, best.values));
    return sure ? best : { ...best, price: null, values: [], quote: best.name };
  });
}

/** The offers on the subject, the closest first. */
function chosen(found: Found[], input: OffersInput): VerifiedOffer[] {
  const all = merged(found);
  const words = all.map((offer) => distinctiveWords(offer.name, input.language));
  const terms = withoutCommon(termsFor(input), words);
  const figures = topicFigures(input);
  const scored = all.map((offer, index) => ({ offer, fit: topicFit(terms, words[index]) }));
  const named = new Set(scored.filter(({ offer, fit }) => fit > 0 && offer.price).map(({ offer }) => offer.url));
  const matching = scored
    // "Classic, 6 persons" on the page about party platters: the page says what it is, where none of its offers does.
    .map(({ offer, fit }) => ({ offer, fit: fit === 0 && offer.pageFit > 0 && offer.price && !named.has(offer.url) ? 0.5 : fit }))
    .filter(({ fit }) => fit > 0);
  const best = Math.max(0, ...matching.map(({ fit }) => fit));
  return matching
    // Less than half as close as the best one: another product.
    .filter(({ fit }) => fit >= best * 0.5)
    .map(({ offer, fit }) => {
      const sized = (offer.name.match(/\d+/g) ?? []).some((figure) => figures.has(figure));
      return { offer, score: fit * 2 + (offer.price ? 1.5 : 0) + (offer.origin === "customer" ? 0.5 : 0) + (sized ? 0.5 : 0) };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_OFFERS)
    .map(({ offer }, index) => ({
      id: `O${index + 1}`,
      name: offer.name,
      quote: offer.quote,
      price: offer.price,
      url: offer.url,
      pageTitle: offer.pageTitle,
      origin: offer.origin,
      observedAt: offer.observedAt,
    }));
}

/**
 * The customer's own offers on the article's subject, at most MAX_OFFERS, and
 * its own pages about it (for links). See the top of this file.
 */
export async function offersForTopic(input: OffersInput, deps: OffersDeps = {}): Promise<OffersResult> {
  const now = (deps.now ?? (() => new Date()))();
  const started = Date.now();
  const leftOf = (ms: number) => started + ms - Date.now();
  try {
    const scope = siteScope({ url: input.website.url, domain: input.website.domain });
    const known = await within<KnownPages>((deps.knownPages ?? knownPagesOf)(input.website.id, now), 5_000, { pages: [], posts: [], sitemapUrl: null });

    const posts = new Set(known.posts.flatMap((url) => (inScope(url, scope) ? [pageKey(url)] : [])));
    const byKey = new Map<string, KnownPage>();
    const collect = (page: KnownPage) => {
      const url = readableUrl(page.url, scope);
      if (!url) return;
      const before = byKey.get(pageKey(url));
      if (!before) byKey.set(pageKey(url), { ...page, url });
      else if (!before.title && page.title) byKey.set(pageKey(url), { ...before, title: page.title, description: before.description ?? page.description });
    };
    known.pages.forEach(collect);

    // The site's whole list, only when the pages we know do not already answer the topic.
    let ranked = rankPages([...byKey.values()], posts, input);
    if (ranked.filter((page) => page.fit > 0 && page.sells && !page.otherLanguage).length < MAX_READ) {
      const listed = await within((deps.sitemapPages ?? sitemapPagesOf)(scope, known.sitemapUrl, started + FIND_MS - LAST_REQUEST_MS), leftOf(FIND_MS), []);
      for (const url of listed) collect({ url, title: null, description: null, verified: false });
      ranked = rankPages([...byKey.values()], posts, input);
    }

    const fetchPage = deps.fetchPage ?? readPage;
    const read = await Promise.all(
      pagesToRead(ranked, new URL("/", scope.origin).toString()).map(async (url) => {
        const page = await within(fetchPage(url, scope), leftOf(TOTAL_MS), null);
        const landed = page ? readableUrl(page.url, scope) : null;
        // Sent elsewhere: off the site, to a basket or a login, or to the home page in place of a page that is gone.
        if (!page || !landed || (pathOf(landed) === "" && pathOf(url) !== "") || posts.has(pageKey(landed))) return null;
        return { url: landed, ...offersOnPage(page.html, now) };
      }),
    );

    const terms = termsFor(input);
    const found = ownerOffers(input.sheet, now);
    const seen = new Set<string>();
    const about: { page: OfferPage; fit: number }[] = [];
    for (const page of read) {
      if (!page || page.post || seen.has(pageKey(page.url))) continue;
      seen.add(pageKey(page.url));
      const headline = page.headline ? asName(page.headline) : "";
      const title = (headline && headline.length <= MAX_NAME ? headline : null) ?? pageTitle(page.title) ?? pathWords(page.url);
      const isHome = pathOf(page.url) === "";
      const pageFit = isHome ? 0 : topicFit(terms, distinctiveWords(title, input.language));
      if (pageFit > 0) about.push({ page: { url: page.url, title, description: page.description }, fit: pageFit });
      const common = { url: page.url, pageTitle: title, origin: "page" as const, observedAt: now.toISOString(), pageFit };
      const headlineKey = offerKey(headline).split(" ").filter(Boolean);
      for (const offer of page.offers) {
        const key = offerKey(offer.name).split(" ");
        found.push({ ...offer, ...common, ownPage: headlineKey.length > 0 && headlineKey.every((word) => key.includes(word)) });
      }
      // A page about one thing on sale whose price is not certain: still the customer's offer.
      if (pageFit > 0 && sellsSomething(page.url) && isName(headline)) found.push({ name: headline, quote: headline, price: null, values: [], ...common, ownPage: true });
    }

    const offers = chosen(found, input);
    const links = [
      ...about.sort((a, b) => b.fit - a.fit).map(({ page }) => page),
      ...ranked
        .filter((page) => page.verified && page.fit > 0 && !page.otherLanguage && !seen.has(pageKey(page.url)))
        .map((page) => ({ url: page.url, title: pageTitle(page.title) ?? pathWords(page.url), description: page.description })),
    ].slice(0, MAX_PAGES);

    let outcome: OfferOutcome = "no_match";
    if (offers.length > 0) outcome = offers.some((offer) => offer.price) ? "found" : "no_prices";
    else if (seen.size === 0) outcome = byKey.size === 0 ? "no_pages" : "unreadable";
    return { offers, pages: links, outcome };
  } catch {
    return { offers: [], pages: [], outcome: "unreadable" };
  }
}
