/**
 * The kinds of post the Network has since its redesign (16 Dec 2026 ticket,
 * migration 0125; design: the post window's nine formats and the feed's
 * cards), pure and browser-safe: the post window, the server and the tests
 * read the same limits and checks.
 *
 * A photo, a video and a post with background are still kind "post" (their
 * media say what they are); "poll" has its options in club_polls;
 * "opportunity" has its facts in club_opportunities; the others keep their
 * extra fields in club_posts.details.
 */

export const POST_KINDS = ["post", "intro", "opportunity", "launch", "growth", "poll"] as const;
export type PostKind = (typeof POST_KINDS)[number];

export function isPostKind(value: unknown): value is PostKind {
  return typeof value === "string" && (POST_KINDS as readonly string[]).includes(value);
}

/** What a business is open to (the introduction's "Open to", the passport, matching). Stored as keys; worded by the pages. */
export const OPEN_TO_KEYS = ["new_clients", "partnerships", "collaborations", "affiliates", "networking"] as const;
export type OpenToKey = (typeof OPEN_TO_KEYS)[number];

/** Known keys only, once each, in the list's order. */
export function cleanOpenTo(value: unknown): OpenToKey[] {
  if (!Array.isArray(value)) return [];
  const given = new Set(value.map(String));
  return OPEN_TO_KEYS.filter((key) => given.has(key));
}

/* ------------------------------------------------------------------------- */
/* Business opportunities                                                     */
/* ------------------------------------------------------------------------- */

/** The categories, in the design's order (club_opportunities.category). */
export const OPPORTUNITY_CATEGORIES = [
  "partnerships",
  "collaborations",
  "services",
  "new_clients",
  "affiliates",
  "backlink_exchange",
  "hiring",
  "media_exposure",
  "business_acquisitions",
  "founder_connections",
  "other",
] as const;
export type OpportunityCategory = (typeof OPPORTUNITY_CATEGORIES)[number];

export function isOpportunityCategory(value: unknown): value is OpportunityCategory {
  return typeof value === "string" && (OPPORTUNITY_CATEGORIES as readonly string[]).includes(value);
}

/** The category buttons the page always shows after "For You" (design #space-list); another category gets its button once somebody has published in it. */
export const OPPORTUNITY_CHIPS: readonly OpportunityCategory[] = ["services", "affiliates", "backlink_exchange", "media_exposure", "hiring"];

/** The categories that answer what a business says it is open to ("For You"). */
const OPEN_TO_CATEGORIES: Record<OpenToKey, readonly OpportunityCategory[]> = {
  new_clients: ["services", "new_clients"],
  partnerships: ["partnerships", "business_acquisitions"],
  collaborations: ["collaborations", "media_exposure"],
  affiliates: ["affiliates"],
  networking: ["founder_connections"],
};

export function matchingCategories(openTo: unknown): OpportunityCategory[] {
  const wanted = new Set(cleanOpenTo(openTo).flatMap((key) => OPEN_TO_CATEGORIES[key]));
  return OPPORTUNITY_CATEGORIES.filter((category) => wanted.has(category));
}

/** The card's drawn design (design .opp-editorial themes). */
export const OPPORTUNITY_THEMES = ["signature", "affiliate", "service", "link", "media", "hiring"] as const;
export type OpportunityTheme = (typeof OPPORTUNITY_THEMES)[number];

const THEME_OF: Partial<Record<OpportunityCategory, OpportunityTheme>> = {
  affiliates: "affiliate",
  services: "service",
  backlink_exchange: "link",
  media_exposure: "media",
  hiring: "hiring",
};

/** "Automatic design": the category decides. */
export function opportunityTheme(category: OpportunityCategory): OpportunityTheme {
  return THEME_OF[category] ?? "signature";
}

/** A stored opportunity as the card reads it; null when the row is missing or not one. */
export function readOpportunity(value: unknown): OpportunityView | null {
  const raw = (value ?? null) as { category?: unknown; location?: unknown; theme?: unknown; status?: unknown } | null;
  if (!raw || !isOpportunityCategory(raw.category)) return null;
  return { category: raw.category, location: raw.location ? line(raw.location, LOCATION_MAX) : null, theme: readTheme(raw.theme), status: raw.status === "closed" ? "closed" : "open" };
}

export function readTheme(value: unknown): OpportunityTheme {
  return (OPPORTUNITY_THEMES as readonly unknown[]).includes(value) ? (value as OpportunityTheme) : "signature";
}

