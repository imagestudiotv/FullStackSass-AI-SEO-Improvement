/**
 * The analytics page's pure rules (design analyticsPage; lib/club/stats.ts
 * reads the numbers): where a profile view came from (the "Discovery
 * sources" bars), the ranges ("7 days / 30 days / 90 days / All time"), the
 * months of the all-time chart, and the CSV export (Network Pro). Pure and
 * browser-safe; stats-rules.test.ts tests them.
 */

/** Where a visitor to a public profile came from (club_profile_stats views_* columns). */
export const VIEW_SOURCES = ["explore", "feed", "direct", "search"] as const;
export type ViewSource = (typeof VIEW_SOURCES)[number];

/** Search engines whose results send visitors (host contains one of these). */
const SEARCH_HOSTS = /(^|\.)(google\.(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})|bing\.com|duckduckgo\.com|search\.yahoo\.com|yahoo\.(?:com|co\.jp)|yandex\.(?:[a-z]{2,3}|com\.tr)|baidu\.com|ecosia\.org|qwant\.com|startpage\.com|search\.brave\.com|ask\.com|naver\.com|seznam\.cz)$/i;

/** Optional language prefix of the Network's public pages (/it/network/explore). */
const LOCALE = "(?:/[a-z]{2})?";
const EXPLORE_PATH = new RegExp(`^${LOCALE}/network/explore(?:/|$)`, "i");
const FEED_PATH = new RegExp(`^${LOCALE}/(?:network/?$|network/(?:trending|saved|post|tag|topic)(?:/|$)|post/)`, "i");

function hostOf(value: string): string {
  return value.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
}

/**
 * The source bucket of one profile view, from the request's Referer and
 * the site's own host: the Network directory (Explore), the community feed
 * (and post pages), an external search engine, or "direct" (no referrer,
 * a shared link, another site, or another page of RepGet).
 */
export function viewSource(referer: string | null | undefined, siteHost: string | null | undefined): ViewSource {
  if (!referer) return "direct";
  let url: URL;
  try {
    url = new URL(referer);
  } catch {
    return "direct";
  }
  const host = hostOf(url.hostname);
  const own = siteHost ? hostOf(siteHost.split(":")[0]) : "";
  if (own && (host === own || host.endsWith(`.${own}`))) {
    if (EXPLORE_PATH.test(url.pathname)) return "explore";
    if (FEED_PATH.test(url.pathname)) return "feed";
    return "direct";
  }
  if (SEARCH_HOSTS.test(host)) return "search";
  return "direct";
}

/** Each source's share of the views, rounded, in VIEW_SOURCES order (0 each when there are none). */
export function sourceShares(counts: Record<ViewSource, number>): Record<ViewSource, number> {
  const total = VIEW_SOURCES.reduce((sum, key) => sum + Math.max(0, counts[key] || 0), 0);
  return Object.fromEntries(VIEW_SOURCES.map((key) => [key, total > 0 ? Math.round((Math.max(0, counts[key] || 0) * 100) / total) : 0])) as Record<ViewSource, number>;
}

/** The analytics ranges (design: "7 days / 30 days / 90 days / All time", 30 days by default); no range is locked to Pro. */
export const ANALYTICS_RANGE_KEYS = ["7", "30", "90", "all"] as const;
export type AnalyticsRangeKey = (typeof ANALYTICS_RANGE_KEYS)[number];
export const DEFAULT_ANALYTICS_RANGE: AnalyticsRangeKey = "30";

export function parseAnalyticsRange(value: unknown): AnalyticsRangeKey {
  const text = String(value ?? "");
  return (ANALYTICS_RANGE_KEYS as readonly string[]).includes(text) ? (text as AnalyticsRangeKey) : DEFAULT_ANALYTICS_RANGE;
}

/** "2026-03" for every UTC month from `from`'s to `now`'s, oldest first (at least one). */
export function monthList(from: Date, now: Date): string[] {
  const start = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), 1);
  const end = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  const months: string[] = [];
  for (let at = Math.min(start, end), guard = 0; at <= end && guard < 600; guard += 1) {
    const date = new Date(at);
    months.push(date.toISOString().slice(0, 7));
    at = Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  }
  return months;
}

/** The four chart labels' positions: first, a third, two thirds, last (design makeChart). */
export function labelPositions(length: number): number[] {
  if (length <= 0) return [];
  return [0, 1, 2, 3].map((part) => Math.round((part * (length - 1)) / 3));
}

/** One CSV field: quoted when it holds a comma, a quote or a line break; formulas neutralised for spreadsheets. */
export function csvField(value: string | number): string {
  let text = String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** The export (design export-analytics: "Metric,Period,Value"), CRLF line ends as RFC 4180 asks. */
export function analyticsCsv(header: [string, string, string], rows: [string, string, number][]): string {
  return [header, ...rows].map((row) => row.map(csvField).join(",")).join("\r\n") + "\r\n";
}
