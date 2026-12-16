import { foldText } from "@/lib/articles/source-policy";
import { normalizeLanguage } from "@/lib/websites/languages";

/**
 * Word matching for internal links: which of a site's pages an article is
 * about, and which phrase in the article can carry the link.
 *
 * Pure, with no database or network, so the HTML pass and the tests can use
 * it on their own.
 *
 * Unicode-aware. The first version kept only [a-z0-9], so "città" split into
 * "citt" and "à", and a Spanish or Italian site matched on fragments. Letters
 * and digits from any script count as word characters now.
 */

/**
 * Words too common to signal that two pages are about the same thing.
 * Matching on these produces links between unrelated pages.
 */
const STOP_WORDS = new Set([
  "the", "a", "an", "and", "or", "but", "for", "of", "to", "in", "on", "at",
  "by", "with", "from", "as", "is", "are", "was", "were", "be", "been", "it",
  "its", "this", "that", "these", "those", "you", "your", "we", "our", "how",
  "what", "why", "when", "where", "which", "who", "can", "do", "does", "will",
  "best", "top", "guide", "tips", "new", "more", "most", "about", "home",
  "page", "html", "index",
]);

/** Distinctive words in a phrase, lowercased and de-duplicated. */
export function keyWords(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s-]/gu, " ")
      .split(/[\s-]+/)
      .filter((word) => [...word].length > 3 && !STOP_WORDS.has(word)),
  );
}

/** Distinctive words shared by two phrases (or word sets). */
export function overlap(a: string | Set<string>, b: string | Set<string>): number {
  const wordsA = typeof a === "string" ? keyWords(a) : a;
  const wordsB = typeof b === "string" ? keyWords(b) : b;
  let shared = 0;
  for (const word of wordsA) {
    if (wordsB.has(word)) shared += 1;
  }
  return shared;
}

/**
 * The words in a URL's path: "/it/servizi/foto-matrimonio/" reads as
 * "it servizi foto matrimonio". Used to judge a page that has no known title
 * yet, such as a sitemap entry, and whether a redirect landed somewhere
 * related. Never used to BUILD a URL.
 */
export function pathWords(url: string): string {
  let path: string;
  try {
    path = new URL(url).pathname;
  } catch {
    return "";
  }
  let decoded = path;
  try {
    decoded = decodeURIComponent(path);
  } catch {
    // A malformed escape: read the path as written.
  }
  return decoded.replace(/\.[a-z0-9]+$/i, "").replace(/[/_.+-]+/g, " ").trim();
}

/** A match for `word` as a whole word, in any script. */
export function wholeWord(word: string): RegExp {
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "iu");
}

/* ------------------------------------------------------------------------ */
/* Which words of a sentence speak of a page (the safer article writer)     */
/* ------------------------------------------------------------------------ */

/**
 * Endings a word changes by in each article language (lib/websites/
 * languages.ts), without accents: "platou", "platouri" and "platourilor" are
 * one word, and so are "torta" and "torte". Only endings: a word that changes
 * inside is not matched, and no link is better than one on the wrong word.
 */
const ENDINGS: Record<string, string> = {
  Spanish: "a o e as os es",
  French: "e s es x al aux elle elles",
  Italian: "a e i o he hi",
  German: "e n en er ern es s em nen in innen",
  Portuguese: "a o e as os es ao oes aes l is m ns",
  Dutch: "e s en n je jes eren",
  Polish: "a e i y u o ow ami ach om em ie ej ego emu ych ich ym im iem ek ki ka ke kow kami kach",
  Romanian: "a e i u ul ua ului ui lui ei ii le lor ele elor ile ilor uri urile urilor ri rile rilor l",
};
const ENDINGS_BY_LANGUAGE = new Map(Object.entries(ENDINGS).map(([language, endings]) => [language, new Set(["", ...endings.split(" ")])]));
/** For a language we do not know: the plural "s" and a last vowel. */
const COMMON_ENDINGS: ReadonlySet<string> = new Set(["", "s", "es", "a", "e", "i", "o"]);

