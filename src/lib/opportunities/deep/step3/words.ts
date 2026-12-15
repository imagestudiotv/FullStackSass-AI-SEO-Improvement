import { placesIn } from "@/lib/keywords/places";

/**
 * Comparing a search with the words of the website. Pure. Two ways, because a
 * mistake costs something different each time: `knows` is strict (is this
 * search about what the website does?), `mayKnow` is generous (could a page
 * about it exist?) and forgives endings, compounds and misspellings.
 */

/** Lower case, accents dropped, everything else than letters and digits a space. Every script. */
export function plain(text: string): string {
  return text
    .toLowerCase()
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** Words of a search that say nothing about its subject, in the six languages, accents dropped. */
const EMPTY_WORDS = new Set(
  `the and for with from near nearby what which who how why when where can does are your our you best top good cheap cheapest price prices pricing cost costs rate rates quote free online open now today services service company companies agency business website site page review reviews meaning definition
  der die das den dem des ein eine einer und oder fur mit von aus bei nahe nahe wie was wer wo warum beste besten bester gute gunstig gunstige preis preise kosten angebot kostenlos online heute leistungen firma unternehmen agentur bewertungen erfahrungen meiner umgebung
  les des une pour avec dans sur par est sont quel quelle quels comment pourquoi meilleur meilleure meilleurs pas cher prix tarif tarifs cout devis gratuit ligne pres moi entreprise societe agence service avis proche
  los las una unos para con por del que como cual donde mejor mejores barato barata baratos precio precios coste costo tarifa presupuesto gratis linea cerca empresa agencia servicio servicios opiniones
  gli una uno per con dei del della delle dello degli nel nella che come cosa dove quanto costa costo costi prezzo prezzi preventivo migliore migliori economico economici gratis vicino azienda agenzia servizio servizi recensioni opinioni
  cel cea cei cele mai bun buna bune pentru din cum unde cat costa pret preturi ieftin ieftine gratuit aproape mine firma servicii serviciu agentie recenzii pareri`.split(/\s+/),
);

/** The words that say what a search is about. A year or a number does not. */
export function subjectWords(search: string): string[] {
  return [...new Set(plain(search).split(" "))].filter((word) => word.length >= 3 && !EMPTY_WORDS.has(word) && !/^\d+$/.test(word));
}

/** A word after one of these is nearly always a town: "videographer in bergamo", "fotografo a bergamo". */
const BEFORE_A_PLACE = /(?:^| )(?:in|near|around|a|en|cerca de|vicino a|bei|nahe|din|langa) (\p{L}+)$/u;

/** The same without the towns and countries it names: what is wanted, not where. */
export function withoutPlaces(search: string): string[] {
  const places = new Set(placesIn(search).flatMap((place) => place.name.split(" ")));
  const last = BEFORE_A_PLACE.exec(plain(search))?.[1];
  return subjectWords(search).filter((word) => !places.has(word) && word !== last);
}

/** A word without its ending: "videos" finds "video", "fotografi" finds "fotografo". */
export function stem(word: string): string {
  const singular = word.replace(/(ies|s)$/, "");
  const base = singular.length >= 4 ? singular : word;
  const short = base.replace(/[aeiouy]$/, "");
  return short.length >= 5 ? short : base;
}

/** The same search in another order or number: "video milan wedding" and "wedding videos milan". */
export const sameSearch = (search: string): string => {
  const words = subjectWords(search).map(stem).sort();
  return words.length > 0 ? words.join(" ") : plain(search);
};

/** At most `max` letters to change, add or drop between the two words. */
export function within(a: string, b: string, max: number): boolean {
  if (Math.abs(a.length - b.length) > max) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (Math.min(...next) > max) return false;
    row = next;
  }
  return row[b.length] <= max;
}

export class Vocabulary {
  private readonly joined: string;
  private readonly words: Set<string>;

  constructor(texts: (string | null | undefined)[]) {
    this.words = new Set(texts.flatMap((text) => (text ? plain(text).split(" ") : [])).filter(Boolean));
    this.joined = ` ${[...this.words].join(" ")} `;
  }

  /** The word is used, whatever its ending. A short one must stand alone: "spa" is not in "space". */
  knows(word: string): boolean {
    const base = stem(word);
    if (base.length < 5) return this.words.has(word) || this.words.has(base) || this.words.has(`${base}s`);
    return this.joined.includes(base);
  }

  /** The word, one that begins like it, or a slip of the keyboard away from it. In doubt, yes. */
  mayKnow(word: string): boolean {
    if (this.knows(word) || this.joined.includes(word.slice(0, Math.max(4, Math.ceil(word.length * 0.6))))) return true;
    const slips = word.length >= 8 ? 2 : word.length >= 5 ? 1 : 0;
    return slips > 0 && [...this.words].some((known) => within(word, known, slips));
  }
}

/**
 * A search for a business by its name: not a customer looking for a service.
 * `names`: the website's brand name and domain, and its known competitors'.
 * Generous: a search left out costs nothing.
 */
export function isNameSearch(search: string, names: readonly string[]): boolean {
  if (/\b(www|https?|com|net|org)\b|\.[a-z]{2,4}\b/i.test(search)) return true;
  const words = plain(search).split(" ").filter(Boolean);
  const compact = words.join("");
  return names.some((name) => {
    const own = plain(name).split(" ").filter(Boolean);
    const mark = own.join("");
    if (mark.length < 3) return false;
    if (mark.length >= 5 ? compact.includes(mark) : words.includes(mark)) return true;
    // Every word of the search is one of the name: "rossi milano" for "Studio Rossi Milano".
    if (own.length >= 2 && subjectWords(search).length > 0 && subjectWords(search).every((word) => own.includes(word))) return true;
    // Misspelled: "imagestudo", "image stuido", inside a longer search too.
    if (mark.length < 6) return false;
    const slips = mark.length >= 9 ? 2 : 1;
    for (let from = 0; from < words.length; from += 1) for (let to = from + 1; to <= Math.min(words.length, from + own.length + 1); to += 1) if (within(words.slice(from, to).join(""), mark, slips)) return true;
    return false;
  });
}
