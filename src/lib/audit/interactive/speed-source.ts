/**
 * Where the interactive audit's Speed category gets its lab measurements.
 *
 * An adapter on purpose: the real source is Google PageSpeed Insights v5,
 * which another stream of the Dec 12 ticket is adding as
 * lib/site-intel/pagespeed.ts (env PAGESPEED_API_KEY; it answers
 * "unavailable" without a key). Until that lands, this returns
 * `{ available: false }` and the report shows "Speed test not available yet"
 * instead of inventing a number.
 *
 * Wired to lib/site-intel/pagespeed.ts in release/dec12. The scan starts the
 * test alongside the crawl (run.ts) and waits at most SPEED_WAIT_MS, because
 * PSI can take up to 90 s. Any error, timeout or "unavailable" stays
 * { available: false }, so the report says "not available yet" and the
 * overall score leaves Speed out. Nothing else in the audit needs to change.
 */

export type SpeedMeasurement = {
  available: true;
  /** Lighthouse performance score, 0-100. */
  performance: number;
  /** Largest Contentful Paint, milliseconds. */
  lcpMs: number | null;
  /** Cumulative Layout Shift, unitless. */
  cls: number | null;
  /** Total Blocking Time, milliseconds (lab). */
  tbtMs: number | null;
  /** Interaction to Next Paint, milliseconds (field data, when Google has it). */
  inpMs: number | null;
  /** "mobile" or "desktop". */
  strategy: "mobile" | "desktop";
  /** ISO time the measurement was taken. */
  fetchedAt: string;
};

export type SpeedResult = SpeedMeasurement | { available: false };

export type SpeedSource = (homepageUrl: string) => Promise<SpeedResult>;

/** The thresholds Google publishes for "good" Core Web Vitals. */
export const SPEED_GOOD = { lcpMs: 2500, cls: 0.1, tbtMs: 200, inpMs: 200 } as const;
/** And for "poor". */
export const SPEED_POOR = { lcpMs: 4000, cls: 0.25, tbtMs: 600, inpMs: 500 } as const;

/*
  The shape lib/site-intel/pagespeed.ts returns (Dec 12 stream S4, PR #251),
  copied here so the mapper is tested without that module. Keep in step with
  it: runPageSpeed(url) -> PageSpeedResult (mobile strategy, 7-day cache,
  up to 90 s, no INP).
*/
export type PageSpeedMetrics = {
  fcpMs: number | null;
  lcpMs: number | null;
  cls: number | null;
  tbtMs: number | null;
  speedIndexMs: number | null;
  /** 0-100. */
  performance: number | null;
};
export type PageSpeedResult =
  | { status: "ok"; url: string; metrics: PageSpeedMetrics; fetchedAt: string; cached: boolean }
  | { status: "unavailable" }
  | { status: "failed"; error: string };

/** A PageSpeed answer as the audit's Speed category reads it. No performance score: not available. */
export function fromPageSpeed(result: PageSpeedResult, strategy: SpeedMeasurement["strategy"] = "mobile"): SpeedResult {
  if (result.status !== "ok" || result.metrics.performance === null || !Number.isFinite(result.metrics.performance)) return { available: false };
  const { metrics } = result;
  return {
    available: true,
    performance: Math.max(0, Math.min(100, metrics.performance as number)),
    lcpMs: metrics.lcpMs,
    cls: metrics.cls,
    tbtMs: metrics.tbtMs,
    inpMs: null,
    strategy,
    fetchedAt: result.fetchedAt,
  };
}

/** Longest the scan waits for a speed test; it runs alongside the crawl, so this is rarely reached. */
export const SPEED_WAIT_MS = 95_000;

/**
 * The source in use: Google PageSpeed Insights through lib/site-intel/pagespeed.ts
 * (loaded lazily, server-only). No PAGESPEED_API_KEY, an error or a failed test
 * all answer { available: false }. Never throws.
 */
export const measureSpeed: SpeedSource = async (url) => {
  try {
    const { runPageSpeed } = await import("@/lib/site-intel/pagespeed");
    return fromPageSpeed(await runPageSpeed(url));
  } catch {
    return { available: false };
  }
};

/**
 * The same free test as a computer sees the page. It runs beside the phone's
 * and the scan never waits for it (run.ts): not ready in time, the report
 * shows the phone alone. Never throws.
 */
export const measureDesktopSpeed: SpeedSource = async (url) => {
  try {
    const { runPageSpeed } = await import("@/lib/site-intel/pagespeed");
    return fromPageSpeed(await runPageSpeed(url, { strategy: "desktop" }), "desktop");
  } catch {
    return { available: false };
  }
};

/** What a test has answered by now, or "not available": never waits. */
export async function readyOrNot(test: Promise<SpeedResult>): Promise<SpeedResult> {
  return Promise.race([test.catch((): SpeedResult => ({ available: false })), new Promise<SpeedResult>((resolve) => setTimeout(() => resolve({ available: false }), 0))]);
}

/** A speed test that gives up after `ms`: a slow PSI answer must not hold the whole scan. Never throws. */
export async function measureSpeedWithin(url: string, ms: number = SPEED_WAIT_MS, source: SpeedSource = measureSpeed): Promise<SpeedResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<SpeedResult>((resolve) => {
    timer = setTimeout(() => resolve({ available: false }), ms);
  });
  try {
    return await Promise.race([source(url).catch((): SpeedResult => ({ available: false })), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
