import { createHash } from "node:crypto";

import { load } from "cheerio";
import type { AnyNode, Element } from "domhandler";

import { comparableLinkUrl } from "@/lib/backlinks/follow";
import { normalizeLanguage } from "@/lib/websites/languages";

import { BLOCK_IDS } from "./article-blocks";
import { topicStems } from "./business-facts";
import {
  ASSESSMENT_POLICY, type ArticleAssessment, type AssessmentBasis, type AssessmentCheck, type CheckComponent, type CheckField, type CheckStatus,
  type EvidenceFinding, type VerifiedOffer,
} from "./guard-types";
import { HTML_BLOCK_ATTRIBUTE, HTML_BLOCK_KIND } from "./html-block";
import { articleLinkChecks } from "./link-check";
import { foldWords, moneyText, parseAmounts, sameMoney, saysFrom, type Amount } from "./money";
import type { ResearchBrief } from "./research-types";
import { reviewHash, type ReviewFields } from "./review";
import { hostRole, sellersNamedIn } from "./source-policy";
import { personsIn } from "./voice-plan";
import { writingEvidence } from "./writing-evidence";

/**
 * The last look at an article, over everything that will be saved: title,
 * slug, meta description, the whole body with its tables, links, cards and
 * banners, and the pictures' descriptions (lib/articles/article-guard.ts).
 *
 * Code only, no model and no network, so it can run again for free on every
 * edit. It compares the text with what the business states about itself
 * (AssessmentBasis); what a sentence MEANS is the evidence check's work
 * (evidence-check.ts), whose result is taken over here.
 *
 * Every mandatory component always gets at least one result. A check that
 * could not be made says "unavailable", never "pass".
 */
export type AssessmentInput = {
  article: ReviewFields;
  basis: AssessmentBasis;
  research: ResearchBrief | null;
  researchMode: "off" | "pilot" | "on";
  /** `checked: true` also for an article with no format to check (assessmentFormat, format-record.ts). */
  format: { held: boolean; problems: string[]; checked: boolean };
  now?: Date;
};

/**
 * The assessment with a fingerprint of its readable text (title, meta
 * description, body words): the evidence result stays valid while that is the
 * same, also when only a picture changed. Without it the whole revision counts.
 */
type StoredAssessment = ArticleAssessment & { textRevision?: string };

/** A text with many problems is refused by the first few of each kind. */
const MAX_PER_COMPONENT = 8;

/* ------------------------------- the pieces ------------------------------- */

/** One paragraph, heading, list item, cell, label or picture description. */
type Piece = {
  field: CheckField;
  kind: "text" | "heading" | "item" | "cell" | "label" | "alt";
  text: string;
  /** What a reader sees together with it: its heading, its table row, the rest of its banner. */
  context: string;
  /** The column's heading, for a cell. */
  column: string;
  /** In the Sources or Recommended list: titles of other pages, not statements of this article. */
  listed: boolean;
  /** Inside a block of code the customer pasted: the customer's own words. */
  custom: boolean;
  quoted: boolean;
};
type Scope = Omit<Piece, "text" | "context"> & { around: string };
type ArticleLink = { href: string; field: CheckField; text: string; listed: boolean };
type Parts = { pieces: Piece[]; links: ArticleLink[] };

const BLOCK_TAGS: ReadonlySet<string> = new Set((
  "p li ul ol h1 h2 h3 h4 h5 h6 table caption thead tbody tfoot tr td th blockquote figure figcaption div section aside header footer article main nav dl dt dd details summary pre hr"
).split(" "));
const FIELD_NAMES: Record<CheckField, string> = {
  title: "title", slug: "web address", meta: "meta description", body: "article", image: "picture description", banner: "banner or card",
};
const tidy = (text: string) => text.replace(/\s+/g, " ").trim();

function partsOf(article: Pick<ReviewFields, "bodyHtml"> & Partial<ReviewFields>): Parts {
  const parts: Parts = { pieces: [], links: [] };
  const alone = (field: CheckField, kind: Piece["kind"], value: string | null | undefined) => {
    const text = tidy(value ?? "");
    if (text) parts.pieces.push({ field, kind, text, context: text, column: "", listed: false, custom: false, quoted: false });
  };
  alone("title", "heading", article.title);
  alone("slug", "label", article.slug?.replace(/[-_/]+/g, " "));
  alone("meta", "text", article.metaDescription);
  alone("image", "alt", article.imageAlt);

  const $ = load(article.bodyHtml ?? "", null, false);
  let words = "";
  let heading = "";
  let before = "";
  let listed = false;
  const said = (node: AnyNode) => {
    const copy = $(node).clone();
    copy.find("br, p, li, td, th, div, h2, h3, h4").append(" ");
    return tidy(copy.text());
  };
  const flush = (scope: Scope) => {
    const text = tidy(words);
    words = "";
    if (!text) return;
    if (scope.kind === "heading") heading = text;
    // The line above belongs to a price ("For 6 people:", then "180 lei"), except inside a list, where it is another product's.
    const context = scope.around || [heading, scope.kind === "item" ? "" : before, text].join(" | ");
    parts.pieces.push({ field: scope.field, kind: scope.kind, column: scope.column, listed: scope.listed, custom: scope.custom, quoted: scope.quoted, text, context });
    if (scope.kind !== "item") before = text;
  };
  const walk = (nodes: AnyNode[], scope: Scope) => {
    for (const node of nodes) {
      if (node.type === "text") { words += node.data; continue; }
      if (node.type !== "tag") continue;
      const el = node as Element;
      const tag = el.name.toLowerCase();
      if (tag === "br") { words += " "; continue; }
      const block = BLOCK_TAGS.has(tag);
      if (block) flush(scope);

      const inner: Scope = { ...scope };
      const marker = el.attribs[HTML_BLOCK_ATTRIBUTE];
      if (marker !== undefined) {
        listed = false;
        inner.field = "banner";
        inner.custom = marker === HTML_BLOCK_KIND;
        inner.around = said(el);
      }
      if (/^h[1-6]$/.test(tag)) {
        const id = el.attribs.id ?? "";
        if (tag === "h2" || Object.values<string>(BLOCK_IDS).includes(id)) listed = id === BLOCK_IDS.sources || id === BLOCK_IDS.recommended;
        inner.kind = "heading";
      } else if (tag === "li" || tag === "dd") inner.kind = "item";
      else if (tag === "blockquote" || tag === "q") inner.quoted = true;
      else if (tag === "td" || tag === "th") {
        const row = $(el).closest("tr");
        const first = $(el).closest("table").find("tr").first();
        const head = first.children().toArray()[$(el).index()];
        inner.kind = "cell";
        inner.column = !head || first.is(row) ? "" : said(head);
        inner.around = tidy([heading, inner.column, ...row.children().toArray().map(said)].join(" | "));
      }
      inner.listed = listed;

      const attribute = (kind: "label" | "alt", field: CheckField, value: string | undefined) => {
        const text = tidy(value ?? "");
        if (text) parts.pieces.push({ field, kind, text, context: inner.around || text, column: "", listed, custom: inner.custom, quoted: false });
      };
      attribute("label", inner.field, el.attribs["aria-label"]);
      attribute("label", inner.field, el.attribs.title);
      if (tag === "img") attribute("alt", inner.field === "banner" ? "banner" : "image", el.attribs.alt);
      if (tag === "a" && el.attribs.href) parts.links.push({ href: el.attribs.href.trim(), field: inner.field, text: said(el), listed });
      walk(el.children, inner);
      if (block) flush(inner);
    }
  };
  const root: Scope = { field: "body", kind: "text", listed: false, custom: false, quoted: false, column: "", around: "" };
  walk($.root().contents().toArray(), root);
  flush(root);
  return parts;
}

