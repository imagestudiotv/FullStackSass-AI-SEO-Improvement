import { useId } from "react";

import type { Locale } from "@/lib/i18n/config";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import { CHART, chartOf, type TrendPoint } from "@/lib/impact/chart";

export const dayText = (day: string, locale: Locale, options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) => formatDate(`${day}T00:00:00Z`, locale, { ...options, timeZone: "UTC" });

/** 60000 -> 60K, 1500000 -> 1.5M: short enough for the axis in every language. */
function axisText(value: number, locale: Locale): string {
  if (value >= 1_000_000) return `${formatNumber(value / 1_000_000, locale)}M`;
  return value >= 10_000 ? `${formatNumber(value / 1000, locale)}K` : formatNumber(value, locale);
}

/** The line of social views per day. Drawn on the server on the landing page, in the browser in a report. */
export function Trend({ title, locale, points }: { title: string; locale: Locale; points: TrendPoint[] }) {
  const heading = useId();
  const chart = chartOf(points);
  if (!chart) return null;
  return (
    <svg viewBox={`0 0 ${CHART.width} ${CHART.height}`} role="img" aria-labelledby={heading}>
      <title id={heading}>{`${title}: ${points.map((point) => `${dayText(point.day, locale)} ${formatNumber(point.views, locale)}`).join(", ")}`}</title>
      {chart.lines.map((line) => (
        <g key={line.y}>
          <path className="grid" d={`M${CHART.left} ${line.y}H${CHART.right}`} />
          <text x={CHART.left - 8} y={line.y + 4} textAnchor="end">
            {axisText(line.value, locale)}
          </text>
        </g>
      ))}
      {points.length > 1 ? (
        <>
          <path className="area" d={chart.area} />
          <path className="curve" d={chart.line} />
        </>
      ) : null}
      {chart.dots.map((dot) => (
        <g key={dot.day}>
          {dot.drawn ? (
            <circle cx={dot.x} cy={dot.y} r={dot.last ? 5 : 3}>
              <title>{`${dayText(dot.day, locale)} • ${formatNumber(dot.views, locale)}`}</title>
            </circle>
          ) : null}
          {dot.labelled ? (
            <text x={dot.x} y={229} textAnchor="middle">
              {dayText(dot.day, locale)}
            </text>
          ) : null}
        </g>
      ))}
    </svg>
  );
}
