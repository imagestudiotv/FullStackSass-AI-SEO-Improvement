import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES, type Locale } from "@/lib/i18n/config";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { MANAGE_COPY } from "@/lib/i18n/impact-manage";
import { IMPACT_PAGES_COPY } from "@/lib/i18n/impact-pages";
import { CONNECTED_CHANNELS } from "@/lib/impact/calc";
import { HORA_HISTORY, HORA_ROWS, HORA_SAMPLE } from "@/lib/impact/hora-sample";
import { publicRowsOf, type ManageProject, type ManageRow } from "@/lib/impact/manage-types";

vi.mock("next/image", () => ({ default: (props: { src: string; alt: string }) => createElement("img", { src: props.src, alt: props.alt }) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => {}, refresh: () => {}, replace: () => {} }) }));
vi.mock("@/lib/impact/manage-actions", () => new Proxy({}, { get: (_, key) => (key === "then" ? undefined : () => Promise.resolve({ ok: true })), has: () => true }));

import { ImpactReport } from "../report";

import { briefText, csvTable, handoutHtml, publicHtml } from "./exports";
import { TABS, type Tab } from "./tabs";
import { connectedSaid, type ConnectedLinks } from "./shared";
import { ImpactWorkspace } from "./workspace";

const row = (more: Partial<ManageRow>): ManageRow => ({
  id: "r",
  recordId: "r",
  networkPostId: null,
  own: false,
  approval: "approved",
  inReport: true,
  evidence: null,
  evidenceUrl: null,
  shareEvidence: false,
  originalId: null,
  original: null,
  featured: false,
  destinationUrl: null,
  trackedOn: null,
  language: null,
  workspaceClicks: 0,
  reportClicks: 0,
  checkedAt: null,
  createdAt: "2026-12-18T10:00:00.000Z",
  channel: "instagram",
  relationship: "owned",
  publisher: "Alpine Bakery",
  handle: null,
  title: "Fresh bread",
  url: "https://example.com/p/1",
  recordedOn: "2026-12-18",
  counts: [null, null, null, null, null],
  source: "manual",
  backlink: false,
  credit: false,
  summary: null,
  ...more,
});

/** The design's own sample, as the dashboard holds it. */
const rows = HORA_ROWS.map((sample, index) =>
  row({ id: `r${index}`, recordId: `r${index}`, channel: sample.channel, relationship: sample.relationship, publisher: sample.publisher, title: sample.title, url: sample.url ?? null, counts: sample.counts, credit: sample.credit ?? false, summary: sample.summary ?? null, original: sample.original ?? null }),
).map((one, _, all) => ({ ...one, originalId: one.original ? (all.find((other) => other.title === one.original)?.recordId ?? null) : null }));

const project: ManageProject = {
  id: "p1",
  slug: "hora-sample",
  name: HORA_SAMPLE.name,
  subtitle: HORA_SAMPLE.subtitle,
  preparedBy: HORA_SAMPLE.preparedBy,
  reference: HORA_SAMPLE.reference,
  coverUrl: HORA_SAMPLE.cover,
  topic: HORA_SAMPLE.topic,
  isPublic: true,
  sample: true,
  featured: false,
  removed: false,
  periodStart: HORA_SAMPLE.periodStart,
  periodEnd: HORA_SAMPLE.periodEnd,
  results: { visits: null, inquiries: null, bookings: null, note: null },
  rows,
  commitments: [],
  briefs: [],
  trend: HORA_HISTORY.map(([day, views]) => ({ day, views })),
  today: "2026-12-18",
};

const words = (locale: Locale) => ({ copy: IMPACT_COPY[locale], own: MANAGE_COPY[locale], locale });
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replaceAll("&amp;", "&").replaceAll("&#x27;", "'").replace(/\s+/g, " ");
const workspace = (start: Tab, more: Partial<ManageProject> = {}, locale: Locale = "en") =>
  renderToStaticMarkup(createElement(ImpactWorkspace, { ...words(locale), project: { ...project, ...more }, projects: [project], base: "/dashboard/impact", address: "https://example.com/impact/hora-sample", youtube: false, connected: { on: false, channels: Object.fromEntries(CONNECTED_CHANNELS.map((channel) => [channel, { connected: false, connectHref: null }])) as ConnectedLinks["channels"] }, guest: null, start }));

