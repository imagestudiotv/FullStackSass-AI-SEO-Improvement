import { answerCostUsd } from "@/lib/geo/assistants";
import { noteRefusal, servicePause } from "@/lib/spending/limits";

/**
 * Google's view of the business (quality v2, REPORT.md Step 1.3): Gemini
 * with Google Search grounding finds the business's Google Maps listing, its
 * rating and number of reviews, its city, and up to five real LOCAL
 * competitors - the businesses a customer nearby would compare it with.
 *
 * Same client conventions as AI visibility's Gemini (lib/geo/assistants.ts):
 * the Generative Language API, GOOGLE_AI_API_KEY in x-goog-api-key, the
 * google_search tool. Its own model setting, QUALITY_GEMINI_MODEL.
 *
 * OPTIONAL BY DESIGN. Without the key, or when the call fails, times out,
 * comes back without searching, or says nothing usable, this returns null
 * and the analysis carries on exactly as it would without it. It never
 * throws.
 *
 * Nothing here is taken on trust: an answer that ran no Google search is
 * dropped (it would be the model's memory, not Google's view); a rating
 * outside 1-5 or a negative review count is dropped; a competitor must have
 * a name, and it never is the business itself. Competitor websites are
 * still checked against DNS before they are stored (analyze-website).
 */

export const DEFAULT_GOOGLE_VIEW_MODEL = "gemini-flash-latest";
const TIMEOUT_MS = 90_000;
const MAX_COMPETITORS = 5;

type Env = Record<string, string | undefined>;

export type GoogleViewInput = {
  brandName: string | null;
  domain: string;
  industry: string | null;
  country: string | null;
  area: string | null;
  language: string | null;
};

export type GoogleView = {
  /** The business's Google Maps listing, as Google shows it. */
  listing: { name: string | null; mapsUrl: string | null; rating: number | null; reviewCount: number | null; address: string | null } | null;
  city: string | null;
  competitors: { name: string; url: string | null }[];
  model: string;
  searches: number;
  sources: string[];
  usage: { inputTokens: number; outputTokens: number };
  costUsd: number;
};

export function googleViewModel(env: Env = process.env): string {
  return env.QUALITY_GEMINI_MODEL?.trim() || DEFAULT_GOOGLE_VIEW_MODEL;
}

/** The question for Gemini. Only what identifies the business publicly: its name, site, trade and place. */
export function googleViewPrompt(input: GoogleViewInput): string {
  const who = [input.brandName ? `"${input.brandName}"` : null, `website ${input.domain}`].filter(Boolean).join(", ");
  const trade = input.industry ? ` It is a ${input.industry}.` : "";
  const where = [input.area, input.country].filter(Boolean).join(", ");
  return [
    `Use Google Search to look up this business: ${who}.${trade}${where ? ` It is believed to be in ${where}.` : ""}`,
    "Find:",
    "1. Its Google Maps / Google Business Profile listing: the name as listed, the Maps link, the star rating, the number of reviews and the address.",
    "2. The city (or town) where it is based.",
    `3. Up to ${MAX_COMPETITORS} real competitors near it: businesses that sell the same thing to the same local customers, with their own websites. Not directories, marketplaces, platforms or the business itself.`,
    "Report only what the search results show. Use null for anything you did not find; never estimate a rating or a count.",
    "Answer with one JSON object and nothing else, in this shape:",
    '{"listing": {"name": string|null, "mapsUrl": string|null, "rating": number|null, "reviewCount": number|null, "address": string|null} | null, "city": string|null, "competitors": [{"name": string, "url": string|null}]}',
  ].join("\n");
}

type GeminiResponse = {
  modelVersion?: string;
  candidates?: {
    content?: { parts?: { text?: string; thought?: boolean }[] };
    groundingMetadata?: { webSearchQueries?: string[]; groundingChunks?: { web?: { uri?: string } }[] };
  }[];
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number; toolUsePromptTokenCount?: number };
};

