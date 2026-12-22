import { EXTERNAL_RELATIONSHIPS, type ImpactChannel, type ImpactRelationship, type ImpactSource } from "./config";

/**
 * The report's arithmetic (docs/impact.md, "What each number means"), the
 * design's rules one by one. Pure and browser-safe: the public report, the
 * daily snapshot and the tests use the same functions, so a number cannot be
 * worked out in two ways.
 *
 * - null is "not known" and shows as N/A. It is never 0, and a total of
 *   nothing known is null as well.
 * - Social posts and articles never mix: an article's page views stay out of
 *   every social total.
 * - A repost is shown, and its own views, likes, comments and saves count,
 *   but the shares on it are never added: the share is the repost itself.
 * - The engagement rate reads original posts only, and only those that
 *   report views, likes, comments and shares with at least one view.
 */

/** views, likes, comments, shares, saves: the design's order, also the order of its tables and menus. */
export const METRICS = ["views", "likes", "comments", "shares", "saves"] as const;
export type Metric = (typeof METRICS)[number];
export type Counts = [views: number | null, likes: number | null, comments: number | null, shares: number | null, saves: number | null];

/**
 * The platforms whose numbers come from the workspace's connected account
 * (bundle.social's post import; lib/impact/connected.ts), and what each one
 * gives, from bundle.social's platform pages. "always": written at every
 * read, and not typed over. "withViews": insights, written only when the
 * platform gave views (0 views is "no insights yet", not "nobody saw it").
 * What is in neither stays what the owner typed. X is not here: every read
 * of it is paid.
 */
export const CONNECTED_CHANNELS = ["instagram", "facebook", "tiktok", "linkedin", "threads", "pinterest", "reddit", "bluesky"] as const satisfies readonly ImpactChannel[];
export type ConnectedChannel = (typeof CONNECTED_CHANNELS)[number];

export const isConnectedChannel = (channel: string | null | undefined): channel is ConnectedChannel => CONNECTED_CHANNELS.includes(channel as ConnectedChannel);

export const CONNECTED_READS: Record<ConnectedChannel, { always: readonly Metric[]; withViews: readonly Metric[] }> = {
  instagram: { always: ["likes", "comments"], withViews: ["views", "shares", "saves"] },
  facebook: { always: ["likes", "comments"], withViews: ["views", "shares", "saves"] },
  // No saves from TikTok, LinkedIn, Threads or Reddit.
  tiktok: { always: ["likes", "comments", "shares"], withViews: ["views"] },
  linkedin: { always: ["likes", "comments", "shares"], withViews: ["views"] },
  threads: { always: ["likes", "comments", "shares"], withViews: ["views"] },
  // No shares from Pinterest; its views and saves are of the last 30 days.
  pinterest: { always: ["likes", "comments"], withViews: ["views", "saves"] },
  reddit: { always: ["likes", "comments", "shares"], withViews: ["views"] },
  // Bluesky's "views" are likes + replies + reposts: not views, never written.
  bluesky: { always: ["likes", "comments", "shares"], withViews: [] },
};

/** The numbers a source reads itself, which cannot be typed over: YouTube views, likes and comments; a connected account what it always gives. */
export function sourceKeeps(source: ImpactSource | null | undefined, channel: ImpactChannel | null | undefined, index: number): boolean {
  if (source === "youtube") return index < 3;
  if (source === "connected" && isConnectedChannel(channel)) return CONNECTED_READS[channel].always.includes(METRICS[index]);
  return false;
}

const VIEWS = 0;
const SHARES = 3;

/** One publication as a report shows it. Plain data: it crosses to the browser, so nothing private belongs here. */
export type ReportRow = {
  id: string;
  channel: ImpactChannel;
  relationship: ImpactRelationship;
  publisher: string;
  handle: string | null;
  title: string;
  url: string | null;
  /** Only when the owner shares it. */
  evidenceUrl: string | null;
  recordedOn: string;
  counts: Counts;
  source: ImpactSource;
  backlink: boolean;
  credit: boolean;
  summary: string | null;
  /** The title of the post it reposts, when that one is in the report too. */
  original: string | null;
  /** An article the owner featured: shown first, marked (Daniel, 22 Dec 2026). */
  featured?: boolean;
};

/** What the arithmetic needs of a row. */
export type Counted = Pick<ReportRow, "channel" | "relationship" | "counts">;

export const isArticle = (row: Pick<ReportRow, "channel">) => row.channel === "article";
export const isRepost = (row: Pick<ReportRow, "relationship">) => row.relationship === "repost";
export const isExternal = (row: Pick<ReportRow, "relationship">) => EXTERNAL_RELATIONSHIPS.includes(row.relationship);

export const socialOf = <T extends Pick<ReportRow, "channel">>(rows: readonly T[]): T[] => rows.filter((row) => !isArticle(row));
export const articlesOf = <T extends Pick<ReportRow, "channel">>(rows: readonly T[]): T[] => rows.filter(isArticle);
/** Posts other people made (articles have their own section). */
export const externalOf = <T extends Pick<ReportRow, "channel" | "relationship">>(rows: readonly T[]): T[] => socialOf(rows).filter(isExternal);
export const networkOf = <T extends Pick<ReportRow, "channel">>(rows: readonly T[]): T[] => rows.filter((row) => row.channel === "network");

