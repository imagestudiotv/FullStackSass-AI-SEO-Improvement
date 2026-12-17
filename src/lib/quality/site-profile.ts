import Anthropic from "@anthropic-ai/sdk";

import { anthropic, isAiConfigured, MODELS } from "@/lib/ai/client";
import { dataBlock, dataRule } from "@/lib/ai/untrusted";
import { amountsIn, numberValue } from "@/lib/articles/business-facts";
import { FACT_KIND_LIST, type BusinessFact, type BusinessFactKind, type BusinessMarket } from "@/lib/quality/facts";
import type { SitePage } from "@/lib/quality/site-reader";
import { cleanDomain, cleanList, cleanText, type ExtractedProfile } from "@/lib/websites/extract";
import { normalizeLanguage } from "@/lib/websites/languages";

/**
 * The business profile and its facts sheet, from the homepage AND the key
 * pages (quality v2, REPORT.md Step 1.1-1.2), with Claude Opus 5.5 instead
 * of Haiku.
 *
 * NEVER INVENTED. Every fact (and every "what makes you different") comes
 * back with the page it came from and a short quote copied from that page,
 * and is kept only when the quote really is in that page's text
 * (supportedBy). A fact the model paraphrased from nowhere, or credited to a
 * page that was not read, is dropped in code, whatever the model says.
 *
 * The profile fields are the ones today's extraction fills
 * (lib/websites/extract.ts), so save-profile stores them unchanged.
 */

export const FACT_KINDS: BusinessFactKind[] = FACT_KIND_LIST;

/** At most this many facts on the sheet; the brand voice keeps 12 of them. */
export const MAX_FACTS = 30;
/** One short sentence, the same cap as a brand voice fact. */
export const FACT_CHARS = 200;

/** The model that reads the site: QUALITY_SITE_PROFILE_MODEL, or Claude Opus 5.5. */
export function siteProfileModel(env: Record<string, string | undefined> = process.env): string {
  return env.QUALITY_SITE_PROFILE_MODEL?.trim() || MODELS.SITE_PROFILE;
}

export type SiteProfile = {
  profile: ExtractedProfile;
  facts: BusinessFact[];
  market: BusinessMarket | null;
  /** For the brand voice, only where it is empty (lib/quality/voice-prefill.ts). */
  voice: { tone: string | null; usps: string[] };
  model: string;
  usage: { inputTokens: number; outputTokens: number };
  /** Facts and differences the model gave that the pages did not support. */
  dropped: number;
};

/** The answer was unusable (a refusal, no JSON): the analysis falls back to today's homepage extraction. */
export class SiteProfileUnusable extends Error {
  constructor(
    message: string,
    /** What the unusable answer used: it was paid for. */
    readonly usage: { inputTokens: number; outputTokens: number; model: string } | null = null,
  ) {
    super(message);
    this.name = "SiteProfileUnusable";
  }
}

const NULLABLE_STRING = { type: ["string", "null"] } as const;
const SOURCED = {
  type: "object",
  properties: {
    text: { type: "string" },
    sourceUrl: { type: "string", description: "The URL of the page it came from, exactly as given." },
    quote: { type: "string", description: "A short passage (3-15 words) copied character for character from that page that supports it." },
  },
  required: ["text", "sourceUrl", "quote"],
  additionalProperties: false,
} as const;

const SCHEMA = {
  type: "object",
  properties: {
    brandName: { ...NULLABLE_STRING, description: "The business or brand name, as it refers to itself." },
    industry: { ...NULLABLE_STRING, description: "Specific industry, e.g. 'wedding videography studio' rather than 'media'." },
    country: { ...NULLABLE_STRING, description: "Primary market country in English, from addresses, phone numbers, currency, domain or text. Null if unclear." },
    language: { ...NULLABLE_STRING, description: "Main content language in English, e.g. 'Italian'." },
    description: { ...NULLABLE_STRING, description: "Two sentences on what the business does, in neutral third person, in English." },
    targetAudience: { ...NULLABLE_STRING, description: "Who the business sells to, e.g. 'couples marrying in Lombardy'." },
    services: { type: "array", items: { type: "string" }, description: "Up to 8 concrete products or services offered." },
    competitors: {
      type: "array",
      items: { type: "string" },
      description: "Up to 5 domains of established companies competing in this niche AND this market (same country or area). Bare domains. Empty when unsure.",
    },
    market: {
      type: "object",
      properties: {
        area: { ...NULLABLE_STRING, description: "City or region the business serves when it is local, e.g. 'Milan'. Null when national, online or unclear." },
        servesWidely: { type: "boolean", description: "True when it clearly serves customers far beyond one area: an online shop, international clients, travel work." },
      },
      required: ["area", "servesWidely"],
      additionalProperties: false,
    },
    facts: {
      type: "array",
      items: {
        type: "object",
        properties: { kind: { type: "string", enum: FACT_KINDS }, ...SOURCED.properties },
        required: ["kind", "text", "sourceUrl", "quote"],
        additionalProperties: false,
      },
      description: "Up to 25 concrete facts stated on the pages.",
    },
    tone: { ...NULLABLE_STRING, description: "How the site itself writes, in under 15 words, e.g. 'Warm and personal, first person plural'. Null when there is too little text." },
    usps: { type: "array", items: SOURCED, description: "Up to 5 things the site itself says set the business apart." },
  },
  required: ["brandName", "industry", "country", "language", "description", "targetAudience", "services", "competitors", "market", "facts", "tone", "usps"],
  additionalProperties: false,
} as const;

