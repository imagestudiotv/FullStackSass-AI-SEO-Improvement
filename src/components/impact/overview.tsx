"use client";

import type { ReactNode } from "react";

import { format } from "@/lib/i18n/format";
import { profilesOf, summary, total, unique, type Audited } from "@/lib/impact/calc";
import type { TrendPoint } from "@/lib/impact/chart";
import type { ImpactChannel } from "@/lib/impact/config";

import { Charts } from "./charts";
import { amount, counted, NetworkSpot, percent, PublicationTable, Title, type Sheet } from "./parts";

/** The report's Overview and its article list (design overview, scorecard, evidenceSummary, byPublisher, articleSection). */

/** "Article mentions": on the Overview and, alone, as "Press & articles". */
export function ArticleSection({ sheet, tools }: { sheet: Sheet; tools?: ReactNode }) {
  const { articles } = sheet;
  const words = sheet.copy.articles;
  // Owned, external and partner articles are always named, the other kinds when there are any.
  const types = (["owned", "mention", "placement", "contributor", "repost", "unclassified"] as const)
    .map((key, index) => ({ key, always: index < 3, n: articles.filter((row) => row.relationship === key).length }))
    .filter((type) => type.always || type.n > 0);
  return (
    <section className="box mentions" id="mentions">
      <div className="line">
        <h2>{words.title}</h2>
        <small>
          {counted(sheet, words.count, articles.length)} · {counted(sheet, words.publishers, unique(articles.map((row) => row.publisher)).length)}
        </small>
      </div>
      <p className="note">{types.map((type) => `${words.types[type.key]} ${type.n}`).join(" · ")}</p>
      {articles.map((row) => (
        <div className="row" key={row.id}>
          <div>
            <small>
              {row.publisher} · {words.types[row.relationship]} {row.backlink ? <span className="pin">{words.backlink}</span> : null} {row.credit ? <span className="pin">{words.credit}</span> : null}
            </small>
            <b>
              <Title row={row} />
            </b>
            {row.summary ? <small>{row.summary}</small> : null}
          </div>
          <div className="by">
            <small>{row.counts[0] === null ? words.unavailable : counted(sheet, words.views, row.counts[0])}</small>
            {row.url ? (
              <a className="btn" href={row.url} target="_blank" rel="nofollow noopener noreferrer">
                {words.read} ↗
              </a>
            ) : null}
          </div>
        </div>
      ))}
      {articles.length ? null : <small>{words.empty}</small>}
      <p className="note">{words.note}</p>
      {tools}
    </section>
  );
}

/** The design's card icons. */
const ICONS = {
  views: "M2 12Q12 -3 22 12Q12 27 2 12ZM15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12",
  interactions: "M12 21L3 12C-2 5 7 0 12 7C17 0 26 5 21 12Z",
  rate: "M5 19L19 5M9 6A3 3 0 1 1 3 6A3 3 0 1 1 9 6M21 18A3 3 0 1 1 15 18A3 3 0 1 1 21 18",
  articles: "M4 3H20V21H4ZM8 8H16M8 12H16M8 16H13",
};

function Scorecard({ sheet, numbers, onAudit }: { sheet: Sheet; numbers: ReturnType<typeof summary>; onAudit: (audited: Audited) => void }) {
  const words = sheet.copy.cards;
  const toArticles = () => document.getElementById("mentions")?.scrollIntoView({ behavior: "smooth", block: "start" });
  const cards: { key: keyof typeof ICONS; label: string; value: string; note: string; open: () => void }[] = [
    { key: "views", label: words.views, value: amount(sheet, numbers.views), note: format(words.viewsNote, { n: amount(sheet, numbers.postsWithViews), total: amount(sheet, numbers.posts) }), open: () => onAudit("views") },
    {
      key: "interactions",
      label: words.interactions,
      value: amount(sheet, numbers.interactions),
      note: numbers.externalPosts ? format(words.interactionsNote, { n: amount(sheet, numbers.externalInteractions) }) : words.interactionsPlain,
      open: () => onAudit("interactions"),
    },
    { key: "rate", label: words.rate, value: numbers.rate ? percent(sheet, numbers.rate.percent, 2) : sheet.copy.na, note: counted(sheet, words.rateNote, numbers.rate?.posts ?? 0), open: () => onAudit("rate") },
    { key: "articles", label: words.articles, value: amount(sheet, numbers.articles), note: counted(sheet, words.articlesNote, numbers.externalArticles), open: toArticles },
  ];
  return (
    <div className="stats big">
      {cards.map((card) => (
        <button type="button" className="cell" key={card.key} onClick={card.open}>
          <span>
            {card.label}
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={ICONS[card.key]} stroke="#ee5316" fill="none" strokeWidth="1.8" strokeLinejoin="round" />
            </svg>
          </span>
          <b>{card.value}</b>
          <small>{card.note}</small>
        </button>
      ))}
    </div>
  );
}

