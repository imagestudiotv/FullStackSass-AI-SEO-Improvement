import { anthropic, isAiConfigured, MODELS } from "@/lib/ai/client";
import { THINKING_ROOM } from "@/lib/ai/thinking";
import { dataBlock, dataRule } from "@/lib/ai/untrusted";
import type { BusinessMarket, BusinessSheet } from "@/lib/quality/facts";
import type { KeywordCluster } from "./cluster";
import { isSearchString, namesOffer, namesOtherTown } from "./first-topics";
import { placeOutsideMarket } from "./places";
import type { SiteType } from "./score";
import { safeTitle, titleVerdict } from "./title-language";
import { normalizeTerm } from "./variants";

/**
 * Does a keyword or a planned topic fit the business? (quality v2, REPORT.md
 * Step 2.1 and 2.2.)
 *
 * The live tests of 2026-11-29: about 95 of 671 keywords on an Italian photo
 * and video studio's site were off topic - a game, the VMAs, US cities - and
 * an article was planned about renting a photo studio in New York. Keywords
 * the site happens to rank for in Google were kept whatever they were about,
 * and nothing checked a topic against the market.
 *
 * Two passes:
 *  1. Free and certain: a keyword naming a city or a country outside the
 *     market (lib/keywords/places.ts) does not fit.
 *  2. One model call per batch for the rest (Opus 5.5 at medium effort): it
 *     must be about one of the business's services or products, searched by a
 *     possible customer, and in its market.
 *
 * Quality test of 2026-12-01: with "when unsure, it fits" at low effort, 13%
 * of the kept keywords were still off topic - DataForSEO ideas for goods the
 * business does not sell (yoga clothes), trivia ("joseph pilates épouse"),
 * other businesses and portals (Pennylane, "urssaf mon compte") and other
 * cities for a local firm ("expert comptable lyon" for a Bordeaux office).
 * The rules below name each of those.
 *
 * What the business does and where comes from the website profile and the
 * business facts sheet (lib/quality/facts.ts), which may be empty: the
 * profile alone is enough, and with neither there is nothing to judge by, so
 * nothing is rejected.
 *
 * EVERY KEYWORD GETS A DECISION, and "no answer" is one of them ("unchecked"):
 * it used to read as "fits". Who plans by it decides what to do with those.
 * `strict` (a website on the safer article rules, lib/articles/article-guard.ts)
 * asks once more about them and then leaves them out of the plan, except the
 * ones that certainly name something the business sells (first-topics.ts
 * namesOffer). Without it they stay in, as they always did.
 */

/** What the check compares against. */
export type BusinessScope = {
  brandName: string | null;
  industry: string | null;
  description: string | null;
  audience: string | null;
  services: string[];
  market: BusinessMarket | null;
  /** Places the site says it works in (its location facts). */
  places: string[];
  /** Real competitors from Google's view: their names are other businesses. */
  competitors: string[];
};

type ProfileFields = {
  brandName: string | null;
  industry: string | null;
  description: string | null;
  targetAudience: string | null;
  services: unknown;
  country: string | null;
  language: string | null;
};

/**
 * The profile and the facts sheet as one scope. The sheet's services and
 * packages join the profile's; its market wins field by field where it says
 * something, the profile's country and language fill the rest.
 */
export function businessScope(site: ProfileFields, sheet: BusinessSheet): BusinessScope {
  const fromProfile = Array.isArray(site.services) ? site.services.filter((s): s is string => typeof s === "string") : [];
  const fromSheet = sheet.facts.filter((fact) => fact.kind === "service" || fact.kind === "package").map((fact) => fact.text);
  const seen = new Set<string>();
  const services: string[] = [];
  for (const service of [...fromProfile, ...fromSheet]) {
    const key = normalizeTerm(service);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    services.push(service.trim());
  }
  const country = sheet.market?.country ?? site.country ?? null;
  const language = sheet.market?.language ?? site.language ?? null;
  const market: BusinessMarket | null =
    country || language || sheet.market
      ? { country, area: sheet.market?.area ?? null, language, servesWidely: sheet.market?.servesWidely ?? false }
      : null;
  return {
    brandName: site.brandName,
    industry: site.industry,
    description: site.description,
    audience: site.targetAudience,
    services: services.slice(0, 20),
    market,
    places: sheet.facts.filter((fact) => fact.kind === "location").map((fact) => fact.text.trim()).filter(Boolean).slice(0, 8),
    competitors: sheet.competitors.map((c) => c.name.trim()).filter(Boolean).slice(0, 10),
  };
}

