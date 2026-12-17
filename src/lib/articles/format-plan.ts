import { load } from "cheerio";

import { normalizeTerm } from "@/lib/keywords/variants";
import { searchMarket } from "@/lib/keywords/search-market";
import { labsMarket } from "@/lib/providers/dataforseo-markets";
import { normalizeLanguage } from "@/lib/websites/languages";

/**
 * Article formats and what each asks of the writer: the pure half of
 * lib/articles/format.ts (which holds the model calls and explains why), so
 * the writing prompts (generate.ts briefContext) can read it without pulling
 * in the calls.
 */

export const ARTICLE_FORMATS = ["examples", "how_to", "comparison", "review", "explainer", "local_service", "guide"] as const;
export type ArticleFormat = (typeof ARTICLE_FORMATS)[number];

export type FormatPlan = {
  format: ArticleFormat;
  /** For "examples": how many ready-to-use items the article must contain. */
  minItems: number | null;
  /** "serp": decided from the ranking pages; "keyword": from the keyword's words alone. */
  basis: "serp" | "keyword";
  /** How many results the decision read. */
  results: number;
  /** Chosen in code from the keyword's words because no model decided it (fallbackFormat): a guess, never an assessed format. */
  fallback?: true;
  /** The country whose ranking pages were read when Google has none for the website's own market (formatSearchMarket). */
  substituteMarket?: string;
};

export type SerpResult = { url: string; title?: string; description?: string };

/** Ready-to-use examples, at least: the floor the 2026-11-27 review asked for. */
export const MIN_EXAMPLES = 15;
const MAX_EXAMPLES = 40;

/**
 * The Google market to read for a website's keyword, or null when DataForSEO
 * has none in its language: results in another language would describe
 * another audience's expectations. `guarded` (lib/articles/article-guard.ts):
 * a market that is not the website's own is marked `substitute`.
 */
export function formatSearchMarket(
  country: string | null,
  language: string | null,
  options: { guarded?: boolean } = {},
): { location: string; language: string; substitute?: true } | null {
  if (options.guarded) {
    const market = searchMarket({ country, language });
    return market ? { location: market.location, language: market.language, ...(market.substituteFor ? { substitute: true as const } : {}) } : null;
  }
  if (!country || !language) return null;
  const market = labsMarket(country, language);
  return market.language.toLowerCase() === language.trim().toLowerCase() ? { location: market.location, language: market.language } : null;
}

/** The search results as the classifier reads them: the first ten, titles and snippets only. */
export function serpDigest(results: SerpResult[]): { title: string; snippet: string; host: string }[] {
  return results.slice(0, 10).map((result) => {
    let host = "";
    try {
      host = new URL(result.url).hostname.replace(/^www\./, "");
    } catch {
      host = "";
    }
    return { title: (result.title ?? "").slice(0, 200), snippet: (result.description ?? "").slice(0, 300), host };
  });
}

export function parseFormatPlan(text: string, results: number): FormatPlan {
  const parsed = JSON.parse(text) as { format?: unknown; minItems?: unknown };
  const format = ARTICLE_FORMATS.find((value) => value === parsed.format) ?? "guide";
  const asked = typeof parsed.minItems === "number" && Number.isFinite(parsed.minItems) ? Math.round(parsed.minItems) : 0;
  return {
    format,
    minItems: format === "examples" ? Math.min(Math.max(asked, MIN_EXAMPLES), MAX_EXAMPLES) : null,
    basis: results > 0 ? "serp" : "keyword",
    results,
  };
}

/**
 * What the format asks of the outline and the body, or null for a plain
 * guide (the prompts' own rules already describe one).
 */