export function Overview({
  sheet,
  trend,
  onAudit,
  onExternal,
  onPublications,
  onNetwork,
}: {
  sheet: Sheet;
  trend: TrendPoint[];
  onAudit: (audited: Audited) => void;
  onExternal: () => void;
  onPublications: (channel: ImpactChannel | "") => void;
  onNetwork: () => void;
}) {
  const { copy, social, external, articles } = sheet;
  const numbers = summary(sheet.rows);
  const strip: [string, number | null][] = [
    [copy.strip.publications, numbers.publications],
    [copy.strip.mentions, numbers.mentions],
    [copy.strip.shares, numbers.shares],
    [copy.strip.reposts, numbers.reposts],
    [copy.strip.contributors, numbers.contributors],
  ];
  const publishers = unique(social.map((row) => row.publisher)).map((publisher) => ({ publisher, posts: social.filter((row) => row.publisher === publisher) }));
  return (
    <>
      <div className="strip">
        {strip.map(([label, value]) => (
          <div key={label}>
            <b>{amount(sheet, value)}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <Scorecard sheet={sheet} numbers={numbers} onAudit={onAudit} />
      <div className="trace line">
        <div>
          <b>{copy.trace.title[sheet.figures]}</b>
          <small>
            {[
              format(copy.trace.linked, { n: amount(sheet, social.filter((row) => row.url).length), total: amount(sheet, social.length) }),
              format(copy.trace.evidence, { n: amount(sheet, social.filter((row) => row.evidenceUrl).length) }),
              counted(sheet, copy.trace.articles, articles.filter((row) => row.url).length),
            ].join(" · ")}
          </small>
        </div>
        <button type="button" onClick={() => onAudit("interactions")}>
          {copy.trace.check} ↗
        </button>
      </div>
      <Charts sheet={sheet} trend={trend} onView={onPublications} />
      <div className="two lower">
        <section className="box">
          <div className="line">
            <h3>{copy.publisher.title}</h3>
            <small>{copy.publisher.metric}</small>
          </div>
          {publishers.map(({ publisher, posts }) => (
            <div className="row" key={publisher}>
              <div>
                <b>{publisher}</b>
                <small>
                  {counted(sheet, copy.profiles, profilesOf(posts))} · {counted(sheet, copy.posts, posts.length)}
                </small>
              </div>
              <b>{amount(sheet, total(posts, 0))}</b>
            </div>
          ))}
          {publishers.length ? null : <small>{copy.publisher.empty}</small>}
        </section>
        <NetworkSpot sheet={sheet} onView={onNetwork} />
      </div>
      <ArticleSection sheet={sheet} />
      <div className="box">
        <div className="line">
          <h3>{copy.external.title}</h3>
          <button type="button" onClick={onExternal}>
            {copy.external.explore} ↗
          </button>
        </div>
        <p>
          {format(copy.external.text, {
            posts: counted(sheet, copy.external.posts, external.length),
            profiles: counted(sheet, copy.profiles, profilesOf(external)),
            articles: counted(sheet, copy.external.articles, numbers.externalArticles),
          })}
        </p>
      </div>
      <p className="note">{copy.rateNote}</p>
      <div className="line posthead">
        <h2>{format(copy.list.title, { n: amount(sheet, social.length) })}</h2>
        <button type="button" onClick={() => onPublications("")}>
          {copy.list.filter} ↗
        </button>
      </div>
      <PublicationTable sheet={sheet} rows={social} />
    </>
  );
}