/** Whether the scope says enough about the business for the model to judge a keyword by. */
export function scopeIsKnown(scope: BusinessScope): boolean {
  return Boolean(scope.industry || scope.description || scope.services.length > 0);
}

/** The free pass: why a keyword is outside the market, or null. */
export function marketRejection(term: string, scope: BusinessScope): string | null {
  const outside = placeOutsideMarket(term, scope.market);
  return outside ? `market: names "${outside.place}" (${outside.countries.join("/")}), market ${scope.market?.country ?? "?"}` : null;
}

export type FitItem = {
  term: string;
  /** The planned topic it belongs to, shown to the model for context. */
  topic?: string | null;
  /** Only the free pass: the model already passed it in this run, or it is not to be asked about. */
  freeOnly?: boolean;
};

/** What was decided about one keyword, and what decided it. */
export type FitDecision = {
  term: string;
  decision: "fits" | "professional" | "rejected" | "unchecked";
  /** "market": the free pass (all there is for a `freeOnly` item). "service_match": strict, no answer from the model. "none": nothing decided. */
  by: "ai" | "market" | "service_match" | "none";
  reason: string | null;
};

export type FitOptions = {
  /** Unanswered keywords are asked about once more, and are not planned. */
  strict?: boolean;
  /** Strict only: a publisher's readers are its customers. */
  siteType?: SiteType;
};

export type FitCheck = {
  /** What does not fit, each with a short reason for admins and logs. */
  rejected: { term: string; reason: string }[];
  /** What the model looked at and passed. */
  passed: string[];
  /**
   * Of `passed`: about the business's craft but searched by the trade, not by
   * its customers (owner decision 2026-12-01: keep them for expertise, plan
   * at most one article in five on them, never first - lib/keywords/calendar.ts).
   */
  professional: string[];
  /** How many keywords went to the model. */
  sentToModel: number;
  /** Why the model's pass did not run or failed; null when it ran. */
  modelSkipped: string | null;
  /** Of every call that answered, also one whose answer could not be used. */
  usage: { inputTokens: number; outputTokens: number };
  /** One for every keyword given, in their order. */
  decisions: FitDecision[];
};

/** At most this many keywords per call; a larger set is sent in turns. */
export const FIT_BATCH = 150;

const REASON: Record<string, string> = {
  other_subject: "ai: not about its services",
  other_meaning: "ai: same word, another meaning",
  other_business: "ai: looks for another business or site",
  no_customer: "ai: not searched by a customer",
  other_market: "ai: outside its market",
};

/** Medium, not low: at low effort the check passed 13% off-topic keywords (quality test 2026-12-01). */
const FIT_EFFORT = "medium" as const;
/** Room for that thinking on top of the answer. */
const FIT_THINKING_ROOM = 2 * THINKING_ROOM;

