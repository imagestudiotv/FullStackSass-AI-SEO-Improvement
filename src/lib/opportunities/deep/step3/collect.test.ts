import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import * as schema from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedOpportunitySite } from "@/test/opportunity-sites";

/** Search Console's stored rows, read and judged: made-up numbers in a real (in-process) Postgres. */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));

import type { CollectInput } from "../load";
import { readPage } from "../page";
import type { DeepRule } from "../evidence";
import type { FactRow } from "../types";
import { collectStep3, type SearchData } from "./collect";
import { site as siteOf } from "./fixtures";
import { STEP3_KINDS } from "./kinds";
import { almostFirstPageRule, competingPagesRule, losingVisitorsRule, notClickedRule, STEP3_RULES, unansweredSearchesRule } from "./rules";

const NOW = new Date("2026-12-15T06:00:00Z");
/** Google's newest day: three days behind. */
const LAST = "2026-12-12";
const day = (ago: number) => new Date(Date.parse(`${LAST}T00:00:00Z`) - ago * 86_400_000).toISOString().slice(0, 10);

let test: TestDb;
let websiteId = "";
let domain = "";
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  state.db = test.db;
  const seeded = await seedOpportunitySite(test.db);
  websiteId = seeded.websiteId;
  domain = seeded.domain;
  await test.db.update(schema.websites).set({ brandName: "Northlight Films" });
});

const url = (path: string) => `https://www.${domain}${path}`;
const coverage = (startDate = day(60), endDate = LAST) => test.db.insert(schema.searchImportCoverage).values({ websiteId, startDate, endDate });
type Row = { query: string; page: string; clicks?: number; impressions: number; position: number };
/** The same row on each of the last `days` days (or where `when` says so). */
async function searches(rows: Row[], days = 28, when: (ago: number, row: Row) => boolean = () => true) {
  const values = rows.flatMap((row) =>
    Array.from({ length: days }, (_, ago) => ago)
      .filter((ago) => when(ago, row))
      .map((ago) => ({ websiteId, query: row.query, pageUrl: row.page.startsWith("http") ? row.page : url(row.page), clicks: row.clicks ?? 0, impressions: row.impressions, ctr: (row.clicks ?? 0) / row.impressions, position: row.position, date: day(ago) })),
  );
  await test.db.insert(schema.gscMetrics).values(values);
}
type Daily = { page: string; clicks: [before: number, after: number]; impressions?: [number, number]; position?: [number, number] };
/** Page totals for the two periods: so many a day before, so many a day after. */
async function pages(rows: Daily[]) {
  await test.db.insert(schema.gscPageMetrics).values(
    rows.flatMap((row) =>
      Array.from({ length: 56 }, (_, ago) => {
        const side = ago < 28 ? 1 : 0;
        return { websiteId, pageUrl: row.page.startsWith("http") ? row.page : url(row.page), date: day(ago), clicks: row.clicks[side], impressions: (row.impressions ?? [100, 90])[side], position: (row.position ?? [5, 5])[side] };
      }),
    ),
  );
}
const input = (kinds: readonly string[] = STEP3_KINDS): CollectInput => ({ websiteId, homepageUrl: `https://${domain}/`, pages: [], complete: true, sitemapPages: [], kinds: new Set(kinds), now: NOW });

const html = (title: string, lang = "en") => `<html lang="${lang}"><head><title>${title}</title></head><body><main><h1>${title}</h1><p>We film in Milan, Como and Rome.</p></main></body></html>`;
async function judged(kinds?: readonly string[]) {
  const { search } = await collectStep3(input(kinds));
  const read = [["/", "Video production in Milan"], ["/wedding-video", "Wedding video in Milan"], ["/wedding-films", "Wedding video films"], ["/corporate-video", "Corporate video production"], ["/it/video-matrimonio", "Video di matrimonio a Milano", "it"]].map(([path, title, lang]) => readPage(html(title, lang), `https://${domain}${path}`));
  const facts = siteOf(null, { pages: read });
  facts.homepageUrl = `https://${domain}/`;
  facts.deep.search = search;
  return (rule: DeepRule) => ((rule(facts)?.evidence.rows ?? null) as FactRow[] | null);
}