/** The same word in another form. Both folded (foldText). At least four letters must be shared. */
export function sameWordForm(a: string, b: string, language: string | null | undefined): boolean {
  if (a === b) return true;
  const written = normalizeLanguage(language ?? null) ?? "";
  if (written === "English") {
    // One of the two is the bare word: "parts" is not "party", and "parties" is.
    const single = (word: string) => word.replace(/ies$/, "y");
    if (single(a) === single(b)) return true;
    const [short, long] = a.length <= b.length ? [a, b] : [b, a];
    return short.length >= 4 && long.startsWith(short) && /^e?s$/.test(long.slice(short.length));
  }
  const endings = ENDINGS_BY_LANGUAGE.get(written) ?? COMMON_ENDINGS;
  let shared = 0;
  while (shared < a.length && shared < b.length && a[shared] === b[shared]) shared += 1;
  // The endings may begin with a letter both words have: "tort-a" and "tort-e", but also "plato-u" and "plato-uri".
  for (let at = shared; at >= 4; at--) {
    if (endings.has(a.slice(at)) && endings.has(b.slice(at))) return true;
  }
  return false;
}

/**
 * Words that say nothing about the page behind a link, in the nine article
 * languages: "here", "read more", "our website", "order online", and the small
 * words between others. Folded. Alone they never carry a link.
 */
const VAGUE_WORDS: ReadonlySet<string> = new Set((
  // English
  "here this that these those click link page pages site website online read more info information details learn view visit home shop store order orders buy price prices offer offers " +
  "best with from your about product products service services article guide contact company category collection every other into " +
  // Spanish
  "aqui esta este estos estas enlace pagina paginas sitio leer informacion detalles inicio tienda comprar pedido pedidos precio precios oferta ofertas mejor mejores para como sobre " +
  "nuestro nuestra nuestros nuestras producto productos servicio servicios articulo guia contacto empresa categoria coleccion todos todas " +
  // French
  "cliquez lien site lire plus informations accueil boutique acheter commander commande prix offre offres meilleur meilleurs pour avec dans notre votre produit produits guide " +
  "entreprise categorie tous toutes " +
  // Italian
  "clicca questo questa queste questi pagina sito leggi informazioni dettagli negozio acquista ordina ordine prezzo prezzi offerta offerte migliore migliori della delle degli dalla nella " +
  "nostro nostra nostri nostre prodotto prodotti servizio servizi articolo guida contatto contatti azienda tutti tutte sono " +
  // German
  "hier klicken diese dieser dieses seite seiten webseite lesen mehr informationen startseite laden kaufen bestellen bestellung preis preise angebot angebote beste besten oder eine einen " +
  "einer fuer unsere unser ihre ihren produkt produkte dienstleistung dienstleistungen leistungen artikel ratgeber kontakt firma kategorie alle " +
  // Portuguese
  "clique ligacao leia mais informacoes detalhes inicio loja comprar encomenda encomendar preco precos melhor melhores nosso nossa nossos nossas produto produtos servico servicos artigo " +
  "contato empresa colecao todos todas " +
  // Dutch
  "klik deze link pagina lees meer informatie winkel kopen bestel bestellen prijs prijzen aanbod aanbieding aanbiedingen voor onze jouw producten dienst diensten artikel gids bedrijf " +
  "categorie alle " +
  // Polish
  "tutaj kliknij strona strony sklep kupic zamow zamowienie cena ceny oferta oferty najlepsze dla nasz nasza nasze produkty usluga uslugi artykul poradnik kontakt firma kategoria wszystkie " +
  "wiecej informacje " +
  // Romanian
  "aici acest aceasta aceste acesti apasa pagina citeste multe informatii detalii acasa magazin cumpara comanda comenzi comandati pret preturi oferta oferte pentru prin despre noastre nostru " +
  "noastra nostri vostru produs produse serviciu servicii articol ghid contact firma categorie categorii colectie toate toti sunt este"
).split(/\s+/));

