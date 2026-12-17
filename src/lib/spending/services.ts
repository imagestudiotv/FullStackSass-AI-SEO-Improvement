/**
 * The outside services RepGet pays per use, and how a recorded cost
 * (usage_events, platform_usage_events) is named on Admin > Spending. Reads
 * nothing, so pages, jobs and tests share it.
 */

export const SERVICES = ["anthropic", "openai", "google", "dataforseo", "speedyindex", "screenshotone", "x", "replicate"] as const;
export type ServiceId = (typeof SERVICES)[number];

export const SERVICE_LABEL: Record<ServiceId, string> = {
  anthropic: "Anthropic (Claude)",
  openai: "OpenAI",
  google: "Google AI (Gemini)",
  dataforseo: "DataForSEO",
  speedyindex: "SpeedyIndex",
  screenshotone: "ScreenshotOne",
  x: "X",
  replicate: "Replicate",
};

export const isServiceId = (value: unknown): value is ServiceId => (SERVICES as readonly unknown[]).includes(value);

/**
 * The service of a recorded row. Pictures were recorded as provider "image"
 * until 18 December 2026, and were OpenAI's. Null: not a service paid per use
 * (RepGet's own crawler, the Search Console import).
 */
export function serviceOf(provider: string | null, kind?: string | null): ServiceId | null {
  if (isServiceId(provider)) return provider;
  if (provider === "image" || (!provider && kind === "image")) return "openai";
  return provider === "gemini" ? "google" : null;
}

// ---------------------------------------------------------------- what it was spent on

export const USES = [
  "article_words", "article_images", "article_banners", "article_other", "setup", "ai_visibility", "chat", "social", "videos",
  "blog", "website_improvements", "free_tools", "indexing", "other",
] as const;
export type Use = (typeof USES)[number];

export const USE_LABEL: Record<Use, string> = {
  article_words: "Articles: words",
  article_images: "Articles: images",
  article_banners: "Articles: banners and graphics",
  article_other: "Articles: translations and other",
  setup: "New websites and topics",
  ai_visibility: "AI visibility",
  chat: "Chat",
  social: "Social media",
  videos: "Videos",
  blog: "RepGet's blog",
  website_improvements: "Website improvements",
  free_tools: "Free tools",
  indexing: "Google indexing",
  other: "Other",
};

/** By the start of the recorded purpose; the first match wins, so the longer ones stand first. */
const USE_OF: readonly (readonly [prefix: string, use: Use])[] = [
  ["article_image_scene", "article_images"], ["article_body_scenes", "article_images"], ["article_header", "article_images"], ["article_body_image", "article_images"],
  ["article_visual_blocks", "article_banners"], ["article_banner_text", "article_banners"],
  ["article_indexing", "indexing"], ["article_translation", "article_other"],
  ["article_", "article_words"],
  ["onboarding_", "setup"], ["profile_from_signals", "setup"], ["keyword_", "setup"], ["topic_fit", "setup"], ["calendar_planning", "setup"],
  ["title_language_retry", "setup"], ["website_pictures", "setup"], ["domain_authority", "setup"],
  ["geo_", "ai_visibility"],
  ["chat", "chat"], ["copilot_", "chat"],
  ["social_", "social"], ["discover_post", "social"],
  ["video_", "videos"],
  ["blog_", "blog"],
  ["website_opportunity", "website_improvements"],
  ["tool_", "free_tools"], ["guest_", "free_tools"], ["free_tool", "free_tools"],
];

export function categoryOf(purpose: string | null): Use {
  if (!purpose) return "other";
  return USE_OF.find(([prefix]) => purpose.startsWith(prefix))?.[1] ?? "other";
}

// ---------------------------------------------------------------- days and months, UTC

export type SpendWindow = "day" | "month";

/** "2026-12-18" or "2026-12". */
export const periodKey = (window: SpendWindow, now: Date): string => now.toISOString().slice(0, window === "day" ? 10 : 7);

export function periodStart(window: SpendWindow, now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), window === "day" ? now.getUTCDate() : 1));
}

/** The next UTC midnight, or the first of the next UTC month. */
export function periodEnd(window: SpendWindow, now: Date): Date {
  return window === "day"
    ? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1))
    : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

/** The team is told at this share of a limit, and again when it is reached. */
export const WARN_AT = 0.8;

export type LimitValues = { dailyUsd: number | null; monthlyUsd: number | null };
export type SpentValues = { dayUsd: number; monthUsd: number };
export type WindowState = { window: SpendWindow; limitUsd: number; spentUsd: number; state: "below" | "warning" | "reached"; resetsAt: Date };

