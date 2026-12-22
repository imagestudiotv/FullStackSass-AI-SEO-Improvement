"use client";

import { useState, type CSSProperties } from "react";

import { amount, channelName, counted, percent, Select } from "@/components/impact/parts";
import { Trend } from "@/components/impact/trend";
import { format } from "@/lib/i18n/format";
import { articlesOf, barWidth, METRICS, profilesOf, ranked, socialOf, summary, total, unique } from "@/lib/impact/calc";
import { offeredChannels, type ImpactChannel, type ImpactRelationship } from "@/lib/impact/config";

import { saveCsv } from "./exports";
import { ChannelIcon, day, identity, NetworkSpot, NO_FILTERS, RowLink, SourceLine, useDesk } from "./shared";
import type { Tab } from "./tabs";

/** The Overview, Publications and Channels & profiles tabs (design bar, stats, plot, breakdown, sources). */

const ICONS = {
  views: "M2 12Q12 -3 22 12Q12 27 2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12",
  interactions: "M12 21L3 12C-2 5 7 0 12 7C17 0 26 5 21 12Z",
  rate: "M5 19L19 5M9 6A3 3 0 1 1 3 6A3 3 0 1 1 9 6M21 18A3 3 0 1 1 15 18A3 3 0 1 1 21 18",
  articles: "M4 3H20V21H4ZM8 8H16M8 12H16M8 16H13",
};

const width = (value: number | null, longest: number | null): CSSProperties => ({ width: `${barWidth(value, longest)}%` });

/** The best publications by views, or the channels by publications while no social views are known. */
function Breakdown() {
  const desk = useDesk();
  const { copy, own, shown, filters, project } = desk;
  const seen = socialOf(shown).filter((row) => row.counts[0] !== null);
  const bars = (
    seen.length
      ? seen.map((row) => ({ key: row.id, name: identity(copy, row), value: row.counts[0] ?? 0 }))
      : unique(shown.map((row) => row.channel)).map((channel) => ({ key: channel as string, name: channelName(copy, channel), value: shown.filter((row) => row.channel === channel).length }))
  )
    .sort((a, b) => b.value - a.value)
    .slice(0, 5);
  if (!bars.length) return <p className="empty">{own.overview.firstChart}</p>;
  return (
    <>
      <p className="note">{seen.length ? own.overview.byViews : own.overview.byChannel}</p>
      {bars.map((bar) => (
        <div className="rank" key={bar.key}>
          <div className="row">
            <small>{bar.name}</small>
            <b>{amount(desk, bar.value)}</b>
          </div>
          <div className="track">
            <span style={width(bar.value, bars[0].value)} />
          </div>
        </div>
      ))}
      {project.trend.length < 2 && filters === NO_FILTERS ? <p className="note">{own.overview.trendLater}</p> : null}
    </>
  );
}

