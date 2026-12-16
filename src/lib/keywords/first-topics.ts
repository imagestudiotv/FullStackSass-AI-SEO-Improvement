import type { KeywordCluster } from "./cluster";
import { countryCode, foldPlace, placeOutsideMarket, placesIn } from "./places";
import type { SearchIntent, SiteType } from "./score";
import type { BusinessScope } from "./topic-fit";
import { normalizeTerm } from "./variants";

/**
 * What a website's FIRST articles are about: something the business sells.
 *
 * A trial customer, a catering and food shop, got its first article about a
 * dish it does not sell, and deleted it (December 2026). Nothing said what the
 * first article should be: the plan simply began with the keyword that scored
 * highest, and a score knows searches and prices, not the business.
 *
 * So the first LEAD_TOPICS articles of a BUSINESS lead with the terms that fit
 * it best, read from the profile (services, industry) and the facts sheet
 * (lib/keywords/topic-fit.ts businessScope), in this order:
 *  1. a term naming what it sells, with its town when it is a local business;
 *  2. a term naming what it sells;
 *  3. when nothing does, the best-fitting term left: several words before one
 *     (a bare word is an encyclopedia's subject), a buyer's search before a
 *     reader's, never another town. The plan is never left empty.
 * Search volume only decides between terms that fit equally well.
 *
 * Everything after those three is dealt as before, and so is the whole plan
 * of a website that has had three articles already, and of a publisher, whose
 * readers are the point.
 *
 * Word matching is by stem, in any language, and free. A profile written in
 * another language than its keywords matches nothing, so the clustering call
 * also names the terms the business sells (KeywordCluster.offers): a hint,
 * never enough for a term naming another town.
 *
 * Pure: no database, no model.
 */

/** How many of a website's first articles lead with what it sells. */
export const LEAD_TOPICS = 3;

/** What is known of a keyword, besides its words. Keyed by normalised term. */
export type TermFacts = Map<string, { intent: string | null; score: number | null; manual?: boolean }>;

export type LeadContext = {
  scope: BusinessScope;
  siteType: SiteType;
  facts: TermFacts;
  /** Normalised keywords never put first: for professionals (topic-fit.ts), or of an article the customer deleted. */
  skip?: Set<string>;
};

/** The towns and regions a text names. Countries are placeOutsideMarket's to judge. */
const townsIn = (text: string) => placesIn(text).map((entry) => entry.name).filter((name) => countryCode(name) === null);

/** Small words: they change neither the subject nor the match. */
const SMALL = new Set(
  (
    "a an and at by for from in of on or the to with your our " +
    "il lo la i gli le un uno una di da del dello della dei degli delle e ed o per con su al alla in nel nella " +
    "el los las unos unas de y en para por que con " +
    "les des du et ou pour avec sur dans au aux chez " +
    "der die das den dem des ein eine einer und oder fur mit auf im zum zur von vom bei " +
    "de si sau cu din pe la ce pentru in un o unei ale al ai " +
    "het een van voor met en op te do na z i w dla"
  ).split(" "),
);

/** What every business says of itself: naming one of these is not naming what it sells ("servicii", "best", "online"). */
const GENERIC = new Set(
  (
    "service services servizio servizi servicio servicios serviciu servicii dienst dienste diensten leistungen uslugi servico servicos " +
    "product products prodotto prodotti producto productos produit produits produs produse produkt produkte produkty producten produto produtos " +
    "company companies firma firme firmen azienda aziende empresa empresas entreprise entreprises unternehmen bedrijf business " +
    "solution solutions soluzioni soluciones solutii losungen professional professionale professionali profesional profesionales professionnel profesionale " +
    "quality qualita calidad qualite calitate best migliore migliori mejor mejores meilleur cel mai bun beste online new sale vendita venta vente vanzare"
  ).split(" "),
);