const SYSTEM = `You check whether search keywords fit one business, before articles are planned for its website. Every keyword that fits may become an article on that website, written for the people who buy from it.

A keyword FITS when all three hold:
1. Subject: it is about the business's services or products, or about the subject they belong to as its customers meet it. That includes practical questions, how-tos, prices, choosing, preparing and benefits; techniques, terms and history of the practice when its customers practise it themselves (yoga for a yoga studio, brewing for a coffee roaster); the procedures its customers must handle (for an accountant: how to file a declaration), and, for a business whose customers come to a place (tourism, hospitality, weddings, events), the places, venues, sights and travel in the area it works.
2. Market: if it names a place, the business works there.
3. Language: it is written in the market's language or the market country's language. Another language fits only when the business clearly serves foreign visitors or international customers who search in it (tourism, destination weddings). Shipping or serving customers widely within its country does not make other languages fit. Brand names, loanwords and terms that searchers in the market language really use ("espresso", "latte art", "yoga nidra") count as the market language.

Always fits (unless it names a place outside the market): the business's own name with any other words (photos, reviews, prices, opening hours), and a keyword naming one of its listed services or products in any form or spelling (in a language rule 3 allows), or a shop or course of that kind in its area (a tea shop in its city for a business that sells tea).

Reject a keyword only when it clearly is one of these, with this "why":
- "other_subject": about another trade or activity, or shopping for goods the business does not sell (clothes, equipment, machines, accessories, books, software), product tests and "best X" lists included. Also a style, variant or format of its trade that it does not offer (a retreat, online classes, laughter yoga, face yoga, prenatal classes, for a studio that offers none of them), a loose pairing of its subject with an unrelated one ("yoga and wine", "yoga and religion"), unless that pairing is something the business offers, and questions for a kind of customer it does not serve (private tax returns, or household phone and internet questions, for a firm that serves companies).
- "other_meaning": it shares a word with the business but means something else (a game, a show, an award, a celebrity, another trade).
- "other_business": it aims to reach a named other business, brand, app (a booking or class app too), software, website or public office: a competitor, a supplier, a login, account or online form, a review search ("<brand> avis"). Not this: the business's own name, a brand it sells or works with, a venue or sight where its customers go, and a how-to question about a public procedure (those fit).
- "no_customer": trivia about people (biographies, private lives, relatives, deaths), mythology and gods, quotes, pictures and drawings, music, jokes, celebrities, news, spelling, health cures and miracle claims; and free videos, recordings, scripts or printable texts to follow on one's own instead of buying (a free yoga video for a studio that sells classes); job searches.
- "other_market": it is in a language its customers do not search in (rule 3), or it names a city, region or country where the business does not work. A local business (shop, studio, practice, office, installer, restaurant) works in and near its area only, so another city in the same country does not fit. A keyword "<service> <city>" looks for a provider in that city: it fits only when the business works in that city, even when the business also serves customers remotely. The places the business names as places it works are in its market. A keyword that names no place is in the market.

Decide by who searches the keyword. It fits when the searcher is someone who could hire or buy from this business, as its profile describes its customers, asking about what they would buy, choose or experience. It does not fit when the searcher is a kind of customer the business does not serve (everyday phone questions from households for a firm that serves companies).

Keep, but mark "for_professionals" (with "fit" true), a keyword about the business's own craft that is searched by people who do that work themselves or work in the trade, not by its customers: techniques, settings and set-ups (camera settings, flash and lighting set-ups for a wedding photographer, whose customers are couples), the technical terms of a job the business does for its customers (account numbers, journal entries and definitions for an accounting firm, whose customers are business owners), and the trade's tools, software and training (unless the business itself teaches it). Such articles show the business's expertise; they are planned sparingly. Not this: what customers choose for their own order or event (songs for their wedding film, a cake design for their party) and techniques its customers practise themselves (yoga for a yoga studio): those simply fit.

For every keyword, by its number, exactly once: "fit" true or false, and "why": "fits" or "for_professionals" when it fits, otherwise the reason.

${dataRule("business_profile")} ${dataRule("site_data")}`;

/** Strict only: the rules above speak of buyers, and turned a content site's own readers away. */
const PUBLISHER_RULE = `This website is a publisher: a blog, magazine or content site that lives from its readers, so its readers are its customers. A keyword fits when it is about a subject the website writes about and its readers would search it, to read or to use what they find; it does not have to lead to a sale. Quotes, wishes, ideas, news and free material on those subjects fit. "no_customer" is only for a search its readers would not make. The other reasons stay as they are.`;

function schema() {
  return {
    type: "object",
    properties: {
      keywords: {
        type: "array",
        items: {
          type: "object",
          properties: {
            n: { type: "integer", description: "The keyword's number." },
            fit: { type: "boolean" },
            why: { type: "string", enum: ["fits", "for_professionals", "other_subject", "other_meaning", "other_business", "no_customer", "other_market"] },
          },
          required: ["n", "fit", "why"],
          additionalProperties: false,
        },
      },
    },
    required: ["keywords"],
    additionalProperties: false,
  } as const;
}