/** Every day, a healthy website. */
const HEALTHY: Row[] = [
  { query: "Northlight  Films", page: "/", clicks: 9, impressions: 15, position: 1 },
  { query: "wedding video milan", page: "/wedding-video", clicks: 3, impressions: 40, position: 4 },
  { query: "corporate video production", page: "/corporate-video", clicks: 1, impressions: 20, position: 6 },
];
const STEADY: Daily[] = [{ page: "/", clicks: [9, 9] }, { page: "/wedding-video", clicks: [5, 5] }, { page: "/corporate-video", clicks: [2, 2] }];

describe("collectStep3", () => {
  it("a healthy website gives numbers and no finding", async () => {
    await coverage();
    await searches(HEALTHY);
    await pages(STEADY);
    const { search } = await collectStep3(input());
    expect(search).toMatchObject({ names: ["Northlight Films", expect.any(String)], turns: [] });
    expect(search?.pairs?.find((pair) => pair.search === "northlight films")).toMatchObject({ key: `${domain}/`, clicks: 252, impressions: 420, position: 1, days: 28, firstPage: 1, searchClicks: 252 });
    expect(search?.trends?.find((trend) => trend.key === `${domain}/`)?.weeks).toEqual(Array(8).fill(63));
    const rows = await judged();
    expect(STEP3_RULES.map(rows)).toEqual([null, null, null, null, null]);
  });

  it("finds each problem where it is", async () => {
    await coverage();
    await searches([
      ...HEALTHY.filter((row) => row.query !== "wedding video milan"),
      { query: "wedding video milan", page: "/wedding-video", clicks: 0, impressions: 45, position: 4 },
      { query: "corporate video milan", page: "/corporate-video", impressions: 9, position: 13 },
      { query: "video livestream milan", page: "/", impressions: 12, position: 35 },
    ]);
    // Two pages that take turns, day by day.
    await searches([{ query: "wedding video como", page: "/wedding-video", impressions: 8, position: 12 }, { query: "wedding video como", page: "/wedding-films", impressions: 7, position: 14 }], 28, (ago, row) => (ago % 2 === 0) === (row.page === "/wedding-video"));
    await pages([...STEADY.filter((row) => row.page !== "/wedding-video"), { page: "/wedding-video", clicks: [5, 2], position: [4, 7] }]);
    const rows = await judged();
    expect(rows(notClickedRule)).toMatchObject([{ text: "Wedding video in Milan", values: { search: "wedding video milan", impressions: 1260, count: 0, place: 4 } }]);
    expect(rows(almostFirstPageRule)).toMatchObject([{ text: "corporate video milan", values: { impressions: 252, place: 13 } }, { text: "wedding video como" }]);
    expect(rows(unansweredSearchesRule)).toMatchObject([{ text: "video livestream milan", values: { impressions: 336, place: 35, page: "/" } }]);
    expect(rows(competingPagesRule)).toMatchObject([{ text: "wedding video como", values: { first: "/wedding-films", firstDays: 14, second: "/wedding-video", secondDays: 14 } }]);
    expect(rows(losingVisitorsRule)).toMatchObject([{ text: "/wedding-video", values: { before: 140, after: 56 } }]);
  });

  it("counts an address in all its forms as one page, shown once, and no other website of the property", async () => {
    await coverage();
    await searches([
      ...HEALTHY,
      { query: "wedding video rome", page: `https://${domain}/wedding-video/`, clicks: 1, impressions: 10, position: 5 },
      { query: "wedding video rome", page: `http://www.${domain}/wedding-video#prices`, clicks: 1, impressions: 8, position: 5 },
      { query: "wedding video rome", page: `https://${domain}/wedding-video/?utm_source=x&gclid=1`, clicks: 1, impressions: 2, position: 5 },
      { query: "wedding video rome", page: `https://${domain}/?p=12`, clicks: 0, impressions: 5, position: 9 },
      { query: "wedding video rome", page: `https://shop.${domain}/wedding-video`, clicks: 50, impressions: 900, position: 2 },
    ]);
    await pages([...STEADY, { page: `https://shop.${domain}/`, clicks: [90, 1] }]);
    const { search } = await collectStep3(input());
    expect(search?.pairs?.filter((pair) => pair.search === "wedding video rome")).toEqual([
      expect.objectContaining({ key: `${domain}/wedding-video`, clicks: 84, impressions: 280, searchClicks: 84 }),
      expect.objectContaining({ key: `${domain}/?p=12`, impressions: 140 }),
    ]);
    expect(search?.trends?.map((trend) => trend.key).sort()).toEqual([`${domain}/`, `${domain}/corporate-video`, `${domain}/wedding-video`]);
  });

  it("reads one website only", async () => {
    await coverage();
    await searches(HEALTHY);
    await pages(STEADY);
    const other = await seedOpportunitySite(test.db);
    expect(await collectStep3({ ...input(), websiteId: other.websiteId })).toEqual({});
  });

  it("marks articles, the website's own and RepGet's", async () => {
    await coverage();
    await searches(HEALTHY);
    await pages(STEADY);
    await test.db.insert(schema.sitePosts).values({ websiteId, postType: "posts", remoteId: 1, title: "What a wedding video costs", url: url("/what-a-wedding-video-costs/") });
    const { search } = await collectStep3(input());
    expect(search?.posts).toEqual([{ key: `${domain}/what-a-wedding-video-costs`, title: "What a wedding video costs" }]);
  });
});