/** Sentences, without splitting "nr. 5" or "20. Dezember". */
const sentencesOf = (text: string) => text.split(/(?<=[.!?…])(?<!(?<!\d)\d{1,2}\.)\s+(?=[\p{Lu}¿¡„“"«])|\s*[|;•]\s*/u).map(tidy).filter(Boolean);

/* ------------------------------- the results ------------------------------ */

function check(
  component: CheckComponent, status: CheckStatus, code: string, detail: string, field: CheckField | null = null, excerpt: string | null = null,
): AssessmentCheck {
  return { component, status, code, field, detail, excerpt: excerpt ? tidy(excerpt).slice(0, 200) : null };
}

/** The findings once each, blocks first, or the one result that says all is fine. */
function settled(found: AssessmentCheck[], fine: AssessmentCheck): AssessmentCheck[] {
  const once = new Map(found.map((item) => [`${item.code}|${item.field}|${item.detail}|${foldWords(item.excerpt ?? "")}`, item]));
  if (!once.size) return [fine];
  return [...once.values()].sort((a, b) => Number(b.status === "block") - Number(a.status === "block")).slice(0, MAX_PER_COMPONENT);
}

/* ------------------------------- other sellers ---------------------------- */

const sameAddress = (url: string) => comparableLinkUrl(url.trim().replace(/&amp;/gi, "&").replace(/^\/\//, "https://"));

/** A seller research refused counts like a known competitor; hostRole still lets an allowed one and a shared platform pass. */
const withExcluded = (basis: AssessmentBasis) => ({ ...basis.seller, competitors: [...basis.seller.competitors, ...basis.excludedSellers] });

function competitorChecks(parts: Parts, basis: AssessmentBasis): AssessmentCheck[] {
  const found: AssessmentCheck[] = [];
  for (const field of Object.keys(FIELD_NAMES) as CheckField[]) {
    const text = parts.pieces.filter((piece) => piece.field === field).map((piece) => piece.text).join("\n");
    if (!text) continue;
    for (const { name, excerpt } of sellersNamedIn(text, basis.seller, basis.excludedSellers)) {
      found.push(check("competitors", "block", "competitor_named",
        `The ${FIELD_NAMES[field]} names another seller, ${name.slice(0, 80)}. Remove the name and everything that belongs to its offer.`, field, excerpt));
    }
  }
  const seller = withExcluded(basis);
  // An agreed partner link is the links check's to judge (link-check.ts, "partner_conflict").
  const agreed = new Set(basis.links.allowedUrls.map(sameAddress));
  for (const link of parts.links) {
    if (!/^(?:https?:)?\/\//i.test(link.href) || agreed.has(sameAddress(link.href)) || hostRole(link.href, seller) !== "competitor") continue;
    found.push(check("competitors", "block", "competitor_link", `The ${FIELD_NAMES[link.field]} links to another seller's website. Remove the link.`, link.field, link.text || link.href));
  }
  return settled(found, check("competitors", "pass", "no_competitor", "No other seller is named or linked."));
}

/* ---------------------------------- prices -------------------------------- */

/** Small quantities as words, in the nine languages: "pentru șase persoane" keeps the 6 of "6 persoane". */
const NUMBER_WORDS: Record<string, string> = {
  2: "two doi doua dos deux due zwei dois duas twee dwa dwie dwoch", 3: "three trei tres trois tre drei drie trzy trzech",
  4: "four patru cuatro quatre quattro vier quatro cztery czterech", 5: "five cinci cinco cinq cinque funf vijf piec pieciu",
  6: "six sase seis sei sechs zes szesc szesciu", 8: "eight opt ocho huit otto acht oito osiem osmiu",
  10: "ten zece diez dix dieci zehn dez tien dziesiec dziesieciu", 12: "twelve dozen doisprezece douasprezece doce douze dodici zwolf doze twaalf dwanascie dwunastu",
};
/** "180 lei/kg", "20 € pro Person", "90 lei pe oră": what one price is for. */
const PER_UNIT = /^ ?(?:\/ ?|(?:pe|per|pro|par|por|al|la|za|je|an?|the|each) )((?:kg|kilo|pers|ora|ore|hour|hora|heure|stunde|uur|godz|zi|day|dia|jour|giorn|tag|dag|lun|month|mes|mois|monat|maand|mies|year|an|jahr|jaar|buc|piec|piez|pezz|stuck|stuk|szt|unit|night|noapt|nuit|nott|noch|nacht|litr|mp|m2)[a-z]*)/;

type OwnPrice = { amount: Amount; stated: string; quantities: { number: string; unit: string }[]; per: string | null };

/** The prices of one own text, each with the quantity and the unit it is for. */
function ownPrices(text: string, withQuantity: boolean): OwnPrice[] {
  const clean = moneyText(text);
  const amounts = parseAmounts(clean);
  const quantitiesOf = (part: string) => [...part.matchAll(/(?<![\p{N}.,])(\d+(?:[.,]\d+)?)(?: ?[-–] ?(\d+))?(?![\p{N}%])(?: ?(\p{L}+))?/gu)]
    // "Platter for 6" needs no unit; "Platter 2026" is a year.
    .filter((match) => match[3] || !/^(?:19|20)\d\d$/.test(match[1]))
    .flatMap((match) => [match[1], match[2]].filter((number): number is string => Boolean(number)).map((number) => ({ number, unit: foldWords(match[3] ?? "").slice(0, 5) })));
  return amounts.map((amount) => {
    const earlier = amounts.filter((other) => other.end <= amount.start).at(-1)?.end ?? 0;
    const later = amounts.find((other) => other.start >= amount.end)?.start ?? clean.length;
    const ahead = quantitiesOf(clean.slice(earlier, amount.start));
    const after = clean.slice(amount.end, later);
    return {
      amount, stated: clean.slice(0, 160),
      quantities: withQuantity ? (ahead.length ? ahead : quantitiesOf(after)) : [],
      per: withQuantity ? (PER_UNIT.exec(foldWords(after))?.[1]?.slice(0, 4) ?? null) : null,
    };
  });
}

function hasQuantity(context: string, { number, unit }: OwnPrice["quantities"][number]): boolean {
  const folded = foldWords(moneyText(context));
  if (new RegExp(`(?<![\\d.,])${number.replace(/[.,]/, "[.,]")}(?!\\d|[.,]\\d)`).test(folded)) return true;
  // "1 kg" is also "the kilogram"; "6 persoane" is also "șase persoane".
  if (number === "1") return folded.includes(unit);
  return (NUMBER_WORDS[number]?.split(" ") ?? []).some((word) => new RegExp(`(?<![a-z])${word}(?![a-z])`).test(folded));
}

/** Amounts in research claims that may be used: an exact quotation, and not from another seller. */
function claimAmounts(research: ResearchBrief, basis: AssessmentBasis): Amount[] {
  const seller = withExcluded(basis);
  return writingEvidence(research).evidence.filter((card) => hostRole(card.url, seller) !== "competitor").flatMap((card) => parseAmounts(card.quote));
}

function excerptAt(text: string, { start, end }: Amount): string {
  const clean = moneyText(text);
  const from = start <= 80 ? 0 : clean.indexOf(" ", start - 80) + 1;
  return clean.slice(Math.min(from, start), Math.max(end, start + 110));
}

function priceChecks(parts: Parts, basis: AssessmentBasis, research: ResearchBrief | null): AssessmentCheck[] {
  const offers = basis.offers.flatMap((offer) => {
    const quoted = ownPrices(offer.quote, true);
    const extra = offer.price ? ownPrices(`${offer.name}, ${offer.price}`, true) : [];
    return [...quoted, ...extra.filter((price) => !quoted.some((other) => sameMoney(other.amount, price.amount)))];
  });
  // A statement that only repeats an offer must not excuse a lost quantity.
  const quotes = basis.offers.map((offer) => foldWords(tidy(offer.quote))).filter(Boolean);
  const statements = basis.ownStatements
    .filter((statement) => !quotes.some((quote) => foldWords(tidy(statement)).includes(quote)))
    .flatMap((statement) => ownPrices(statement, false));
  const claims = research ? claimAmounts(research, basis) : [];
  // "Gifts under 100 lei": the reader's budget, which the topic was chosen for, is not a price anybody charges.
  const asked = parseAmounts(`${basis.topic.title} | ${basis.topic.targetKeyword ?? ""}`);

  const found: AssessmentCheck[] = [];
  for (const piece of parts.pieces) {
    if (piece.listed || piece.custom) continue;
    for (const amount of parseAmounts(piece.text)) {
      const own = [...offers, ...statements].filter((price) => sameMoney(price.amount, amount));
      const ahead = moneyText(piece.text).slice(Math.max(0, amount.start - 60), amount.start).split(/[.!?;|] /).at(-1) ?? "";
      const from = amount.from || saysFrom(piece.column) || saysFrom(ahead);
      const kept = (price: OwnPrice) => (!price.amount.from || from)
        && (!price.quantities.length || price.quantities.some((quantity) => hasQuantity(piece.context, quantity)))
        && (!price.per || foldWords(piece.context).includes(price.per));
      if (own.some(kept)) continue;
      const where = FIELD_NAMES[piece.field];
      if (own[0]) {
        found.push(check("prices", "block", "price_qualifier_lost",
          `The ${where} gives ${amount.raw} without what belongs to it. The business states: "${own[0].stated}". Keep the quantity, unit and "from" next to the price.`,
          piece.field, excerptAt(piece.text, amount)));
      } else if (![...claims, ...asked].some((known) => sameMoney(known, amount))) {
        found.push(check("prices", "block", "price_unsupported",
          `The ${where} gives an amount, ${amount.raw}, that neither the business nor the research states. Correct it or remove it.`, piece.field, excerptAt(piece.text, amount)));
      }
    }
  }
  return settled(found, check("prices", "pass", "prices_ok", "Every amount of money is one the business or the research states."));
}

/* -------------------------------- conditions ------------------------------ */

/*
  Promises about an order, in the nine article languages (accents removed).
  Word tables, deliberately short: the phrases shops use, not every way to say
  them. What they miss is for the evidence check to find.
*/
const DELIVERY = String.raw`(?:deliver(?:y|ies|ed|s)?|shipping|livr(?:ar|am|at|eaz|ez)\w*|transport\w*|entregas?|entregamos|envios?|enviamos|livraisons?|livrons|livrees?|livrez|consegn\w+|spedi(?:zion|am|t)\w*|lieferung\w*|liefern|geliefert|versand\w*|fretes?|bezorg\w+|lever(?:ing|en)|verzend\w+|dostaw\w*|dostarcz\w+|przesylk\w+|wysylk\w+)`;
const FREE = String.raw`(?:free|gratuit\w*|gratis|offert(?:e|s|es)?|kostenlos\w*|kostenfrei\w*|darmow\w+|bezplatn\w+)`;
/** What may stand between "delivery" and "free". */
const LINK = String.raw`(?:is|are|always|este|e|sunt|va|fi|mereu|intotdeauna|la|domiciliu|es|son|siempre|a|domicilio|est|sont|toujours|domicile|sempre|sono|ist|sind|immer|nach|hause|sao|casa|altijd|thuis|jest|zawsze|do|domu|and|si|y|et|und|en|i|montaj\w*)`;
/** "delivery and 3 days of photos" are two things. */
const NOT_AND = "(?!(?:and|und|et|y|i|e|si) )";
const MONTH = String.raw`(?:jan|ian|ene|gen|sty|feb|fev|lut|mar|mae|maa|abr|apr|avr|kwi|mai|may|mag|mei|maj|jun|iun|giu|juin|cze|jul|iul|lug|juil|lip|aug|ago|aou|sie|sep|set|wrz|oct|okt|ott|out|paz|nov|noi|lis|dec|dic|dez|gru)\w*`;
const MOMENT = String.raw`(?:\d{1,2}(?:\.|st|nd|rd|th|er)?(?: de| of)? ${MONTH}|${MONTH} \d{1,2}|(?:ora|orele|las|le|alle|godz\w*\.?|um) \d{1,2}|\d{1,2}(?:[:.]\d{2}| ?h| (?:am|pm|uhr|uur)))`;
const SPAN = String.raw`(?:\d{1,3}(?: ?- ?\d{1,3})?[ -](?:de )?(?:working |business )?(?:hours?|hrs?|days?|minutes?|ore|zile|minute|horas|dias|minutos|heures|jours|giorni|minuti|stunden|tagen?|werktagen?|minuten|uur|dagen|werkdagen|godzin\w*|dni|h)|same[- ]day|next[- ]day|overnight|in aceeasi zi|a doua zi|el mismo dia|al dia siguiente|le jour meme|le lendemain|in giornata|il giorno (?:stesso|dopo)|am (?:selben|gleichen|nachsten) tag|no mesmo dia|no dia seguinte|dezelfde dag|volgende dag|tego samego dnia|nastepnego dnia)`;
const HOLIDAY = String.raw`(?:christmas|xmas|easter|black friday|cyber monday|new year\w*|holidays?|festive|valentine\w*|craciun\w*|pasti\w*|pastele|revelion\w*|anul nou|sarbator\w*|navidad\w*|pascua|nochevieja|noel|paques|fetes|natale|natalizi\w*|pasqua|capodanno|weihnacht\w*|oster\w*|silvester|natal|pascoa|kerst\w*|pasen|swia(?:t|tecz)\w*|wielkanoc\w*|summer|winter)`;
const PROMO = String.raw`(?:offers?|sale|deals?|promo\w*|ofert\w+|reducer\w+|descuentos?|rebajas|offres?|remises?|soldes|offert[ae]|scont\w+|saldi|angebot\w*|rabatt\w*|aktion\w*|descontos?|aanbieding\w*|korting\w*|znizk\w+|rabat\w*)`;
const DISCOUNT = String.raw`(?:discounts?|reducer\w+|rabat\w*|descuentos?|dto|remises?|reductions?|scont[oi]|nachlass|descontos?|korting\w*|znizk\w+)`;
const YEARS = String.raw`\d{1,3}[ -](?:de )?(?:years?|months?|days?|ani|luni|zile|anos?|meses|dias|ans|mois|jours|anni|mesi|giorni|jahren?|monaten?|tagen?|jaar|maanden|dagen|lat\w*|miesiec\w*|dni)`;
const GUARANTEE = String.raw`(?:guarantee|warranty|garantie|garantia|garanzia|gwarancj\w+)`;

const bounded = (...sources: string[]) => new RegExp(`(?<![a-z0-9])(?:${sources.join("|")})(?![a-z0-9])`);
const MENTIONS_DELIVERY = bounded(DELIVERY);

type Condition = {
  name: string;
  /** False when the same words often mean something else ("we deliver in every project"): never more than a warning. */
  sure: boolean;
  pattern: RegExp;
  /** What of the business's own words supports it, when that is not the same phrase. */
  support?: RegExp;
  /** A limit such as "over 300 lei" belongs to it. */
  limited?: boolean;
};
const CONDITIONS: readonly Condition[] = [
  {
    name: "free delivery", sure: true, limited: true,
    pattern: bounded(`${FREE} (?:[a-z-]+ )?${DELIVERY}`, `${DELIVERY}(?: ${LINK}){0,4} ${FREE}`, `${DELIVERY}(?: ${LINK}){0,2} (?:0 lei|inclus[aeo]?)`),
  },
  { name: "a delivery time", sure: true, pattern: bounded(`${DELIVERY}(?: ${NOT_AND}[a-z'-]+){0,4} ${SPAN}`, `${SPAN} ${DELIVERY}`) },
  {
    name: "a delivery area", sure: false, support: MENTIONS_DELIVERY,
    pattern: bounded(
      "we (?:also )?(?:deliver|ship) (?:to|in|across|throughout|anywhere|nationwide)", "livram (?:si )?(?:in|la|pe|oriunde)", "(?:entregamos|enviamos) (?:en|a|em|para)",
      "nous livrons (?:a|en|dans|partout)", "(?:consegniamo|spediamo) (?:a|in)", "wir (?:liefern|versenden) (?:in|nach|bundesweit)",
      "(?:wij|we) (?:bezorgen|leveren|verzenden) (?:in|naar|door)", "(?:dostarczamy|wysylamy|dowozimy) (?:do|w|na)",
    ),
  },
  {
    name: "an order deadline", sure: true,
    pattern: bounded(String.raw`(?:orders?|book|coman[dz]\w*|comenz\w*|pedidos?|pide|encarga\w*|reserv\w*|rezerv\w*|command\w+|ordin[aeio]\w*|prenot\w*|bestell?\w*|encomend\w+|zamow\w*)(?: [a-z0-9'-]+){0,5} (?:by|before|until|pana|inainte|antes|hasta|avant|jusqu'?au?|entro|fino|prima|bis|vor|ate|voor|uiterlijk|tot|do|przed)(?: (?:la|pe|de|in|el|del|las|le|les|il|alle|al|zum|dem|o|ao|as|op|dnia|cel tarziu))* ${MOMENT}`),
  },
  { name: "a seasonal offer", sure: true, pattern: bounded(`${HOLIDAY}(?: [a-z]+)? ${PROMO}`, `${PROMO}(?: [a-z]+){0,2} ${HOLIDAY}`) },
  { name: "a discount", sure: true, pattern: bounded(String.raw`\d{1,2} ?%(?: (?:de|di))? (?:off|${DISCOUNT})`, `${DISCOUNT}(?: [a-z]+){0,3} \\d{1,2} ?(?=%)`) },
  {
    name: "a guarantee or a return", sure: true,
    pattern: bounded(
      `${GUARANTEE}(?: (?:de|di|of|von|na|la))* ${YEARS}`, `${YEARS}(?: (?:de|di))? ${GUARANTEE}`,
      "money[- ]back", "we guarantee", "satisfaction guaranteed", "banii inapoi", "garantam", "satisfactie garantata", "garantizamos", "satisfaccion garantizada",
      "nous garantissons", "satisfait ou rembourse", "satisfaction garantie", "garantiamo", "soddisfatti o rimborsati", "soddisfazione garantita", "wir garantieren",
      String.raw`geld[- ]zuruck\w*`, "garantimos", "satisfacao garantida", "dinheiro de volta", "(?:wij|we) garanderen", "geld terug", "gwarantujemy", "zwrot pieniedzy",
      String.raw`(?:free returns?|returns? within|retur(?:ul)? gratuit\w*|retur(?:ul)? in|devolucion(?:es)? gratuitas?|retours? gratuits?|res[oi] gratuit[oi]|kostenlose (?:ruckgabe|retoure)|devolucao gratuita|gratis retour\w*|darmowy zwrot)(?: ${YEARS})?`,
    ),
  },
];

/**
 * Words that make a sentence no promise, per article language: first those
 * that tell the reader to ask or check, then those of a general remark about
 * many sellers.
 */
const NOT_A_PROMISE: Record<string, readonly [ask: string, general: string]> = {
  English: ["ask|check|find out|confirm|compare|whether|look for|depends", "some|many|most|several|usually|often|sometimes|may|might|could|example"],
  Spanish: ["pregunt\\w*|comprueb\\w*|consult\\w*|compar\\w*|confirm\\w*|averigu\\w*|depende\\w*", "algun\\w*|much[oa]s|suele\\w*|a veces|pueden?|ejemplo"],
  French: ["demande\\w*|verifi\\w*|compar\\w*|confirm\\w*|renseign\\w*|depend\\w*", "certain\\w*|souvent|parfois|peut|peuvent|exemple|plusieurs"],
  Italian: ["chied\\w*|verific\\w*|controll\\w*|confront\\w*|conferm\\w*|dipend\\w*", "alcun\\w*|molt[ie]|spesso|a volte|puo|possono|esempio"],
  German: ["frag\\w*|pruf\\w*|vergleich\\w*|klar\\w*|erkundig\\w*|ob|hangt|abhangig", "manche\\w*|einige\\w*|viele\\w*|oft|meist\\w*|manchmal|kann|konnen|beispiel\\w*"],
  Portuguese: ["pergunt\\w*|verifi\\w*|confir\\w*|compar\\w*|depende\\w*", "algun\\w*|algumas|muit[oa]s|costuma\\w*|as vezes|podem?|exemplo"],
  Dutch: ["vraag|controleer|vergelijk|check|informeer|of|hangt|afhankelijk", "sommige|veel|vaak|soms|meestal|kan|kunnen|voorbeeld"],
  Polish: ["zapytaj|spytaj|sprawd\\w*|porown\\w*|potwierd\\w*|czy|zalez\\w*", "niektor\\w*|wiele|czesto|czasem|zwykle|moze|moga|przyklad\\w*"],
  Romanian: ["intreab\\w*|intreba\\w*|verific\\w*|confirm\\w*|clarific\\w*|compar\\w*|afla|cere|depind\\w*", "unii|unele|mult[ei]|adesea|uneori|de obicei|poate|pot|exemplu"],
};
const NEGATION = /(?<![a-z])(?:no|not|without|never|[a-z]+n't|nu|fara|nici\w*|sin|pas|sans|non|senza|nicht|kein\w*|ohne|nao|sem|niet|geen|zonder|nie|bez)(?![a-z])/;
/** "Don't miss the free delivery" promises it. */
const DO_NOT_MISS = /(?<![a-z])(?:miss|rata\w*|pierd\w*|manque\w*|perde\w*|verpass\w*|perca\w*|mis|przegap\w*)(?![a-z])/;
const SAYS_YES = /^(?:da|yes|si|oui|ja|sim|tak)(?![a-z])/;

/** The condition's words in a sentence that states it, or null. */
function statedIn(folded: string, { pattern }: Condition): string | null {
  const match = pattern.exec(folded);
  if (!match) return null;
  const near = folded.slice(Math.max(0, match.index - 30), match.index + match[0].length);
  return NEGATION.test(near) && !DO_NOT_MISS.test(near) ? null : match[0];
}
const figuresIn = (text: string): string[] => text.match(/\d+/g) ?? [];

function conditionChecks(parts: Parts, basis: AssessmentBasis): AssessmentCheck[] {
  const own = [...basis.ownStatements, ...basis.offers.flatMap((offer) => [offer.name, offer.quote])].flatMap(sentencesOf);
  const ownFolded = own.map((sentence) => foldWords(moneyText(sentence)));
  const [ask, general] = NOT_A_PROMISE[normalizeLanguage(basis.language) ?? "English"].map((words) => bounded(words));
  const ownNames = basis.seller.ownNames.map((name) => foldWords(moneyText(name))).filter((name) => name.length > 2);

  const found: AssessmentCheck[] = [];
  for (const piece of parts.pieces) {
    if (piece.listed || piece.custom || piece.quoted || piece.kind === "alt" || piece.field === "slug") continue;
    for (const sentence of sentencesOf(piece.text)) {
      const folded = foldWords(moneyText(sentence));
      if (/\?["”»)]?$/.test(sentence) || ask.test(folded)) continue;
      // Said by the business about itself; otherwise it may be about sellers in general, and a person decides.
      const ours = piece.field !== "body" || ownNames.some((name) => folded.includes(name)) || SAYS_YES.test(folded) || personsIn(sentence, basis.language).we > 0;
      const remark = general.test(folded);
      if (remark && !ours) continue;
      for (const condition of CONDITIONS) {
        const stated = statedIn(folded, condition);
        if (!stated) continue;
        const where = FIELD_NAMES[piece.field];
        const support = own.filter((_, index) => {
          const text = ownFolded[index];
          return condition.support ? condition.support.test(text) : statedIn(text, condition) !== null && figuresIn(stated).every((figure) => figuresIn(text).includes(figure));
        });
        if (!support.length) {
          found.push(check("conditions", condition.sure && ours && !remark ? "block" : "warning", "condition_unsupported",
            `The ${where} promises ${condition.name} that the business does not state anywhere. Remove it, or confirm it with the business first.`, piece.field, sentence));
        } else if (condition.limited && support.every((text) => parseAmounts(text).length) && !parseAmounts(piece.context).length) {
          found.push(check("conditions", "warning", "condition_unsupported",
            `The ${where} promises ${condition.name} without its limit. The business states: "${support[0].slice(0, 160)}".`, piece.field, sentence));
        }
      }
    }
  }
  return settled(found, check("conditions", "pass", "conditions_ok", "No promise about delivery, deadlines, discounts or guarantees goes beyond what the business states."));
}

/* ---------------------------------- offer --------------------------------- */

function offerChecks(parts: Parts, basis: AssessmentBasis): AssessmentCheck[] {
  if (!basis.offers.length) {
    // A publisher with nothing to sell has no services, and needs no offer whatever the topic is.
    const buying = basis.seller.services.length > 0 && /commercial|transactional/i.test(basis.topic.intent ?? "");
    return [buying
      ? check("offer", "warning", "no_own_offer_known", "The topic is about buying, but none of the business's own products or prices for it is known. Add one, or see that the article still gives the reader a real next step.")
      : check("offer", "not_applicable", "no_offer_needed", "This article does not have to present an offer.")];
  }
  const texts = parts.pieces.filter((piece) => !piece.listed && piece.field === "body");
  const amounts = texts.flatMap((piece) => parseAmounts(piece.text));
  const stated = (offer: VerifiedOffer) => {
    if (parseAmounts(offer.price ?? offer.quote).some((price) => amounts.some((amount) => sameMoney(price, amount)))) return true;
    const name = [...topicStems(offer.name)];
    return name.length > 0 && texts.some((piece) => {
      const words = topicStems(piece.text);
      return name.filter((word) => words.has(word)).length >= name.length * 0.7;
    });
  };
  const found: AssessmentCheck[] = [];
  if (!basis.offers.some(stated)) {
    found.push(check("offer", "warning", "own_offer_missing", `The article does not mention any of the business's own offers for this topic, for example: "${tidy(basis.offers[0].quote).slice(0, 160)}".`, "body"));
  }
  const pages = new Set(basis.offers.flatMap((offer) => (offer.url ? [sameAddress(offer.url)] : [])));
  if (basis.links.internalLinkTarget > 0 && pages.size && !parts.links.some((link) => !link.listed && pages.has(sameAddress(link.href)))) {
    found.push(check("offer", "warning", "own_offer_not_linked", "The article does not link to the page of any of the business's own offers for this topic. Add a link to one of them.", "body"));
  }
  return settled(found, check("offer", "pass", "own_offer_stated", "The article presents the business's own offer."));
}

/* ---------------------------------- voice --------------------------------- */

function voiceChecks(parts: Parts, basis: AssessmentBasis): AssessmentCheck[] {
  // List items are left out: in ready-to-use texts ("I wish you...") somebody else speaks.
  const spoken = parts.pieces
    .filter((piece) => !piece.listed && !piece.custom && !piece.quoted && ["text", "heading", "cell"].includes(piece.kind))
    .map((piece) => ({ piece, ...personsIn(piece.text, basis.language) }));
  const i = spoken.filter((said) => said.i > 0);
  const we = spoken.filter((said) => said.we > 0);
  const wanted = basis.voice.person;
  const mixed = i.length > 0 && we.length > 0;
  if (!mixed && !(wanted === "we" && i.length) && !(wanted === "i" && we.length)) return [check("voice", "pass", "voice_ok", "One person speaks in the whole article.")];
  // The passage to change: the one that is not the website's voice, or the rarer one.
  const wrong = (wanted === "i" || (wanted === "neutral" && mixed && i.length > we.length) ? we : i)[0].piece;
  return [check("voice", "warning", "voice_mixed", mixed
    ? `The article says "I" in some places and "we" in others. Use one of them everywhere${wanted === "neutral" ? "" : `: "${wanted === "i" ? "I" : "we"}"`}.`
    : `The article says "${wanted === "i" ? "we" : "I"}", but this website speaks as "${wanted === "i" ? "I" : "we"}".`, wrong.field, wrong.text)];
}

/* --------------------------------- language ------------------------------- */

/** Everyday words of the nine article languages, accents removed. A language is told by its share of them. */
export const COMMON_WORDS: [language: string, words: ReadonlySet<string>][] = Object.entries({
  English: "the and of to in is for that with you your are this it on as be or from can how what when not have will at by an which more than if",
  Spanish: "el la los las de que y en un una para con por se su es como mas lo al del si tu esta son o cuando sus muy sin este puedes",
  French: "le la les des de et en un une pour avec est que qui dans vous votre vos sur pas ce cette par plus ou au aux sont il du ne se",
  Italian: "il lo la gli le di che e per con un una del della dei delle si non sono come piu nel nella alla anche ma tuo i questo",
  German: "der die das und in zu den von mit ist fur auf ein eine nicht sie ihr ihre im dem des auch sich wie oder bei wenn aus werden",
  Portuguese: "o a os as de que e em um uma para com por se nao do da dos das no na mais como seu sua ao voce ou sao",
  Dutch: "de het een en van in is op te dat voor met zijn je niet aan er om ook als bij of uw wordt naar die deze",
  Polish: "i w na z do ze sie nie jest to dla od o jak po lub oraz czy przy przez ale sa juz tylko",
  Romanian: "si de in la cu pe pentru un o este sunt din care sa ce mai nu sau ca al ai ale fi iar dar prin cand dupa fara",
}).map(([language, words]) => [language, new Set(words.split(" "))]);

/** The language a text is clearly in instead of `expected`, or null. `least` is how many everyday words must say so. */
function otherLanguage(text: string, expected: string, least: number): string | null {
  const words = foldWords(text).match(/[a-z']+/g) ?? [];
  const scores = COMMON_WORDS.map(([language, common]) => ({ language, hits: words.filter((word) => common.has(word)).length }));
  const own = scores.find((score) => score.language === expected)?.hits ?? 0;
  const best = scores.filter((score) => score.language !== expected).sort((a, b) => b.hits - a.hits)[0];
  return best.hits >= least && best.hits >= words.length * 0.15 && own <= best.hits / 3 ? best.language : null;
}

function languageChecks(parts: Parts, basis: AssessmentBasis): AssessmentCheck[] {
  const expected = normalizeLanguage(basis.language);
  if (!expected) return [check("language", "unavailable", "language_unknown", "The website's article language is not one RepGet can check. Read the article for its language before publishing.")];
  // The business's name says nothing about the language of the sentence around it.
  const names = basis.seller.ownNames.filter((name) => name.length > 2);
  const plain = (pieces: Piece[]) => names.reduce((text, name) => text.split(name).join(" "), pieces.map((piece) => piece.text).join(". "));
  const readable = parts.pieces.filter((piece) => !piece.listed && !piece.custom && !piece.quoted && piece.kind !== "alt");
  const found: AssessmentCheck[] = [];
  for (const [field, least] of [["title", 2], ["meta", 3], ["body", 5], ["banner", 3]] as const) {
    const pieces = readable.filter((piece) => piece.field === field);
    const other = otherLanguage(plain(pieces), expected, least);
    if (other) {
      found.push(check("language", "block", "wrong_language", `The ${FIELD_NAMES[field]} is in ${other}, not in ${expected}. Rewrite it in ${expected}.`, field, pieces[0].text));
    } else if (field === "body") {
      for (const piece of pieces) {
        const stray = otherLanguage(plain([piece]), expected, 5);
        if (stray) found.push(check("language", "warning", "wrong_language", `A passage of the article is in ${stray}, not in ${expected}. Translate it or remove it.`, field, piece.text));
      }
    }
  }
  return settled(found, check("language", "pass", "language_ok", `The title, the meta description and the text are in ${expected}.`));
}

/* ---------------------------------- media --------------------------------- */

function mediaChecks(parts: Parts, article: ReviewFields, basis: AssessmentBasis): AssessmentCheck[] {
  const found: AssessmentCheck[] = [];
  const alts = parts.pieces.filter((piece) => piece.kind === "alt");
  for (const { name, excerpt } of sellersNamedIn(alts.map((piece) => piece.text).join("\n"), basis.seller, basis.excludedSellers)) {
    found.push(check("media", "block", "image_names_competitor", `A picture description names another seller, ${name.slice(0, 80)}. Write one without it.`, "image", excerpt));
  }
  if (article.imageUrl) {
    const alt = tidy(article.imageAlt ?? "");
    if (!alt) {
      found.push(check("media", "warning", "cover_alt_missing", "The cover picture has no description. Add one short sentence that says what it shows.", "image"));
    } else if (/\.(?:jpe?g|png|webp|avif|gif)(?![a-z])|https?:|[_{}<>]/i.test(alt) || !/\p{L}{2,}\s+\S/u.test(alt)) {
      found.push(check("media", "warning", "cover_alt_unclear", "The cover picture's description is not plain words. Write one short sentence that says what it shows.", "image", alt));
    }
  }
  return settled(found, article.imageUrl || alts.length
    ? check("media", "pass", "media_ok", "The pictures have usable descriptions.")
    : check("media", "not_applicable", "no_pictures", "The article has no pictures."));
}

/* ------------------------- results of earlier checks ----------------------- */

/** An invented statement about the business itself, rather than about the world. The check is told to write "this business" (evidence-check.ts). */
function aboutBusiness({ text, excerpt }: EvidenceFinding, basis: AssessmentBasis): boolean {
  const said = foldWords(`${text} ${excerpt ?? ""}`);
  return /\b(?:this|the) business\b/.test(said) || personsIn(excerpt ?? "", basis.language).we > 0
    || basis.seller.ownNames.some((name) => name.length > 2 && said.includes(foldWords(name)));
}

function evidenceChecks(research: ResearchBrief | null, mode: AssessmentInput["researchMode"], basis: AssessmentBasis): AssessmentCheck[] {
  if (mode === "off") return [check("evidence", "unavailable", "research_off", "Research is switched off, so the article's statements were not checked. Read its facts before publishing.")];
  const quality = research?.quality;
  if (!quality?.checked) {
    return [check("evidence", "unavailable", "evidence_not_checked", quality?.issues[0]?.slice(0, 300) ?? "The article's statements were not checked. Read its facts before publishing.")];
  }
  const findings = quality.findings ?? [];
  const serious = (finding: EvidenceFinding) => finding.kind === "competitor" || finding.kind === "delivery" || (finding.kind === "unsupported" && aboutBusiness(finding, basis));
  return settled([
    ...findings.map((finding) => check("evidence", serious(finding) ? "block" : "warning", `evidence_${finding.kind}`, finding.text, "body", finding.excerpt)),
    // An issue without its finding (an older result): still something a person should read.
    ...quality.issues.filter((issue) => !findings.some((finding) => finding.text === issue)).map((issue) => check("evidence", "warning", "evidence_unsupported", issue.slice(0, 600), "body")),
  ], check("evidence", "pass", "evidence_ok", "Every statement agrees with the business's own facts and the research."));
}

function researchChecks(research: ResearchBrief | null, mode: AssessmentInput["researchMode"]): AssessmentCheck[] {
  if (mode === "off") return [check("research", "warning", "research_off", "Research is switched off for this website: the article was written without outside sources.")];
  if (research?.status === "ready") return [check("research", "pass", "research_ready", "The article was written with readable sources.")];
  const reason = research?.diagnostics?.outcome.replace(/_/g, " ");
  return [check("research", "warning", research ? `research_${research.status}` : "research_missing",
    `The article was written without enough outside sources${reason ? ` (${reason})` : ""}.${research?.warnings[0] ? ` ${research.warnings[0].slice(0, 300)}` : ""}`)];
}

function formatChecks(format: AssessmentInput["format"]): AssessmentCheck[] {
  if (format.held) {
    return [check("format", "warning", "format_held", `The article does not have the form readers expect for this topic. ${format.problems.join(" ").slice(0, 400)}`.trim())];
  }
  return [format.checked
    ? check("format", "pass", "format_ok", "The article has the form its topic asks for.")
    : check("format", "warning", "format_not_checked", "The form of the article could not be checked. See that it gives the reader what the title announces.")];
}

/* ------------------------------ the assessment ---------------------------- */

/** Everything code can tell about a text, the same for a new article and an edited one. */
function localChecks(article: ReviewFields, parts: Parts, basis: AssessmentBasis, research: ResearchBrief | null): AssessmentCheck[] {
  return [
    ...competitorChecks(parts, basis), ...priceChecks(parts, basis, research), ...conditionChecks(parts, basis), ...offerChecks(parts, basis),
    ...settled(articleLinkChecks(article.bodyHtml ?? "", basis, research), check("links", "pass", "links_ok", "Every link goes somewhere this article may send a reader.")),
    ...voiceChecks(parts, basis), ...languageChecks(parts, basis), ...mediaChecks(parts, article, basis),
  ];
}

/** A fingerprint of the words a reader reads: not the pictures, the links' addresses or the styling. */
function textRevisionOf(article: ReviewFields, parts: Parts): string {
  const words = parts.pieces.filter((piece) => (piece.field === "body" || piece.field === "banner") && piece.kind !== "alt" && piece.kind !== "label").map((piece) => piece.text);
  return createHash("sha256").update([article.title, article.metaDescription ?? "", ...words].join("\u001f"), "utf8").digest("hex");
}

export function assessArticle(input: AssessmentInput): ArticleAssessment {
  const { article, basis, research, researchMode } = input;
  const parts = partsOf(article);
  const assessment: StoredAssessment = {
    version: 1, policy: ASSESSMENT_POLICY, revision: reviewHash(article), textRevision: textRevisionOf(article, parts),
    assessedAt: (input.now ?? new Date()).toISOString(),
    checks: [
      ...evidenceChecks(research, researchMode, basis), ...researchChecks(research, researchMode),
      ...localChecks(article, parts, basis, research), ...formatChecks(input.format),
    ],
    basis,
  };
  return assessment;
}

/**
 * The same local checks on an edited text. What only a model can judge is not
 * carried over to changed words: the evidence result stays only while the
 * title, the meta description and the body read exactly as they were checked.
 */
export function reassessArticle(previous: ArticleAssessment, article: ReviewFields, research: ResearchBrief | null, now: Date = new Date()): ArticleAssessment {
  const parts = partsOf(article);
  const revision = reviewHash(article);
  const textRevision = textRevisionOf(article, parts);
  const known = (previous as StoredAssessment).textRevision;
  const unchanged = known ? known === textRevision : previous.revision === revision;
  const earlier = (component: CheckComponent) => previous.checks.filter((item) => item.component === component);
  const evidence = earlier("evidence");
  const format = earlier("format");
  const assessment: StoredAssessment = {
    ...previous, policy: ASSESSMENT_POLICY, revision, textRevision, assessedAt: now.toISOString(),
    checks: [
      ...(unchanged && evidence.length ? evidence : [unchanged
        ? check("evidence", "unavailable", "evidence_not_checked", "The article's statements were not checked. Read its facts before publishing.")
        : check("evidence", "unavailable", "edited_since_check", "The text was edited after its statements were checked. Read the changed parts before publishing.")]),
      ...earlier("research"),
      ...localChecks(article, parts, previous.basis, research),
      ...(format.length ? format : formatChecks({ held: false, problems: [], checked: false })),
    ],
  };
  return assessment;
}

/** Other sellers, unsupported prices and unsupported promises in a plain draft, as sentences for the correction that follows. */
export function draftFindings(html: string, basis: AssessmentBasis, research: ResearchBrief | null): string[] {
  const parts = partsOf({ bodyHtml: html });
  return [...competitorChecks(parts, basis), ...priceChecks(parts, basis, research), ...conditionChecks(parts, basis)]
    .filter((item) => item.status === "block" || item.status === "warning")
    .map((item) => (item.excerpt ? `${item.detail} Words of the draft: "${item.excerpt}"` : item.detail));
}
