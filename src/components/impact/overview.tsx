"use client";

import { format } from "@/lib/i18n/format";
import { profilesOf, summary, total, unique, type Audited } from "@/lib/impact/calc";
import type { TrendPoint } from "@/lib/impact/chart";
import type { ImpactChannel } from "@/lib/impact/config";

import { ArticleSection } from "./article-section";
import { Charts } from "./charts";
import { amount, counted, NetworkSpot, percent, PublicationTable, type Sheet } from "./parts";

/** The report's Overview (design overview, scorecard, evidenceSummary, byPublisher). */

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
      {/* The counts row, just above "By publisher" (client, 22 Dec 2026: the social proof - views, interactions - first). */}
      <div className="strip">
        {strip.map(([label, value]) => (
          <div key={label}>
            <b>{amount(sheet, value)}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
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
      {/* The PDF has a section of its own for each of these. */}
      {sheet.paper ? null : (
        <>
          <ArticleSection sheet={sheet} id="mentions" />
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
      )}
    </>
  );
}