/** The business as material for the model. */
export function scopeFacts(scope: BusinessScope): string {
  const market = scope.market;
  return [
    scope.brandName ? `Business: ${scope.brandName}` : null,
    scope.industry ? `Industry: ${scope.industry}` : null,
    scope.description ? `About: ${scope.description}` : null,
    scope.services.length ? `Services and products: ${scope.services.join("; ")}` : null,
    scope.audience ? `Customers: ${scope.audience}` : null,
    market?.country ? `Market country: ${market.country}` : null,
    market?.area ? `Market area: ${market.area}` : null,
    market?.language ? `Language: ${market.language}` : null,
    market?.servesWidely ? "Serves customers widely, beyond its area." : null,
    scope.places.length ? `Places it says it works in: ${scope.places.join("; ")}` : null,
    scope.competitors.length ? `Competitors (other businesses): ${scope.competitors.join("; ")}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

type Usage = FitCheck["usage"];
/** What the model said of one keyword, as it said it. */
type Answer = { fit: unknown; why: unknown };

/** The model answered, and was paid for it, but the answer cannot be used. */
class FitAnswerError extends Error {
  constructor(
    message: string,
    readonly usage: Usage,
  ) {
    super(message);
    this.name = "FitAnswerError";
  }
}

/** One call over up to FIT_BATCH items: every answer, by the term it is about. */
async function fitBatch(scope: BusinessScope, items: FitItem[], publisher: boolean): Promise<{ answers: Map<string, Answer[]>; usage: Usage }> {
  const list = items.map((item, index) => `${index + 1}. ${item.term}${item.topic ? ` (topic: ${item.topic})` : ""}`).join("\n");
  const response = await anthropic.messages.create({
    model: MODELS.EXTRACTION,
    max_tokens: Math.min(16000, 600 + items.length * 24) + FIT_THINKING_ROOM,
    system: publisher ? `${SYSTEM}\n\n${PUBLISHER_RULE}` : SYSTEM,
    output_config: { effort: FIT_EFFORT, format: { type: "json_schema", schema: schema() } },
    messages: [{ role: "user", content: [dataBlock("business_profile", scopeFacts(scope)), dataBlock("site_data", list)].join("\n") }],
  });
  const usage = { inputTokens: response.usage?.input_tokens ?? 0, outputTokens: response.usage?.output_tokens ?? 0 };
  if (response.stop_reason === "max_tokens") throw new FitAnswerError("Topic check ran out of room", usage);
  if (response.stop_reason === "refusal") throw new FitAnswerError("The model declined to check topics", usage);
  const block = response.content.find((item) => item.type === "text");
  if (!block || block.type !== "text") throw new FitAnswerError("No content returned from the topic check", usage);
  let entries: unknown;
  try {
    entries = (JSON.parse(block.text) as { keywords?: unknown }).keywords;
  } catch {
    throw new FitAnswerError("The topic check's answer could not be read", usage);
  }
  const answers = new Map<string, Answer[]>();
  for (const entry of Array.isArray(entries) ? entries : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const { n, fit, why } = entry as { n?: unknown; fit?: unknown; why?: unknown };
    const item = typeof n === "number" ? items[n - 1] : undefined;
    if (item) answers.set(item.term, [...(answers.get(item.term) ?? []), { fit, why }]);
  }
  return { answers, usage };
}

type Decided = Omit<FitDecision, "term">;
const UNCHECKED: Decided = { decision: "unchecked", by: "none", reason: null };

/** A decision only when the keyword was answered once and the answer agrees with itself: "fit" with a reason to reject is no answer. */
function decisionOf(answers: Answer[]): Decided {
  if (answers.length !== 1) return UNCHECKED;
  const { fit, why } = answers[0];
  if (fit === true && why === "fits") return { decision: "fits", by: "ai", reason: null };
  if (fit === true && why === "for_professionals") return { decision: "professional", by: "ai", reason: null };
  if (fit === false && typeof why === "string" && Object.hasOwn(REASON, why)) return { decision: "rejected", by: "ai", reason: REASON[why] };
  return UNCHECKED;
}

/** The same without `strict`, as it always was: any explicit false rejects, whatever else is said. */
function lenientDecisionOf(answers: Answer[]): Decided {
  const no = answers.filter((answer) => answer.fit === false).at(-1);
  if (no) return { decision: "rejected", by: "ai", reason: REASON[typeof no.why === "string" ? no.why : ""] ?? "ai: does not fit" };
  if (answers.some((answer) => answer.fit === true && answer.why === "for_professionals")) return { decision: "professional", by: "ai", reason: null };
  return decisionOf(answers);
}

/**
 * Checks each item once: the free market pass on all, the model on the rest
 * unless `freeOnly`. Never throws for the model: without a key, without a
 * scope to judge by, or when a call fails, what was decided until then counts
 * and `modelSkipped` says why.
 *
 * Decisions are kept batch by batch. They were copied only once every batch
 * had answered, so one failed call late in a large set lost every misfit the
 * earlier ones had found.
 */
export async function checkFit(scope: BusinessScope, items: FitItem[], options: FitOptions = {}): Promise<FitCheck> {
  const strict = options.strict === true;
  const result: FitCheck = { rejected: [], passed: [], professional: [], sentToModel: 0, modelSkipped: null, usage: { inputTokens: 0, outputTokens: 0 }, decisions: [] };
  const decided = new Map<string, Decided>();
  const forModel: FitItem[] = [];
  for (const item of items) {
    if (decided.has(item.term)) continue;
    const reason = marketRejection(item.term, scope);
    if (reason) {
      result.rejected.push({ term: item.term, reason });
      decided.set(item.term, { decision: "rejected", by: "market", reason });
    } else if (item.freeOnly) {
      decided.set(item.term, { decision: "fits", by: "market", reason: null });
    } else {
      forModel.push(item);
      decided.set(item.term, UNCHECKED);
    }
  }
  const finish = (modelSkipped: string | null): FitCheck => {
    if (strict) {
      for (const { term } of forModel) {
        if (decided.get(term)?.decision === "unchecked" && namesOffer(term, scope)) decided.set(term, { decision: "fits", by: "service_match", reason: null });
      }
    }
    return { ...result, modelSkipped, decisions: [...decided].map(([term, decision]) => ({ term, ...decision })) };
  };
  if (forModel.length === 0) return finish(null);
  if (!scopeIsKnown(scope)) return finish("no profile to judge by");
  if (!isAiConfigured()) return finish("ANTHROPIC_API_KEY is not set");

  let failure: string | null = null;
  let unreachable = false;
  /** The answers to one batch, or null when the call failed. */
  const ask = async (batch: FitItem[]) => {
    try {
      const answer = await fitBatch(scope, batch, strict && options.siteType === "publisher");
      result.usage.inputTokens += answer.usage.inputTokens;
      result.usage.outputTokens += answer.usage.outputTokens;
      return answer.answers;
    } catch (error) {
      if (error instanceof FitAnswerError) {
        result.usage.inputTokens += error.usage.inputTokens;
        result.usage.outputTokens += error.usage.outputTokens;
      }
      unreachable = !(error instanceof FitAnswerError);
      failure = error instanceof Error ? error.message.slice(0, 200) : "unknown";
      return null;
    }
  };
  /** Keeps what a batch decided; returns what it left open. */
  const settle = (batch: FitItem[], answers: Map<string, Answer[]>): FitItem[] =>
    batch.filter((item) => {
      const decision = (strict ? decisionOf : lenientDecisionOf)(answers.get(item.term) ?? []);
      decided.set(item.term, decision);
      if (decision.decision === "rejected") result.rejected.push({ term: item.term, reason: decision.reason ?? "ai: does not fit" });
      // Not strict: an answer the model left out or garbled keeps the keyword.
      else if (!strict || decision.decision !== "unchecked") result.passed.push(item.term);
      if (decision.decision === "professional") result.professional.push(item.term);
      return decision.decision === "unchecked";
    });

  let modelSkipped: string | null = null;
  const open: FitItem[] = [];
  for (let start = 0; start < forModel.length; start += FIT_BATCH) {
    const batch = forModel.slice(start, start + FIT_BATCH);
    let answers = await ask(batch);
    const asked = answers !== null;
    if (!answers && strict) answers = await ask(batch);
    if (!answers) {
      modelSkipped = failure;
      // Nobody answers: the batches after it would only wait for the same error.
      if (!strict || unreachable) break;
      continue;
    }
    result.sentToModel += batch.length;
    const left = settle(batch, answers);
    if (asked) open.push(...left);
  }
  // Only what got no usable answer, once, in one call; not a batch that has been asked twice.
  if (strict && open.length > 0) {
    const batch = open.slice(0, FIT_BATCH);
    const answers = await ask(batch);
    if (answers) settle(batch, answers);
  }
  return finish(modelSkipped);
}

/** The label of the topic holding the keywords clustering placed nowhere (cluster.ts). Not a subject, so never checked or used as a title. */
export const OTHER_TOPIC = "Other keywords";

const planable = (decision: FitDecision | undefined) => decision?.decision === "fits" || decision?.decision === "professional";

/**
 * The topics that may be planned and stored under `strict`: only keywords
 * decided as fitting, or typed in by the customer (`typed`, normalised terms:
 * theirs to plan, whatever the check says). A topic's name is checked like a
 * keyword, as it is made up by the model and titles are written from it: one
 * that does not fit gives way to the topic's main keyword.
 *
 * For `check` made over every term and name of `clusters` (topicItems).
 */
export function admitTopics(
  clusters: KeywordCluster[],
  check: Pick<FitCheck, "decisions">,
  typed: Set<string>,
): { clusters: KeywordCluster[]; rejected: string[]; unchecked: string[]; riskyTyped: string[] } {
  const decisions = new Map(check.decisions.map((decision) => [decision.term, decision]));
  const terms = [...new Set(clusters.flatMap((cluster) => [cluster.pillarKeyword, ...cluster.terms]))];
  const out = terms.filter((term) => !typed.has(normalizeTerm(term)) && !planable(decisions.get(term)));
  const kept = withoutRejected(clusters, new Set(out.map(normalizeTerm))).clusters;
  return {
    clusters: kept.map((cluster) => (cluster.name === OTHER_TOPIC || planable(decisions.get(cluster.name)) ? cluster : { ...cluster, name: cluster.pillarKeyword })),
    rejected: out.filter((term) => decisions.get(term)?.decision === "rejected"),
    unchecked: out.filter((term) => decisions.get(term)?.decision !== "rejected"),
    riskyTyped: terms.filter((term) => typed.has(normalizeTerm(term)) && decisions.get(term)?.decision === "rejected"),
  };
}

/** What to ask about a set of topics before admitTopics: every keyword and every name. `passed`: what the model passed in this run. */
export function topicItems(clusters: KeywordCluster[], passed: Set<string>): FitItem[] {
  return clusters.flatMap((cluster) => [
    ...[...new Set([cluster.pillarKeyword, ...cluster.terms])].map((term) => ({ term, topic: cluster.name, freeOnly: passed.has(term) })),
    ...(cluster.name === OTHER_TOPIC ? [] : [{ term: cluster.name, topic: cluster.pillarKeyword, freeOnly: passed.has(cluster.name) }]),
  ]);
}

/**
 * The planned titles under `strict`, without a model:
 *  - one that names another town than its keyword ("... in Timisoara" for a
 *    caterer in Cluj) is not that article's title;
 *  - one that is only the raw search, "platouri mancare pret bucuresti", is
 *    what people type and not what a person writes (it is the planner's
 *    fallback, lib/keywords/calendar.ts).
 * Both are made from the topic's name instead, which clustering wrote as a
 * phrase, or from the keyword when that name is taken or says nothing more.
 */
export function topicTitles<T extends { title: string; targetKeyword: string; clusterName: string }>(articles: T[], scope: BusinessScope, language: string | null): T[] {
  const same = (a: string, b: string) => normalizeTerm(a) === normalizeTerm(b);
  const used = new Set(articles.map((article) => normalizeTerm(article.title)));
  return articles.map((article) => {
    const { title, targetKeyword: keyword, clusterName: name } = article;
    const elsewhere = namesOtherTown(title, scope) && !namesOtherTown(keyword, scope);
    const raw = isSearchString(keyword) && (same(title, keyword) || same(title, safeTitle(keyword, language)));
    if (!elsewhere && !raw) return article;
    const fromName = safeTitle(name, language);
    const verdict = titleVerdict(name, language);
    const usable =
      name !== OTHER_TOPIC && !same(name, keyword) && !namesOtherTown(name, scope) && (verdict === "ok" || verdict === "doubt") && !used.has(normalizeTerm(fromName));
    const next = usable ? fromName : elsewhere ? safeTitle(keyword, language) : title;
    used.add(normalizeTerm(next));
    return { ...article, title: next };
  });
}

/**
 * The topics without the rejected keywords. A topic whose pillar was rejected
 * is led by its next keyword; a topic with nothing left is not planned.
 * `rejected` holds normalised terms (lib/keywords/variants.ts).
 */
export function withoutRejected(clusters: KeywordCluster[], rejected: Set<string>): { clusters: KeywordCluster[]; dropped: string[] } {
  const dropped: string[] = [];
  const kept: KeywordCluster[] = [];
  for (const cluster of clusters) {
    const terms = cluster.terms.filter((term) => {
      const out = rejected.has(normalizeTerm(term));
      if (out) dropped.push(term);
      return !out;
    });
    const pillarOut = rejected.has(normalizeTerm(cluster.pillarKeyword));
    if (pillarOut && !dropped.includes(cluster.pillarKeyword)) dropped.push(cluster.pillarKeyword);
    const pillar = pillarOut ? terms[0] : cluster.pillarKeyword;
    if (!pillar) continue;
    kept.push({ ...cluster, pillarKeyword: pillar, terms });
  }
  return { clusters: kept, dropped };
}