export function formatInstruction(plan: FormatPlan | null | undefined, options: { guarded?: boolean } = {}): string | null {
  if (!plan || plan.format === "guide") return null;
  if (options.guarded) return guardedFormatInstruction(plan);
  const lead = `Article format, from the pages that rank for this search: ${plan.format.replace("_", " ")}. It takes precedence over the general structure rules (how many sections, how often to use lists). Open by answering the search directly: the first paragraph already gives the reader what they came for, with no background first.`;
  switch (plan.format) {
    case "examples":
      return `${lead} The reader wants ready-to-use examples, not advice about writing them. Write at least ${plan.minItems ?? MIN_EXAMPLES} complete examples in full, each one ready to copy and use as it is (never a description of what an example could say), grouped under H2/H3 headings by occasion, tone, recipient or length, each example its own <li> or <p>. Make them varied, natural and specific to the search, written natively in the article's language; they are original writing, not facts, and need no source. Put the examples first: tips on adapting or writing your own come after them, in one short section at most. In the outline, give each examples section a point saying how many examples it holds and in what style.`;
    case "how_to":
      return `${lead} Give the steps as a numbered list (<ol>), in the order they are done, each starting with what to do. Say before the steps what is needed. Keep explanations short and next to the step they belong to; troubleshooting and tips come after the steps.`;
    case "comparison":
      return `${lead} Name the options being chosen between early, then compare them on the criteria that decide the choice, and end with which option suits which reader. Keep to the brief's rules on tables, products and claims: compare only what the brief and its evidence support.`;
    case "review":
      return `${lead} Give the verdict in the opening, then what is good and what is not (as two lists), who it suits and who should look elsewhere. Describe only what the brief and its evidence support; never invent test results, prices or ratings.`;
    case "explainer":
      return `${lead} Define the term in the first two sentences, plainly. Then how it works or why it matters, a concrete example, and common confusions. No how-to or sales sections unless the search asks for them.`;
    case "local_service":
      return `${lead} The reader is looking for a provider. Say what the service involves and what it is worth checking when choosing one locally (the factors, not invented prices), what to ask, and end with a clear next step to contact the business.`;
    default:
      return lead;
  }
}

/**
 * The same formats for the safer writer (lib/articles/article-guard.ts). A
 * comparison is between the options the reader chooses from, a provider
 * search is answered by this business, and neither ever lists companies.
 */
function guardedFormatInstruction(plan: FormatPlan): string {
  const lead = `Article format, ${plan.basis === "serp" ? `from the pages that rank for this search${plan.substituteMarket ? ` in ${plan.substituteMarket}, as there are no results for the business's own market (a guide to the format only, never to its readers, prices or rules)` : ""}` : "judged from the search's own words"}: ${plan.format.replace("_", " ")}. It takes precedence over the general structure rules (how many sections, how often to use lists), never over the rules on offers, other sellers, facts and voice. Open by answering the search directly, with no background first.`;
  switch (plan.format) {
    case "examples":
      return `${lead} The reader wants ready-to-use examples, not advice about writing them. Write at least ${plan.minItems ?? MIN_EXAMPLES} complete examples in full, each ready to use as it is, grouped under H2/H3 headings by occasion, tone, recipient or kind, each example its own <li> or <p>. Make them varied, natural and specific, written natively in the article's language; they are original writing, not facts, and need no source. Tips come after them, in one short section at most. In the outline, give each examples section a point saying how many examples it holds and in what style.`;
    case "how_to":
      return `${lead} Give the steps as a numbered list (<ol>), in the order they are done, each starting with what to do. Say before the steps what is needed. Keep explanations short and next to their step; troubleshooting and tips come after the steps.`;
    case "comparison":
      return `${lead} Compare the options the reader chooses from: kinds, sizes, materials, ways of doing it, or this business's own offers. Never companies, shops or providers, also when the search asks for "the best" one or the ranking pages are lists of them: then explain which criteria decide the choice and which option suits which reader. Name the options early, compare them on those criteria, and compare only what the brief and its evidence support. A company may appear only when the brief says the customer asked for it by name.`;
    case "review":
      return `${lead} Say early who the product or service suits, then what is good and what its limits are, and who should choose something else. Describe only what the brief and its evidence support. Never present this business's view of its own offer as an independent review, and never invent test results, prices, ratings or customer opinions.`;
    case "explainer":
      return `${lead} Define the term in the first two sentences, plainly. Then how it works or why it matters, a concrete example, and common confusions. No how-to or sales sections unless the search asks for them.`;
    case "local_service":
      return `${lead} The reader is looking for a provider. Say what this business offers for that need, as the brief states it, what to check and ask when choosing, and what the price depends on where none is given, and end with a clear next step to contact this business. Never list or describe other providers.`;
    default:
      return lead;
  }
}

