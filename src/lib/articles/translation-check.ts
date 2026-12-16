import { load } from "cheerio";
import type { AnyNode } from "domhandler";

import { COMMON_WORDS } from "./final-check";
import { HTML_BLOCK_SELECTOR } from "./html-block";
import { foldWords, moneyText, parseAmounts, sameMoney } from "./money";

/**
 * A translation next to the text it was made from, block by block: does it
 * say the same amounts, dates, quantities, names and links, and is every
 * block in the new language? Pure, no model: it compares what can be read
 * off both texts, never their style.
 *
 *   wrong - the two texts cannot both be right: 180 lei became 108 lei, euros
 *           became dollars, 20 December became 21 December. Such a translation
 *           is never sent, on any website (lib/articles/translations.ts).
 *   doubt - something a person should look at: a number that is gone, a name
 *           that changed, a passage left in the first language. It holds a
 *           translation only under the safer rules (lib/articles/article-guard.ts).
 *
 * Writing a value the way the other language does is no difference: "1,900.50"
 * and "1.900,50", "3 pm" and "15:00", "14 days" and "2 settimane". A converted
 * currency is one.
 */

export type TranslationProblem = {
  severity: "wrong" | "doubt";
  /** A fixed word for counting. Never text of the article. */
  code:
    | "amount_changed" | "currency_changed" | "percent_changed" | "date_changed" | "quantity_changed" | "unit_changed" | "number_changed"
    | "value_missing" | "value_added" | "from_lost" | "name_changed" | "negation_lost" | "link_moved" | "text_missing" | "structure_changed" | "untranslated";
  field: "title" | "meta" | "image" | "body";
  /** One plain English sentence for the RepGet team. */
  detail: string;
  /** The translated words it is about, at most 200 characters. */
  excerpt: string | null;
};

export type TranslationContext = {
  /** Language names as articles are written in them: "English", "Italian". */
  from: string;
  to: string;
  /** The website's own hosts (addressKey). */
  siteHosts: ReadonlySet<string>;
  /** The business's name and the product names that stay as they are. */
  names: readonly string[];
};

const tidy = (text: string) => text.replace(/\s+/g, " ").trim();

/** One address however it is written, when it is on the website; any other address exactly as written. */
export function addressKey(href: string, siteHosts: ReadonlySet<string>): string {
  try {
    const url = new URL(href, "https://site.invalid");
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const own = url.hostname === "site.invalid" || [...siteHosts].some((known) => known.toLowerCase().replace(/^www\./, "") === host);
    if (!own) return href;
    return `site:${url.pathname.replace(/(.)\/+$/, "$1")}${url.search}${url.hash}`;
  } catch {
    return href;
  }
}

/* ------------------------------ values in a text ------------------------------ */

type Fact = {
  kind: "money" | "percent" | "date" | "time" | "quantity" | "number";
  /** Equal for equal values of one kind, in whatever unit. Money is compared with sameMoney. */
  value: number;
  /** The figures as written, for a value the other language writes in another form. */
  figures: number[];
  /** Money: the currency. A quantity: its unit. */
  unit: string;
  /** A quantity's dimension: weight, time... */
  dimension: string;
  from: boolean;
  raw: string;
};

