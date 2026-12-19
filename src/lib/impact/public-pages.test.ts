import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { blogProfiles, clubPosts, clubProfiles, impactProjects, impactPublications } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The pages around a report on the real tables: whose portfolio a project
 * is in, what "Check a report" gives away, its limit, and what the sitemap
 * lists. Every name here is made up.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }), isDatabaseConfigured: () => true }));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));

import { isImpactSlug, referenceBase } from "./links";
import { SAMPLE_SLUG } from "./page-links";
import { portfolioProfile } from "./portfolio-rules";
import { CHECKS_PER_HOUR, checkReference, cleanReference, findByReference, impactSitemap, PORTFOLIO_PAGE_SIZE, portfolioHandleOf, readPortfolio, reportForPage, samplePortfolio } from "./public-pages";
import { SAMPLE_REFERENCE, SAMPLE_REPORT } from "./sample-report";

let test: TestDb;
const NOW = new Date("2026-12-19T12:00:00Z");
const tag = () => randomUUID().slice(0, 8);

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
}, 240_000);

async function account() {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@mail.test`, emailVerified: true });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: NOW });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: NOW });
  return { userId, orgId };
}

async function profile(orgId: string | null, businessName: string, more: Partial<typeof clubProfiles.$inferInsert> = {}) {
  const handle = `biz-${tag()}`;
  const [row] = await test.db.insert(clubProfiles).values({ organizationId: orgId, handle, businessName, websiteUrl: `https://${handle}.example`, ...more }).returning();
  return row;
}

async function project(orgId: string, more: Partial<typeof impactProjects.$inferInsert> = {}) {
  const key = tag();
  const [row] = await test.db
    .insert(impactProjects)
    .values({ organizationId: orgId, name: `Project ${key}`, preparedBy: "Alpine Bakery", slug: `project-${key}`, reportReference: `RGI-${key.toUpperCase()}-2026`, visibility: "public", publishedAt: NOW, ...more })
    .returning();
  return row;
}

const article = (projectId: string, title: string, more: Partial<typeof impactPublications.$inferInsert> = {}) =>
  test.db.insert(impactPublications).values({ projectId, channel: "article", relationship: "mention", publisher: "Valley News", title, url: `https://news.example/${title.toLowerCase().replaceAll(" ", "-")}`, recordedOn: "2026-12-18", inPublicReport: true, ...more });

describe("whose portfolio a project is in", () => {
  const list = [
    { id: "1", handle: "alpine", businessName: "Alpine Bakery" },
    { id: "2", handle: "alpine-como", businessName: "Alpine Bakery Como" },
    { id: "3", handle: "lake", businessName: "Lake Studio" },
  ];
  it("is the business its Prepared by line names, the first of several", () => {
    expect(portfolioProfile("Lake Studio × Alpine Bakery", list)?.handle).toBe("lake");
    expect(portfolioProfile("ALPINE BAKERY, with friends", list)?.handle).toBe("alpine");
    expect(portfolioProfile("Alpine Bakery Como", list)?.handle).toBe("alpine-como");
    expect(portfolioProfile("Café Zürich", [{ id: "4", handle: "cafe", businessName: "Cafe Zurich" }, ...list])?.handle).toBe("cafe");
  });
  it("is never guessed: a part of a word is not the name, and an unnamed business gets nothing when there are several", () => {
    expect(portfolioProfile("Lake Studios", list)).toBeNull();
    expect(portfolioProfile("Somebody else", list)).toBeNull();
    expect(portfolioProfile("Somebody else", [list[0]])?.handle).toBe("alpine");
    expect(portfolioProfile("Somebody else", [])).toBeNull();
    expect(portfolioProfile("× • ×", [{ id: "5", handle: "signs", businessName: "•" }, list[0]])).toBeNull();
  });
});