/** The article as plain text for a check: headings and list items marked, tags gone. */
export function articleText(html: string): string {
  const $ = load(html, null, false);
  // replaceWith reads a string as HTML: the words go back escaped, and .text() below decodes them.
  const words = (el: Parameters<typeof $>[0]) => $(el).text().trim().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  $("h2").each((_, el) => { $(el).replaceWith(`\n## ${words(el)}\n`); });
  $("h3").each((_, el) => { $(el).replaceWith(`\n### ${words(el)}\n`); });
  $("li").each((_, el) => { $(el).replaceWith(`\n- ${words(el)}`); });
  $("p, tr, blockquote").each((_, el) => { $(el).replaceWith(`\n${words(el)}\n`); });
  return $.root().text().replace(/\n{3,}/g, "\n\n").trim().slice(0, 60000);
}

/** Only an article written for a specific format is checked; a plain guide has nothing to deliver. */
export function needsFormatCheck(plan: FormatPlan | null | undefined, html: string): plan is FormatPlan {
  return Boolean(plan && plan.format !== "guide" && html.length <= 65000);
}

export type FormatReview = { delivers: boolean; items: number | null; problems: string[] };

export function parseFormatReview(text: string, plan: FormatPlan): FormatReview {
  const parsed = JSON.parse(text) as { delivers?: unknown; items?: unknown; problems?: unknown };
  const items = plan.format === "examples" && typeof parsed.items === "number" ? Math.max(0, Math.round(parsed.items)) : null;
  const problems = Array.isArray(parsed.problems)
    ? parsed.problems.filter((item): item is string => typeof item === "string" && item.trim() !== "").map((item) => item.trim().slice(0, 300)).slice(0, 5)
    : [];
  const short = plan.format === "examples" && items !== null && items < (plan.minItems ?? MIN_EXAMPLES);
  if (short) problems.push(`Only ${items} complete, ready-to-use examples; at least ${plan.minItems ?? MIN_EXAMPLES} are needed.`);
  return { delivers: parsed.delivers === true && !short, items, problems };
}


/**
 * Whether the saved text delivers its format, from the check, the single
 * correction and the check of that correction (outside review of
 * 2026-11-28: a correction that was never re-checked still shipped as
 * "Ready"). Held means the article waits for a person (the existing
 * research review hold), never that it is rewritten again.
 *
 * - No first verdict (no format, a plain guide, or the check unavailable):
 *   nothing is known, so nothing is held - the article is written as before.
 * - The first check passed: nothing to hold.
 * - The first check failed: held unless the corrected text was checked and
 *   passed. A correction that could not finish, or a re-check that could not
 *   run, leaves the last known verdict - a miss - standing.
 */
export function formatOutcome(
  first: FormatReview | null,
  corrected: boolean,
  recheck: FormatReview | null,
): { held: boolean; problems: string[] } {
  if (!first || first.delivers) return { held: false, problems: [] };
  if (corrected && recheck?.delivers) return { held: false, problems: [] };
  const problems = corrected && recheck ? recheck.problems : first.problems;
  return { held: true, problems: problems.length ? problems : ["The format check did not pass."] };
}

/** A short article cannot hold every example the ranking pages have: with word limits (lib/articles/article-length.ts) the least is asked for. */
export function formatWithin(plan: FormatPlan, limited: boolean): FormatPlan {
  return limited && plan.minItems !== null && plan.minItems > MIN_EXAMPLES ? { ...plan, minItems: MIN_EXAMPLES } : plan;
}

/** The hold's reason, as a warning the article's review panel shows (English, like the evidence checks' own). */
export function formatHoldWarning(plan: FormatPlan, problems: string[]): string {
  return `The article does not deliver its format (${plan.format.replace("_", " ")}) after one automatic correction: ${problems.join(" ")} Review before publishing.`;
}

/* ------------------ no format could be read (lib/articles/article-guard.ts) ------------------ */

/**
 * What a search's own words say about its format, per article language
 * (lib/websites/languages.ts), on folded text: lower case, no diacritics.
 * Only plain signals. Anything else is a guide, which asks nothing special of
 * the article and holds none back; "review" is never guessed, because a
 * verdict needs evidence a fallback does not have.
 */
type FormatWords = { cost: RegExp; explainer: RegExp; howTo: RegExp; examples: RegExp; comparison: RegExp; local: RegExp };