const isVague = (folded: string) => VAGUE_WORDS.has(folded) || !/\p{L}/u.test(folded);

/** Whether a phrase is only vague words: no anchor for a link. */
export function vagueAnchor(phrase: string): boolean {
  return foldText(phrase).split(/[^\p{L}\p{N}]+/u).filter(Boolean).every(isVague);
}

/** What a page is called: the telling words of its title and of the last part of its address. Folded. */
export type PageWords = { title: string[]; slug: string[] };

const telling = (text: string, leaveOut: ReadonlySet<string>) => [
  ...new Set(
    foldText(text)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((word) => [...word].length >= 4 && !isVague(word) && !leaveOut.has(word)),
  ),
];

/**
 * The words that name a page. `names`: the business's own names, which its
 * titles carry and which name no page. Left out of titles only: for "Platouri
 * Demo", /platouri is still the page about "platouri".
 */
export function pageWords(page: { url: string; title: string | null }, names: readonly string[] = []): PageWords {
  const leaveOut = new Set(names.flatMap((name) => foldText(name).split(/[^\p{L}\p{N}]+/u)).filter(Boolean));
  let segments: string[] = [];
  try {
    segments = new URL(page.url).pathname.split("/").filter(Boolean);
  } catch {
    // No readable address: the title alone.
  }
  let slug: string[] = [];
  for (let i = segments.length - 1; i >= 0 && slug.length === 0; i--) slug = telling(pathWords(`https://page.invalid/${segments[i]}`), new Set());
  return { title: telling(page.title ?? "", leaveOut), slug };
}

/** The longest anchor, in words, small words included: "platouri festive pentru 6 persoane". */
const MAX_ANCHOR_WORDS = 7;

/**
 * The words of a text that speak of a page: they begin and end with one of
 * the page's own words, with at most two small words between two of them and
 * no punctuation. Enough only when they hold two of its words, or every word
 * its address or title has ("platouri" for /produse/platouri). The match
 * with the most of the page's words, the earliest among equals, or null.
 */
export function speaksOf(text: string, page: PageWords, language: string | null | undefined): { start: number; end: number; score: number } | null {
  const known = [...page.slug, ...page.title].filter((word, index, all) => all.findIndex((other) => sameWordForm(other, word, language)) === index);
  if (known.length === 0) return null;
  const words = [...text.matchAll(/[\p{L}\p{N}\p{M}]+/gu)].map((match) => {
    const folded = foldText(match[0]);
    return { start: match.index, end: match.index + match[0].length, folded, names: known.findIndex((word) => sameWordForm(word, folded, language)) };
  });
  const covers = (list: readonly string[], found: ReadonlySet<number>) =>
    list.length > 0 && list.every((word) => [...found].some((index) => sameWordForm(known[index], word, language)));

  let best: { start: number; end: number; score: number } | null = null;
  for (let first = 0; first < words.length; first++) {
    if (words[first].names < 0) continue;
    const found = new Set<number>([words[first].names]);
    let last = first;
    for (let at = first + 1; at < words.length && at - first < MAX_ANCHOR_WORDS; at++) {
      if (!/^[\s\u2010\u2011-]+$/.test(text.slice(words[at - 1].end, words[at].start))) break;
      if (words[at].names >= 0) {
        found.add(words[at].names);
        last = at;
      } else if (at - last > 2 || (!isVague(words[at].folded) && [...words[at].folded].length > 3)) break;
    }
    const enough = found.size >= 2 || covers(page.slug, found) || covers(page.title, found);
    if (enough && (!best || found.size > best.score)) best = { start: words[first].start, end: words[last].end, score: found.size };
  }
  return best;
}
