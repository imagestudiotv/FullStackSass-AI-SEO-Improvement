import { anthropic, isAiConfigured, MODELS } from "@/lib/ai/client";
import { QUICK_EFFORT, THINKING_ROOM } from "@/lib/ai/thinking";
import { dataBlock, dataRule } from "@/lib/ai/untrusted";
import type { BusinessMarket, BusinessSheet } from "@/lib/quality/facts";
import type { KeywordCluster } from "./cluster";
import { placeOutsideMarket } from "./places";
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
 *  2. One cheap model call per batch (Haiku, as the intent check) for the
 *     rest: it must be about one of the business's services or subjects, and
 *     in its market. When unsure, it fits.
 *
 * What the business does and where comes from the website profile and the
 * business facts sheet (lib/quality/facts.ts), which may be empty: the
 * profile alone is enough, and with neither there is nothing to judge by, so
 * nothing is rejected.
 */

/** What the check compares against. */
export type BusinessScope = {
  brandName: string | null;
  industry: string | null;
  description: string | null;
  audience: string | null;
  services: string[];
  market: BusinessMarket | null;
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

export type FitCheck = {
  /** What does not fit, each with a short reason for admins and logs. */
  rejected: { term: string; reason: string }[];
  /** What the model looked at and passed. */
  passed: string[];
  /** How many keywords went to the model. */
  sentToModel: number;
  /** Why the model's pass did not run or failed; null when it ran. */
  modelSkipped: string | null;
  usage: { inputTokens: number; outputTokens: number };
};

/** At most this many keywords per call; a larger set is sent in turns. */
export const FIT_BATCH = 150;

const REASON: Record<string, string> = {
  other_subject: "ai: not about its services",
  other_meaning: "ai: same word, another meaning",
  other_market: "ai: outside its market",
};

const SYSTEM = `You check whether search keywords fit one business, before articles are planned for its website.

A keyword FITS when both hold:
1. Subject: a person searching it could be a customer of THIS business: it is about one of its services or products, or a subject its customers ask about before buying.
2. Market: it is not about a place outside the market the business serves. A keyword that names no place is in the market. When the business serves customers widely (online, or travelling for work), places do not matter.

It does NOT fit when it only shares a word with the business but means something else (a game, a show, an award, a celebrity, another trade), when it is about something the business does not offer, or when it names a city, region or country where the business does not work.
When unsure, it fits.

For every keyword, by its number, exactly once: "fit" true or false, and "why":
- "fits" when it fits;
- "other_subject": about something this business does not offer and its customers do not ask about;
- "other_meaning": shares a word with the business but means something else;
- "other_market": about a place outside its market.

${dataRule("business_profile")} ${dataRule("site_data")}`;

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
            why: { type: "string", enum: ["fits", "other_subject", "other_meaning", "other_market"] },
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
  ]
    .filter(Boolean)
    .join("\n");
}

/** One call over up to FIT_BATCH items. Entries the model leaves out or garbles fit. */
async function fitBatch(scope: BusinessScope, items: FitItem[]) {
  const list = items.map((item, index) => `${index + 1}. ${item.term}${item.topic ? ` (topic: ${item.topic})` : ""}`).join("\n");
  const response = await anthropic.messages.create({
    model: MODELS.EXTRACTION,
    max_tokens: Math.min(16000, 600 + items.length * 24) + THINKING_ROOM,
    system: SYSTEM,
    output_config: { effort: QUICK_EFFORT, format: { type: "json_schema", schema: schema() } },
    messages: [{ role: "user", content: [dataBlock("business_profile", scopeFacts(scope)), dataBlock("site_data", list)].join("\n") }],
  });
  const usage = { inputTokens: response.usage?.input_tokens ?? 0, outputTokens: response.usage?.output_tokens ?? 0 };
  if (response.stop_reason === "max_tokens") throw new Error("Topic check ran out of room");
  if (response.stop_reason === "refusal") throw new Error("The model declined to check topics");
  const block = response.content.find((item) => item.type === "text");
  if (!block || block.type !== "text") throw new Error("No content returned from the topic check");
  const parsed = JSON.parse(block.text) as { keywords?: unknown };
  const misfits = new Map<string, string>();
  for (const entry of Array.isArray(parsed.keywords) ? parsed.keywords : []) {
    if (typeof entry !== "object" || entry === null) continue;
    const { n, fit, why } = entry as { n?: unknown; fit?: unknown; why?: unknown };
    const item = typeof n === "number" ? items[n - 1] : undefined;
    // Only an explicit false: a missing or malformed answer keeps the keyword.
    if (item && fit === false) misfits.set(item.term, REASON[typeof why === "string" ? why : ""] ?? "ai: does not fit");
  }
  return { misfits, usage };
}

/**
 * Checks each item once: the free market pass on all, the model on the rest
 * unless `freeOnly`. Never throws for the model: without a key, without a
 * scope to judge by, or when a call fails, only the free pass counts and
 * `modelSkipped` says why.
 */
export async function checkFit(scope: BusinessScope, items: FitItem[]): Promise<FitCheck> {
  const result: FitCheck = { rejected: [], passed: [], sentToModel: 0, modelSkipped: null, usage: { inputTokens: 0, outputTokens: 0 } };
  const seen = new Set<string>();
  const forModel: FitItem[] = [];
  for (const item of items) {
    if (seen.has(item.term)) continue;
    seen.add(item.term);
    const reason = marketRejection(item.term, scope);
    if (reason) result.rejected.push({ term: item.term, reason });
    else if (!item.freeOnly) forModel.push(item);
  }
  if (forModel.length === 0) return result;
  if (!scopeIsKnown(scope)) return { ...result, modelSkipped: "no profile to judge by" };
  if (!isAiConfigured()) return { ...result, modelSkipped: "ANTHROPIC_API_KEY is not set" };

  try {
    const misfits = new Map<string, string>();
    for (let start = 0; start < forModel.length; start += FIT_BATCH) {
      const batch = forModel.slice(start, start + FIT_BATCH);
      const answer = await fitBatch(scope, batch);
      result.sentToModel += batch.length;
      result.usage.inputTokens += answer.usage.inputTokens;
      result.usage.outputTokens += answer.usage.outputTokens;
      for (const [term, reason] of answer.misfits) misfits.set(term, reason);
    }
    for (const item of forModel) {
      const reason = misfits.get(item.term);
      if (reason) result.rejected.push({ term: item.term, reason });
      else result.passed.push(item.term);
    }
  } catch (error) {
    // A batch that failed passes nothing and rejects nothing: what was judged before it still counts.
    result.modelSkipped = error instanceof Error ? error.message.slice(0, 200) : "unknown";
  }
  return result;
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
