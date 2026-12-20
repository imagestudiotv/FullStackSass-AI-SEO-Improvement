import "server-only";

import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";

import type { Locale } from "@/lib/i18n/config";
import { formatNumber } from "@/lib/i18n/format";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { IMPACT_PAGES_COPY } from "@/lib/i18n/impact-pages";
import { articlesOf, countsForRate, figuresOf, socialOf } from "@/lib/impact/calc";
import { impactPath } from "@/lib/impact/links";
import { verifyPath } from "@/lib/impact/page-links";
import { checkReference, type CheckResult } from "@/lib/impact/public-pages";
import type { PublicReport } from "@/lib/impact/report";
import { SAMPLE_REFERENCE } from "@/lib/impact/sample-report";
import { impactAccess, requireImpact } from "@/lib/impact/switch";
import { visitorKey } from "@/lib/visitor-key";

import { ImpactBar, ImpactFoot, NOT_FOUND_METADATA, Preview } from "./page-parts";
import { barOf } from "./report-page";

import "./impact.css";
import "./pages.css";

/**
 * /impact/verify: "Check a report" (design RepGet-Impact-Public-v11,
 * verification). A reference leads to the live report and to what a reader
 * can check on it. It proves no more than that, and the page says so: not
 * that a PDF is unchanged, nor that a typed-in number is right. A private
 * report's reference gets the same answer as one that does not exist.
 */

export type VerifySearch = { report?: string | string[] };

export async function verifyMetadata(locale: Locale): Promise<Metadata> {
  if (!(await impactAccess()).open) return NOT_FOUND_METADATA;
  const copy = IMPACT_PAGES_COPY[locale].verify;
  // A form with somebody's answer on it: useful to people, nothing for a search engine.
  return { title: { absolute: copy.metaTitle }, description: copy.metaDescription, robots: { index: false, follow: true } };
}

function Found({ report, locale }: { report: PublicReport; locale: Locale }) {
  const copy = IMPACT_PAGES_COPY[locale].verify;
  const social = socialOf(report.rows);
  const of = (n: number) => `${formatNumber(n, locale)} / ${formatNumber(social.length, locale)}`;
  const counted = social.filter((row) => row.source === "automatic").length;
  const facts: [string, string][] = [
    [copy.articles, formatNumber(articlesOf(report.rows).filter((row) => row.url).length, locale)],
    [copy.linked, of(social.filter((row) => row.url).length)],
    ...(counted ? [[copy.counted, of(counted)] as [string, string]] : []),
    [copy.evidence, of(social.filter((row) => row.evidenceUrl).length)],
    [copy.rate, of(social.filter(countsForRate).length)],
  ];
  return (
    <div>
      <span className="stamp">
        {copy.stamp[figuresOf(report.rows, report.sample)]} · {copy.unverified}
      </span>
      <h3>{[report.name, report.subtitle].filter(Boolean).join(" • ")}</h3>
      <small>
        {report.preparedBy} · {report.date}
      </small>
      {facts.map(([label, value]) => (
        <div className="row" key={label}>
          <span>{label}</span>
          <b>{value}</b>
        </div>
      ))}
      <div className="actions">
        <Link className="dark" href={impactPath(locale, report.slug, "sources")}>
          {copy.sources} ↗
        </Link>
        <Link className="btn" href={impactPath(locale, report.slug, "press")}>
          {copy.coverage}
        </Link>
      </div>
    </div>
  );
}

export async function VerifyPage({ locale, search }: { locale: Locale; search: VerifySearch }) {
  const { preview } = await requireImpact();
  const copy = IMPACT_PAGES_COPY[locale].verify;
  const asked = (Array.isArray(search.report) ? search.report[0] : (search.report ?? "")).trim().slice(0, 80);
  const result: CheckResult | null = asked ? await checkReference(asked, visitorKey(await headers())) : null;
  const report = result?.state === "found" ? result.report : null;
  return (
    <>
      {preview ? <Preview locale={locale} /> : null}
      <ImpactBar locale={locale} here="verify" report={report && (await barOf(report, locale))} />
      <div className="rgi">
        <div className="wrap">
          <div className="intro">
            <div className="over">{copy.eyebrow}</div>
            <h1>{copy.title}</h1>
            <p>{copy.intro}</p>
          </div>
          <div className="subgrid">
            <section className="verifyPanel">
              <div className="line">
                <h2>{copy.reference}</h2>
                <small>{copy.scope}</small>
              </div>
              <form className="checkid" action={verifyPath(locale)} method="get">
                <input key={asked} name="report" aria-label={copy.reference} placeholder="RGI-NAME-2026" defaultValue={asked} required maxLength={80} autoCapitalize="characters" autoComplete="off" spellCheck={false} />
                <button type="submit" className="dark">
                  {copy.button}
                </button>
              </form>
              {result ? (
                <p role="status">{result.state === "found" ? copy.found : copy[result.state]}</p>
              ) : (
                <p>
                  <Link href={verifyPath(locale, SAMPLE_REFERENCE)} prefetch={false}>
                    {copy.example} ↗
                  </Link>
                </p>
              )}
              {report ? <Found report={report} locale={locale} /> : null}
            </section>
            <aside className="verifyPanel">
              <h3>{copy.what}</h3>
              <p>{copy.whatText}</p>
              <div className="noteBox">{copy.limits}</div>
              {report ? (
                <div className="actions">
                  <Link className="btn" href={impactPath(locale, report.slug)}>
                    {copy.report} ↗
                  </Link>
                </div>
              ) : null}
            </aside>
          </div>
          {report?.sample ? <p className="note">{IMPACT_COPY[locale].legend.sample.replace("{name}", report.name)}</p> : null}
          <ImpactFoot locale={locale}>{report ? `${report.date} · ${report.reference}` : null}</ImpactFoot>
        </div>
      </div>
    </>
  );
}
