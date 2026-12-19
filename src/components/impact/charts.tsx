"use client";

import Image from "next/image";
import { useId, useState } from "react";

import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import { barWidth, METRICS, profilesOf, ranked } from "@/lib/impact/calc";
import { CHART, chartOf, type TrendPoint } from "@/lib/impact/chart";
import { CHANNEL_LOOK, type ImpactChannel } from "@/lib/impact/config";

import { amount, channelName, counted, inSentence, Select, type Sheet } from "./parts";

/** "Social views over time" beside "Social channels" (design charts, channels): a channel or another metric turns the line into bars per publisher. */

const dayText = (day: string, locale: Sheet["locale"], options: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) => formatDate(`${day}T00:00:00Z`, locale, { ...options, timeZone: "UTC" });

/** 60000 -> 60K, 1500000 -> 1.5M: short enough for the axis in every language. */
function axisText(value: number, locale: Sheet["locale"]): string {
  if (value >= 1_000_000) return `${formatNumber(value / 1_000_000, locale)}M`;
  return value >= 10_000 ? `${formatNumber(value / 1000, locale)}K` : formatNumber(value, locale);
}

/** The line itself; the dashboard draws it as well. */
export function Trend({ sheet, points }: { sheet: Pick<Sheet, "copy" | "locale">; points: TrendPoint[] }) {
  const { locale } = sheet;
  const heading = useId();
  const chart = chartOf(points);
  if (!chart) return null;
  return (
    <svg viewBox={`0 0 ${CHART.width} ${CHART.height}`} role="img" aria-labelledby={heading}>
      <title id={heading}>{`${sheet.copy.chart.title}: ${points.map((point) => `${dayText(point.day, locale)} ${formatNumber(point.views, locale)}`).join(", ")}`}</title>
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

export function Charts({ sheet, trend, onView }: { sheet: Sheet; trend: TrendPoint[]; onView: (channel: ImpactChannel | "") => void }) {
  const { copy, locale, social } = sheet;
  const [metric, setMetric] = useState(0);
  const [focus, setFocus] = useState<ImpactChannel | "">("");
  const shown = social.filter((row) => !focus || row.channel === focus);
  // The line is the whole report's views; every other choice is drawn per publisher.
  const line = !focus && metric === 0 && trend.length > 0;
  const groups = ranked(shown, (row) => row.publisher, metric);
  const channels = ranked(social, (row) => row.channel, metric);
  const title = line ? copy.chart.title : `${focus ? channelName(copy, focus) : copy.chart.allChannels} · ${inSentence(sheet, copy.metrics[METRICS[metric]])}`;
  const under = line ? (sheet.figures === "sample" ? copy.chart.sampleTrend : copy.chart.recorded) : copy.chart.byPublisher;
  return (
    <div className="two dash">
      <section className="box timeline">
        <div className="line">
          <h3>{title}</h3>
          {focus ? (
            <button type="button" onClick={() => setFocus("")}>
              {copy.chart.allChannels}
            </button>
          ) : (
            <small>{under}</small>
          )}
        </div>
        {line ? (
          <div className="trend">
            <Trend sheet={sheet} points={trend} />
            {trend.length === 1 && sheet.figures !== "sample" ? <small>{format(copy.chart.starts, { date: dayText(trend[0].day, locale, { day: "numeric", month: "long", year: "numeric" }) })}</small> : null}
          </div>
        ) : (
          <div className="plotbars">
            {groups.map((group) => (
              <div key={group.key}>
                <div className="line">
                  <small>{group.key}</small>
                  <b>{amount(sheet, group.value)}</b>
                </div>
                <div className="rail">
                  <div style={{ width: `${barWidth(group.value, groups[0].value)}%` }} />
                </div>
              </div>
            ))}
            {groups.length ? null : <p>{copy.chart.empty}</p>}
          </div>
        )}
        <div className="line bottom">
          <small>
            {counted(sheet, copy.posts, shown.length)} · {counted(sheet, copy.profiles, profilesOf(shown))}
          </small>
          <button type="button" onClick={() => onView(focus)}>
            {copy.chart.view} ↗
          </button>
        </div>
      </section>
      <section className="box channels">
        <div className="line">
          <h3>{copy.channelsTitle}</h3>
          <Select label={copy.channelMetric} value={String(metric)} options={METRICS.map((key, index) => [String(index), copy.metrics[key]] as const)} onChange={(value) => setMetric(Number(value))} />
        </div>
        <div className="netlist">
          {channels.map(({ key, value }) => {
            const channel = key as ImpactChannel;
            return (
              <button type="button" key={key} className={`networkrow${channel === focus ? " active" : ""}`} aria-pressed={channel === focus} onClick={() => setFocus(channel === focus ? "" : channel)}>
                {channel === "network" ? (
                  <Image className="rgicon" src="/images/repget-mark.png" alt="" width={30} height={30} />
                ) : (
                  <i style={{ background: CHANNEL_LOOK[channel].colour }} aria-hidden="true">
                    {CHANNEL_LOOK[channel].symbol}
                  </i>
                )}
                <span>
                  {channelName(copy, channel)}
                  <span className="track">
                    <span style={{ width: `${barWidth(value, channels[0].value)}%` }} />
                  </span>
                </span>
                <b>{amount(sheet, value)}</b>
              </button>
            );
          })}
          {channels.length ? null : <small>{copy.channelsEmpty}</small>}
        </div>
      </section>
    </div>
  );
}
