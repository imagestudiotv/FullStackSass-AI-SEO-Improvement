"use client";

import Link from "next/link";
import { useRef, useState, type MouseEvent } from "react";

import { ArticleClicks } from "@/components/impact/article-clicks";
import { absoluteShareUrl } from "@/lib/club/post-rules";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import type { FeedbackCopy } from "@/lib/feedback/copy";
import type { ImpactCopy } from "@/lib/i18n/impact";
import type { SuggestCopy } from "@/lib/i18n/impact-suggest";
import { articlesOf, externalOf, figuresOf, METRICS, networkOf, socialOf, unique, type Audited, type ReportRow } from "@/lib/impact/calc";
import { REPORT_SECTIONS, type ImpactChannel, type ImpactRelationship, type ReportSection } from "@/lib/impact/config";
import { csvText } from "@/lib/impact/csv";
import { impactPath } from "@/lib/impact/links";
import { impactHomePath, verifyPath } from "@/lib/impact/page-links";
import type { PublicReport } from "@/lib/impact/report";

import { ArticleSection } from "./article-section";
import { ReportAsks } from "./report-asks";
import { Overview } from "./overview";
import { Paper, usePaper } from "./paper";
import { channelName, NetworkSpot, PublicationTable, ReportHero, Select, Stats, type ReportWords, type Sheet } from "./parts";
import { Sources } from "./sources";

import "./impact.css";

/**
 * A project's public report (design RepGet-Impact-Public-v11, "Campaign
 * report"). The server sends what is public (lib/impact/report.ts); every
 * number on the page is worked out here from those rows by the same pure
 * functions the tests and the daily totals use. Each section has its own
 * address (?section=), so a link to one opens it. "Save full PDF" prints all
 * of them, whichever is open (./paper.tsx).
 */

type Filters = { channel: ImpactChannel | ""; publisher: string; relationship: ImpactRelationship | "" };
const NO_FILTERS: Filters = { channel: "", publisher: "", relationship: "" };

/** The rows on screen as a table for a spreadsheet; a number that is not known stays empty. */
export function csvRows({ copy, topic, figures }: Pick<Sheet, "copy" | "topic" | "figures">, rows: readonly ReportRow[]): (string | number | null)[][] {
  const head = copy.csv;
  return [
    [head.topic, head.source, head.url, head.channel, head.title, head.publisher, head.profile, head.relationship, copy.table.original, ...METRICS.map((metric) => copy.metrics[metric]), copy.sources.recorded],
    ...rows.map((row) => [
      topic,
      copy.sources.source[figures === "sample" ? "sample" : row.source],
      row.url ? absoluteShareUrl(row.url) : null,
      channelName(copy, row.channel),
      row.title,
      row.publisher,
      row.handle,
      copy.relationships[row.relationship],
      row.original,
      ...row.counts,
      row.recordedOn,
    ]),
  ];
}

function download(name: string, text: string) {
  const href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 2000);
}

/** External engagement, Publications and RepGet Network: filters, totals and the list. */
function PostsSection({
  sheet,
  section,
  rows,
  filters,
  onFilters,
  onCsv,
}: {
  sheet: Sheet;
  section: "external" | "publications" | "network";
  rows: ReportRow[];
  filters: Filters;
  onFilters: (filters: Filters) => void;
  onCsv: (rows: ReportRow[]) => void;
}) {
  const { copy } = sheet;
  const words = copy.filters;
  const shown = rows.filter((row) => (!filters.channel || row.channel === filters.channel) && (!filters.publisher || row.publisher === filters.publisher) && (!filters.relationship || row.relationship === filters.relationship));
  const live = section === "network" && rows.some((row) => row.source === "automatic");
  const channels = unique(rows.map((row) => row.channel)).map((channel) => [channel, channelName(copy, channel)] as const);
  const publishers = unique(rows.map((row) => row.publisher)).map((publisher) => [publisher, publisher] as const);
  const relationships = unique(rows.map((row) => row.relationship)).map((relationship) => [relationship, copy.relationships[relationship]] as const);
  return (
    <>
      {section === "network" ? <NetworkSpot sheet={sheet} feature /> : null}
      <h2>{copy.sections[section]}</h2>
      <p className="note">
        {copy.notes[section]}
        {live ? ` ${copy.notes.networkLive}` : null}
      </p>
      <div className="by">
        {section === "network" ? null : <Select<ImpactChannel | ""> label={words.channel} value={filters.channel} options={[["", words.channel], ...channels]} onChange={(channel) => onFilters({ ...filters, channel })} />}
        <Select<string> label={words.publisher} value={filters.publisher} options={[["", words.publisher], ...publishers]} onChange={(publisher) => onFilters({ ...filters, publisher })} />
        <Select<ImpactRelationship | ""> label={words.relationship} value={filters.relationship} options={[["", words.relationship], ...relationships]} onChange={(relationship) => onFilters({ ...filters, relationship })} />
        <button type="button" onClick={() => onFilters(NO_FILTERS)}>
          {words.reset}
        </button>
        {shown.length ? (
          <button type="button" onClick={() => onCsv(shown)}>
            {words.csv}
          </button>
        ) : null}
      </div>
      <Stats sheet={sheet} rows={shown} />
      <PublicationTable sheet={sheet} rows={shown} />
    </>
  );
}

