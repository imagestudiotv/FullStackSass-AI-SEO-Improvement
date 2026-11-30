import type { SearchIntent } from "./score";
import { languageCode, normalizeTerm } from "./variants";

/**
 * Intent read from the keyword's own words, before any label from the
 * provider or a model (quality v2).
 *
 * The live test of 2026-11-29: all 10 keywords of the QA site were
 * "Commercial", "marketing portfolio" and "direct response marketing"
 * included. Those were DataForSEO's labels. The model only relabels when the
 * provider's labels look degenerate - nine in ten the same - and on a
 * marketing vocabulary DataForSEO calls most things commercial without
 * reaching that bar; the scoring then puts commercial terms first, so a
 * 10-keyword plan kept only those (see intent.ts, termsToClassify).
 *
 * A search that says what it wants is labelled here, free and the same every
 * time: "how to", "why", "what is" -> informational; "best", "vs", "reviews",
 * "price", "cost" -> commercial (comparing before buying, as the seed and the
 * intent prompts define it); "buy", "book", "hire", "order", "near me" ->
 * transactional. Everything else goes to the model. Words in the site's
 * language and in English; a word that means something else in another of
 * the five languages is only used in its own ("location" is a rental in
 * French and a place in English).
 */

type Lists = { informational: string[]; commercial: string[]; transactional: string[] };

const WORDS: Record<"en" | "es" | "fr" | "it" | "de", Lists> = {
  en: {
    informational: ["how", "why", "what", "who", "when", "guide", "tutorial", "tips", "ideas", "examples", "example", "meaning", "definition", "history", "is it", "can i", "should i", "difference between", "explained"],
    commercial: ["best", "top 10", "vs", "versus", "review", "reviews", "compare", "comparison", "alternative", "alternatives", "price", "prices", "pricing", "cost", "costs", "cheap", "cheapest", "affordable", "how much"],
    transactional: ["buy", "order online", "book a", "book an", "book online", "booking", "hire", "rent", "rental", "download", "sign up", "subscribe", "near me", "for sale", "get a quote", "free quote", "coupon", "discount code"],
  },
  it: {
    informational: ["come", "perché", "perche", "cosa", "cos'è", "cos'e", "che cos'è", "chi", "quando", "guida", "tutorial", "consigli", "idee", "esempi", "esempio", "significato", "storia", "differenza tra", "si può"],
    commercial: ["migliore", "migliori", "miglior", "recensione", "recensioni", "opinioni", "confronto", "alternativa", "alternative", "prezzo", "prezzi", "costo", "costi", "quanto costa", "quanto costano", "economico", "economici", "economica", "tariffe", "listino"],
    transactional: ["comprare", "acquistare", "acquista", "ordinare", "ordina", "prenota", "prenotare", "prenotazione", "noleggio", "noleggiare", "affitto", "affittare", "scaricare", "vicino a me", "preventivo", "in vendita"],
  },
  es: {
    informational: ["cómo", "como", "por qué", "qué", "que es", "quién", "cuándo", "guía", "guia", "tutorial", "consejos", "ideas", "ejemplos", "ejemplo", "significado", "historia", "diferencia entre"],
    commercial: ["mejor", "mejores", "reseña", "reseñas", "opiniones", "comparativa", "comparación", "alternativa", "alternativas", "precio", "precios", "costo", "coste", "costos", "cuánto cuesta", "cuanto cuesta", "barato", "baratos", "barata", "tarifas"],
    transactional: ["comprar", "pedir", "reservar", "reserva", "contratar", "alquiler", "alquilar", "descargar", "cerca de mí", "cerca de mi", "presupuesto", "en venta"],
  },
  fr: {
    informational: ["comment", "pourquoi", "qu'est ce que", "quoi", "qui", "quand", "guide", "tutoriel", "conseils", "idées", "idees", "exemples", "exemple", "signification", "histoire", "différence entre"],
    commercial: ["meilleur", "meilleurs", "meilleure", "meilleures", "avis", "comparatif", "comparaison", "alternative", "alternatives", "prix", "tarif", "tarifs", "coût", "cout", "combien coûte", "combien coute", "pas cher", "moins cher"],
    transactional: ["acheter", "achat", "commander", "réserver", "reserver", "réservation", "louer", "location", "télécharger", "telecharger", "près de chez moi", "devis", "à vendre", "promo"],
  },
  de: {
    informational: ["wie", "warum", "was ist", "was sind", "wer", "wann", "welche", "anleitung", "ratgeber", "tipps", "ideen", "beispiele", "beispiel", "bedeutung", "geschichte", "unterschied zwischen"],
    commercial: ["beste", "besten", "bester", "testsieger", "vergleich", "erfahrungen", "bewertung", "bewertungen", "alternative", "alternativen", "preis", "preise", "kosten", "was kostet", "günstig", "guenstig", "billig"],
    transactional: ["kaufen", "bestellen", "buchen", "mieten", "herunterladen", "in der nähe", "angebot", "angebote", "anfrage", "online shop"],
  },
};

/** True when the normalised keyword holds this word or phrase as whole words. */
function holds(term: string, phrase: string): boolean {
  return ` ${term} `.includes(` ${normalizeTerm(phrase)} `);
}

/** A cost question is comparing before a purchase, whatever word it starts with: "how much is", "quanto costa". */
const COST_QUESTIONS = ["how much", "quanto costa", "quanto costano", "cuánto cuesta", "cuanto cuesta", "combien coûte", "combien coute", "was kostet"];

/**
 * The intent a keyword's own words state, or null when they do not.
 * Checked in order: a cost question, a question or guide, a comparison or
 * price, an action. "best camera to buy" compares; "how to book a venue" asks.
 */
export function intentFromWords(keyword: string, language: string | null): SearchIntent | null {
  const term = normalizeTerm(keyword);
  if (!term) return null;
  const code = languageCode(language);
  const lists = code && code !== "en" ? [WORDS[code], WORDS.en] : [WORDS.en];
  const any = (pick: (lists: Lists) => string[]) => lists.some((list) => pick(list).some((phrase) => holds(term, phrase)));

  if (COST_QUESTIONS.some((phrase) => holds(term, phrase))) return "commercial";
  if (any((list) => list.informational)) return "informational";
  if (any((list) => list.commercial)) return "commercial";
  if (any((list) => list.transactional)) return "transactional";
  return null;
}

/** The keywords whose words state their intent, with it. */
export function wordIntents(terms: string[], language: string | null): Map<string, SearchIntent> {
  const found = new Map<string, SearchIntent>();
  for (const term of terms) {
    const intent = intentFromWords(term, language);
    if (intent) found.set(term, intent);
  }
  return found;
}