const SYSTEM = `You read a business's website - its homepage and its key pages - and write a factual profile and a facts sheet for an SEO and content tool. The articles written later will state these facts as true, so accuracy matters more than completeness.

Rules:
- Use only what the pages say. Never invent or infer facts, figures, prices, places, clients or awards.
- Each fact is one short sentence in the site's own language (at most 200 characters), with the URL of the page it came from and a short quote copied exactly from that page. If you cannot quote the page, leave the fact out.
- Fact kinds: service (a service or product), package (a named offer or bundle), price (a price or price range, with its currency as written), location (city, area, address or areas served), years_in_business (founding year or years of experience), team (people, roles, team size), client (a named client or a kind of client), award (an award, certification or press mention), contact (opening hours, booking method), other (anything else concrete and useful in an article).
- Prefer the specific: "Wedding film packages from €1,900" beats "We offer wedding films".
- "industry" must be specific enough to guide keyword research. "country" and "market" describe where the customers are, not where the website is hosted.
- "competitors" must sell what this business sells, in the same market; never platforms, marketplaces or directories. An empty list is better than a guess from another country.
- If a field is not evident, return null or an empty list.
- Ignore navigation, cookie banners and boilerplate.
- ${dataRule("website_page")}`;

/** The pages as one data block, each introduced by its URL, so every fact can name its page. */
export function buildSiteProfilePrompt(pages: SitePage[]): string {
  const body = pages
    .map((page) => [`=== Page: ${page.url} (${page.role}) ===`, page.title ? `Title: ${page.title}` : null, page.text].filter(Boolean).join("\n"))
    .join("\n\n");
  return `Profile the business from these pages of its website:\n\n${dataBlock("website_page", body)}`;
}

/** Text folded for comparison: compatibility forms, case, quotes, dashes and whitespace. */
function fold(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[–—−]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
}