/** Each limit that is set against what was spent, the month first: the longer wait decides when both are reached. */
export function limitStates(limits: LimitValues, spent: SpentValues, now: Date): WindowState[] {
  const one = (window: SpendWindow, limitUsd: number | null, spentUsd: number): WindowState[] =>
    limitUsd === null || !(limitUsd > 0)
      ? []
      : [{ window, limitUsd, spentUsd, state: spentUsd >= limitUsd ? "reached" : spentUsd >= limitUsd * WARN_AT ? "warning" : "below", resetsAt: periodEnd(window, now) }];
  return [...one("month", limits.monthlyUsd, spent.monthUsd), ...one("day", limits.dailyUsd, spent.dayUsd)];
}

// ---------------------------------------------------------------- a service that takes no new paid call

export type PauseReason = "limit" | "provider_limit";

/** Starts every message of a refusal RepGet makes itself, so it is recognised through any SDK and across a saved step. */
export const PAUSE_MARK = "[service-paused]";

/**
 * Thrown INSTEAD of a paid call: RepGet's own limit for the service is
 * reached, or the service refuses because of the limit in its own account.
 * Nothing was sent, so nothing was billed (classifySpendError reads notBilled).
 */
export class ServicePausedError extends Error {
  readonly notBilled = true;
  constructor(
    readonly service: ServiceId,
    readonly reason: PauseReason,
    readonly resetsAt: Date | null,
  ) {
    super(`${PAUSE_MARK} ${service} ${reason === "limit" ? "spending limit reached" : "limit at the provider reached"}${resetsAt ? ` until ${resetsAt.toISOString()}` : ""}`);
    this.name = "ServicePausedError";
  }
}

/** articles.generation_step while an article waits for a paused service (lib/articles/waiting-article.ts). Here because the article's screen reads it too. */
export const ARTICLE_WAITING_STEP = "waiting";

const LIMIT_WORDS = [
  // Anthropic: "You have reached your specified API usage limits. You will regain access on 2026-12-19 at 00:00 UTC."
  /(?:reached|exceeded|hit|over)\b[^.]{0,60}\b(?:usage|spend(?:ing)?|billing|monthly|budget)\b[^.]{0,20}\blimits?\b/i,
  /\b(?:usage|spend(?:ing)?|monthly|billing|budget)\b[^.]{0,20}\blimits?\b[^.]{0,40}\b(?:reached|exceeded|hit)\b/i,
  // Anthropic without prepaid credit; OpenAI's insufficient_quota and hard limit; DataForSEO and others out of funds.
  /credit balance is too low/i,
  /insufficient[_ ](?:quota|funds|balance|credits?)/i,
  /exceeded your current quota/i,
  /billing[_ ]hard[_ ]limit/i,
  // ScreenshotOne: the plan's screenshots of the month are used up.
  /screenshots?[_ ]limit[_ ]reached/i,
];
/** Too many calls in a minute: over in seconds, and never a reason to stop for the day. */
const TOO_FAST = /rate[_ -]?limit|requests? per (?:second|minute|day)|tokens? per (?:minute|day)|too many requests|overloaded|retry in \d/i;

/** Whether a service's own answer says that the limit, or the credit, of RepGet's account there is used up. */
export function isProviderLimit(status: number | null | undefined, text: string): boolean {
  if (typeof status === "number" && ![400, 402, 403, 429].includes(status)) return false;
  if (!LIMIT_WORDS.some((words) => words.test(text))) return false;
  return !TOO_FAST.test(text) || /regain access|insufficient_quota|hard[_ ]limit/i.test(text);
}

/** The day the service names for itself ("regain access on 2026-12-19 at 00:00 UTC"); null when it names none. */
export function providerResetsAt(text: string): Date | null {
  const match = /regain access on (\d{4}-\d{2}-\d{2})(?:\s+at\s+(\d{2}:\d{2}))?/i.exec(text);
  if (!match) return null;
  const at = new Date(`${match[1]}T${match[2] ?? "00:00"}:00Z`);
  return Number.isNaN(at.getTime()) ? null : at;
}

/** True for a paused service however it arrives: our own error, one the SDK built from it, or the service's own refusal. */
export function isServicePause(error: unknown): boolean {
  if (error instanceof ServicePausedError) return true;
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (message.includes(PAUSE_MARK)) return true;
  const status = (error as { status?: unknown; statusCode?: unknown } | null)?.status ?? (error as { statusCode?: unknown } | null)?.statusCode;
  return typeof status === "number" && isProviderLimit(status, message);
}
