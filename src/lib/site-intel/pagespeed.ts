/**
 * Google PageSpeed Insights (API v5, runPagespeed), on a phone: how long a
 * page takes to appear and to show its main content, how much it jumps, and
 * how long it is blocked. Used by the website improvement opportunities
 * ("slow on phones") and, later, the SEO audit.
 *
 * https://developers.google.com/speed/docs/insights/v5/get-started
 * GET https://www.googleapis.com/pagespeedonline/v5/runPagespeed
 *   ?url=...&strategy=mobile&category=performance&key=PAGESPEED_API_KEY
 * The lab figures are lighthouseResult.audits[<id>].numericValue
 * (milliseconds, CLS unitless); the performance score is
 * lighthouseResult.categories.performance.score (0-1). We never show a score
 * to a customer (Daniel: "no audits, scores"), only seconds.
 *
 * NO KEY, NO CALL: answers { status: "unavailable" }. One answer per URL is
 * kept for seven days (provider_cache), so a re-check in the same week is free.
 *
 * On a phone unless asked otherwise: the free audit also asks for the same
 * test on a computer (strategy "desktop"), kept apart in the cache.
 */

export type PageSpeedStrategy = "mobile" | "desktop";

export type PageSpeedMetrics = {
  /** First Contentful Paint: when the page starts to appear. */
  fcpMs: number | null;
  /** Largest Contentful Paint: when the main content has appeared. */
  lcpMs: number | null;
  cls: number | null;
  /** Total Blocking Time. */
  tbtMs: number | null;
  speedIndexMs: number | null;
  /** 0-100, for the administrators only. */
  performance: number | null;
};

export type PageSpeedResult =
  | { status: "ok"; url: string; metrics: PageSpeedMetrics; fetchedAt: string; cached: boolean }
  | { status: "unavailable" }
  | { status: "failed"; error: string };

export const PAGESPEED_ENDPOINT = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
export const PAGESPEED_CACHE_DAYS = 7;

type Env = Record<string, string | undefined>;

export type PageSpeedCache = {
  read: (url: string) => Promise<{ metrics: PageSpeedMetrics; fetchedAt: string } | null>;
  write: (url: string, value: { metrics: PageSpeedMetrics; fetchedAt: string }) => Promise<void>;
};

export function pageSpeedKey(env: Env = process.env): string | null {
  return env.PAGESPEED_API_KEY?.trim() || null;
}

export function buildPageSpeedUrl(url: string, key: string, strategy: PageSpeedStrategy = "mobile"): string {
  const params = new URLSearchParams({ url, strategy, category: "performance", key });
  return `${PAGESPEED_ENDPOINT}?${params.toString()}`;
}

function numberAt(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** The figures from a runPagespeed answer; nulls where it has none. */
export function parsePageSpeed(json: unknown): PageSpeedMetrics | null {
  if (!json || typeof json !== "object") return null;
  const lighthouse = (json as { lighthouseResult?: { audits?: Record<string, { numericValue?: unknown }>; categories?: { performance?: { score?: unknown } } } }).lighthouseResult;
  if (!lighthouse?.audits) return null;
  const audit = (id: string) => numberAt(lighthouse.audits?.[id]?.numericValue);
  const score = numberAt(lighthouse.categories?.performance?.score);
  return {
    fcpMs: audit("first-contentful-paint"),
    lcpMs: audit("largest-contentful-paint"),
    cls: audit("cumulative-layout-shift"),
    tbtMs: audit("total-blocking-time"),
    speedIndexMs: audit("speed-index"),
    performance: score === null ? null : Math.round(score * 100),
  };
}

/** The default cache: provider_cache, global (a page's speed is a fact about the page, not a tenant). */
async function defaultCache(strategy: PageSpeedStrategy): Promise<PageSpeedCache> {
  const { readCache, writeCache } = await import("@/lib/providers/cache");
  return {
    read: (url) => readCache("pagespeed", `runPagespeed:${strategy}`, { url }),
    write: (url, value) => writeCache("pagespeed", `runPagespeed:${strategy}`, { url }, value, PAGESPEED_CACHE_DAYS),
  };
}

export async function runPageSpeed(
  url: string,
  options: { env?: Env; fetchImpl?: typeof fetch; cache?: PageSpeedCache | null; now?: () => Date; strategy?: PageSpeedStrategy } = {},
): Promise<PageSpeedResult> {
  const env = options.env ?? process.env;
  const strategy = options.strategy ?? "mobile";
  const key = pageSpeedKey(env);
  if (!key) return { status: "unavailable" };
  const cache = options.cache === undefined ? await defaultCache(strategy).catch(() => null) : options.cache;
  const cached = cache ? await cache.read(url).catch(() => null) : null;
  if (cached) return { status: "ok", url, metrics: cached.metrics, fetchedAt: cached.fetchedAt, cached: true };
  try {
    const response = await (options.fetchImpl ?? fetch)(buildPageSpeedUrl(url, key, strategy), { signal: AbortSignal.timeout(90_000) });
    if (!response.ok) return { status: "failed", error: `PageSpeed ${response.status}` };
    const metrics = parsePageSpeed(await response.json());
    if (!metrics) return { status: "failed", error: "PageSpeed answered without lab data" };
    const fetchedAt = (options.now?.() ?? new Date()).toISOString();
    if (cache) await cache.write(url, { metrics, fetchedAt }).catch(() => undefined);
    return { status: "ok", url, metrics, fetchedAt, cached: false };
  } catch (error) {
    return { status: "failed", error: error instanceof Error ? error.message : "PageSpeed failed" };
  }
}
