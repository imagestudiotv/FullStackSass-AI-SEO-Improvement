/**
 * Amounts of money in a text: "180 lei", "180,00 RON", "de la 180 lei",
 * "€1.900", "1,900 EUR", "$25", "180-250 lei". Only a number with a currency
 * next to it is an amount, so weights, years, telephone numbers and
 * percentages never are.
 *
 * Pure. Positions are in moneyText(text), not in the text as given.
 */

export type Amount = {
  value: number;
  /** "RON", "EUR"... or an open sign several currencies share: "$", "LEI", "KR" (sameMoney). */
  currency: string;
  /** "from 180 lei": the lowest price, not the price. */
  from: boolean;
  /** The words of the text, range and currency included. */
  raw: string;
  start: number;
  end: number;
};

/** One kind of space and plain signs, so "180 lei" with a non-breaking space is "180 lei". */
export function moneyText(text: string): string {
  return text.normalize("NFKC").replace(/\p{Cf}/gu, "").replace(/\s+/gu, " ").trim();
}

/** Lower case without accents or typographic apostrophes: for comparing words, never for showing them. */
export function foldWords(text: string): string {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/ł/g, "l").replace(/ß/g, "ss").replace(/[’‘ʼ]/g, "'");
}

const CURRENCIES: [string, string][] = [
  ["EUR", "€|eur|euros?|euró|euroa"],
  ["RON", "ron"],
  ["MDL", "mdl"],
  ["LEI", "lei|leu"],
  // Not "20 pounds" or "6 ft": a weight and a length in English.
  ["GBP", "£|gbp|pounds sterling"],
  ["CHF", "chf|sfr\\.?|fr\\.|francs?|franken|franchi(?: svizzeri)?"],
  ["PLN", "zł|pln|zlot(?:y|ych|e)|złot(?:y|ych|e)"],
  ["USD", "us\\$|usd"],
  ["CAD", "ca\\$|cad"],
  ["AUD", "a\\$|aud"],
  ["BRL", "r\\$|brl|reais"],
  ["MXN", "mxn"],
  ["$", "\\$|dollars?|dólares|dollari|dolari|dolar(?:ów|y)"],
  ["SEK", "sek"],
  ["NOK", "nok"],
  ["DKK", "dkk"],
  ["KR", "kr\\.?|kronor|kroner"],
  ["CZK", "czk|kč"],
  ["HUF", "huf|forint"],
  ["BGN", "bgn|лв\\.?"],
  ["AED", "aed"],
];
/** An open sign and the currencies it may stand for. */
const OPEN: Record<string, readonly string[]> = { $: ["USD", "CAD", "AUD", "MXN"], LEI: ["RON", "MDL"], KR: ["SEK", "NOK", "DKK"] };

const ANY = CURRENCIES.map(([, words]) => words).join("|");
const CODES = CURRENCIES.map(([code, words]) => [code, new RegExp(`^(?:${words})$`, "iu")] as const);
const NUMBER = String.raw`(?:\d{1,3}(?:[ .,'’]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?)`;
/** "1,5 million", "3 mii", "10k". */
const SCALE = String.raw`(?: ?(k|thousand|mil|mii|mie|mille|mila|tausend|tsd\.|duizend|tys\.|mill?i?on(?:s|en|es|i|e|y|ów)?|mill?ioane|milh(?:ão|ões)|mln|mio\.?))?`;
/** "180 de lei", "2 milioni di euro"; "180.- CHF", "180,- zł". */
const GLUE = String.raw`(?:[.,] ?[-–—]+)? ?(?:(?:de|di) |d['’])?`;
const JOIN = String.raw`(?: ?[-–—/] ?| (?:to|and|or|la|și|si|sau|a|e|o|y|u|à|et|ou|bis|und|oder|tot|en|of|do|i|lub|até) )`;
const NOT_IN_NUMBER = String.raw`(?<![\p{L}\p{N}])(?<!\d[.,:/])(?<!\+)`;

const AFTER = new RegExp(`${NOT_IN_NUMBER}(?:(${NUMBER})${SCALE}(?: ?\\+)?${JOIN})?(?<![\\p{L}\\p{N}])(${NUMBER})${SCALE}(?: ?\\+)?${GLUE}(${ANY})(?![\\p{L}\\p{N}])`, "giu");
const BEFORE = new RegExp(`(?<![\\p{L}\\p{N}$€£])(${ANY}) ?(${NUMBER})${SCALE}(?: ?[-–—] ?(?:${ANY})? ?(${NUMBER})${SCALE}(?! ?[\\p{L}%]))?(?![\\p{N}%])`, "giu");