describe("nothing is said when the data may mislead", () => {
  const parts = (search: SearchData | undefined) => [search?.pairs !== undefined, search?.trends !== undefined];
  it("no Search Console at all", async () => {
    expect(await collectStep3(input())).toEqual({});
  });
  it("an import that started recently: searches yes, no comparison", async () => {
    await coverage(day(30));
    await searches(HEALTHY);
    await pages(STEADY);
    expect(parts((await collectStep3(input())).search)).toEqual([true, false]);
  });
  it("an import that is not complete, or stopped", async () => {
    await searches(HEALTHY);
    await pages(STEADY);
    expect(await collectStep3(input())).toEqual({});
    await coverage();
    expect(await collectStep3({ ...input(), now: new Date("2027-01-10T06:00:00Z") })).toEqual({});
  });
  it.each([["with gaps", (ago: number) => ago % 2 === 0], ["older than the rest", (ago: number) => ago > 5]])("rows by search %s", async (_, when) => {
    await coverage();
    await pages(STEADY);
    await searches(HEALTHY, 28, when);
    expect(parts((await collectStep3(input())).search)).toEqual([false, true]);
  });
});

describe("limits", () => {
  const watched = (answer: () => unknown) => {
    const select = vi.fn(answer);
    state.db = { select };
    return select;
  };
  it("does nothing when none of its kinds is wanted", async () => {
    const select = watched(() => {
      throw new Error("asked");
    });
    expect(await collectStep3(input(["no_faq"]))).toEqual({});
    expect(select).not.toHaveBeenCalled();
  });
  it("reads only what the wanted kinds need", async () => {
    await coverage();
    await searches(HEALTHY);
    await pages(STEADY);
    expect(Object.keys((await collectStep3(input(["losing_visitors"]))).search ?? {}).sort()).toEqual(["names", "posts", "rivals", "trends"]);
    expect(Object.keys((await collectStep3(input(["almost_first_page"]))).search ?? {}).sort()).toEqual(["names", "pairs", "posts", "rivals"]);
  });
  it("never throws, and gives up at its time limit", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    watched(() => {
      throw new Error("database away");
    });
    expect(await collectStep3(input())).toEqual({});
    log.mockRestore();
    const waiting: Record<string, unknown> = { then: () => undefined };
    for (const step of ["from", "where", "limit"]) waiting[step] = () => waiting;
    watched(() => waiting);
    expect(await collectStep3(input(), 20)).toEqual({});
  });
});
