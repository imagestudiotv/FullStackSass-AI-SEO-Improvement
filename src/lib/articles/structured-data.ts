import * as cheerio from "cheerio";

import { reviewHash, type ReviewFields } from "@/lib/articles/review";
import { mainLanguageCode } from "@/lib/articles/translation-languages";
import { normalizeLanguage } from "@/lib/websites/languages";

/**
 * An article's structured data (schema.org), for a website that has none of
 * its own. Pure: from the approved revision being sent, and nothing else.
 *
 *  - Only what the page shows: the title, the description, the picture, the
 *    language, and the questions and answers of its FAQ. No author, publisher,
 *    dates or address: RepGet does not know what the page says there, so the
 *    website adds its own. Never a price, rating or review of its own making.
 *  - No BreadcrumbList: an article carries no breadcrumb trail to describe.
 *  - The exact approved revision: null when the fields are not what the
 *    dispatch claim approved (reviewHash).
 *
 * NEVER part of the article's HTML: the sanitiser and WordPress remove
 * scripts, and must go on doing so. It travels beside it, as data, and only
 * when the switch is on (structured-data-switch.ts).
 */
export type ArticleSchema = { "@context": "https://schema.org"; "@graph": Record<string, unknown>[] };

type Question = { question: string; answer: string };

/** One question is not an FAQ. */
const MIN_QUESTIONS = 2;

/**
 * The FAQ's own heading, in the languages articles are written in. The whole
 * heading, not part of one: "Pricing: frequently asked questions by couples
 * and what they miss" may head any kind of section.
 */
const FAQ_HEADING =
  /^(?:faqs?|frequently asked questions|preguntas frecuentes|questions fr[ée]quentes|foire aux questions|domande frequenti|h[äa]ufig(?:e fragen| gestellte fragen)|perguntas frequentes|veelgestelde vragen|najcz[ęe][śs]ciej zadawane pytania|[îi]ntreb[ăa]ri frecvente)(?:\s*\(faqs?\))?\s*[:.?]?$/i;

/** What an answer may be made of. Anything else in it cannot be given whole as text. */
const ANSWER_TAGS = new Set(["p", "ul", "ol"]);

const clean = (text: string) => text.normalize("NFC").replace(/\s+/g, " ").trim();

/**
 * The questions and answers the FAQ section shows, in order: under the FAQ's
 * <h2>, each <h3> ending in a question mark and the text below it. A question
 * whose answer holds something other than text (a table, a picture) is left
 * out. The section ends at the next <h2> or designed block (the contact card).
 */
export function visibleFaq(bodyHtml: string): Question[] {
  const $ = cheerio.load(bodyHtml, null, false);
  const heading = $.root()
    .children("h2")
    .toArray()
    .find((h2) => FAQ_HEADING.test(clean($(h2).text())));
  if (!heading) return [];

  const found: (Question & { whole: boolean })[] = [];
  for (let node = $(heading).next(); node.length; node = node.next()) {
    if (node.is("h2, [data-repget-block]")) break;
    if (node.is("h3")) {
      found.push({ question: clean(node.text()), answer: "", whole: true });
      continue;
    }
    const current = found.at(-1);
    if (!current) continue;
    if (!ANSWER_TAGS.has(node[0].tagName) || node.find("img, table").length > 0) {
      current.whole = false;
      continue;
    }
    const lines = node.is("p") ? [clean(node.text())] : node.children("li").toArray().map((item) => clean($(item).text()));
    current.answer = [current.answer, ...lines].filter(Boolean).join("\n");
  }
  return found
    .filter((item) => item.whole && item.answer && /[?;？]$/.test(item.question))
    .map(({ question, answer }) => ({ question, answer }));
}

function httpUrl(value: string | null): string | null {
  return value && /^https?:\/\//i.test(value) && URL.canParse(value) ? value : null;
}

/** "it" for "Italian" or "it-IT"; null when the website's language is not one RepGet writes. */
function languageTag(language: string | null | undefined): string | null {
  const name = normalizeLanguage((language ?? "").split(/[-_]/)[0]);
  return name ? mainLanguageCode(name) : null;
}

export function articleStructuredData(input: {
  /** The revision being sent, and the hash the claim approved it under (claimDispatch). */
  revision: ReviewFields;
  approvedHash: string;
  /** The article's language: a translation's code, else websites.language. */
  language?: string | null;
}): ArticleSchema | null {
  const { revision } = input;
  const headline = clean(revision.title);
  if (!headline || !revision.bodyHtml || reviewHash(revision) !== input.approvedHash) return null;

  const description = clean(revision.metaDescription ?? "");
  const image = httpUrl(revision.imageUrl);
  const inLanguage = languageTag(input.language);
  const shared = inLanguage ? { inLanguage } : {};
  const faq = visibleFaq(revision.bodyHtml);

  const graph: Record<string, unknown>[] = [
    { "@type": "Article", headline, ...(description ? { description } : {}), ...(image ? { image } : {}), ...shared },
  ];
  if (faq.length >= MIN_QUESTIONS) {
    graph.push({
      "@type": "FAQPage",
      ...shared,
      mainEntity: faq.map(({ question, answer }) => ({ "@type": "Question", name: question, acceptedAnswer: { "@type": "Answer", text: answer } })),
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

const ESCAPES: Record<string, string> = { "<": "\\u003c", ">": "\\u003e", "&": "\\u0026", "\u2028": "\\u2028", "\u2029": "\\u2029" };

/** As JSON that cannot end, or open anything in, the <script type="application/ld+json"> it is printed in. */
export function schemaJson(schema: ArticleSchema): string {
  return JSON.stringify(schema).replace(/[<>&\u2028\u2029]/g, (char) => ESCAPES[char]);
}