/** A text's words, accents folded, without the small ones. */
function wordsOf(text: string): string[] {
  return foldPlace(text)
    .split(/[\s']+/)
    .filter((word) => word.length > 1 && !SMALL.has(word) && !/^\d+$/.test(word));
}

/** Languages that write two nouns as one word: "Hochzeitstorten" names the "Torten" a shop sells. */
const COMPOUNDS = new Set(["german", "deutsch", "dutch", "nederlands", "swedish", "danish", "norwegian"]);

/**
 * The same word with another ending: "nunta" / "nunti", "siti" / "sito",
 * "caterer" / "catering". Four letters in common at least, and the endings
 * short; a four-letter word may only change its last vowel.
 */
export function sameStem(a: string, b: string, compounds = false): boolean {
  if (a === b) return true;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  let shared = 0;
  while (shared < short.length && short[shared] === long[shared]) shared += 1;
  if (shared >= 4 && shared >= short.length - 2 && long.length - shared <= 3) return true;
  if (short.length === 4 && long.length === 4 && shared === 3) return /[aeiou]$/.test(short) && /[aeiou]$/.test(long);
  if (!compounds || short.length < 5) return false;
  const root = short.replace(/(?:en|e|n|s)$/, "");
  return root.length >= 4 && long.includes(root);
}

type Vocabulary = {
  offer: string[];
  about: string[];
  /** Words naming where it works: its area and towns, and the names its description gives in the middle of a sentence. */
  places: Set<string>;
  /** Towns known by name (places.ts) that are its own; with none, another town is not ruled out here. */
  towns: Set<string>;
  compounds: boolean;
};

function vocabularyOf(scope: BusinessScope): Vocabulary {
  const language = (scope.market?.language ?? "").trim().toLowerCase();
  const german = COMPOUNDS.has(language);
  const brand = new Set(wordsOf(scope.brandName ?? ""));
  const texts = [scope.description, scope.brandName, scope.market?.area, ...scope.services, ...scope.places].filter((text): text is string => Boolean(text));
  const towns = new Set(texts.flatMap(townsIn));
  const places = new Set([...towns].flatMap((name) => name.split(" ")).filter((word) => word.length > 2));
  for (const word of wordsOf(scope.market?.area ?? "")) if (word.length > 2) places.add(word);
  // "Catering în Sibiu": a town places.ts does not list. Not in German, where every noun is written that way.
  if (!german) {
    for (const match of (scope.description ?? "").matchAll(/(?<=[\p{Ll}\d,] )\p{Lu}[\p{L}]{2,}/gu)) {
      const word = foldPlace(match[0]);
      if (!brand.has(word)) places.add(word);
    }
  }
  return {
    offer: [...scope.services, scope.industry ?? ""].flatMap(wordsOf).filter((word) => !places.has(word) && !GENERIC.has(word)),
    about: wordsOf(scope.description ?? "").filter((word) => !places.has(word) && !GENERIC.has(word)),
    places,
    towns,
    compounds: german,
  };
}

export type TermFit = {
  /** It names something the business sells (or the customer typed it in). */
  offered: boolean;
  points: number;
  /** The words it is about, without the place: two terms with the same ones are one article. */
  subject: string;
};

/** How well one keyword fits the business as the subject of a first article. */
function fitOf(term: string, vocabulary: Vocabulary, context: LeadContext, named: boolean): TermFit {
  const fact = context.facts.get(normalizeTerm(term));
  const words = wordsOf(term);
  const subject = words.filter((word) => !vocabulary.places.has(word));
  const matches = (word: string, list: string[]) => list.some((other) => sameStem(word, other, vocabulary.compounds));
  const telling = subject.filter((word) => !GENERIC.has(word));
  const shareIn = (list: string[]) => (telling.length > 0 ? telling.filter((word) => matches(word, list)).length / telling.length : 0);
  const share = shareIn(vocabulary.offer);
  const about = shareIn(vocabulary.about);

  const elsewhere =
    placeOutsideMarket(term, context.scope.market) !== null ||
    (!context.scope.market?.servesWidely &&
      vocabulary.towns.size > 0 &&
      townsIn(term).some((name) => !name.split(" ").some((word) => vocabulary.places.has(word))));
  const intent = fact?.intent as SearchIntent | null | undefined;
  const manual = Boolean(fact?.manual);
  const offered = manual || (!elsewhere && intent !== "navigational" && (named || share >= 0.5));

  let points = 0;
  if (manual) points += 3;
  if (named) points += 3;
  if (share > 0) points += 2 + 2 * share;
  if (offered && words.length > subject.length) points += 2;
  points += about / 2;
  if (intent === "transactional" || intent === "commercial") points += 1;
  if (intent === "navigational") points -= 4;
  if (words.length < 2) points -= 3;
  if (elsewhere) points -= 6;
  return { offered, points, subject: [...new Set(subject)].sort().join(" ") };
}

/** Words of an order, not of a thing sold: "platouri pret", "book a wedding photographer", "pachet premium 20 persoane". */
const ORDERING = new Set(
  (
    "price prices pricing cost costs cheap quote buy order orders book booking hire near me package packages " +
    "prezzo prezzi costo costi preventivo comprare acquistare ordinare prenotare prenotazione pacchetto pacchetti " +
    "precio precios coste costes presupuesto comprar pedir reservar reserva paquete paquetes " +
    "prix tarif tarifs devis acheter commander reserver reservation forfait forfaits " +
    "preis preise kosten angebot angebote kaufen bestellen buchen paket pakete " +
    "pret preturi tarife cost costuri oferta oferte cumpara comanda comenzi rezervare rezervari pachet pachete " +
    "premium standard basic lei ron euro eur persoane persons people persone personas personnes personen"
  ).split(" "),
);

/**
 * Whether a text names a place the business does not work in: one outside its
 * market (places.ts), or, when it is local and RepGet knows where, another
 * town of its own country.
 */
export function namesOtherTown(text: string, scope: BusinessScope): boolean {
  if (placeOutsideMarket(text, scope.market) !== null) return true;
  if (scope.market?.servesWidely) return false;
  const named = townsIn(text);
  if (named.length === 0) return false;
  const { places, towns } = vocabularyOf(scope);
  if (towns.size === 0 && !scope.market?.area) return false;
  return named.some((name) => !name.split(" ").some((word) => places.has(word)));
}

/**
 * Whether a keyword certainly names something the business sells, in code and
 * without a model: what may still be planned when the topic check could not
 * answer (topic-fit.ts, strict). It is proof, not a ranking, so it is harder
 * to pass than `offered` above: one word of one service, and every other word
 * known too - of the same service or the industry, its own place, or a word
 * of ordering. "yoga clothes" shares a word with a yoga studio and is not
 * something it sells.
 */
export function namesOffer(term: string, scope: BusinessScope): boolean {
  if (namesOtherTown(term, scope)) return false;
  const text = ` ${foldPlace(term)} `;
  if (scope.competitors.some((name) => foldPlace(name) && text.includes(` ${foldPlace(name)} `))) return false;

  const vocabulary = vocabularyOf(scope);
  const named = placesIn(term);
  const isOwn = (name: string) => name.split(" ").some((word) => vocabulary.places.has(word));
  // "Serves customers widely" rules no place out, so it proves none either.
  const home = countryCode(scope.market?.country);
  if (named.some((place) => !isOwn(place.name) && !(home && place.countries.includes(home)))) return false;

  const placeWords = new Set(named.flatMap((place) => place.name.split(" ")));
  const matches = (word: string, list: string[]) => list.some((other) => sameStem(word, other, vocabulary.compounds));
  const telling = (text: string) => wordsOf(text).filter((word) => !vocabulary.places.has(word) && !placeWords.has(word) && !ORDERING.has(word) && (word === "online" || !GENERIC.has(word)));
  const subject = telling(term);
  if (subject.length === 0) return false;
  const industry = telling(scope.industry ?? "");
  const bare = wordsOf(term).length === 1;
  return scope.services.some((service) => {
    const own = telling(service);
    if (!subject.some((word) => matches(word, own))) return false;
    if (!subject.every((word) => matches(word, own) || matches(word, industry))) return false;
    // A word alone ("wedding") is the subject of many searches, unless it is all there is to the service ("catering").
    return !bare || own.every((word) => matches(word, subject));
  });
}

/** A raw search, "platouri mancare pret bucuresti": three words or more and none that joins them. Fine as a keyword, not as a title. */
export function isSearchString(term: string): boolean {
  const words = foldPlace(term).split(/[\s']+/).filter(Boolean);
  return words.length >= 3 && !words.some((word) => SMALL.has(word));
}

type Candidate = { term: string; cluster: number; fit: TermFit; score: number };

/** Best fit first; the search score, then the order they came in, between equals. */
const byFit = (a: Candidate, b: Candidate) => b.fit.points - a.fit.points || b.score - a.score;

function candidatesIn(clusters: KeywordCluster[], context: LeadContext): Candidate[] {
  const vocabulary = vocabularyOf(context.scope);
  return clusters.flatMap((cluster, index) => {
    const named = new Set((cluster.offers ?? []).map(normalizeTerm));
    return [...new Set([cluster.pillarKeyword, ...cluster.terms])]
      .filter((term) => !context.skip?.has(normalizeTerm(term)))
      .map((term) => ({
        term,
        cluster: index,
        fit: fitOf(term, vocabulary, context, named.has(normalizeTerm(term))),
        score: context.facts.get(normalizeTerm(term))?.score ?? 0,
      }));
  });
}

/** Nothing known of the business, or a site that lives from its readers: the order stays the one research gave. */
function canLead(context: LeadContext, count: number): boolean {
  const { scope } = context;
  return count > 0 && context.siteType === "business" && Boolean(scope.industry || scope.description || scope.services.length > 0);
}

/**
 * The topics with the first `count` led by what the business sells
 * (dealSlots, calendar.ts, deals one article per topic in their order).
 *
 * One term per topic first, so the first articles are different ones; a
 * second term of the same topic only when no other topic has one that names
 * what it sells. No keyword is added or lost.
 */
export function leadWithOffers(clusters: KeywordCluster[], count: number, context: LeadContext): KeywordCluster[] {
  if (!canLead(context, count) || clusters.length === 0) return clusters;
  const candidates = candidatesIn(clusters, context).sort(byFit);

  const bestOfTopic = new Set<Candidate>();
  const seen = new Set<number>();
  for (const candidate of candidates) {
    if (seen.has(candidate.cluster)) continue;
    seen.add(candidate.cluster);
    bestOfTopic.add(candidate);
  }
  const ranked = [
    ...candidates.filter((c) => c.fit.offered && bestOfTopic.has(c)),
    ...candidates.filter((c) => c.fit.offered && !bestOfTopic.has(c)),
    ...candidates.filter((c) => !c.fit.offered && bestOfTopic.has(c)),
  ];
  const picks: Candidate[] = [];
  for (const candidate of ranked) {
    if (picks.length >= count) break;
    // "catering cluj" and "catering cluj napoca" would be one article written twice.
    if (picks.some((pick) => pick.fit.subject !== "" && pick.fit.subject === candidate.fit.subject)) continue;
    picks.push(candidate);
  }

  const lead = picks.map((pick, index): KeywordCluster => {
    const cluster = clusters[pick.cluster];
    const first = picks.findIndex((other) => other.cluster === pick.cluster) === index;
    if (!first) return { name: cluster.name, pillarKeyword: pick.term, terms: [pick.term] };
    const elsewhere = new Set(picks.filter((other) => other !== pick && other.cluster === pick.cluster).map((other) => other.term));
    const terms = [...new Set([pick.term, cluster.pillarKeyword, ...cluster.terms])].filter((term) => !elsewhere.has(term));
    return { ...cluster, pillarKeyword: pick.term, terms };
  });
  const led = new Set(picks.map((pick) => pick.cluster));
  return [...lead, ...clusters.filter((_, index) => !led.has(index))];
}

/**
 * The keywords a small allowance keeps (Free: ten), with the ones naming what
 * the business sells among them: the first articles can only be planned from
 * what is stored. Up to `count` of them take the place of the lowest-scored
 * kept ones; with room for everything, or enough of them kept, nothing changes.
 */
export function keepOffers<T extends { term: string; intent: string | null; priorityScore: number }>(
  ranked: T[],
  allowance: number,
  count: number,
  context: Omit<LeadContext, "facts">,
): T[] {
  const kept = ranked.slice(0, allowance);
  const facts: TermFacts = new Map(ranked.map((row) => [normalizeTerm(row.term), { intent: row.intent, score: row.priorityScore }]));
  if (allowance <= 0 || ranked.length <= allowance || !canLead({ ...context, facts }, count)) return kept;

  const offered = candidatesIn(
    ranked.map((row) => ({ name: row.term, pillarKeyword: row.term, terms: [row.term] })),
    { ...context, facts },
  )
    .filter((candidate) => candidate.fit.offered)
    .sort(byFit)
    .slice(0, Math.min(count, allowance));
  const wanted = new Set(offered.map((candidate) => candidate.cluster));
  const missing = [...wanted].filter((index) => index >= allowance).length;
  if (missing === 0) return kept;
  // The lowest-scored of the others make room; the order stays by score.
  const droppable = kept.map((_, index) => index).filter((index) => !wanted.has(index)).slice(-missing);
  const out = new Set(droppable);
  return ranked.filter((_, index) => (index < allowance ? !out.has(index) : wanted.has(index)));
}
