import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import type { ReportRow } from "@/lib/impact/calc";
import { REPORT_SECTIONS, type ReportSection } from "@/lib/impact/config";
import { HORA_HISTORY, HORA_ROWS, HORA_SAMPLE } from "@/lib/impact/hora-sample";
import type { PublicReport } from "@/lib/impact/report";

vi.mock("next/image", () => ({ default: (props: { src: string; alt: string; className?: string }) => createElement("img", { src: props.src, alt: props.alt, className: props.className }) }));

import { csvRows, ImpactReport } from "./report";

/** The public report's sections as the reader gets them, with the design's own sample and with real figures. */
const sampleRows: ReportRow[] = HORA_ROWS.map((row, index) => ({
  id: `r${index}`,
  channel: row.channel,
  relationship: row.relationship,
  publisher: row.publisher,
  handle: null,
  title: row.title,
  url: row.url ?? null,
  evidenceUrl: null,
  recordedOn: "2026-12-18",
  counts: row.counts,
  source: "manual",
  backlink: false,
  credit: row.credit ?? false,
  summary: row.summary ?? null,
  original: row.original ?? null,
}));
const sample: PublicReport = {
  slug: "hora-sample",
  name: HORA_SAMPLE.name,
  subtitle: HORA_SAMPLE.subtitle,
  preparedBy: HORA_SAMPLE.preparedBy,
  reference: HORA_SAMPLE.reference,
  coverUrl: HORA_SAMPLE.cover,
  topic: HORA_SAMPLE.topic,
  sample: true,
  date: "2026-12-18",
  rows: sampleRows,
  trend: HORA_HISTORY.map(([day, views]) => ({ day, views })),
};
const post = (more: Partial<ReportRow>): ReportRow => ({ ...sampleRows[0], id: "n1", channel: "network", publisher: "Alpine Bakery", handle: "@alpine", title: "Fresh bread", url: "/post/1", source: "automatic", counts: [40, 3, 1, 0, 2], ...more });
const live: PublicReport = { ...sample, slug: "alpine", name: "Alpine", subtitle: null, preparedBy: "Alpine Bakery", sample: false, coverUrl: null, rows: [post({})], trend: [{ day: "2026-12-19", views: 40 }], date: "2026-12-19" };

const render = (report: PublicReport, start: ReportSection, locale: (typeof LOCALES)[number] = "en", preview = false) => renderToStaticMarkup(createElement(ImpactReport, { report, copy: IMPACT_COPY[locale], locale, start, preview }));
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replaceAll("&amp;", "&").replaceAll("&#x27;", "'").replace(/\s+/g, " ");

describe("the public Impact report", () => {
  it("shows the design's numbers on the overview", () => {
    const page = text(render(sample, "overview"));
    for (const part of [
      "HORA Arta care ne unește",
      "Dumitru Culiuc × Image Studio",
      "26 Publications 8 External mentions 1,690 Reported shares 3 Identified reposts 1 Contributors",
      "228,050 17 of 20 posts reporting",
      "16,124 3,554 from external posts",
      "6.81% 13 eligible social posts",
      "6 6 external articles",
      "0 of 20 social posts linked · 0 with supporting evidence · 6 article links",
      "20 posts · 20 profiles",
      "11.9%",
      "1,919 interactions",
      "395 interactions from 2 external posts.",
      "Owned 0 · External 6 · Partner 0",
      "6 external posts across 6 profiles. 6 external articles are listed under Article mentions.",
      "Publications (20)",
      "Report snapshot · 2026-12-18 · RGI-HORA-2026",
    ])
      expect(page, part).toContain(part);
  });

  it("says in every section that the sample is made up, in every language", () => {
    for (const locale of LOCALES)
      for (const section of REPORT_SECTIONS) {
        const html = render(sample, section, locale);
        expect(text(html)).toContain(IMPACT_COPY[locale].legend.sample.replace("{name}", "HORA"));
        expect(html).not.toMatch(/\{\w+\}/);
      }
  });

  it("never calls live numbers manual, or manual ones live", () => {
    expect(text(render(live, "sources"))).toContain("Live report · 2026-12-19");
    expect(text(render(live, "overview"))).toContain("Campaign report / Live figures");
    expect(text(render(live, "network"))).toContain("one person can count more than once");
    const manual: PublicReport = { ...live, rows: [post({ channel: "instagram", source: "manual", url: null })] };
    expect(text(render(manual, "sources"))).toContain("RepGet has not independently verified these counts");
    const mixed: PublicReport = { ...live, rows: [post({}), post({ id: "n2", channel: "instagram", source: "manual" })] };
    expect(text(render(mixed, "overview"))).toContain("Live and manually reported figures");
  });

  it("starts a new project's chart with one dot and says so", () => {
    const html = render(live, "overview");
    expect(html).not.toContain('class="curve"');
    expect(text(html)).toContain("The chart starts on 19 December 2026 and gains one point a day.");
    expect(render(sample, "overview")).toContain('class="curve"');
  });

  it("shows N/A for a number nobody gave, never 0", () => {
    const none: PublicReport = { ...live, rows: [post({ channel: "instagram", source: "manual", counts: [null, null, null, null, null] })], trend: [] };
    const page = text(render(none, "overview"));
    expect(page).toContain("Social views N/A");
    expect(page).toContain("Engagement rate N/A");
    expect(text(render(sample, "publications"))).toMatch(/Watch the making of HORA .*?N\/A N\/A N\/A N\/A N\/A/);
  });

  it("works with no publications at all", () => {
    for (const section of REPORT_SECTIONS) expect(render({ ...live, rows: [], trend: [] }, section)).toContain("RepGet Impact");
  });

  it("lists what is in a number and what is left out, with the reason", () => {
    const page = text(render(sample, "sources"));
    expect(page).toContain("Campaign · Interactions 16,124");
    expect(page).toContain("19 of 20 posts included · 1 excluded");
    expect(page).toContain("Excluded No interaction counts");
    expect(page).toContain("Demo · No post URL");
  });

  it("keeps the round 2 buttons out instead of dead", () => {
    for (const section of REPORT_SECTIONS) expect(text(render(sample, section))).not.toMatch(/Check report|Save full PDF|Discover RepGet Impact/);
  });

  it("gives each section its own address and marks the open one", () => {
    const html = render(sample, "press", "it");
    expect(html).toContain('href="/it/impact/hora-sample?section=sources"');
    expect(html).toMatch(/href="\/it\/impact\/hora-sample\?section=press" class="on" aria-current="page"/);
  });

  it("passes no endorsement on to the pages it links", () => {
    for (const link of render(sample, "press").match(/<a [^>]*target="_blank"[^>]*>/g) ?? []) expect(link).toContain('rel="nofollow noopener noreferrer"');
  });

  it("exports the selection with empty cells for unknown numbers and absolute addresses", () => {
    const rows = csvRows({ copy: IMPACT_COPY.en, topic: "bread", figures: "mixed" }, [post({ counts: [40, null, 1, 0, 2] })]);
    expect(rows[0]).toHaveLength(15);
    expect(rows[1]).toEqual(["bread", "Automatic", "https://www.repget.com/post/1", "RepGet Network", "Fresh bread", "Alpine Bakery", "@alpine", "Owned", null, 40, null, 1, 0, 2, "2026-12-18"]);
  });

  it("tells an administrator the pages are still closed", () => {
    expect(text(render(live, "overview", "en", true))).toContain("RepGet Impact is switched off.");
    expect(text(render(live, "overview"))).not.toContain("switched off");
  });
});