export type OpportunityView = { category: OpportunityCategory; location: string | null; theme: OpportunityTheme; status: "open" | "closed" };

/* ------------------------------------------------------------------------- */
/* Limits and fields                                                          */
/* ------------------------------------------------------------------------- */

export const KIND_TITLE_MAX = 150;
export const KIND_BODY_MAX = 2500;
export const LOCATION_MAX = 120;
export const GROWTH_PERIOD_MAX = 60;
export const METRIC_NAME_MAX = 40;
export const METRIC_VALUE_MAX = 24;
export const GROWTH_SOURCE_MAX = 80;
export const TREND_MIN_POINTS = 2;
export const TREND_MAX_POINTS = 100;

export type IntroDetails = { openTo: OpenToKey[] };
export type GrowthMetric = { name: string; value: string };
export type GrowthDetails = { period: string; metrics: GrowthMetric[]; trend: number[]; source: string };

function line(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .slice(0, max);
}

/**
 * The trend a member typed ("12, 15, 14"): 2 to 100 numbers, in order.
 * [] for an empty field; null when it is not such a list, so the window can
 * say so. Only what was entered is ever drawn.
 */
export function parseTrend(text: string | null | undefined): number[] | null {
  const raw = String(text ?? "").trim();
  if (!raw) return [];
  const parts = raw.split(/[,;]/).map((part) => part.trim());
  if (parts.length < TREND_MIN_POINTS || parts.length > TREND_MAX_POINTS) return null;
  const numbers = parts.map((part) => (part === "" ? Number.NaN : Number(part)));
  return numbers.every((n) => Number.isFinite(n)) ? numbers : null;
}

/** The chart's line for these values, in a 400 x 64 box (design trendChart); "" with fewer than two. */
export function trendPoints(values: readonly number[]): string {
  if (values.length < TREND_MIN_POINTS) return "";
  const min = Math.min(...values);
  const spread = Math.max(...values) - min || 1;
  return values.map((value, index) => `${((index / (values.length - 1)) * 400).toFixed(2)} ${(56 - ((value - min) / spread) * 49).toFixed(2)}`).join(" ");
}

/** Stored details as the card reads them: anything unexpected is left out rather than shown. */
export function readIntroDetails(value: unknown): IntroDetails {
  return { openTo: cleanOpenTo((value as { openTo?: unknown } | null)?.openTo) };
}

export function readGrowthDetails(value: unknown): GrowthDetails {
  const raw = (value ?? {}) as { period?: unknown; metrics?: unknown; trend?: unknown; source?: unknown };
  const metrics = (Array.isArray(raw.metrics) ? raw.metrics : [])
    .map((metric) => ({ name: line((metric as GrowthMetric | null)?.name, METRIC_NAME_MAX), value: line((metric as GrowthMetric | null)?.value, METRIC_VALUE_MAX) }))
    .filter((metric) => metric.name && metric.value)
    .slice(0, 2);
  const trend = (Array.isArray(raw.trend) ? raw.trend : []).map(Number).filter((n) => Number.isFinite(n));
  return {
    period: line(raw.period, GROWTH_PERIOD_MAX),
    metrics,
    trend: trend.length >= TREND_MIN_POINTS ? trend.slice(0, TREND_MAX_POINTS) : [],
    source: line(raw.source, GROWTH_SOURCE_MAX),
  };
}

/** What the post window sends for the four kinds with their own fields. */
export type KindInput = {
  kind: "intro" | "opportunity" | "launch" | "growth";
  title: string;
  body: string;
  link?: string | null;
  openTo?: string[] | null;
  category?: string | null;
  location?: string | null;
  period?: string | null;
  metrics?: { name: string; value: string }[] | null;
  trend?: string | null;
  source?: string | null;
};

export type KindError = "title" | "body" | "too_long" | "link" | "category" | "location" | "period" | "metric" | "metric_pair" | "trend" | "source";

export type KindContent = {
  kind: KindInput["kind"];
  title: string;
  body: string;
  link: string | null;
  details: IntroDetails | GrowthDetails | null;
  opportunity: { category: OpportunityCategory; location: string; theme: OpportunityTheme } | null;
};