/** `asks`: the words of "Suggest a publication" and "Send feedback"; without them neither is shown. */
export function ImpactReport({ report, copy, words, locale, start, preview, asks }: { report: PublicReport; copy: ImpactCopy; words: ReportWords; locale: Locale; start: ReportSection; preview: boolean; asks?: { words: SuggestCopy["report"]; feedback: FeedbackCopy } }) {
  const paper = usePaper();
  const tabs = useRef<HTMLElement>(null);
  const [section, setSection] = useState<ReportSection>(start);
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [audited, setAudited] = useState<Audited>("interactions");
  const { rows } = report;
  const social = socialOf(rows);
  const figures = figuresOf(rows, report.sample);
  const sheet: Sheet = { copy, locale, name: report.name, topic: report.topic, figures, rows, social, external: externalOf(rows), articles: articlesOf(rows).sort((a, b) => Number(b.featured ?? false) - Number(a.featured ?? false)) };

  /** Opens a section with its filters as new. `jump`: from further down the page, so its start comes into view. */
  const open = (next: ReportSection, { jump = true, channel = "" }: { jump?: boolean; channel?: ImpactChannel | "" } = {}) => {
    setSection(next);
    setFilters({ ...NO_FILTERS, channel });
    window.history.replaceState(null, "", impactPath(locale, report.slug, next));
    if (jump) tabs.current?.scrollIntoView({ block: "start" });
  };
  const audit = (next: Audited) => {
    setAudited(next);
    open("sources");
  };
  const saveCsv = (selection: ReportRow[]) => download(`${report.slug}-${report.date}.csv`, csvText(csvRows(sheet, selection)));
  const onTab = (event: MouseEvent<HTMLAnchorElement>, next: ReportSection) => {
    // A new tab or window opens the section by its address.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setAudited("interactions");
    open(next, { jump: false });
  };

  return (
    <div className={`rgi${paper.ready ? " onPaper" : ""}`} data-impact-report="">
      {paper.ready ? <Paper sheet={sheet} report={report} words={words} /> : null}
      <div className="wrap">
        {preview ? (
          <p className="preview" role="status">
            {copy.preview}
          </p>
        ) : null}
        {report.ownerOnly ? (
          <p className="preview" role="status">
            {copy.ownerOnly}
          </p>
        ) : null}
        <ArticleClicks rows={sheet.articles} />
        <div className="reportbar">
          <div className="by">
            <b>RepGet Impact</b>
            <small>{copy.bar}</small>
          </div>
          <div className="actions">
            {/* A lookup is counted per visitor, so it is not made in advance. */}
            <Link className="btn" href={verifyPath(locale, report.reference)} prefetch={false}>
              {words.bar.check}
            </Link>
            <button type="button" title={words.pdfNote} onClick={paper.print}>
              {words.bar.pdf}
            </button>
          </div>
        </div>
        <ReportHero report={report} copy={copy} figures={figures} />
        <nav className="tabs" aria-label={copy.sectionsLabel} ref={tabs}>
          {REPORT_SECTIONS.map((key) => (
            <a key={key} href={impactPath(locale, report.slug, key)} className={key === section ? "on" : undefined} aria-current={key === section ? "page" : undefined} onClick={(event) => onTab(event, key)}>
              {copy.sections[key]}
            </a>
          ))}
          {/* Daniel, 23 Dec 2026. A preview before publishing takes no suggestions: nobody else can read it yet. */}
          {asks ? <ReportAsks slug={report.slug} sample={report.sample || Boolean(report.ownerOnly)} words={asks.words} feedback={asks.feedback} locale={locale} /> : null}
        </nav>
        {section === "overview" ? (
          <Overview sheet={sheet} trend={report.trend} onAudit={audit} onExternal={() => open("external")} onPublications={(channel) => open("publications", { channel })} onNetwork={() => open("network")} />
        ) : null}
        {section === "external" || section === "publications" || section === "network" ? (
          <PostsSection sheet={sheet} section={section} rows={section === "external" ? sheet.external : section === "network" ? networkOf(social) : social} filters={filters} onFilters={setFilters} onCsv={saveCsv} />
        ) : null}
        {section === "press" ? (
          <ArticleSection
            sheet={sheet}
            tools={
              sheet.articles.length ? (
                <button type="button" onClick={() => saveCsv(sheet.articles)}>
                  {copy.filters.csv}
                </button>
              ) : null
            }
          />
        ) : null}
        {section === "sources" ? <Sources key={audited} sheet={sheet} date={report.date} start={audited} /> : null}
        <p className="note">
          {format(copy.legend[figures], { name: report.name })} {copy.legend.rest} {words.pdfNote}
        </p>
        <div className="foot">
          <Link className="footnav" href={impactHomePath(locale)}>
            {words.bar.discover} ↗
          </Link>
          <span>
            {report.sample ? copy.foot.snapshot : copy.foot.live} · {report.date} · {report.reference}
          </span>
          <b>RepGet Impact</b>
        </div>
      </div>
    </div>
  );
}
