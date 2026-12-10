import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { PlanRow } from "@/lib/billing-shared";
import { LOCALES, localePath, type Locale } from "@/lib/i18n/config";
import { pricingCopy } from "@/lib/i18n/home/pricing";
import { BUNDLES, TIERS } from "../../../../../scripts/plan-catalog.mjs";

/**
 * The homepage pricing's "Featured offer" band (client, 2026-12-08, step-34
 * design): Grow + Visibility under the packages, its price and figures read
 * from the grow_visibility row - never written in code - and no band when
 * that row is not on sale.
 */

vi.mock("next/link", () => ({
  // prefetch is next/link's own prop, not an attribute.
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...Object.fromEntries(Object.entries(rest).filter(([key]) => key !== "prefetch")) }, children),
}));

import { Pricing } from "./pricing";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;").replace(/</g, "&lt;");

function plan(over: Partial<PlanRow>): PlanRow {
  return {
    id: over.tier ?? "p",
    name: "Grow",
    tier: "grow",
    interval: "month",
    currency: "eur",
    priceCents: 9900,
    articleLimit: 30,
    socialPostLimit: 90,
    keywordLimit: 300,
    siteLimit: 3,
    monthlyCredits: 25,
    sortOrder: 0,
    isActive: true,
    stripePriceId: null,
    paypalPlanId: null,
    ...over,
  } as PlanRow;
}

const CATALOG = [
  ...TIERS.map((tier) => plan({ tier: tier.tier, name: tier.name, priceCents: tier.monthlyCents, articleLimit: tier.articleLimit, socialPostLimit: tier.socialPostLimit, sortOrder: tier.sortOrder })),
  ...BUNDLES.map((bundle) =>
    plan({ tier: bundle.tier, name: bundle.name, priceCents: bundle.monthlyCents, articleLimit: bundle.articleLimit, socialPostLimit: bundle.socialPostLimit, keywordLimit: bundle.keywordLimit, sortOrder: bundle.sortOrder }),
  ),
];

function render(locale: Locale, plans: PlanRow[]) {
  const href = (path: string) => (locale === "en" ? path : localePath(locale, path));
  return renderToStaticMarkup(createElement(Pricing, { locale, href, plans, offer: true }));
}

const band = (html: string) => {
  const at = html.indexOf('data-offer="grow_visibility"');
  return at < 0 ? "" : html.slice(at, html.indexOf("rgp-bottom", at));
};

describe("Grow + Visibility on the homepage", () => {
  it.each(LOCALES)("%s: under the packages, with the catalog row's price and figures", (locale) => {
    const t = pricingCopy(locale).offer;
    const html = render(locale, CATALOG);
    const offer = band(html);
    expect(offer).not.toBe("");
    // Under the cards, before "Need more capacity".
    expect(html.lastIndexOf("</article>")).toBeLessThan(html.indexOf('data-offer="grow_visibility"'));
    expect(offer).toContain(esc(t.kicker));
    expect(offer).toContain(esc(t.title));
    expect(offer).toContain("€129");
    const [bundle] = BUNDLES;
    for (const n of [bundle.articleLimit, bundle.socialPostLimit, bundle.keywordLimit]) expect(offer).toContain(String(n));
    expect(offer).toContain(`href="/sign-up?next=${encodeURIComponent("/onboarding/website?plan=grow_visibility")}"`);
    expect(offer).toContain(`aria-label="${esc(t.ctaLabel.replace("{price}", "€129"))}"`);
  });

  it("says what the row says, not a figure of its own", () => {
    const changed = CATALOG.map((row) => (row.tier === "grow_visibility" ? { ...row, priceCents: 13700, articleLimit: 33, socialPostLimit: 144, keywordLimit: 1500 } : row));
    const offer = band(render("en", changed));
    expect(offer).toContain("€137");
    expect(offer).not.toContain("€129");
    expect(offer).toContain("33 articles, 144 social posts and 1,500 search terms");
  });

  it("is absent when Grow + Visibility is not on sale, or only yearly", () => {
    const without = CATALOG.filter((row) => row.tier !== "grow_visibility");
    expect(render("en", without)).not.toContain('data-offer="grow_visibility"');
    const yearly = CATALOG.map((row) => (row.tier === "grow_visibility" ? { ...row, interval: "year" as const } : row));
    expect(render("en", yearly)).not.toContain('data-offer="grow_visibility"');
  });

  it("never shows Grow + Visibility as a package card of its own", () => {
    const withBundle = render("en", CATALOG);
    const without = render("en", CATALOG.filter((row) => row.tier !== "grow_visibility"));
    expect(withBundle.match(/<article/g)?.length).toBe(without.match(/<article/g)?.length);
  });
});

/**
 * The plans in the order the step-34 design draws them, on a phone too
 * (client check, 2026-12-10): Free, Grow, Scale. Grow used to jump to the
 * top on a phone (order:-1 on the featured card).
 */
describe("the homepage plans on a phone", () => {
  it.each(LOCALES)("%s: Free, then Grow (featured), then Scale, in the page", (locale) => {
    const html = render(locale, CATALOG);
    const articles = [...html.matchAll(/<article [^>]*>/g)].map((m) => m[0]);
    expect(articles).toHaveLength(3);
    expect(articles[0]).toContain("rgp-free");
    expect(articles[1]).toContain("rgp-featured");
    const plans = [...html.matchAll(/plan%3D(grow|scale)\b/g)].map((m) => m[1]);
    expect(plans).toEqual(["grow", "scale"]);
  });

  it("no rule moves a card out of that order", () => {
    const css = readFileSync(join(__dirname, "pricing.module.css"), "utf8");
    expect(css).not.toMatch(/[{;]\s*order\s*:/);
  });
});