/** An absolute http(s) address with a dot in its host; null otherwise. ("example.com" gets https://.) */
export function cleanKindLink(value: string | null | undefined): string | null {
  const raw = String(value ?? "").trim();
  if (!raw || raw.length > 500 || /\s/.test(raw)) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname.includes(".") || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

/**
 * The fields of an introduction, an opportunity, a launch or a growth
 * story, checked and normalised (design formFields and the submit checks):
 * a headline and a text always; a launch needs its address; an opportunity
 * a category and a location; a growth story a period, one metric with its
 * result (the second: both or neither), its data source, and a trend only
 * of numbers that were entered.
 */
export function checkKindPost(input: KindInput): { ok: true; content: KindContent } | { ok: false; error: KindError } {
  const title = line(input.title, KIND_TITLE_MAX + 1);
  if (!title) return { ok: false, error: "title" };
  if (title.length > KIND_TITLE_MAX) return { ok: false, error: "too_long" };
  const body = String(input.body ?? "").replace(/\r\n/g, "\n").trim();
  if (!body) return { ok: false, error: "body" };
  if (body.length > KIND_BODY_MAX) return { ok: false, error: "too_long" };
  const rawLink = input.kind === "launch" || input.kind === "growth" ? String(input.link ?? "").trim() : "";
  const link = rawLink ? cleanKindLink(rawLink) : null;
  if (rawLink && !link) return { ok: false, error: "link" };
  const content: KindContent = { kind: input.kind, title, body, link, details: null, opportunity: null };
  switch (input.kind) {
    case "launch":
      return link ? { ok: true, content } : { ok: false, error: "link" };
    case "intro":
      return { ok: true, content: { ...content, details: { openTo: cleanOpenTo(input.openTo) } } };
    case "opportunity": {
      if (!isOpportunityCategory(input.category)) return { ok: false, error: "category" };
      const location = line(input.location, LOCATION_MAX);
      if (!location) return { ok: false, error: "location" };
      return { ok: true, content: { ...content, opportunity: { category: input.category, location, theme: opportunityTheme(input.category) } } };
    }
    case "growth": {
      const period = line(input.period, GROWTH_PERIOD_MAX);
      if (!period) return { ok: false, error: "period" };
      const given = (Array.isArray(input.metrics) ? input.metrics : []).slice(0, 2).map((metric) => ({ name: line(metric?.name, METRIC_NAME_MAX), value: line(metric?.value, METRIC_VALUE_MAX) }));
      const [first, second] = given;
      if (!first?.name || !first.value) return { ok: false, error: "metric" };
      if (second && Boolean(second.name) !== Boolean(second.value)) return { ok: false, error: "metric_pair" };
      const trend = parseTrend(input.trend);
      if (!trend) return { ok: false, error: "trend" };
      const source = line(input.source, GROWTH_SOURCE_MAX);
      if (!source) return { ok: false, error: "source" };
      return { ok: true, content: { ...content, details: { period, metrics: given.filter((metric) => metric.name && metric.value), trend, source } } };
    }
    default:
      return { ok: false, error: "title" };
  }
}

/* ------------------------------------------------------------------------- */
/* Polls                                                                      */
/* ------------------------------------------------------------------------- */

/** How long a poll is open (design: 24 hours, 3 days, 7 days), in hours. */
export const POLL_DURATIONS = [24, 72, 168] as const;
export type PollDuration = (typeof POLL_DURATIONS)[number];

/** When a poll published now closes; null for a duration that is not offered (the poll then stays open, as polls did). */
export function pollEndsAt(hours: unknown, now: Date): Date | null {
  return (POLL_DURATIONS as readonly unknown[]).includes(hours) ? new Date(now.getTime() + Number(hours) * 60 * 60 * 1000) : null;
}

export function pollClosed(endsAt: Date | string | null | undefined, now: Date = new Date()): boolean {
  return endsAt ? new Date(endsAt).getTime() <= now.getTime() : false;
}

/* ------------------------------------------------------------------------- */
/* The feed's filters                                                         */
/* ------------------------------------------------------------------------- */

/** The feed's buttons (design .community-filters), in order; "businesses" shows businesses instead of posts. */
export const FEED_FILTERS = ["all", "businesses", "opportunity", "growth", "poll"] as const;
export type FeedFilter = (typeof FEED_FILTERS)[number];

export function readFeedFilter(value: unknown): FeedFilter {
  return (FEED_FILTERS as readonly unknown[]).includes(value) ? (value as FeedFilter) : "all";
}
