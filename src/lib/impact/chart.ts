/**
 * "Social views over time" (docs/impact.md): the daily totals as the
 * design's line. Only days with a stored total are drawn, each at its own
 * date, so a missed day is a gap in the dots and never a guess. Pure.
 */

export type TrendPoint = { day: string; views: number };

/** The design's drawing area: 600 x 238, the plot from x 52 to 570 and from y 202 up to 28. */
export const CHART = { width: 600, height: 238, left: 52, right: 570, bottom: 202, top: 28 } as const;

/** Above this many days the dots touch, so only the last one is drawn. */
const DOTS_MAX = 60;
/** Dates under the axis, besides the last one. */
const LABELS = 7;

const dayNumber = (day: string) => Math.round(Date.parse(`${day}T00:00:00Z`) / 86_400_000);

/** The step between two of the four lines: 1 figure, rounded up (57,013 -> 60,000). */
export function axisStep(highest: number): number {
  const quarter = Math.max(1, highest) / 4;
  const unit = Math.max(1, 10 ** Math.floor(Math.log10(quarter)));
  return Math.ceil(quarter / unit) * unit;
}

/**
 * The stored days and today's number as one series, oldest first: today's
 * replaces a total already stored for today. `today` null: the stored days
 * only (a sample, or a report without known views).
 */
export function trendOf(stored: readonly { day: string; views: number | null }[], today: TrendPoint | null): TrendPoint[] {
  const days = new Map<string, number>();
  for (const { day, views } of stored) if (views !== null && (!today || day < today.day)) days.set(day, views);
  if (today) days.set(today.day, today.views);
  return [...days].map(([day, views]) => ({ day, views })).sort((a, b) => a.day.localeCompare(b.day));
}

export type ChartDot = { x: number; y: number; day: string; views: number; last: boolean; drawn: boolean; labelled: boolean };

/** The line, its area, the four lines and the dates. Null without a point. One day is one dot at the start of the axis. */
export function chartOf(points: readonly TrendPoint[]): { line: string; area: string; dots: ChartDot[]; lines: { y: number; value: number }[] } | null {
  if (points.length === 0) return null;
  const { left, right, bottom, top } = CHART;
  const step = axisStep(Math.max(...points.map((point) => point.views)));
  const first = dayNumber(points[0].day);
  const span = dayNumber(points[points.length - 1].day) - first;
  const every = Math.max(1, Math.ceil(points.length / LABELS));
  const round = (value: number) => Math.round(value * 100) / 100;
  const dots = points.map((point, index): ChartDot => {
    const last = index === points.length - 1;
    const x = round(span === 0 ? left : left + ((right - left) * (dayNumber(point.day) - first)) / span);
    return {
      x,
      y: round(bottom - ((bottom - top) * point.views) / (4 * step)),
      day: point.day,
      views: point.views,
      last,
      drawn: last || points.length <= DOTS_MAX,
      // The last date is always written; one too close to it would be under it.
      labelled: last || (index % every === 0 && x < right - 60),
    };
  });
  const line = `M${dots.map((dot) => `${dot.x},${dot.y}`).join(" L")}`;
  return {
    line,
    area: `${line} V${bottom} H${left}Z`,
    dots,
    lines: [0, 1, 2, 3, 4].map((index) => ({ y: bottom - (index * (bottom - top)) / 4, value: index * step })),
  };
}