describe("a portfolio", () => {
  it("shows the business's public projects, the featured one first, with the report's own counts", async () => {
    const { orgId } = await account();
    const mine = await profile(orgId, "Alpine Bakery", { description: "Bread from the valley." });
    const plain = await project(orgId, { publishedAt: new Date("2026-12-19T13:00:00Z") });
    const featured = await project(orgId, { featured: true, publishedAt: new Date("2026-12-01T10:00:00Z"), networkTopic: `t${tag()}` });
    await test.db.insert(clubPosts).values({ profileId: mine.id, body: `Our bread #${featured.networkTopic}`, createdAt: new Date("2026-12-18T10:00:00Z") });
    const row = { projectId: featured.id, recordedOn: "2026-12-18", inPublicReport: true };
    await test.db.insert(impactPublications).values([
      { ...row, channel: "instagram", relationship: "mention", publisher: "Valley Eats", title: "Their bread" },
      { ...row, channel: "instagram", relationship: "mention", publisher: "Waiting Room", title: "Not approved", approval: "pending" },
      { ...row, channel: "instagram", relationship: "owned", publisher: "Alpine Bakery", title: "Not shared", inPublicReport: false },
    ]);
    await article(featured.id, "Bread wins");
    const found = (await readPortfolio(mine.handle, 1, undefined, NOW))!;
    expect(found).toMatchObject({ name: "Alpine Bakery", handle: mine.handle, description: "Bread from the valley.", total: 2 });
    expect(found.projects.map((item) => item.slug)).toEqual([featured.slug, plain.slug]);
    expect(found.projects[0]).toMatchObject({ posts: 2, external: 1, articles: 1, featured: true });
    expect(found.coverage.map((item) => item.title)).toEqual(["Bread wins"]);
    expect(await portfolioHandleOf(featured.slug)).toBe(mine.handle);
    // The address is not case-sensitive, as the profile's is not.
    expect((await readPortfolio(mine.handle.toUpperCase(), 1, undefined, NOW))?.total).toBe(2);
  });

  it("hides private and taken-down projects, and does not exist without a public one", async () => {
    const { orgId } = await account();
    const mine = await profile(orgId, "Alpine Bakery");
    const closed = await project(orgId, { visibility: "private" });
    const down = await project(orgId, { removedAt: NOW });
    expect(await readPortfolio(mine.handle)).toBeNull();
    expect(await portfolioHandleOf(closed.slug)).toBeNull();
    expect(await portfolioHandleOf(down.slug)).toBeNull();
    const open = await project(orgId);
    expect((await readPortfolio(mine.handle))?.projects.map((item) => item.slug)).toEqual([open.slug]);
  });

  it("is a 404 for a hidden profile and for an unknown one", async () => {
    const { orgId } = await account();
    const hidden = await profile(orgId, "Alpine Bakery", { visibility: "hidden" });
    const open = await project(orgId);
    expect(await readPortfolio(hidden.handle)).toBeNull();
    expect(await portfolioHandleOf(open.slug)).toBeNull();
    expect(await readPortfolio("nobody-here")).toBeNull();
  });

  it("keeps two businesses of one account apart, RepGet's own profiles too", async () => {
    const { userId, orgId } = await account();
    const team = async (name: string) => {
      const slug = `team-${tag()}`;
      const [blog] = await test.db.insert(blogProfiles).values({ slug, name: slug, ownerUserId: userId }).returning();
      return profile(null, name, { blogProfileId: blog.id });
    };
    const [bakery, studio] = [await team("Alpine Bakery"), await team("Lake Studio")];
    const bread = await project(orgId);
    const film = await project(orgId, { preparedBy: "Lake Studio" });
    const other = await project(orgId, { preparedBy: "Somebody else" });
    expect((await readPortfolio(bakery.handle))?.projects.map((item) => item.slug)).toEqual([bread.slug]);
    expect((await readPortfolio(studio.handle))?.projects.map((item) => item.slug)).toEqual([film.slug]);
    expect(await portfolioHandleOf(other.slug)).toBeNull();
  });

  it("never shows another workspace's project, even when it names the same business", async () => {
    const [one, two] = [await account(), await account()];
    const mine = await profile(one.orgId, "Alpine Bakery");
    await project(two.orgId);
    expect(await readPortfolio(mine.handle)).toBeNull();
  });

  it("goes over several pages, and shows the articles the owner marked instead of all", async () => {
    const { orgId } = await account();
    const mine = await profile(orgId, "Alpine Bakery");
    for (let index = 0; index <= PORTFOLIO_PAGE_SIZE; index++) await project(orgId, { publishedAt: new Date(NOW.getTime() - index * 60_000) });
    const [first, second] = [(await readPortfolio(mine.handle, 1))!, (await readPortfolio(mine.handle, 2))!];
    expect([first.projects.length, second.projects.length, first.total]).toEqual([PORTFOLIO_PAGE_SIZE, 1, PORTFOLIO_PAGE_SIZE + 1]);
    expect(second.projects[0].slug).not.toBe(first.projects[0].slug);
    expect((await readPortfolio(mine.handle, 3))?.projects).toEqual([]);

    const [row] = await test.db.select().from(impactProjects).where(eq(impactProjects.slug, first.projects[0].slug));
    await article(row.id, "One");
    await article(row.id, "Two", { featured: true });
    await article(row.id, "Secret", { featured: true, inPublicReport: false });
    expect((await readPortfolio(mine.handle, 1))?.coverage.map((item) => item.title)).toEqual(["Two"]);
  });
});

