import { randomUUID } from "node:crypto";

import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { clubProfiles, impactProjects, impactPublications, platformControls } from "@/lib/db/schema";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { partnerLinkRedirects } from "@/lib/partners/presentation/link-redirect";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Every public page of RepGet Impact on the real tables: a 404 for visitors
 * while the switch is off, a preview for administrators, open when it is on,
 * and what each page says. Every business here is made up.
 */

const state = vi.hoisted(() => ({ db: null as unknown, admin: false, userId: null as string | null }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }), isDatabaseConfigured: () => true }));
vi.mock("react", async (original) => ({ ...(await original<typeof import("react")>()), cache: <T,>(fn: T) => fn }));
vi.mock("@/lib/admin/guard", () => ({ isAdmin: async () => state.admin }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => (state.userId ? { user: { id: state.userId } } : null) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": "203.0.113.9" }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _prefetch, ...rest }: { href: string; children: ReactNode; prefetch?: boolean; [key: string]: unknown }) => createElement("a", { href, ...rest }, children),
}));
vi.mock("next/image", () => ({ default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }) }));

import { IMPACT_CONTROL_KEY } from "@/lib/impact/config";
import { verifyPath } from "@/lib/impact/page-links";
import { SAMPLE_REFERENCE } from "@/lib/impact/sample-report";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { IMPACT_PAGES_COPY } from "@/lib/i18n/impact-pages";

import { impactLandingMetadata, ImpactLandingPage } from "./landing/landing-page";
import { portfolioMetadata, PortfolioPage } from "./portfolio-page";
import { impactReportMetadata, ImpactReportPage } from "./report-page";
import { topicMetadata, TopicPage } from "./topic-page";
import { verifyMetadata, VerifyPage } from "./verify-page";

let test: TestDb;
const key = randomUUID().slice(0, 8);
const open = { slug: `harvest-${key}`, reference: `RGI-HARVEST-${key.toUpperCase()}`, handle: `alpine-${key}` };
const closed = { slug: `secret-${key}`, reference: `RGI-SECRET-${key.toUpperCase()}`, name: `Secret launch ${key}` };