const FORMAT_WORDS: Record<string, FormatWords> = {
  English: {
    cost: /\b(?:how much|prices?|pricing|costs?)\b/,
    explainer: /^(?:what (?:is|are|does)|why)\b|\b(?:meaning|definition|explained)\b/,
    howTo: /^how (?:to|do i|do you|can i)\b|\bstep by step\b/,
    examples: /\b(?:wishes|greetings|captions|toasts|templates?|examples|messages for|quotes (?:for|about))\b/,
    comparison: /\b(?:vs|versus|compare|comparison|alternatives?|difference between|top \d+|best(?! (?:way|ways|time|practices)))\b/,
    local: /\b(?:near me|nearby|hire|for hire|rental)\b/,
  },
  Spanish: {
    cost: /\b(?:cuanto (?:cuesta|cuestan|vale)|precios?|costes?|costos?|tarifas?)\b/,
    explainer: /^(?:que (?:es|son|significa)|por que)\b|\bsignificado\b/,
    howTo: /^como (?!es\b|son\b)(?:se )?\p{L}+|\bpaso a paso\b/u,
    examples: /\b(?:felicitaciones|deseos|frases|mensajes|dedicatorias|ejemplos|plantillas)\b/,
    comparison: /\b(?:vs|versus|mejor(?:es)?|comparativa|comparacion|alternativas?|diferencias? entre)\b/,
    local: /\b(?:cerca de mi|contratar|alquiler|alquilar)\b/,
  },
  French: {
    cost: /\b(?:combien (?:coute|coutent)|prix|tarifs?|couts?)\b/,
    explainer: /^(?:qu'est ce|c'est quoi|pourquoi|que signifie)(?!\p{L})|\b(?:definition|signification)\b/u,
    howTo: /^comment (?!fonctionne)\p{L}+|\betape par etape\b/u,
    examples: /\b(?:voeux|souhaits|citations|messages|exemples|modeles? de (?:lettre|texte|message))\b/,
    comparison: /\b(?:vs|versus|meilleure?s?|comparatif|comparaison|alternatives?|differences? entre)\b/,
    local: /\b(?:pres de chez moi|a proximite|louer|devis)\b/,
  },
  Italian: {
    cost: /\b(?:quanto (?:costa|costano)|prezz[oi]|cost[oi]|tariffe|listino)\b/,
    explainer: /^(?:cos'e|che cos'e|cosa (?:e|sono|significa)|perche)(?!\p{L})|\bsignificato\b/u,
    howTo: /^come (?!e\b|sono\b|funziona)(?:si )?\p{L}+|\bpasso (?:passo|dopo passo)\b/u,
    examples: /\b(?:auguri|frasi|messaggi|citazioni|dediche|esempi)\b/,
    comparison: /\b(?:vs|versus|miglior[ei]?|confronto|alternative|differenz[ae] tra)\b/,
    local: /\b(?:vicino a me|nelle vicinanze|noleggio|noleggiare|preventivo)\b/,
  },
  German: {
    cost: /\b(?:was kostet|was kosten|wie (?:viel|teuer)|preise?|kosten)\b/,
    explainer: /^(?:was (?:ist|sind|bedeutet)|warum|wieso)\b|\b(?:bedeutung|definition)\b/,
    howTo: /^wie (?!lange|oft|hoch|gross|funktioniert)\p{L}+|\b(?:schritt fur schritt|anleitung)\b/u,
    examples: /\b(?:wunsche|gluckwunsche|spruche|zitate|beispiele|vorlagen?)\b/,
    comparison: /\b(?:vs|versus|beste[nrs]?|vergleich|alternativen?|unterschiede? zwischen|testsieger)\b/,
    local: /\b(?:in der nahe|in meiner nahe|mieten|beauftragen|buchen)\b/,
  },
  Portuguese: {
    cost: /\b(?:quanto (?:custa|custam)|precos?|custos?|tarifas?)\b/,
    explainer: /^(?:o que (?:e|sao|significa)|por que|porque)\b|\bsignificado\b/,
    howTo: /^como (?!e\b|sao\b|funciona)(?:se )?\p{L}+|\bpasso a passo\b/u,
    examples: /\b(?:mensagens|frases|votos de|felicitacoes|exemplos)\b/,
    comparison: /\b(?:vs|versus|melhor(?:es)?|comparacao|comparativo|alternativas?|diferencas? entre)\b/,
    local: /\b(?:perto de mim|contratar|aluguel|aluguer|alugar|orcamento)\b/,
  },
  Dutch: {
    cost: /\b(?:hoeveel kost|hoeveel kosten|wat kost|wat kosten|prijs|prijzen|kosten|tarieven)\b/,
    explainer: /^(?:wat (?:is|zijn|betekent)|waarom)\b|\bbetekenis\b/,
    howTo: /^hoe (?!lang|vaak|groot|werkt)\p{L}+|\b(?:stap voor stap|stappenplan)\b/u,
    examples: /\b(?:wensen|spreuken|citaten|voorbeelden|teksten voor)\b/,
    comparison: /\b(?:vs|versus|beste|vergelijken|vergelijking|alternatieven|verschil(?:len)? tussen)\b/,
    local: /\b(?:in de buurt|huren|inhuren|offerte)\b/,
  },
  Polish: {
    cost: /\b(?:ile koszt\p{L}+|cen[ay]|cennik|koszty?)\b/u,
    explainer: /^(?:co to (?:jest|sa)|czym (?:jest|sa)|co oznacza|dlaczego)\b|\bznaczenie\b/,
    howTo: /^jak (?!dlugo|czesto|duz\p{L}*|dziala)\p{L}+|\bkrok po kroku\b/u,
    examples: /\b(?:zyczenia|cytaty|wierszyki|przyklady)\b/,
    comparison: /\b(?:vs|versus|najleps\p{L}+|porownanie|ranking|alternatywy|roznic[ae] miedzy)\b/u,
    local: /\b(?:w poblizu|blisko mnie|wynajem|zamow)\b/,
  },
  Romanian: {
    cost: /\b(?:cat costa|pret|preturi|pretul|costuri|tarife)\b/,
    explainer: /^(?:ce (?:este|e|sunt|inseamna)|de ce)\b|\bsemnificati[ae]\b/,
    howTo: /^cum (?!e\b|este\b|sunt\b|functioneaza)(?:sa |se )?\p{L}+|\bpas cu pas\b/u,
    examples: /\b(?:urari|mesaje|citate|felicitari|exemple)\b/,
    comparison: /\b(?:vs|versus|cel mai bun|cea mai buna|cele mai bune|cei mai buni|comparatie|alternative|diferent[ae] (?:dintre|intre))\b/,
    local: /\b(?:in apropiere|langa mine|inchirier[ei]|inchiriez)\b/,
  },
};