describe("Check a report", () => {
  it("finds a public report however its reference is typed", async () => {
    const { orgId } = await account();
    const open = await project(orgId, { reportReference: "RGI-BREAD-2026" });
    for (const typed of ["RGI-BREAD-2026", " rgi-bread-2026 ", "rgi bread 2026", "RGI–BREAD–2026"]) expect((await findByReference(typed, undefined, NOW))?.slug, typed).toBe(open.slug);
  });

  it("gives a private, a taken-down and an unknown report the same answer", async () => {
    const { orgId } = await account();
    const closed = await project(orgId, { visibility: "private" });
    const down = await project(orgId, { removedAt: NOW });
    const answers = await Promise.all([closed.reportReference, down.reportReference, "RGI-NOBODY-2026"].map((reference) => checkReference(reference, `v-${tag()}`, undefined, NOW)));
    for (const answer of answers) expect(answer).toEqual({ state: "missing" });
  });

  it("takes nothing that cannot be a reference to the database", () => {
    for (const raw of ["", "   ", "%", "RGI-%", "RGI_*", "' or 1=1 --", "-", "a".repeat(81)]) expect(cleanReference(raw), raw).toBe("");
    expect(cleanReference("RGI_HORA_2026")).toBe("RGI-HORA-2026");
  });

  it("stops a visitor after their lookups of the hour, and nobody else", async () => {
    const visitor = `v-${tag()}`;
    for (let index = 0; index < CHECKS_PER_HOUR; index++) expect((await checkReference("RGI-NOBODY-2026", visitor)).state).toBe("missing");
    expect(await checkReference(SAMPLE_REFERENCE, visitor)).toEqual({ state: "limited" });
    expect((await checkReference(SAMPLE_REFERENCE, `v-${tag()}`)).state).toBe("found");
  });

  it("answers nothing when the limit cannot be counted", async () => {
    const broken = { execute: async () => Promise.reject(new Error("down")) } as never;
    const silent = vi.spyOn(console, "error").mockImplementation(() => undefined);
    expect(await checkReference(SAMPLE_REFERENCE, "v", broken)).toEqual({ state: "unavailable" });
    silent.mockRestore();
  });
});

describe("the built-in sample", () => {
  it("opens without a row in the database, and no project can take its address or reference", async () => {
    expect(await reportForPage(SAMPLE_SLUG)).toBe(SAMPLE_REPORT);
    expect(SAMPLE_REPORT.sample).toBe(true);
    expect(isImpactSlug(SAMPLE_SLUG)).toBe(false);
    expect(referenceBase("HORA", 2026)).not.toBe(SAMPLE_REFERENCE);
    expect((await findByReference(SAMPLE_REFERENCE))?.slug).toBe(SAMPLE_SLUG);
    expect(samplePortfolio("Studio")).toMatchObject({ handle: null, total: 1, projects: [{ slug: SAMPLE_SLUG, sample: true, posts: 20, external: 6, articles: 6 }] });
  });
});

describe("the sitemap's part", () => {
  it("lists real public reports and the portfolios they are in", async () => {
    const { orgId } = await account();
    const mine = await profile(orgId, "Alpine Bakery");
    const open = await project(orgId);
    const closed = await project(orgId, { visibility: "private" });
    const made = await project(orgId, { isSample: true });
    const { reports, portfolios } = await impactSitemap();
    const slugs = reports.map((report) => report.slug);
    expect(slugs).toContain(open.slug);
    expect(slugs).not.toContain(closed.slug);
    expect(slugs).not.toContain(made.slug);
    expect(portfolios.filter((item) => item.handle === mine.handle)).toHaveLength(1);
  });
});