async function setSwitch(enabled: boolean) {
  await test.db.insert(platformControls).values({ key: IMPACT_CONTROL_KEY, enabled }).onConflictDoUpdate({ target: platformControls.key, set: { enabled } });
}

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  const orgId = `org_${key}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: new Date() });
  await test.db.insert(user).values({ id: `u_${key}`, name: "Owner", email: `${key}@mail.test`, emailVerified: true });
  await test.db.insert(member).values({ id: `m_${key}`, organizationId: orgId, userId: `u_${key}`, role: "owner", createdAt: new Date() });
  await test.db.insert(clubProfiles).values({ organizationId: orgId, handle: open.handle, businessName: "Alpine Bakery", websiteUrl: "https://alpine.example" });
  const [project] = await test.db
    .insert(impactProjects)
    .values([
      { organizationId: orgId, name: "Harvest week", preparedBy: "Alpine Bakery", slug: open.slug, reportReference: open.reference, visibility: "public", networkTopic: "HarvestWeek", publishedAt: new Date() },
      { organizationId: orgId, name: closed.name, preparedBy: "Alpine Bakery", slug: closed.slug, reportReference: closed.reference, visibility: "private", networkTopic: "SecretLaunch" },
    ])
    .returning();
  await test.db.insert(impactPublications).values({ projectId: project.id, channel: "article", relationship: "mention", publisher: "Valley News", title: "Bread for the valley", url: "https://news.example/bread", recordedOn: "2026-12-18", inPublicReport: true });
}, 240_000);

beforeEach(() => {
  state.admin = false;
  state.userId = null;
});
afterEach(() => vi.restoreAllMocks());

const PAGES = {
  landing: { page: (locale: Locale) => ImpactLandingPage({ locale }), head: (locale: Locale) => impactLandingMetadata(locale) },
  report: { page: (locale: Locale) => ImpactReportPage({ locale, slug: open.slug, search: {} }), head: (locale: Locale) => impactReportMetadata(locale, open.slug) },
  "sample report": { page: (locale: Locale) => ImpactReportPage({ locale, slug: "sample", search: {} }), head: (locale: Locale) => impactReportMetadata(locale, "sample") },
  portfolio: { page: (locale: Locale) => PortfolioPage({ locale, handle: open.handle }), head: (locale: Locale) => portfolioMetadata(locale, open.handle) },
  "sample portfolio": { page: (locale: Locale) => PortfolioPage({ locale, handle: null }), head: (locale: Locale) => portfolioMetadata(locale, null) },
  topic: { page: (locale: Locale) => TopicPage({ locale, slug: open.slug }), head: (locale: Locale) => topicMetadata(locale, open.slug) },
  verify: { page: (locale: Locale) => VerifyPage({ locale, search: {} }), head: (locale: Locale) => verifyMetadata(locale) },
};
const NOT_FOUND = { digest: "NEXT_HTTP_ERROR_FALLBACK;404" };
const html = async (page: Promise<ReactNode>) => renderToStaticMarkup(await page);

describe.each(Object.entries(PAGES))("the %s page", (_name, { page, head }) => {
  it("is a 404 for a visitor while the switch is off, and its head gives nothing away", async () => {
    await setSwitch(false);
    await expect(page("en")).rejects.toMatchObject(NOT_FOUND);
    expect(await head("en")).toEqual({ title: { absolute: "RepGet" }, robots: { index: false, follow: false } });
  });

  it("is a marked preview for an administrator while the switch is off", async () => {
    await setSwitch(false);
    state.admin = true;
    expect(await html(page("en"))).toContain(IMPACT_COPY.en.preview);
    expect((await head("en")).robots).toMatchObject({ index: false });
  });

  it.each(LOCALES)("is open to everybody in %s when the switch is on", async (locale) => {
    await setSwitch(true);
    const body = await html(page(locale));
    expect(body).not.toContain(IMPACT_COPY[locale].preview);
    expect(body.match(/<h1[\s>]/g)).toHaveLength(1);
    // No blank left unfilled, and every inside link stays in the language.
    expect(body.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "")).not.toMatch(/\{[a-z]+\}|undefined|NaN/);
    if (locale !== "en") expect([...body.matchAll(/href="(\/(?:impact|network)[^"]*)"/g)].map((match) => match[1])).toEqual([]);
  });
});

describe("the landing page", () => {
  beforeEach(() => setSwitch(true));

  it("sends both calls to action to the paid plans' registration, and the sample to the built-in report", async () => {
    const body = await html(ImpactLandingPage({ locale: "en" }));
    const calls = [...body.matchAll(/<a[^>]*class="cta"[^>]*>/g)].map((match) => /href="([^"]+)"/.exec(match[0])![1]);
    expect(calls.filter((href) => href.startsWith("/sign-up") && href.includes("grow"))).toHaveLength(2);
    expect(body).toContain('href="/impact/sample"');
    expect(body).toContain(IMPACT_PAGES_COPY.en.landing.sampleData);
  });

  it("is for search engines in each language, with its questions as they stand on the page", async () => {
    const head = await impactLandingMetadata("it");
    expect(head.robots).toBeUndefined();
    expect(head.alternates?.canonical).toBe("/it/impact");
    expect(Object.keys(head.alternates?.languages ?? {})).toEqual(expect.arrayContaining(["en", "es", "fr", "it", "de", "ro", "x-default"]));
    const body = await html(ImpactLandingPage({ locale: "it" }));
    const data = JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(body)![1]);
    const questions = data["@graph"].find((item: { "@type": string }) => item["@type"] === "FAQPage").mainEntity;
    expect(questions).toHaveLength(IMPACT_PAGES_COPY.it.landing.faq.items.length);
    for (const question of questions) expect(body).toContain(question.name.replace(/'/g, "&#x27;"));
  });
});

describe("a project that is not public", () => {
  beforeEach(() => setSwitch(true));

  it("is a 404 as a report and as a topic, and is not in the portfolio", async () => {
    await expect(ImpactReportPage({ locale: "en", slug: closed.slug, search: {} })).rejects.toMatchObject(NOT_FOUND);
    await expect(TopicPage({ locale: "en", slug: closed.slug })).rejects.toMatchObject(NOT_FOUND);
    expect(await html(PortfolioPage({ locale: "en", handle: open.handle }))).not.toContain(closed.name);
  });

  it("opens for its own people only, says so, and is kept out of search engines", async () => {
    state.userId = `stranger_${key}`;
    await expect(ImpactReportPage({ locale: "en", slug: closed.slug, search: {} })).rejects.toMatchObject(NOT_FOUND);
    await expect(TopicPage({ locale: "en", slug: closed.slug })).rejects.toMatchObject(NOT_FOUND);
    state.userId = `u_${key}`;
    for (const page of [ImpactReportPage({ locale: "en", slug: closed.slug, search: {} }), TopicPage({ locale: "en", slug: closed.slug })]) {
      const body = await html(page);
      expect(body).toContain(IMPACT_COPY.en.ownerOnly);
      expect(body).not.toContain("application/ld+json");
    }
    for (const head of [await impactReportMetadata("en", closed.slug), await topicMetadata("en", closed.slug)]) expect(head.robots).toMatchObject({ index: false });
  });

  it('gets the same answer in "Check a report" as a reference that does not exist', async () => {
    const secret = await html(VerifyPage({ locale: "en", search: { report: closed.reference } }));
    const unknown = await html(VerifyPage({ locale: "en", search: { report: "RGI-NOTHING-HERE" } }));
    expect(secret).not.toContain(closed.name);
    expect(secret.replaceAll(closed.reference, "X")).toBe(unknown.replaceAll("RGI-NOTHING-HERE", "X"));
  });
});

describe("a report's neighbours", () => {
  beforeEach(() => setSwitch(true));

  it("are all in the bar, at this report's own addresses", async () => {
    const body = await html(ImpactReportPage({ locale: "fr", slug: open.slug, search: {} }));
    for (const href of ["/fr/impact", `/fr/impact/${open.slug}`, `/fr/impact/portfolio/${open.handle}`, `/fr/impact/${open.slug}/network`, `/fr/impact/verify?report=${open.reference}`]) expect(body).toContain(`href="${href}"`);
  });

  it("are not asked for with ?ref=, which is a partner's link on every page", () => {
    for (const { has } of partnerLinkRedirects()) expect(verifyPath("en", open.reference)).not.toContain(`?${has[0].key}=`);
  });

  it("are found by the printed reference, with what can be checked", async () => {
    const body = await html(VerifyPage({ locale: "en", search: { report: open.reference.toLowerCase() } }));
    expect(body).toContain("Harvest week");
    expect(body).toContain(IMPACT_PAGES_COPY.en.verify.limits);
    expect(body).toContain(`href="/impact/${open.slug}?section=sources"`);
  });

  it("mark the sample as a sample, and keep it out of search engines", async () => {
    const body = await html(VerifyPage({ locale: "en", search: { report: SAMPLE_REFERENCE } }));
    expect(body.toLowerCase()).toContain("sample");
    for (const head of [await impactReportMetadata("en", "sample"), await portfolioMetadata("en", null), await topicMetadata("en", "sample")]) expect(head.robots).toMatchObject({ index: false });
    for (const page of [ImpactReportPage({ locale: "en", slug: "sample", search: {} }), PortfolioPage({ locale: "en", handle: null })]) expect(await html(page)).not.toContain("application/ld+json");
  });
});
