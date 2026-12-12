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
 * TODO(dec12-S4): wire to lib/site-intel/pagespeed.ts - call it with the
 * homepage URL and the "mobile" strategy, map its result onto SpeedResult
 * below (performance score 0-100, LCP ms, CLS, TBT ms, INP ms when field
 * data exists), and keep returning { available: false } on any error or
 * when it reports "unavailable". Nothing else in the audit needs to change.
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

/** The source in use. Never throws. */
export const measureSpeed: SpeedSource = async () => ({ available: false });