/** "Fr. 20.12." and "Fr. 20. Dezember" are Fridays, not francs. */
const FRIDAY = /^fr\. ?\d{1,2}\.(?:\d{1,2}(?:\.|$| ?uhr)| ?(?:jan|feb|mär|apr|mai|jun|jul|aug|sep|okt|nov|dez))/iu;

const FROM_WORDS = String.raw`from|starting(?: at)?|starts? at|at least|minimum|minim|min\.|incepand (?:de la|cu)|cel putin|desde|a partir del?|como minimo|au minimum|a partire da|almeno|ab|mindestens|vanaf|minstens|od|co najmniej|przynajmniej`;
/** Everyday words that mean "from" only right before the amount: "de la 180 lei", not "de la noi". */
const FROM_HERE = "de la|des|da|a partir";
const FROM_BEFORE = new RegExp(`(?<![a-z0-9])(?:${FROM_WORDS}|${FROM_HERE})(?: (?:only|just|doar|numai|solo|soli|seulement|nur|slechts|tylko))? ?$`);
const FROM_LABEL = new RegExp(`(?<![a-z0-9])(?:(?:${FROM_WORDS})(?![a-z0-9])|(?:${FROM_HERE})(?= ?(?:\\d|:|$)))`);

/** Whether a label ("Price from", "Preț de la") or a sentence says a price is the lowest one. */
export function saysFrom(text: string): boolean {
  return FROM_LABEL.test(foldWords(moneyText(text)));
}

function numberOf(written: string, scale: string | undefined): number {
  let digits = written.replace(/[ '’]/g, "");
  const last = Math.max(digits.lastIndexOf("."), digits.lastIndexOf(","));
  if (last >= 0) {
    const mixed = digits.includes(".") && digits.includes(",");
    const decimals = digits.length - last - 1;
    // "1.900" is nineteen hundred, "19.00" nineteen, "0.500" a half; with both signs the last one is the decimal one.
    const decimal = mixed || (decimals !== 3 && digits.indexOf(digits[last]) === last) || digits.startsWith("0");
    digits = decimal ? `${digits.slice(0, last).replace(/[.,]/g, "")}.${digits.slice(last + 1)}` : digits.replace(/[.,]/g, "");
  }
  const word = foldWords(scale ?? "");
  const factor = !word ? 1 : /^(?:k|thousand|mil|mii|mie|mille|mila|tausend|tsd\.|duizend|tys\.)$/.test(word) ? 1000 : 1_000_000;
  return Math.round(Number(digits) * factor * 100) / 100;
}

const codeOf = (written: string) => CODES.find(([, words]) => words.test(written))?.[0] ?? written.toUpperCase();

/** Every amount of money in the text, in reading order; a range gives both its ends. */
export function parseAmounts(text: string): Amount[] {
  const clean = moneyText(text);
  const found: Amount[] = [];
  const add = (match: RegExpMatchArray, currency: string, numbers: [string | undefined, string | undefined][]) => {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (found.some((other) => start < other.end && end > other.start)) return;
    const from = FROM_BEFORE.test(foldWords(clean.slice(Math.max(0, start - 40), start))) || /\d ?\+/.test(match[0]);
    // In a range only its low end can be the "from" price.
    let lowest = true;
    for (const [written, scale] of numbers) {
      if (written === undefined) continue;
      found.push({ value: numberOf(written, scale), currency: codeOf(currency), from: from && lowest, raw: match[0].trim(), start, end });
      lowest = false;
    }
  };
  // "€180-250" before "250 lei": the sign in front is the surer reading.
  for (const match of clean.matchAll(BEFORE)) {
    // "20 lei 30 de persoane", "100 $ 200 $": a currency that already belongs to the number in front of it.
    if (/\d ?$/.test(clean.slice(0, match.index)) && !/^[$€£]\d/.test(match[0])) continue;
    if (FRIDAY.test(clean.slice(match.index, (match.index ?? 0) + 24))) continue;
    // "Lei 20" is written; "euro 2024" and "francs 1990" are a competition and a year.
    if (/^(?:euros?|francs?|dollars?|pounds?) ?(?:19|20)\d\d$/i.test(match[0])) continue;
    add(match, match[1], [[match[2], match[3]], [match[4], match[5]]]);
  }
  for (const match of clean.matchAll(AFTER)) {
    add(match, match[5], [[match[1], match[2] ?? match[4]], [match[3], match[4]]]);
  }
  return found.sort((a, b) => a.start - b.start);
}

/** The same number in the same currency; "$", "lei" and "kr" match any currency they are the sign of. */
export function sameMoney(a: Pick<Amount, "value" | "currency">, b: Pick<Amount, "value" | "currency">): boolean {
  if (Math.abs(a.value - b.value) > 0.004) return false;
  return a.currency === b.currency || Boolean(OPEN[a.currency]?.includes(b.currency)) || Boolean(OPEN[b.currency]?.includes(a.currency));
}