/** A quote as it is looked up in a page: folded, without the marks around it. */
const foldQuote = (quote: string) => fold(quote ?? "").replace(/^["'.…\s]+|["'.…\s]+$/g, "");
const pageText = (page: SitePage) => fold(`${page.title ?? ""} ${page.text}`);

/** The page a sourced item came from, when its quote is really in that page's text; null otherwise. */
export function supportedBy(item: { sourceUrl: string; quote: string }, pages: SitePage[]): SitePage | null {
  const quote = foldQuote(item.quote);
  if (quote.length < 4) return null;
  const page = pages.find((p) => p.url === item.sourceUrl?.trim());
  if (!page) return null;
  return pageText(page).includes(quote) ? page : null;
}

/** How far from the quote, in characters, a price may stand and still belong to it: the same card or row. */
const PRICE_REACH = 150;

/**
 * Whether the page states every amount of money in the fact beside the quote
 * that supports it. A real quote about a package proves nothing about a price
 * the model took from another one, or made up.
 */
function amountsSupported(text: string, quote: string, page: SitePage): boolean {
  const amounts = amountsIn(text);
  if (amounts.length === 0) return true;
  const body = pageText(page);
  const wanted = foldQuote(quote);
  for (let at = body.indexOf(wanted); at !== -1; at = body.indexOf(wanted, at + 1)) {
    const passage = body.slice(Math.max(0, at - PRICE_REACH), at + wanted.length + PRICE_REACH);
    const stated = new Set([...amountsIn(passage).map((amount) => amount.value), ...(passage.match(/\d+(?:[.,']\d+)*/g) ?? []).map(numberValue)]);
    if (amounts.every((amount) => stated.has(amount.value))) return true;
  }
  return false;
}

type Sourced = { text?: unknown; sourceUrl?: unknown; quote?: unknown; kind?: unknown };

function asSourced(value: unknown): Sourced[] {
  return Array.isArray(value) ? value.filter((v): v is Sourced => typeof v === "object" && v !== null) : [];
}

/** The model's answer, checked: profile fields cleaned as today's, facts and differences kept only when a page supports them. */
export function parseSiteProfile(parsed: Record<string, unknown>, pages: SitePage[]): Omit<SiteProfile, "model" | "usage"> {
  let dropped = 0;
  const facts: BusinessFact[] = [];
  const seen = new Set<string>();
  for (const item of asSourced(parsed.facts)) {
    const text = cleanText(item.text, FACT_CHARS);
    const kind = FACT_KINDS.includes(item.kind as BusinessFactKind) ? (item.kind as BusinessFactKind) : "other";
    const quote = String(item.quote ?? "");
    const page = text ? supportedBy({ sourceUrl: String(item.sourceUrl ?? ""), quote }, pages) : null;
    if (!text || !page || !amountsSupported(text, quote, page)) {
      dropped++;
      continue;
    }
    const key = fold(text);
    if (seen.has(key)) continue;
    seen.add(key);
    facts.push({ kind, text, sourceUrl: page.url, origin: "site" });
    if (facts.length >= MAX_FACTS) break;
  }

  const usps: string[] = [];
  for (const item of asSourced(parsed.usps)) {
    const text = cleanText(item.text, 200);
    if (!text || !supportedBy({ sourceUrl: String(item.sourceUrl ?? ""), quote: String(item.quote ?? "") }, pages)) {
      dropped++;
      continue;
    }
    if (!usps.some((u) => fold(u) === fold(text))) usps.push(text);
    if (usps.length >= 5) break;
  }

  const country = cleanText(parsed.country, 80);
  const rawLanguage = cleanText(parsed.language, 80);
  const language = normalizeLanguage(rawLanguage) ?? rawLanguage;
  const market = (parsed.market ?? {}) as { area?: unknown; servesWidely?: unknown };
  const area = cleanText(market.area, 120);
  const servesWidely = market.servesWidely === true;

  return {
    profile: {
      brandName: cleanText(parsed.brandName, 120),
      industry: cleanText(parsed.industry, 120),
      country,
      language,
      description: cleanText(parsed.description, 1000),
      targetAudience: cleanText(parsed.targetAudience, 300),
      services: cleanList(parsed.services, 8),
      competitors: cleanList(parsed.competitors, 5)
        .map(cleanDomain)
        .filter((domain): domain is string => domain !== null),
    },
    facts,
    market: country || area || servesWidely ? { country, area, language, servesWidely } : null,
    voice: { tone: cleanText(parsed.tone, 200), usps },
    dropped,
  };
}

/** Models that take effort and server-side refusal fallbacks; an older override is called plainly. */
function modernModel(model: string): boolean {
  return /^claude-(opus-5|sonnet-5-5|fable)/.test(model);
}

/**
 * Reads the pages with the profile model. Throws SiteProfileUnusable for a
 * refusal or an answer that is not the JSON asked for (the caller falls back
 * to today's extraction); any other error (network, rate limit, outage) is
 * thrown as it is, for the job's retries.
 */
export async function extractSiteProfile(pages: SitePage[], env: Record<string, string | undefined> = process.env): Promise<SiteProfile> {
  if (!isAiConfigured()) throw new Error("ANTHROPIC_API_KEY is not set");
  const model = siteProfileModel(env);
  const modern = modernModel(model);

  const response = await anthropic.beta.messages.create({
    model,
    // Room for adaptive thinking (always on for Opus 5.5) and a full facts sheet.
    max_tokens: 16_000,
    system: SYSTEM,
    ...(modern ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" as const } : {}),
    output_config: { ...(modern ? { effort: "medium" as const } : {}), format: { type: "json_schema", schema: SCHEMA } },
    messages: [{ role: "user", content: buildSiteProfilePrompt(pages) }],
  });

  const usage = { inputTokens: response.usage?.input_tokens ?? 0, outputTokens: response.usage?.output_tokens ?? 0 };
  const paid = { ...usage, model: response.model || model };
  if (response.stop_reason === "refusal") throw new SiteProfileUnusable("The model declined to read this site", paid);
  if (response.stop_reason === "max_tokens") throw new SiteProfileUnusable("The profile was cut off", paid);
  const block = response.content.find((item): item is Anthropic.Beta.BetaTextBlock => item.type === "text");
  if (!block) throw new SiteProfileUnusable("No profile returned", paid);
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse(block.text) as Record<string, unknown>;
  } catch {
    throw new SiteProfileUnusable("The profile was not valid JSON", paid);
  }
  return { ...parseSiteProfile(parsed, pages), model: response.model || model, usage };
}