function add(values: readonly (number | null)[]): number | null {
  const known = values.filter((value): value is number => value !== null);
  return known.length ? known.reduce((sum, value) => sum + value, 0) : null;
}

/** One metric over some posts; the shares on reposts are left out. */
export function total(rows: readonly Counted[], metric: number): number | null {
  return add(rows.filter((row) => metric !== SHARES || !isRepost(row)).map((row) => row.counts[metric]));
}

/** Likes, comments, shares on originals and saves together. */
export function interactions(rows: readonly Counted[]): number | null {
  return add([1, 2, 3, 4].map((metric) => total(rows, metric)));
}

/** Whether a post takes part in the engagement rate. */
export function countsForRate(row: Counted): boolean {
  return !isRepost(row) && (row.counts[VIEWS] ?? 0) > 0 && row.counts.slice(1, 4).every((value) => value !== null);
}

/** (likes + comments + shares) / views of the posts that report all four, as a percentage; null when none does. Saves are not part of it. */
export function engagementRate(rows: readonly Counted[]): { percent: number; actions: number; views: number; posts: number } | null {
  const eligible = rows.filter(countsForRate);
  if (eligible.length === 0) return null;
  const views = total(eligible, VIEWS) ?? 0;
  const actions = [1, 2, 3].reduce((sum, metric) => sum + (total(eligible, metric) ?? 0), 0);
  return { percent: (100 * actions) / views, actions, views, posts: eligible.length };
}

export const unique = <T>(values: readonly T[]): T[] => [...new Set(values)];

/** A profile is an account on a channel: one person on two channels is two. */
export const profilesOf = (rows: readonly Pick<ReportRow, "channel" | "publisher" | "handle">[]): number => unique(rows.map((row) => `${row.channel} · ${row.handle || row.publisher}`)).length;

/** The sections "Sources & calculations" works out. */
export const AUDITED = ["views", "interactions", "rate"] as const;
export type Audited = (typeof AUDITED)[number];

/** Why a post does not take part in a number; null when it does. `missing`: the metrics without a number. */
export type Exclusion = { why: "views" | "interactions" | "repost" | "zero" } | { why: "missing"; metrics: Metric[] };

export function exclusion(row: Counted, audited: Audited): Exclusion | null {
  if (audited === "views") return row.counts[VIEWS] === null ? { why: "views" } : null;
  if (audited === "interactions") return interactions([row]) === null ? { why: "interactions" } : null;
  if (isRepost(row)) return { why: "repost" };
  if (row.counts[VIEWS] === 0) return { why: "zero" };
  const missing = METRICS.slice(0, 4).filter((_, index) => row.counts[index] === null);
  return missing.length ? { why: "missing", metrics: missing } : null;
}

/** The report's head numbers. */
export function summary(rows: readonly ReportRow[]) {
  const social = socialOf(rows);
  const external = externalOf(rows);
  const articles = articlesOf(rows);
  return {
    publications: rows.length,
    /** Mentions of every kind, articles included. */
    mentions: rows.filter((row) => row.relationship === "mention").length,
    shares: total(social, SHARES),
    reposts: social.filter(isRepost).length,
    contributors: unique(rows.filter((row) => row.relationship === "contributor").map((row) => row.publisher)).length,
    posts: social.length,
    views: total(social, VIEWS),
    postsWithViews: social.filter((row) => row.counts[VIEWS] !== null).length,
    interactions: interactions(social),
    externalPosts: external.length,
    externalInteractions: interactions(external),
    rate: engagementRate(social),
    articles: articles.length,
    externalArticles: articles.filter((row) => row.relationship === "mention").length,
  };
}

/** Where a report's numbers come from; it decides what the report says about itself. */
export type Figures = "sample" | "manual" | "automatic" | "mixed";

export function figuresOf(rows: readonly Pick<ReportRow, "counts" | "source">[], sample: boolean): Figures {
  if (sample) return "sample";
  // A row without a number says nothing about where the numbers come from.
  const counted = rows.filter((row) => row.counts.some((value) => value !== null));
  const from = (source: ImpactSource) => counted.every((row) => row.source === source);
  if (counted.length === 0) return rows.some((row) => row.source === "manual") ? "manual" : "automatic";
  // YouTube's counter is neither RepGet's nor typed in; the wording for "mixed" names all three.
  return from("automatic") ? "automatic" : from("manual") ? "manual" : "mixed";
}

/** RepGet Network's part of the report's interactions, in percent; null when either is not known or there are none. */
export function networkShare(rows: readonly Counted[]): number | null {
  const network = interactions(networkOf(rows));
  const all = interactions(socialOf(rows));
  return network !== null && all !== null && all > 0 ? (100 * network) / all : null;
}

/** A metric per channel or per publisher, highest first; the ones without a number last. */
export function ranked<T extends Counted>(rows: readonly T[], keyOf: (row: T) => string, metric: number): { key: string; value: number | null }[] {
  return unique(rows.map(keyOf))
    .map((key) => ({ key, value: total(rows.filter((row) => keyOf(row) === key), metric) }))
    .sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
}

/** How long a bar is, in percent of the longest. */
export function barWidth(value: number | null, longest: number | null): number {
  return value === null || !longest ? 0 : Math.min(100, (100 * value) / longest);
}