describe("the Impact dashboard", () => {
  it("shows the same totals as the public report", () => {
    const { slug, name, subtitle, preparedBy, reference, coverUrl, topic, trend } = project;
    const { bar, print, pdfNote } = IMPACT_PAGES_COPY.en;
    const report = text(renderToStaticMarkup(createElement(ImpactReport, { report: { slug, name, subtitle, preparedBy, reference, coverUrl, topic, trend, sample: true, date: project.today, rows: publicRowsOf(rows) }, copy: IMPACT_COPY.en, words: { bar, print, pdfNote }, locale: "en", start: "overview", preview: false })));
    const desk = text(workspace("overview"));
    for (const number of ["228,050", "16,124", "6.81%", "1,690"]) {
      expect(report).toContain(number);
      expect(desk).toContain(number);
    }
  });

  it.each(LOCALES)("%s: shows the social figures first and the counts row just above By publisher (client, 22 Dec 2026)", (locale) => {
    const html = workspace("overview", {}, locale);
    const { copy, own } = words(locale);
    const at = (needle: string) => {
      const index = html.indexOf(needle);
      expect(index, needle).toBeGreaterThan(-1);
      return index;
    };
    const stats = at('class="stats"');
    const story = at(own.overview.storyTitle.replaceAll("'", "&#x27;"));
    const pulse = at('class="pulse"');
    const publisher = at(`>${copy.publisher.title}<`);
    expect(stats).toBeLessThan(story);
    expect(story).toBeLessThan(pulse);
    expect(pulse).toBeLessThan(publisher);
  });

  it("opens every tab in every language, also with nothing in the project yet", () => {
    for (const locale of LOCALES) {
      for (const tab of TABS) {
        for (const more of [{}, { rows: [], trend: [], topic: null, sample: false, isPublic: false, coverUrl: null }]) {
          const page = text(workspace(tab, more, locale));
          expect(page, `${locale} ${tab}`).not.toMatch(/undefined|NaN|\[object|\{\w+\}/);
        }
      }
    }
  });

  it("offers no Google Business Profile channel, unless the project already has such a row", () => {
    expect(text(workspace("tables", { rows: [] }))).not.toContain("Google Business Profile");
    const kept = { ...project.rows[0], id: "gb-1", recordId: "gb-1", channel: "google_business" as const, url: "https://maps.app.goo.gl/abc" };
    expect(text(workspace("tables", { rows: [kept] }))).toContain("Google Business Profile");
  });

  it("leaves posts nobody approved out of the totals", () => {
    const waiting = row({ id: "n1", recordId: null, networkPostId: "n1", channel: "network", relationship: "mention", approval: "pending", source: "automatic", counts: [5000, 10, 1, 1, 1] });
    expect(text(workspace("overview", { rows: [...rows, waiting] }))).toContain("228,050");
  });
});

describe("the dashboard's files", () => {
  const nasty = row({ id: "x", recordId: "x", channel: "article", publisher: `<b>"News"</b>`, title: "<script>alert(1)</script>", summary: "</section><img src=x onerror=alert(1)>", workspaceClicks: 4, reportClicks: 2 });
  const sheet = { ...words("en"), project: { ...project, name: "Rye <i>season</i>" } };

  it("escapes every typed text in the two pages", () => {
    for (const html of [handoutHtml(sheet, [nasty]), publicHtml(sheet, [nasty], "https://example.com/impact/rye")]) {
      expect(html).not.toMatch(/<script|<img|<i>|<b>"/);
      expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
      expect(html).toContain("Rye &lt;i&gt;season&lt;/i&gt;");
    }
  });

  it("puts only public rows in the public page", () => {
    const html = publicHtml(sheet, [row({ title: "Open" }), row({ id: "b", recordId: "b", title: "Private", inReport: false }), row({ id: "c", recordId: "c", title: "Waiting", approval: "pending" })], "https://example.com/impact/rye");
    expect(html).toContain("Open");
    expect(html).not.toContain("Private");
    expect(html).not.toContain("Waiting");
  });

  it("leaves unknown numbers empty in the CSV, and clicks only on articles", () => {
    const table = csvTable(sheet, [row({ counts: [10, null, 0, null, null] }), nasty]);
    expect(new Set(table.map((line) => line.length)).size).toBe(1);
    expect(table[1].slice(10, 15)).toEqual([10, null, 0, null, null]);
    expect(table[1].slice(-2)).toEqual([null, null]);
    expect(table[2].slice(-2)).toEqual([4, 2]);
  });

  it("writes a brief with its sources", () => {
    const brief = { id: "b1", kind: "pitch" as const, title: "Rye bread", audience: "Bakers", targetUrl: "https://example.com/rye", body: "Text", sources: ["x", "gone"], stage: "draft" as const, liveUrl: null };
    const plain = briefText(words("en"), brief, [nasty]);
    expect(plain).toContain("https://example.com/rye");
    expect(plain).toContain("https://example.com/p/1");
    expect(plain).not.toContain("gone");
  });
});

describe("what the connected platforms say after links are added", () => {
  it("is a whole sentence in every language, with the platform named", () => {
    for (const locale of LOCALES) {
      const said = connectedSaid(words(locale), [
        { channel: "tiktok", news: "unreadable", count: 2 },
        { channel: "linkedin", news: "importing", count: 0 },
        { channel: "reddit", news: "updated", count: 1 },
        { channel: "bluesky", news: "refused", count: 0 },
        { channel: "pinterest", news: "none", count: 0 },
      ]);
      expect(said, locale).toHaveLength(4);
      for (const sentence of said) expect(sentence, locale).not.toMatch(/\{|undefined/);
      expect(said[0], locale).toContain("TikTok");
      expect(said[1], locale).toContain("LinkedIn");
    }
  });
});
