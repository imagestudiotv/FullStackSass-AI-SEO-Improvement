import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";

import { absoluteShareUrl } from "@/lib/club/post-rules";
import { format } from "@/lib/i18n/format";
import { networkOf } from "@/lib/impact/calc";
import { impactPath } from "@/lib/impact/links";
import type { PublicReport } from "@/lib/impact/report";

import { ArticleSection } from "./article-section";
import { Overview } from "./overview";
import { NetworkSpot, PublicationTable, ReportHero, Stats, type ReportWords, type Sheet } from "./parts";
import { SourcesOnPaper } from "./sources";

/**
 * "Save full PDF" (docs/impact.md): the browser's own print window makes the
 * file, so there is no PDF library and nothing is sent anywhere. What prints
 * is not the open section but this copy of the whole report: every section,
 * every row, with the date, the reference and the live address on each page.
 *
 * The copy is made when it is first needed (the button, or Ctrl+P) and then
 * kept, hidden on the screen: phones report "printed" before they have read
 * the page.
 */
export function usePaper(): { ready: boolean; print: () => void } {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    let wasDark = false;
    const before = () => {
      flushSync(() => setReady(true));
      // Light text on white paper would vanish.
      wasDark = wasDark || root.classList.contains("dark");
      root.classList.remove("dark");
    };
    const after = () => {
      if (wasDark) root.classList.add("dark");
      wasDark = false;
    };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => {
      after();
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
    };
  }, []);
  const print = useCallback(() => {
    flushSync(() => setReady(true));
    const pictures = [...document.querySelectorAll<HTMLImageElement>("[data-impact-report] .paper img")];
    // A picture that does not load must not keep the window from opening.
    const loaded = Promise.allSettled(pictures.map((picture) => picture.decode()));
    void Promise.race([loaded, new Promise((resolve) => setTimeout(resolve, 2000))]).then(() => window.print());
  }, []);
  return { ready, print };
}

/** A text inside the page's CSS: quoted, and unable to end the string, the rule or the style element. */
export const cssText = (text: string) => `"${text.replace(/["\\<>\n\r\f]/g, (sign) => `\\${sign.charCodeAt(0).toString(16)} `)}"`;

export function Paper({ sheet, report, words }: { sheet: Sheet; report: PublicReport; words: ReportWords }) {
  const { copy, locale, social, external } = sheet;
  const paper: Sheet = { ...sheet, paper: true };
  const address = absoluteShareUrl(impactPath(locale, report.slug));
  const network = networkOf(social);
  const still = () => undefined;
  return (
    <div className="paper">
      {/*
        Only while this report is on the page: the rest of the site (header,
        footer, banners) is left out, and each page gets its reference and
        number. Browsers without margin boxes have both at the start and end.
      */}
      <style
        media="print"
        dangerouslySetInnerHTML={{
          __html: `@page{size:A4;margin:13mm 12mm 16mm;@bottom-left{content:${cssText(`${report.reference} · ${report.date} · ${address}`)};font:8pt Arial,sans-serif;color:#555}@bottom-right{content:counter(page) " / " counter(pages);font:8pt Arial,sans-serif;color:#555}}body *:not([data-impact-report]):not([data-impact-report] *):not(:has([data-impact-report])){display:none!important}html,body,body *:has([data-impact-report]){padding:0!important;margin:0!important;max-width:none!important;background:#fff!important}`,
        }}
      />
      <div className="papertop">
        <Image src="/images/repget-logo.png" alt="RepGet" width={142} height={36} loading="eager" />
        <b>{words.print.brand}</b>
        <span>
          {report.date} · {report.reference}
        </span>
      </div>
      <ReportHero report={report} copy={copy} figures={sheet.figures} />
      <p className="note">
        {words.print.live} <a href={address}>{address}</a>
      </p>
      <section>
        <h2 className="papersection">{copy.sections.overview}</h2>
        <Overview sheet={paper} trend={report.trend} onAudit={still} onExternal={still} onPublications={still} onNetwork={still} />
        <p className="note">{copy.rateNote}</p>
      </section>
      {(
        [
          ["external", external],
          ["publications", social],
          ["network", network],
        ] as const
      ).map(([section, rows]) => (
        <section key={section}>
          <h2 className="papersection">{copy.sections[section]}</h2>
          <p className="note">
            {copy.notes[section]}
            {section === "network" && rows.some((row) => row.source === "automatic") ? ` ${copy.notes.networkLive}` : null}
          </p>
          {section === "network" ? <NetworkSpot sheet={paper} feature /> : null}
          <Stats sheet={paper} rows={[...rows]} />
          <PublicationTable sheet={paper} rows={[...rows]} />
        </section>
      ))}
      <section>
        <h2 className="papersection">{copy.sections.press}</h2>
        <ArticleSection sheet={paper} printed />
      </section>
      <section>
        <SourcesOnPaper sheet={paper} date={report.date} />
      </section>
      <p className="note">
        {format(copy.legend[sheet.figures], { name: report.name })} {copy.legend.rest}
      </p>
      <p className="note closing">{format(words.print.closing, { date: report.date, reference: report.reference })}</p>
    </div>
  );
}
