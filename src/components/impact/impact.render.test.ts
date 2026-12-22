import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { IMPACT_PAGES_COPY } from "@/lib/i18n/impact-pages";
import { articlesOf, externalOf, figuresOf, socialOf, type ReportRow } from "@/lib/impact/calc";
import { REPORT_SECTIONS, type ReportSection } from "@/lib/impact/config";
import { HORA_HISTORY, HORA_ROWS, HORA_SAMPLE } from "@/lib/impact/hora-sample";
import type { PublicReport } from "@/lib/impact/report";

vi.mock("next/image", () => ({ default: (props: { src: string; alt: string; className?: string }) => createElement("img", { src: props.src, alt: props.alt, className: props.className }) }));

vi.mock("next/link", () => ({ default: ({ href, children, prefetch: _prefetch, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => createElement("a", { href, ...rest }, children) }));

import { cssText, Paper } from "./paper";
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

const render = (report: PublicReport, start: ReportSection, locale: (typeof LOCALES)[number] = "en", preview = false) => renderToStaticMarkup(createElement(ImpactReport, { report, copy: IMPACT_COPY[locale], words: IMPACT_PAGES_COPY[locale], locale, start, preview }));
/** The copy the PDF is made of. */
const printed = (report: PublicReport, locale: (typeof LOCALES)[number] = "en") => {
  const { name, topic, rows } = report;
  const sheet = { copy: IMPACT_COPY[locale], locale, name, topic, figures: figuresOf(rows, report.sample), rows, social: socialOf(rows), external: externalOf(rows), articles: articlesOf(rows) };
  return renderToStaticMarkup(createElement(Paper, { sheet, report, words: IMPACT_PAGES_COPY[locale] }));
};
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
      "6 External engagement: 6",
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

  it.each(LOCALES)("%s: shows the social figures first and the counts row just above By publisher (client, 22 Dec 2026)", (locale) => {
    const html = render(sample, "overview", locale);
    const copy = IMPACT_COPY[locale];
    const at = (needle: string) => {
      const index = html.indexOf(needle);
      expect(index, needle).toBeGreaterThan(-1);
      return index;
    };
    const cards = at(`>${copy.cards.views}`);
    const strip = at('class="strip"');
    const publisher = at(`>${copy.publisher.title}<`);
    expect(cards).toBeLessThan(strip);
    expect(strip).toBeLessThan(publisher);
    expect(html.slice(strip, publisher)).toContain(copy.strip.publications);
  });

  it("says in every section that the sample is made up, in every language", () => {
    for (const locale of LOCALES)
      for (const section of REPORT_SECTIONS) {
        const html = render(sample, section, locale);
        expect(text(html)).toContain(IMPACT_COPY[locale].legend.sample.replace("{name}", "HORA"));
        expect(html).not.toMatch(/\{\w+\}/);
      }
  });

  it("puts the featured articles first and marks them", () => {
    const article = (id: string, title: string, featured: boolean) => post({ id, channel: "article", relationship: "owned", title, url: `https://news.example/${id}`, source: "manual", counts: [null, null, null, null, null], featured });
    const report: PublicReport = { ...live, rows: [article("a1", "Older story", false), article("a2", "Chosen story", true)] };
    const page = text(render(report, "press"));
    expect(page.indexOf("Chosen story")).toBeGreaterThan(-1);
    expect(page.indexOf("Chosen story")).toBeLessThan(page.indexOf("Older story"));
    expect(page).toContain("★ Featured");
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

  it("has the bar's buttons in every section: the check of this report, and the PDF with what the browser will ask", () => {
    for (const section of REPORT_SECTIONS) {
      const html = render(sample, section, "it");
      expect(html).toContain('href="/it/impact/verify?report=RGI-HORA-2026"');
      expect(html).toContain(`>${IMPACT_PAGES_COPY.it.bar.pdf}</button>`);
      expect(text(html)).toContain(IMPACT_PAGES_COPY.it.pdfNote);
      expect(html).toContain('href="/it/impact"');
    }
  });

  it("makes the printed copy only when somebody prints", () => {
    expect(render(sample, "overview")).not.toContain('class="paper"');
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

describe("the PDF", () => {
  it("holds every section and every shared row, whatever is open on the screen", () => {
    const page = text(printed(sample));
    for (const name of Object.values(IMPACT_COPY.en.sections)) expect(page, name).toContain(name);
    const { social, external, articles } = { social: socialOf(sample.rows), external: externalOf(sample.rows), articles: articlesOf(sample.rows) };
    const times = (title: string) => page.split(title).length - 1;
    // Publications and Sources list every post; External engagement and RepGet Network list theirs again.
    for (const row of social) expect(times(row.title), row.title).toBeGreaterThanOrEqual(2 + (external.includes(row) ? 1 : 0) + (row.channel === "network" ? 1 : 0));
    for (const row of articles) {
      expect(page).toContain(row.title);
      expect(page).toContain(row.url!);
    }
  });

  it("works out all three numbers and gives the reason for every post left out", () => {
    const page = text(printed(sample));
    expect(page).toContain("Social views 228,050 17 of 20 posts included · 3 excluded");
    expect(page).toContain("Interactions 16,124 19 of 20 posts included · 1 excluded");
    expect(page).toContain("Engagement rate 6.81% 13 of 20 posts included · 7 excluded");
    expect(page).toMatch(/Watch the making of HORA .{0,200}Excluded No interaction counts Excluded Repost/);
  });

  it("carries the date, the reference and the live address, in every language", () => {
    for (const locale of LOCALES) {
      const html = printed(sample, locale);
      const page = text(html);
      const address = `https://www.repget.com${locale === "en" ? "" : `/${locale}`}/impact/hora-sample`;
      expect(page).toContain("2026-12-18 · RGI-HORA-2026");
      expect(page).toContain(address);
      // On each page, beside its number.
      expect(html).toContain("@bottom-left{content:");
      expect(html).toContain("counter(page)");
      expect(page).toContain(IMPACT_COPY[locale].legend.sample.replace("{name}", "HORA"));
      expect(page).not.toMatch(/\{\w+\}/);
    }
  });

  it("works with no publications at all", () => {
    expect(text(printed({ ...live, rows: [], trend: [] }))).toContain("No publications in this selection.");
  });

  it("lets no text of a report out of the page's styles", () => {
    expect(cssText('a"}</style><script>')).toBe('"a\\22 }\\3c /style\\3e \\3c script\\3e "');
    expect(cssText("a\\b\nc")).toBe('"a\\5c b\\a c"');
  });
});