export function Overview({ query, onQuery }: ListProps) {
  const desk = useDesk();
  const { copy, own, shown, rows, filters, project, go } = desk;
  const [metric, setMetric] = useState(0);
  const all = summary(shown);
  const social = socialOf(shown);
  const articles = articlesOf(shown);
  const read = articles.filter((row) => row.counts[0] !== null);
  const groups = ranked(social, (row) => row.channel, metric);
  // The line is the public report's, stored once a day; a filter cannot be applied to it.
  const line = !filters.publisher && !filters.channel && !filters.profile && project.trend.length > 1;
  const pulse: [label: string, value: number | null, tab: Tab][] = [
    [copy.strip.publications, all.publications, "publications"],
    [copy.strip.mentions, all.mentions, "mentions"],
    [copy.strip.shares, all.shares, "amplification"],
    [copy.strip.reposts, all.reposts, "amplification"],
    [copy.strip.contributors, all.contributors, "contributors"],
  ];
  const cards: { key: keyof typeof ICONS; label: string; value: string; note: string }[] = [
    { key: "views", label: copy.cards.views, value: amount(desk, all.views), note: format(copy.cards.viewsNote, { n: all.postsWithViews, total: all.posts }) },
    {
      key: "interactions",
      label: copy.cards.interactions,
      value: amount(desk, all.interactions),
      note: all.externalInteractions === null ? copy.cards.interactionsPlain : format(copy.cards.interactionsNote, { n: amount(desk, all.externalInteractions) }),
    },
    { key: "rate", label: copy.cards.rate, value: all.rate ? percent(desk, all.rate.percent, 2) : copy.na, note: counted(desk, copy.cards.rateNote, all.rate?.posts ?? 0) },
    {
      key: "articles",
      label: copy.cards.articles,
      value: amount(desk, all.articles),
      note: read.length ? `${counted(desk, copy.articles.views, total(articles, 0) ?? 0)} (${read.length}/${articles.length})` : counted(desk, copy.cards.articlesNote, all.externalArticles),
    },
  ];
  const sources = rows.filter((row) => row.channel === "article" && row.relationship === "mention").length;
  return (
    <>
      <div className="stats">
        {cards.map(({ key, label, value, note }) => {
          const inside = (
            <>
              <span className="row">
                {label}
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d={ICONS[key]} stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinejoin="round" />
                </svg>
              </span>
              <strong>{value}</strong>
              <small>{note}</small>
            </>
          );
          return key === "articles" ? (
            <button type="button" className="box leads" key={key} onClick={() => go("mentions", { filters })}>
              {inside}
            </button>
          ) : (
            <div className="box" key={key}>
              {inside}
            </div>
          );
        })}
      </div>
      <div className="charts">
        <section className="box">
          <div className="row">
            <h2>{line ? copy.chart.title : own.overview.breakdown}</h2>
            <small>{line ? (project.sample ? copy.chart.sampleTrend : own.overview.trend) : own.overview.selection}</small>
          </div>
          <div className="graph">{line ? <Trend title={copy.chart.title} locale={desk.locale} points={project.trend} /> : <Breakdown />}</div>
        </section>
        <section className="box">
          <div className="row">
            <h2>{copy.channelsTitle}</h2>
            <Select label={copy.channelMetric} value={String(metric)} options={METRICS.map((key, index) => [String(index), copy.metrics[key]] as const)} onChange={(value) => setMetric(Number(value))} />
          </div>
          <div className="channels">
            {groups.map(({ key, value }) => (
              <div className="channel" key={key}>
                <ChannelIcon channel={key as ImpactChannel} />
                <div>
                  {channelName(copy, key as ImpactChannel)}
                  <div className="track">
                    <span style={width(value, groups[0].value)} />
                  </div>
                </div>
                <b>{amount(desk, value)}</b>
              </div>
            ))}
            {groups.length ? null : <small>{own.overview.noChannels}</small>}
          </div>
        </section>
      </div>
      <div className="grow row">
        <div>
          <b>{own.overview.storyTitle}</b>
          <small>{counted(desk, own.overview.storyText, sources)}</small>
        </div>
        <button type="button" className="hot" onClick={() => go("backlinks")}>
          {own.overview.storyButton} ↗
        </button>
      </div>
      {/* The counts row, just above "By publisher" (client, 22 Dec 2026: the social proof - views, interactions - first). */}
      <div className="pulse">
        {pulse.map(([label, value, tab]) => (
          <button type="button" key={label} onClick={() => go(tab, { filters })}>
            <strong>{amount(desk, value)}</strong>
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div className="split">
        <section className="box people">
          <div className="row">
            <h2>{copy.publisher.title}</h2>
            <small>{copy.publisher.metric}</small>
          </div>
          {ranked(social, (row) => row.publisher, 0).map(({ key, value }) => {
            const posts = social.filter((row) => row.publisher === key);
            return (
              <div className="row source" key={key}>
                <div>
                  <b>{key}</b>
                  <small>
                    {counted(desk, copy.profiles, profilesOf(posts))} · {counted(desk, copy.posts, posts.length)}
                  </small>
                </div>
                <b>{amount(desk, value)}</b>
              </div>
            );
          })}
          {social.length ? null : <p className="note">{copy.publisher.empty}</p>}
        </section>
        <NetworkSpot onView={() => go("tables", { channel: "network" })} />
      </div>
      {articles.length ? (
        <section className="box panel">
          <div className="row">
            <h2>{copy.articles.title}</h2>
            <small>
              {counted(desk, copy.articles.count, articles.length)} · {counted(desk, copy.articles.publishers, unique(articles.map((row) => row.publisher)).length)}
            </small>
          </div>
          <p className="note">
            {(Object.keys(copy.articles.types) as ImpactRelationship[])
              .map((type) => [type, articles.filter((row) => row.relationship === type).length] as const)
              .filter(([, count]) => count > 0)
              .map(([type, count]) => `${copy.articles.types[type]} ${count}`)
              .join(" · ")}
          </p>
          {articles.map((row) => (
            <div className="row source" key={row.id}>
              <div>
                <b>
                  <RowLink row={row} />
                </b>
                <small>
                  {row.publisher} · {copy.articles.types[row.relationship]}
                </small>
              </div>
              <small>{row.counts[0] === null ? copy.articles.unavailable : counted(desk, copy.articles.views, row.counts[0])}</small>
            </div>
          ))}
        </section>
      ) : null}
      <PublicationList query={query} onQuery={onQuery} />
    </>
  );
}

type ListProps = { query: string; onQuery: (query: string) => void };

/** "Publications (n)": search, the CSV file and the table, under the filters. */
export function PublicationList({ query, onQuery }: ListProps) {
  const desk = useDesk();
  const { copy, own, shown, locale } = desk;
  const words = query.trim().toLocaleLowerCase();
  const found = shown.filter((row) => [channelName(copy, row.channel), row.publisher, row.title, row.url, row.handle].join(" ").toLocaleLowerCase().includes(words));
  return (
    <section className="box panel">
      <div className="listhead">
        <h2>{format(own.list.title, { n: found.length })}</h2>
        <div className="buttons">
          <input type="search" aria-label={own.list.search} placeholder={own.list.search} value={query} onChange={(event) => onQuery(event.target.value)} />
          <button type="button" disabled={!found.length} onClick={() => saveCsv(desk, found)}>
            {own.list.csv}
          </button>
        </div>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">{copy.table.publication}</th>
              {METRICS.map((metric) => (
                <th scope="col" key={metric}>
                  {copy.metrics[metric]}
                </th>
              ))}
              <th scope="col">{own.list.recorded}</th>
              <th scope="col" aria-label={own.table.manage} />
            </tr>
          </thead>
          <tbody>
            {found.map((row) => (
              <tr key={row.id}>
                <td>
                  <div className="row entryname">
                    <ChannelIcon channel={row.channel} />
                    <div className="who">
                      <RowLink row={row} />
                      <small>{[copy.relationships[row.relationship], channelName(copy, row.channel), row.publisher, row.handle].filter(Boolean).join(" · ")}</small>
                    </div>
                  </div>
                </td>
                {row.counts.map((value, index) => (
                  <td key={METRICS[index]}>{amount(desk, value)}</td>
                ))}
                <td>
                  {day(row.recordedOn, locale)}
                  <SourceLine row={row} short />
                </td>
                <td>
                  <button type="button" className="compact" onClick={() => desk.open({ kind: "totals", row })}>
                    {own.list.details}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {found.length ? null : <p className="note">{own.list.empty}</p>}
      </div>
      <p className="note">{own.list.note}</p>
      <p className="note">
        {own.list.rules} {own.list.csvNote}
      </p>
    </section>
  );
}

/** Every channel with its profiles, and a way to add to it. */
export function Channels() {
  const desk = useDesk();
  const { copy, own, shown, go, open } = desk;
  return (
    <section className="box panel">
      <h2>{own.channels.title}</h2>
      <p className="note">{own.channels.text}</p>
      {offeredChannels(shown.map((row) => row.channel)).map((channel) => {
        const rows = shown.filter((row) => row.channel === channel);
        const profiles = unique(rows.map((row) => (row.handle ? `${row.publisher} • ${row.handle}` : row.publisher)));
        return (
          <div className="row source" key={channel}>
            <div className="buttons channelname">
              <ChannelIcon channel={channel} />
              <div>
                <b>{channelName(copy, channel)}</b>
                <small>{profiles.join(" / ") || own.channels.none}</small>
              </div>
            </div>
            {rows.length ? (
              <button type="button" onClick={() => go("publications", { filters: { ...NO_FILTERS, channel } })}>
                {counted(desk, own.channels.open, rows.length)} ↗
              </button>
            ) : (
              <button type="button" onClick={() => open({ kind: "add", channel })}>
                {own.channels.add}
              </button>
            )}
          </div>
        );
      })}
    </section>
  );
}