/** The first JSON object in a text (a fenced block, or the outermost braces). */
export function firstJsonObject(text: string): Record<string, unknown> | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text)?.[1];
  const candidate = fenced ?? text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  if (!candidate.trim().startsWith("{")) return null;
  try {
    const value = JSON.parse(candidate) as unknown;
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const str = (value: unknown, max: number): string | null => (typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null);

function httpUrl(value: unknown): string | null {
  const raw = str(value, 500);
  if (!raw) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");

/** Gemini's answer, checked and capped (see the module note). Null when nothing usable is in it. */
export function parseGoogleView(raw: Record<string, unknown>, domain: string): Pick<GoogleView, "listing" | "city" | "competitors"> | null {
  const l = (raw.listing && typeof raw.listing === "object" ? raw.listing : null) as Record<string, unknown> | null;
  const rating = typeof l?.rating === "number" && l.rating >= 1 && l.rating <= 5 ? Math.round(l.rating * 10) / 10 : null;
  const reviewCount = typeof l?.reviewCount === "number" && Number.isFinite(l.reviewCount) && l.reviewCount >= 0 ? Math.floor(l.reviewCount) : null;
  const listing = l
    ? { name: str(l.name, 160), mapsUrl: httpUrl(l.mapsUrl), rating, reviewCount, address: str(l.address, 300) }
    : null;
  const hasListing = Boolean(listing && (listing.name || listing.mapsUrl || listing.rating !== null || listing.address));

  const own = bare(domain);
  const competitors: GoogleView["competitors"] = [];
  for (const item of Array.isArray(raw.competitors) ? raw.competitors : []) {
    if (!item || typeof item !== "object") continue;
    const name = str((item as Record<string, unknown>).name, 160);
    if (!name) continue;
    const url = httpUrl((item as Record<string, unknown>).url);
    if (url && bare(new URL(url).hostname) === own) continue;
    if (competitors.some((c) => c.name.toLowerCase() === name.toLowerCase())) continue;
    competitors.push({ name, url });
    if (competitors.length >= MAX_COMPETITORS) break;
  }
  const city = str(raw.city, 120);
  if (!hasListing && !city && competitors.length === 0) return null;
  return { listing: hasListing ? listing : null, city, competitors };
}

/** What one answer cost, usable or not. */
export type GoogleViewCost = Pick<GoogleView, "model" | "searches" | "usage" | "costUsd">;

/** Google's view of the business, or null (no key, a failed call, no search, nothing usable). Never throws. */
export async function googleView(input: GoogleViewInput, options: { fetch?: typeof fetch; env?: Env; onAnswer?: (cost: GoogleViewCost) => void } = {}): Promise<GoogleView | null> {
  const env = options.env ?? process.env;
  const key = env.GOOGLE_AI_API_KEY?.trim();
  if (!key) return null;
  const http = options.fetch ?? fetch;
  const model = googleViewModel(env);
  // At its limit (Admin > Spending): the website is read without Google's view, as without the key.
  if (await servicePause("google")) return null;
  try {
    const response = await http(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: googleViewPrompt(input) }] }],
        tools: [{ google_search: {} }],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      await noteRefusal("google", response.status, await response.text().catch(() => ""));
      return null;
    }
    const body = (await response.json()) as GeminiResponse;
    const candidate = body.candidates?.[0];
    const grounding = candidate?.groundingMetadata;
    const searches = grounding?.webSearchQueries?.length ?? 0;
    const u = body.usageMetadata ?? {};
    const usage = {
      inputTokens: (u.promptTokenCount ?? 0) + (u.toolUsePromptTokenCount ?? 0),
      outputTokens: (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0),
    };
    const answeredBy = body.modelVersion || model;
    const costUsd = answerCostUsd({ engine: "gemini", model: answeredBy, searches, usage });
    options.onAnswer?.({ model: answeredBy, searches, usage, costUsd });
    // No search, no Google's view: an ungrounded answer is the model's memory.
    if (searches === 0) return null;
    const text = (candidate?.content?.parts ?? []).filter((part) => !part.thought).map((part) => part.text ?? "").join("").trim();
    const raw = firstJsonObject(text);
    const parsed = raw ? parseGoogleView(raw, input.domain) : null;
    if (!parsed) return null;
    return {
      ...parsed,
      model: answeredBy,
      searches,
      sources: [...new Set((grounding?.groundingChunks ?? []).map((c) => c.web?.uri ?? "").filter((u) => u.startsWith("http")))].slice(0, 20),
      usage,
      costUsd,
    };
  } catch {
    return null;
  }
}
