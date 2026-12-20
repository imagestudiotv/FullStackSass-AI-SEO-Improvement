import Image from "next/image";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { feedPath } from "@/lib/club/links";
import { topicPath } from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber, intlTag, plural } from "@/lib/i18n/format";
import type { ImpactCopy } from "@/lib/i18n/impact";
import type { ImpactPagesCopy } from "@/lib/i18n/impact-pages";
import { externalOf, interactions, METRICS, networkOf, networkShare, profilesOf, total, type Figures, type ReportRow } from "@/lib/impact/calc";
import { CHANNEL_LOOK, type ImpactChannel } from "@/lib/impact/config";
import type { PublicReport } from "@/lib/impact/report";

/**
 * The pieces the report's sections share (design RepGet-Impact-Public-v11: n,
 * link, stats, metrics, table, networkShow). No "use client": the portfolio,
 * the topic page and the landing page use some of them on the server.
 */

/** What every section needs: the report's words, language and numbers. */
export type Sheet = {
  copy: ImpactCopy;
  locale: Locale;
  name: string;
  topic: string | null;
  figures: Figures;
  rows: ReportRow[];
  social: ReportRow[];
  external: ReportRow[];
  articles: ReportRow[];
  /** The copy for the PDF: nothing to press, and its pictures are loaded before it prints. */
  paper?: boolean;
};

/** The words of the bar, the PDF and the foot (lib/i18n/impact-pages.ts). */
export type ReportWords = Pick<ImpactPagesCopy, "bar" | "print" | "pdfNote">;

type Reader = Pick<Sheet, "copy" | "locale">;

/** A number in the reader's language; N/A when it is not known. */
export const amount = ({ copy, locale }: Reader, value: number | null) => (value === null ? copy.na : formatNumber(value, locale));

export const percent = ({ locale }: Reader, value: number, digits: number) => `${value.toLocaleString(intlTag(locale), { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`;

/** A count with its noun, with the number's separators: "1,919 interactions". */
export const counted = ({ locale }: Reader, template: string, count: number, values: Record<string, string | number> = {}) =>
  plural(template.replaceAll("{count}", "{shown}"), count, { ...values, shown: formatNumber(count, locale) });

/** A label inside a sentence. German nouns keep their capital letter. */
export const inSentence = ({ locale }: Reader, text: string) => (locale === "de" ? text : text.toLocaleLowerCase(intlTag(locale)));

export const channelName = (copy: ImpactCopy, channel: ImpactChannel) => (channel === "article" || channel === "other" ? copy.channels[channel] : CHANNEL_LOOK[channel].name);

/** A publication's title, leading to it when its address is known. Somebody else's page: no endorsement passed on. */
export function Title({ row }: { row: ReportRow }) {
  if (!row.url) return row.title;
  return (
    <a href={row.url} target="_blank" rel="nofollow noopener noreferrer">
      {row.title}{"\u00a0"}↗
    </a>
  );
}

/** The report's dark head, on its own cover. */
export function ReportHero({ report, copy, figures }: { report: PublicReport; copy: ImpactCopy; figures: Sheet["figures"] }) {
  return (
    <section className={`hero${report.coverUrl ? " art" : ""}`} style={report.coverUrl ? ({ "--photo": `url("${report.coverUrl}")` } as CSSProperties) : undefined}>
      <small>{format(copy.eyebrow[figures], { name: report.name })}</small>
      <h1>
        {report.name} {report.subtitle ? <em>{report.subtitle}</em> : null}
      </h1>
      <p>{report.preparedBy}</p>
    </section>
  );
}

export function Stats({ sheet, rows }: { sheet: Sheet; rows: ReportRow[] }) {
  const words = sheet.copy.stats;
  const numbers: [string, number | null][] = [
    [words.posts, rows.length],
    [words.views, total(rows, 0)],
    [words.interactions, interactions(rows)],
    [words.shares, total(rows, 3)],
  ];
  return (
    <div className="stats">
      {numbers.map(([label, value]) => (
        <div className="cell" key={label}>
          <span>{label}</span>
          <b>{amount(sheet, value)}</b>
        </div>
      ))}
    </div>
  );
}