/** Lower case without diacritics: "życzenia" is "zyczenia", "Schritt für Schritt" "schritt fur schritt". */
const foldWords = (text: string) => normalizeTerm(text).normalize("NFD").replace(/\p{M}/gu, "").replace(/ł/g, "l").replace(/ß/g, "ss").replace(/œ/g, "oe");

/**
 * The format when Google's results or the model that reads them are not
 * available: chosen in code from the search's words and intent, and marked
 * as a fallback so nobody takes it for an assessed format. Never throws.
 */
export function fallbackFormat(brief: { title: string; targetKeyword: string; intent: string | null; language: string | null }): FormatPlan {
  const term = foldWords(brief.targetKeyword || brief.title);
  const name = normalizeLanguage(brief.language) ?? normalizeLanguage((brief.language ?? "").split(/[-_]/)[0] ?? null);
  // The site's language first; keywords come in English on any site.
  const lists = [...(name && name !== "English" && FORMAT_WORDS[name] ? [FORMAT_WORDS[name]] : []), FORMAT_WORDS.English];
  const says = (kind: keyof FormatWords) => lists.some((words) => words[kind].test(term));
  const plan = (format: ArticleFormat): FormatPlan => {
    const asked = Number(term.match(/\b\d{1,3}\b/)?.[0] ?? 0);
    return { format, minItems: format === "examples" ? Math.min(Math.max(asked, MIN_EXAMPLES), MAX_EXAMPLES) : null, basis: "keyword", results: 0, fallback: true };
  };
  // A question about cost wants figures and what they depend on: no special format.
  if (says("cost")) return plan("guide");
  if (says("explainer")) return plan("explainer");
  if (says("howTo")) return plan("how_to");
  if (says("examples")) return plan("examples");
  if (says("comparison")) return plan("comparison");
  if (says("local") || brief.intent === "transactional") return plan("local_service");
  return plan("guide");
}
