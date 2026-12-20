import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { PlanRow } from "@/lib/billing-shared";
import { LOCALES, localePath, type Locale } from "@/lib/i18n/config";
import { pricingCopy } from "@/lib/i18n/home/pricing";
import { planOfferCopy } from "@/lib/i18n/plan-offer";
import { catalogRows } from "../../../../../scripts/plan-catalog.mjs";

/**
 * The homepage's pricing (client, 2026-12-19, RepGet-Pricing-v4): /pricing's
 * own plans section, its "Featured offer" band (Grow + Visibility) read from
 * the grow_visibility row - never written in code - and no band when that row
 * is not on sale.
 */

vi.mock("next/link", () => ({
  // prefetch is next/link's own prop, not an attribute.
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...Object.fromEntries(Object.entries(rest).filter(([key]) => key !== "prefetch")) }, children),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }),
}));

import { PricingView } from "../../pricing/pricing-view";
import { Pricing } from "./pricing";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;").replace(/</g, "&lt;");
const CATALOG = catalogRows().map((row) => ({ id: `${row.tier}_${row.interval}`, currency: "eur", isActive: true, ...row }) as unknown as PlanRow);

function render(locale: Locale, plans: PlanRow[], offer = true) {
  const href = (path: string) => (locale === "en" ? path : localePath(locale, path));
  return renderToStaticMarkup(createElement(Pricing, { locale, href, plans, offer }));
}
const band = (html: string) => {
  const at = html.indexOf('data-offer="grow_visibility"');
  return at < 0 ? "" : html.slice(at, html.indexOf("</aside>", at));
};

describe("Grow + Visibility on the homepage", () => {
  it.each(LOCALES)("%s: under the plans, with the catalog row's price and figures", (locale) => {
    const t = planOfferCopy(locale).bundle;
    const html = render(locale, CATALOG);
    const offer = band(html);
    expect(html.lastIndexOf("</article>")).toBeLessThan(html.indexOf('data-offer="grow_visibility"'));
    expect(offer).toContain(esc(t.kicker));
    expect(offer).toContain("Grow + Visibility");
    expect(offer).toContain("€129");
    for (const n of ["30", "120", "400"]) expect(offer).toContain(n);
    expect(offer).toContain(`href="/sign-up?next=${encodeURIComponent("/onboarding/website?plan=grow_visibility")}"`);
    // Then the line to the team.
    expect(html.indexOf(esc(pricingCopy(locale).moreTitle))).toBeGreaterThan(html.indexOf("</aside>"));
  });

  it("says what the row says, not a figure of its own", () => {
    const changed = CATALOG.map((row) => (row.tier === "grow_visibility" ? { ...row, priceCents: 13700, articleLimit: 33, socialPostLimit: 144, keywordLimit: 1500 } : row));
    const offer = band(render("en", changed));
    expect(offer).toContain("€137");
    expect(offer).not.toContain("€129");
    expect(offer).toContain("33 articles, 144 social posts and 1,500 search terms");
  });

  it("is absent when Grow + Visibility is not on sale, or only yearly", () => {
    expect(render("en", CATALOG.filter((row) => row.tier !== "grow_visibility"))).not.toContain("grow_visibility");
    const yearly = CATALOG.map((row) => (row.tier === "grow_visibility" ? { ...row, interval: "year" as const } : row));
    expect(render("en", yearly)).not.toContain("grow_visibility");
  });
});

describe("the homepage's plans", () => {
  it.each(LOCALES)("%s: Starter, then Grow (marked), then Scale, as /pricing shows them", (locale) => {
    const html = render(locale, CATALOG);
    expect([...html.matchAll(/data-plan="(\w+)"/g)].map((m) => m[1])).toEqual(["starter", "grow", "scale"]);
    expect(html.match(new RegExp(`>${esc(planOfferCopy(locale).popular)}<`, "g"))).toHaveLength(1);
    // One source: the same cards on both pages.
    const cards = (page: string) => [...page.matchAll(/<article[^>]*data-plan.*?<\/article>/g)].map((m) => m[0].replaceAll("plans-", "pricing-"));
    const page = renderToStaticMarkup(createElement(PricingView, { locale, plans: CATALOG, testimonials: [], offer: true }));
    // The heading level is the page's own.
    const level = (cards: string[]) => cards.map((card) => card.replace(/<(\/?)h[2-4]/g, "<$1h"));
    expect(level(cards(html))).toEqual(level(cards(page)));
  });

  it("the homepage keeps one h1: the section's heading is an h2 here, an h1 on /pricing", () => {
    expect(render("en", CATALOG)).not.toContain("<h1");
    expect(renderToStaticMarkup(createElement(PricingView, { locale: "en", plans: CATALOG, testimonials: [], offer: true })).match(/<h1/g)).toHaveLength(1);
  });

  it("no rule moves a card out of that order (client check, 2026-12-10)", () => {
    for (const file of [join(__dirname, "pricing.module.css"), join(__dirname, "../../_plans/plans-section.module.css")]) {
      expect(readFileSync(file, "utf8")).not.toMatch(/[{;]\s*order\s*:/);
    }
  });
});