export function PublicationTable({ sheet, rows }: { sheet: Sheet; rows: ReportRow[] }) {
  const { copy } = sheet;
  return (
    <div className="box scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">{copy.table.publication}</th>
            {METRICS.map((metric) => (
              <th scope="col" key={metric}>
                {copy.metrics[metric]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <td>
                <b>
                  <Title row={row} />
                </b>
                <small>{[channelName(copy, row.channel), row.publisher, row.handle].filter(Boolean).join(" · ")}</small>
                <small>
                  {copy.relationships[row.relationship]} · {row.recordedOn}
                </small>
                {row.original ? (
                  <small>
                    {copy.table.original} · {row.original}
                  </small>
                ) : null}
              </td>
              {row.counts.map((value, index) => (
                <td key={METRICS[index]}>{amount(sheet, value)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length ? null : <p>{copy.table.empty}</p>}
    </div>
  );
}

export function Select<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void }) {
  return (
    <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value as T)}>
      {options.map(([key, text]) => (
        <option key={key} value={key}>
          {text}
        </option>
      ))}
    </select>
  );
}

/** RepGet Network's part of the report. `feature`: across the top of its own section, without "View posts". */
export function NetworkSpot({ sheet, feature = false, onView }: { sheet: Sheet; feature?: boolean; onView?: () => void }) {
  const { copy, locale, topic } = sheet;
  const words = copy.spot;
  const posts = networkOf(sheet.social);
  const outside = externalOf(posts);
  const count = interactions(posts);
  const share = networkShare(sheet.social);
  const numbers: [string, number | null][] = [
    [words.views, total(posts, 0)],
    [words.posts, posts.length],
    [words.profiles, profilesOf(posts)],
  ];
  let insight: ReactNode = words.none;
  if (outside.length) insight = counted(sheet, words.external, outside.length, { n: amount(sheet, interactions(outside)) });
  else if (posts.length) insight = words.included;
  return (
    <section className={`networkSpot${feature ? " feature" : ""}`}>
      <div className="spotHead">
        <Link href={feedPath(locale)} aria-label="RepGet Network">
          <Image className="rglogo day" src="/images/repget-logo.png" alt="" width={142} height={36} loading={sheet.paper ? "eager" : "lazy"} />
          {sheet.paper ? null : <Image className="rglogo night" src="/images/repget-logo-light.png" alt="" width={142} height={36} />}
        </Link>
        <strong>RepGet Network</strong>
      </div>
      <div className="spotCore">
        <div className="ring">
          {/* Drawn, not a gradient: a PDF keeps it. */}
          <svg viewBox="0 0 88 88" aria-hidden="true">
            <circle cx="44" cy="44" r="40" />
            {share ? <circle className="part" cx="44" cy="44" r="40" pathLength={100} strokeDasharray={`${share} 100`} transform="rotate(-90 44 44)" /> : null}
          </svg>
          <b>{share === null ? copy.na : percent(sheet, share, 1)}</b>
        </div>
        <div className="spotStory">
          <strong>{count === null ? words.discover : counted(sheet, words.interactions, count)}</strong>
          <small>{share === null ? words.invite : words.share}</small>
        </div>
      </div>
      <div className="spotNumbers">
        {numbers.map(([label, value]) => (
          <div key={label}>
            <b>{amount(sheet, value)}</b>
            <small>{label}</small>
          </div>
        ))}
      </div>
      <p className="insight">{insight}</p>
      <div className="spotFoot">
        <Link href={topic ? topicPath(locale, topic) : feedPath(locale)}>{words.explore} ↗</Link>
        {onView && posts.length ? (
          <button type="button" onClick={onView}>
            {words.view}
          </button>
        ) : null}
      </div>
    </section>
  );
}