const NUMBER = String.raw`\d{1,3}(?:[ .,'’]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const START = String.raw`(?<![\p{L}\d])(?<!\d[.,:/])`;
const END = "(?![a-z0-9])";

/** "1.900" is nineteen hundred, "19.00" nineteen: as money.ts reads them. */
function numberOf(written: string): number {
  const digits = written.replace(/[ '’]/g, "");
  const last = Math.max(digits.lastIndexOf("."), digits.lastIndexOf(","));
  if (last < 0) return Number(digits);
  const mixed = digits.includes(".") && digits.includes(",");
  const decimal = mixed || (digits.length - last - 1 !== 3 && digits.indexOf(digits[last]) === last) || digits.startsWith("0");
  return Number(decimal ? `${digits.slice(0, last).replace(/[.,]/g, "")}.${digits.slice(last + 1)}` : digits.replace(/[.,]/g, ""));
}

/** The months in the nine article languages, accents removed. */
const MONTHS = [
  "january|enero|janvier|gennaio|januar|janeiro|januari|stycz(?:en|nia)|ianuarie|jan",
  "february|febrero|fevrier|febbraio|februar|fevereiro|februari|lut(?:y|ego)|februarie|feb",
  "march|marzo|mars|marz|marco|maart|marzec|marca|martie",
  "april|abril|avril|aprile|kwie(?:cien|tnia)|aprilie|apr",
  "may|mayo|mai|maggio|maio|mei|maja?",
  "june|junio|juin|giugno|juni|junho|czerw(?:iec|ca)|iunie",
  "july|julio|juillet|luglio|juli|julho|lip(?:iec|ca)|iulie",
  "august|agosto|aout|augustus|sierp(?:ien|nia)|aug",
  "september|septiembre|setiembre|septembre|settembre|setembro|wrze(?:sien|snia)|septembrie|sept?",
  "october|octubre|octobre|ottobre|oktober|outubro|pazdziernika?|octombrie|oct",
  "november|noviembre|novembre|novembro|listopada?|noiembrie|nov",
  "december|diciembre|decembre|dicembre|dezember|dezembro|grud(?:zien|nia)|decembrie|dec",
];
const MONTH = `(?:${MONTHS.join("|")})`;
const monthOf = (word: string) => MONTHS.findIndex((names) => new RegExp(`^(?:${names})$`).test(word)) + 1;
const AND = String.raw` ?(?:[-–—]|to|and|al?|y|e|au?|et|und|bis|tot|en|la|si|do|i) ?`;
const NTH = String.raw`(?:st|nd|rd|th|er|o|\.)?`;

const NUMERIC_DATE = new RegExp(String.raw`${START}(?:(\d{1,2})([./-])(\d{1,2})\2(\d{4})|(\d{4})-(\d{2})-(\d{2}))(?!\d)`, "gu");
const DAY_MONTH = new RegExp(String.raw`${START}(?:(\d{1,2})${NTH}${AND})?(\d{1,2})${NTH} ?(?:(?:of|de|du|del) )?(${MONTH})\.?${END}`, "gu");
const MONTH_DAY = new RegExp(String.raw`(?<![a-z0-9])(${MONTH})\.? (\d{1,2})(?:st|nd|rd|th)?(?:${AND}(\d{1,2})(?:st|nd|rd|th)?)?(?![\d:%]|[.,]\d| ?[ap]\.?m)`, "gu");

const TIME = new RegExp(String.raw`${START}(?:(\d{1,2})(?:[:.](\d{2}))? ?(am|pm|a\.m\.|p\.m\.|uhr|uur)${END}|(\d{1,2})(?::| ?h ?)(\d{2})(?![\d:]))`, "gu");
const PERCENT = new RegExp(String.raw`${START}(${NUMBER}) ?(?:%|per ?cent(?:o|uali)?${END}|p[ou]r cien?to?${END}|pour ?cent${END}|prozent${END}|procent\w*|la suta${END})`, "gu");

const METRES = "met(?:er|ers|re|res|ri|ro|ros|ru|row|ry)";
/** Units with the same dimension, as a factor of one base. The longer names first. */
const UNITS: [dimension: string, unit: string, factor: number, words: string][] = [
  ["area", "m2", 1, `m2|sqm|mp|mq|qm|square ${METRES}|${METRES} (?:patrati|quadri|quadrati|cuadrados|carres|quadrados)|quadratmetern?|vierkante meter`],
  ["area", "ft2", 0.0929, "ft2|sq\\.? ?ft|square feet"],
  ["weight", "kg", 1000, "kgs?|kilos?|kilogram\\w*|chil\\w*"],
  ["weight", "g", 1, "g|gr|gram\\w*"],
  ["weight", "lb", 453.6, "lbs?|pounds?|libbre|libras|pfund"],
  ["weight", "oz", 28.35, "oz|ounces?|onzas"],
  ["volume", "ml", 1, "ml|millilit\\w*|mililit\\w*"],
  ["volume", "cl", 10, "cl"],
  ["volume", "l", 1000, "l|lit(?:er|ers|re|res|ri|ro|ros|ru|row|ry)"],
  ["length", "km", 1000, "km|kilomet\\w*|chilomet\\w*|quilomet\\w*"],
  ["length", "cm", 0.01, "cm|centimet\\w*|zentimet\\w*|centymet\\w*"],
  ["length", "mm", 0.001, "mm|millimet\\w*|milimet\\w*"],
  ["length", "mi", 1609, "miles?|millas?|miglia|meilen|milhas|mijl"],
  ["length", "ft", 0.3048, "ft|feet|foot|piedi"],
  ["length", "in", 0.0254, "inch(?:es)?|pulgadas|pollici|zoll"],
  ["length", "m", 1, `m|${METRES}`],
  ["temperature", "c", 1, "° ?c"],
  ["temperature", "f", 1, "° ?f"],
  ["time", "minute", 1, "min|mins|minut\\w*"],
  ["time", "hour", 60, "h|hrs?|hours?|or[ae]|horas?|heures?|stunden?|uur|godz\\w*"],
  ["time", "day", 1440, "days?|zile?|dias?|jours?|giorn[io]|tage?n?|werktagen?|dage?n?|dni|dzien"],
  ["time", "week", 10080, "weeks?|saptaman\\w*|semanas?|semaines?|settiman\\w*|wochen?|weken|tygodn\\w*|tydzien"],
  ["time", "month", 43200, "months?|luni|luna|mes(?:es|i|e)?|mois|monaten?|maanden?|miesi\\w*"],
  ["time", "year", 525600, "years?|ani|anos?|ans?|ann[io]|jahren?|jaar|lat|lata|rok\\w*"],
  ["people", "person", 1, "persons?|pers|people|guests?|persoan\\w*|personas?|personnes?|person[ei]|personen|pessoas?|os[oó]b\\w*|gaste?n?|invitat\\w*|invitados|convidados|invites|ospiti|gasten|gosci\\w*"],
];
const UNIT = UNITS.map(([, , , words]) => words).join("|");
const QUANTITY = new RegExp(String.raw`${START}(?:(${NUMBER}) ?[-–—] ?)?(${NUMBER}) ?-?(?:de |working |business )?(${UNIT})${END}`, "gu");

const BILLION = "billions?|miliard\\w*|milliard\\w*|mil millones|mld|mrd|bn";
const MILLION = "mill?i?on\\w*|mill?ioane|milioni|milh\\w+|mln|mio";
const PLAIN = new RegExp(String.raw`${START}(${NUMBER})(?: ?(?:de )?(?:(${BILLION})|(${MILLION})|(k|thousand|mil|mii|mie|mille|mila|tausend|duizend|tys))${END})?`, "gu");
/** Words money.ts does not count with: an amount beside one is not compared as certain. */
const HUGE = new RegExp(String.raw`(?:\d ?(?:m|b)|(?<![a-z])(?:${BILLION}))${END}`);

/** Every value in a text. */
function factsIn(text: string): Fact[] {
  const clean = moneyText(text);
  const facts: Fact[] = [];
  const add = (kind: Fact["kind"], value: number, raw: string, more: Partial<Fact> = {}) =>
    facts.push({ kind, value, figures: [value], unit: "", dimension: "", from: false, raw: raw.trim().replace(/\.$/, ""), ...more });

  let rest = clean;
  for (const amount of parseAmounts(clean)) {
    add("money", amount.value, amount.raw, { unit: amount.currency, from: amount.from });
    rest = rest.slice(0, amount.start) + "|".repeat(amount.end - amount.start) + rest.slice(amount.end);
  }
  rest = foldWords(rest);
  const take = (pattern: RegExp, read: (match: RegExpMatchArray) => void) => {
    rest = rest.replace(pattern, (...found) => {
      read(found.slice(0, found.findIndex((part) => typeof part === "number")) as unknown as RegExpMatchArray);
      return "|";
    });
  };
  // Day and month in either order: "12/20/2026" is "20.12.2026". The year is a number of its own.
  const date = (day: number, month: number, raw: string) => add("date", Math.min(day, month) * 100 + Math.max(day, month), raw, { figures: [day] });
  take(NUMERIC_DATE, ([raw, first, , second, year, isoYear, isoMonth, isoDay]) => {
    date(Number(first ?? isoDay), Number(second ?? isoMonth), raw);
    add("number", Number(year ?? isoYear), raw);
  });
  take(DAY_MONTH, ([raw, first, second, month]) => {
    for (const day of [first, second]) if (day) date(Number(day), monthOf(month), raw);
  });
  take(MONTH_DAY, ([raw, month, first, second]) => {
    for (const day of [first, second]) if (day) date(Number(day), monthOf(month), raw);
  });
  take(TIME, ([raw, hour, minute, , longHour, longMinute]) => {
    const h = Number(hour ?? longHour);
    const part = Number(minute ?? longMinute ?? 0) / 100;
    // Twelve hours apart is the same time on a 12-hour clock.
    add("time", (h % 12) * 60 + part * 100, raw, { figures: [h, h + 12, Math.abs(h - 12)].map((value) => Math.round((value + part) * 100) / 100) });
  });
  take(PERCENT, ([raw, value]) => add("percent", numberOf(value), raw));
  take(QUANTITY, ([raw, low, high, word]) => {
    const [dimension, unit, factor] = UNITS.find(([, , , words]) => new RegExp(`^(?:${words})$`).test(word)) ?? UNITS[0];
    for (const written of [low, high]) {
      if (written) add("quantity", numberOf(written) * factor, raw, { figures: [numberOf(written)], unit, dimension });
    }
  });
  take(PLAIN, ([raw, written, billion, million, thousand]) => {
    add("number", numberOf(written) * (billion ? 1e9 : million ? 1e6 : thousand ? 1000 : 1), raw);
  });
  return facts;
}

function sameFact(a: Fact, b: Fact): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === "money") return sameMoney({ value: a.value, currency: a.unit }, { value: b.value, currency: b.unit });
  if (a.kind === "quantity") return a.dimension === b.dimension && Math.abs(a.value - b.value) <= Math.abs(a.value) * 0.005;
  return Math.abs(a.value - b.value) < 0.004;
}

/** The same figures in a form only one of the two languages has a pattern for: "£20" and "20 sterline", the 1990s and "anni '90". */
function sameFigures(a: Fact, b: Fact): boolean {
  if ((a.kind === "money" && b.kind === "percent") || (a.kind === "percent" && b.kind === "money")) return false;
  if (a.figures.some((value) => b.figures.some((other) => Math.abs(value - other) < 0.004))) return true;
  const decade = (year: Fact, short: Fact) => year.kind === "number" && short.kind === "number" && /^(?:19|20)\d0$/.test(String(year.value)) && year.value % 100 === short.value;
  return decade(a, b) || decade(b, a);
}

const CHANGED: Record<Exclude<Fact["kind"], "time">, TranslationProblem["code"]> = {
  money: "amount_changed", percent: "percent_changed", date: "date_changed", quantity: "quantity_changed", number: "number_changed",
};

type Found = Omit<TranslationProblem, "field" | "excerpt">;

/** What the values of two texts say about each other. `mayShorten`: the translation had a length to keep, so it may say less. */
function valueProblems(source: string, target: string, mayShorten: boolean): Found[] {
  const before = factsIn(source);
  const after = factsIn(target);
  const found: Found[] = [];

  for (const fact of before) {
    const kept = after.filter((other) => sameFact(fact, other));
    if (fact.from && kept.length > 0 && !kept.some((other) => other.from)) {
      found.push({ severity: "doubt", code: "from_lost", detail: `"${fact.raw}" is a lowest price in the original. The translation gives it as the price.` });
    }
  }

  let gone = before.filter((fact) => !after.some((other) => sameFact(fact, other)));
  let extra = after.filter((fact) => !before.some((other) => sameFact(fact, other)));

  // The same figure with another currency or unit next to it.
  const settled = new Set<Fact>();
  for (const a of gone) {
    const b = extra.find((other) => !settled.has(other) && sameFigures(a, other));
    if (!b) continue;
    settled.add(a).add(b);
    if (a.kind === "money" && b.kind === "money") {
      found.push({ severity: "wrong", code: "currency_changed", detail: `The original says "${a.raw}", the translation "${b.raw}": another currency.` });
    } else if (a.kind === "date" && b.kind === "date") {
      found.push({ severity: "wrong", code: "date_changed", detail: `The original says "${a.raw}", the translation "${b.raw}": another date.` });
    } else if (a.kind === "quantity" && b.kind === "quantity") {
      found.push({ severity: a.dimension === b.dimension ? "wrong" : "doubt", code: "unit_changed", detail: `The original says "${a.raw}", the translation "${b.raw}": another unit.` });
    }
  }
  // A figure that only stands there once more, or once less, in another form.
  gone = gone.filter((fact) => !settled.has(fact) && !after.some((other) => fact.kind !== other.kind && sameFigures(fact, other)));
  extra = extra.filter((fact) => !settled.has(fact) && !before.some((other) => fact.kind !== other.kind && sameFigures(fact, other)));

  const unsure = HUGE.test(foldWords(moneyText(source))) || HUGE.test(foldWords(moneyText(target)));
  for (const kind of ["money", "percent", "date", "quantity", "number"] as const) {
    const lost = gone.filter((fact) => fact.kind === kind);
    const added = extra.filter((fact) => fact.kind === kind);
    if (lost.length === 0 || added.length === 0) continue;
    const [a, b] = [lost[0], added[0]];
    const one = lost.length === 1 && added.length === 1;
    const certain =
      kind === "money" ? !unsure
      : kind === "quantity" ? one && a.unit === b.unit
      // A short number may be counted another way; a long one that is another long one is simply wrong.
      : kind === "number" ? one && gone.length === 1 && extra.length === 1 && a.value >= 100 && b.value >= 100
      : one || kind === "percent";
    if (!certain) continue;
    found.push({ severity: "wrong", code: CHANGED[kind], detail: `The original says "${a.raw}", the translation "${b.raw}".` });
    gone = gone.filter((fact) => fact.kind !== kind);
    extra = extra.filter((fact) => fact.kind !== kind);
  }

  // "Three steps" and "3 steps" are the same: so small a figure may be a word in the other text, unless that has another figure instead.
  const traded = gone.length > 0 && extra.length > 0;
  const told = (fact: Fact) => {
    if (unsure && (fact.kind === "money" || fact.kind === "number")) return false;
    return traded || fact.kind === "money" || fact.kind === "percent" || fact.kind === "time" || Math.max(...fact.figures) > 20;
  };
  const missing = mayShorten ? undefined : gone.find(told);
  if (missing) found.push({ severity: "doubt", code: "value_missing", detail: `"${missing.raw}" of the original is not in the translation.` });
  const invented = extra.find(told);
  if (invented) found.push({ severity: "doubt", code: "value_added", detail: `"${invented.raw}" in the translation is not in the original.` });
  return found;
}

/* ------------------------------ language and meaning ------------------------------ */

const wordsOf = (text: string): string[] => foldWords(text).match(/[a-z']+/g) ?? [];
const hitsOf = (words: string[], language: string) => {
  const common = COMMON_WORDS.find(([name]) => name === language)?.[1];
  return common ? words.filter((word) => common.has(word)).length : 0;
};

/** Whether the translated words are still the first language's, as far as everyday words can tell. */
function untranslated(source: string, target: string, { from, to }: TranslationContext): boolean {
  const words = wordsOf(target);
  const first = hitsOf(words, from);
  const own = hitsOf(words, to);
  // Word for word the original: a name or a title may be, a sentence may not.
  if (words.length >= 3 && foldWords(tidy(source)) === foldWords(tidy(target))) return first > own;
  return first >= 5 && first >= words.length * 0.15 && own <= first / 3;
}

/** Words that can only be a denial, and everything another language may put in their place. */
const DENIES: Record<string, RegExp> = {
  English: /(?<![a-z])(?:(?<!or |why )not(?! (?:only|just|to mention))|never|cannot|[a-z]+n't)(?![a-z])/,
  Spanish: /(?<![a-z])(?:no(?! solo)|nunca)(?![a-z])/,
  French: /(?<![a-z])(?:ne|n'[a-z]+) (?:[a-z']+ ){0,3}(?:pas|jamais)(?![a-z])(?! seulement)/,
  Italian: /(?<![a-z])non(?! (?:solo|soltanto))(?![a-z])/,
  German: /(?<![a-z])(?:nicht(?! nur)|kein\w*|niemals)(?![a-z])/,
  Portuguese: /(?<![a-z])(?:nao(?! (?:so|apenas))|nunca)(?![a-z])/,
  Dutch: /(?<![a-z])(?:niet(?! alleen)|geen|nooit)(?![a-z])/,
  Polish: /(?<![a-z])(?:nie(?! tylko)|nigdy)(?![a-z])/,
  Romanian: /(?<![a-z])(?:nu(?! (?:doar|numai))|niciodata)(?![a-z])/,
};
const ANY_DENIAL = /(?<![a-z])(?:no|not|none|nothing|nobody|without|never|cannot|[a-z]+n't|avoid\w*|nu|n-\w+|fara|nici\w*|evit\w*|sin|ni|nada|nadie|ningun\w*|nunca|jamas|tampoco|n'\w+|pas|sans|aucun\w*|jamais|rien|non|senza|ne|mai|niente|nulla|nessun\w*|nicht\w*|kein\w*|ohne|nie\w*|vermeid\w*|nao|sem|nem|nenhum\w*|niet\w*|geen|zonder|nooit|bez|nigdy|ani|zad\w*|weder|fehl\w*|inutil\w*|ne[a-z]{5,}|impos\w*|unmog\w*|onmog\w*|niemoz\w*|un[a-z]{5,}|in[a-z]{6,})(?![a-z])/;

/** One text against its translation. */
function textProblems(source: string, target: string, context: TranslationContext, options: { mayShorten?: boolean; keepsLanguage?: boolean } = {}): Found[] {
  const found = valueProblems(source, target, options.mayShorten ?? false);
  const [original, translated] = [foldWords(moneyText(source)), foldWords(moneyText(target))];
  if (!options.mayShorten) {
    const name = context.names.find((known) => known.length > 2 && original.includes(foldWords(known)) && !translated.includes(foldWords(known)));
    if (name) found.push({ severity: "doubt", code: "name_changed", detail: `The name "${name}" is not in the translation as the original writes it.` });
    // A question may deny in one language only ("Isn't it time...?").
    if (!source.includes("?") && DENIES[context.from]?.test(original) && !ANY_DENIAL.test(translated)) {
      found.push({ severity: "doubt", code: "negation_lost", detail: "The original says that something is not so. The translation seems to say that it is." });
    }
  }
  if (!options.keepsLanguage && untranslated(source, target, context)) {
    found.push({ severity: "doubt", code: "untranslated", detail: `A passage is still in ${context.from}, not in ${context.to}.` });
  }
  return found;
}

/* ------------------------------ the fields and the body ------------------------------ */

const placed = (found: Found[], field: TranslationProblem["field"], target: string): TranslationProblem[] =>
  found.map((problem) => ({ ...problem, field, excerpt: tidy(target).slice(0, 200) || null }));

type Fields = { title: string; metaDescription: string | null; imageAlt: string | null };

/** The title, the search description (which has a length to keep) and the cover's alt text. */
export function checkTranslatedFields(source: Fields, target: Fields, context: TranslationContext): TranslationProblem[] {
  return [
    ...placed(textProblems(source.title, target.title, context), "title", target.title),
    ...(source.metaDescription && target.metaDescription
      ? placed(textProblems(source.metaDescription, target.metaDescription, context, { mayShorten: true }), "meta", target.metaDescription)
      : []),
    ...(source.imageAlt && target.imageAlt ? placed(textProblems(source.imageAlt, target.imageAlt, context), "image", target.imageAlt) : []),
  ];
}

const BLOCKS = "h1, h2, h3, h4, h5, h6, p, li, td, th, dt, dd, caption, figcaption, blockquote, div, aside, section, figure, pre";

type Block = { tag: string; text: string; links: string[]; alts: string; custom: boolean };

/** Every block with its own words, links and picture descriptions: what stands in a block inside it belongs to that one. */
function blocksOf(html: string, siteHosts: ReadonlySet<string>): Block[] {
  const $ = load(`<div>${html}</div>`, null, false);
  return $(BLOCKS).toArray().map((el) => {
    const block: Block = { tag: el.tagName, text: "", links: [], alts: "", custom: $(el).closest(HTML_BLOCK_SELECTOR).length > 0 };
    const walk = (nodes: AnyNode[]) => {
      for (const node of nodes) {
        if (node.type === "text") { block.text += node.data; continue; }
        if (node.type !== "tag" || $(node).is(BLOCKS)) continue;
        if (node.name === "br") block.text += " ";
        if (node.name === "a") block.links.push(addressKey(node.attribs.href ?? "", siteHosts));
        if (node.name === "img") block.alts += ` ${node.attribs.alt ?? ""}`;
        walk(node.children);
        // A banner's lines are spans side by side: two lines, not one word.
        if (node.name === "span") block.text += " ";
      }
    };
    walk(el.children);
    return { ...block, text: tidy(block.text), alts: tidy(block.alts), links: block.links.sort() };
  });
}

/** The readable text of each block. */
export function blockTexts(html: string): string[] {
  return blocksOf(html, new Set()).map((block) => block.text).filter(Boolean);
}

/** A body, or a part of one, against its translation, block by block. */
export function checkTranslatedBody(source: string, target: string, context: TranslationContext): TranslationProblem[] {
  const before = blocksOf(source, context.siteHosts);
  const after = blocksOf(target, context.siteHosts);
  if (before.map((block) => block.tag).join() !== after.map((block) => block.tag).join()) {
    // No block to compare with its own: the whole text then.
    const [all, translated] = [before, after].map((blocks) => blocks.map((block) => `${block.text} ${block.alts}`).join(" . "));
    return [
      ...placed(textProblems(all, translated, context), "body", translated),
      { severity: "doubt", code: "structure_changed", field: "body", detail: "The translation has its paragraphs, lists or tables in another order than the original.", excerpt: null },
    ];
  }
  return before.flatMap((block, index): TranslationProblem[] => {
    const other = after[index];
    const found: Found[] = block.text && !other.text
      ? [{ severity: "doubt", code: "text_missing", detail: `A passage of the original has no translation: "${block.text.slice(0, 120)}".` }]
      : textProblems(block.text, other.text, context, { keepsLanguage: block.custom || block.tag === "blockquote" });
    if (block.links.join("\n") !== other.links.join("\n")) {
      found.push({ severity: "doubt", code: "link_moved", detail: "A link stands in another place than in the original." });
    }
    const alts = block.alts && other.alts ? valueProblems(block.alts, other.alts, false) : [];
    return [...placed(found, "body", other.text), ...placed(alts, "image", other.alts)];
  });
}
