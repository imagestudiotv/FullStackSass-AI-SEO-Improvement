import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { formatPrice, type PlanRow } from "@/lib/billing-shared";
import { planDisplayPrice } from "@/lib/billing/display-prices";
import { LOCALES, localePath, type Locale } from "@/lib/i18n/config";
import { compareIntegrationsCopy } from "@/lib/i18n/home/compare-integrations";
import { networkShowcaseCopy } from "@/lib/i18n/home/network-showcase";
import { TIERS } from "../../../../../scripts/plan-catalog.mjs";

/**
 * Three sections of the client's step-34 homepage (2026-12-08): RepGet
 * Network + Backlink Exchange, "How does RepGet compare?" and the moving
 * wall of integrations - in every language, with the comparison's RepGet
 * price taken from the plans table (never typed in).
 */

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...rest }, children),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt, width, height, loading }: { src: string; alt: string; width?: number; height?: number; loading?: string }) =>
    createElement("img", { src, alt, width, height, loading }),
}));

import { Compare, SEPARATE_TOOL_COSTS } from "./compare";
import { INTEGRATION_ROWS, IntegrationsWall } from "./integrations-wall";
import { NetworkShowcase } from "./network-showcase";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const hrefFor = (locale: Locale) => (path: string) => (locale === "en" ? path : localePath(locale, path));

function plan(over: Partial<PlanRow>): PlanRow {
  return {
    id: over.tier ?? "p",
    name: "Grow",
    tier: "grow",
    interval: "month",
    currency: "eur",
    priceCents: 14900,
    articleLimit: 30,
    keywordLimit: 300,
    socialPostLimit: 90,
    siteLimit: 3,
    monthlyCredits: 25,
    sortOrder: 0,
    isActive: true,
    stripePriceId: null,
    paypalPlanId: null,
    ...over,
  } as PlanRow;
}

/** The catalog on sale (scripts/plan-catalog.mjs), as the plans table gives it. */
const ON_SALE = TIERS.flatMap((tier) => [
  plan({ tier: tier.tier, name: tier.name, priceCents: tier.monthlyCents, articleLimit: tier.articleLimit, socialPostLimit: tier.socialPostLimit, keywordLimit: tier.keywordLimit }),
  plan({ id: `${tier.tier}-year`, tier: tier.tier, name: `${tier.name} (Annual)`, interval: "year", priceCents: tier.monthlyCents * 10 }),
]);
const GROW = ON_SALE.find((p) => p.tier === "grow" && p.interval === "month") as PlanRow;

const renderCompare = (locale: Locale, plans: PlanRow[], offer: boolean) =>
  renderToStaticMarkup(createElement(Compare, { locale, href: hrefFor(locale), plans, offer }));
const priceOf = (html: string) => html.match(/data-compare-price="">([^<]*)</)?.[1]?.trim() ?? "";
const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("RepGet Network + Backlink Exchange", () => {
  it.each(LOCALES)("%s: two rows, each with its heading, words and link", (locale) => {
    const t = networkShowcaseCopy(locale);
    const html = renderToStaticMarkup(createElement(NetworkShowcase, { locale, href: hrefFor(locale) }));
    expect(html).toMatch(/^<section[^>]*id="network-and-backlinks"/);
    expect(html.match(/<h2 /g)).toHaveLength(2);
    for (const text of [t.network.title, t.network.accent, ...t.network.body, t.network.link, t.backlinks.title, t.backlinks.accent, ...t.backlinks.body, t.backlinks.link])
      expect(html).toContain(esc(text));
    expect(html).toContain(`href="${hrefFor(locale)("/network")}"`);
    expect(html).toContain(`href="${hrefFor(locale)("/backlinks")}"`);
    // The drawings are labelled pictures, starting in their middle pose (no layout shift, no jump).
    expect(html.match(/role="img"/g)).toHaveLength(2);
    expect(html).toContain(`aria-label="${esc(t.network.artLabel)}"`);
    expect(html.match(/--p:0.5/g)).toHaveLength(2);
  });

  it("names no plan for Backlink Exchange (it is on every plan)", () => {
    const text = words(renderToStaticMarkup(createElement(NetworkShowcase, { locale: "en", href: hrefFor("en") })));
    expect(text).not.toMatch(/\bplans?\b|\bScale\b|\bLaunch\b|\bpaid\b/i);
  });
});

describe("How does RepGet compare?", () => {
  it.each(LOCALES)("%s: renders the heading, both cards and the seven tools", (locale) => {
    const t = compareIntegrationsCopy(locale).compare;
    const html = renderCompare(locale, ON_SALE, true);
    expect(html).toContain('id="cost-comparison"');
    expect(html).toContain(esc(t.title));
    expect(html).toContain(esc(t.othersTitle));
    expect(html.match(/<li>/g)).toHaveLength(14);
    for (const tool of t.tools) expect(html).toContain(esc(tool));
    // "Explore pricing" goes to the pricing section on this page, even without JavaScript.
    expect(html).toMatch(new RegExp(`<a href="#pricing"[^>]*>${esc(t.explore)}`));
  });

  it("with the launch price on, quotes what checkout charges for Grow", () => {
    const shown = planDisplayPrice(GROW, true);
    expect(shown.discount).toBe("repget");
    const html = renderCompare("en", ON_SALE, true);
    expect(priceOf(html)).toBe(formatPrice(shown.chargedCents, GROW.currency));
    expect(html).toContain(compareIntegrationsCopy("en").compare.offerNote);
    expect(priceOf(html)).not.toBe(formatPrice(GROW.priceCents, GROW.currency));
  });

  it("with the launch price off, quotes Grow's list price", () => {
    const html = renderCompare("en", ON_SALE, false);
    expect(priceOf(html)).toBe(formatPrice(GROW.priceCents, GROW.currency));
    expect(html).toContain(compareIntegrationsCopy("en").compare.regularNote);
    expect(html).not.toContain(compareIntegrationsCopy("en").compare.offerNote);
  });

  it("follows the row: another price and other limits show as they are", () => {
    const row = plan({ priceCents: 17700, articleLimit: 41, socialPostLimit: 77, keywordLimit: 333 });
    const html = renderCompare("en", [row], false);
    expect(priceOf(html)).toBe("€177");
    const text = words(html);
    expect(text).toContain("41 AI-assisted SEO articles");
    expect(text).toContain("77 social posts");
    expect(text).toContain("333 researched search terms");
    // Not the design's figures.
    expect(text).not.toContain("30 AI-assisted");
    expect(text).not.toContain("€89");
    expect(text).not.toContain("€149");
  });

  it("writes prices the reader's way", () => {
    const de = renderCompare("de", [plan({})], false);
    expect(priceOf(de).replace(/\s/g, " ")).toBe("149 €");
    expect(words(de).replace(/\s/g, " ")).toContain("139,95 €");
    expect(words(de).replace(/\s/g, " ")).toContain("~1.200 €");
    const en = words(renderCompare("en", [plan({})], false));
    expect(en).toContain("€139.95");
    expect(en).toContain("€49.00");
    expect(en).toContain("~€1,200");
  });

  it("adds the separate tools up to the design's ~€1,200", () => {
    const total = SEPARATE_TOOL_COSTS.reduce((sum, tool) => sum + tool.cents, 0);
    expect(Math.round(total / 10000) * 100).toBe(1200);
  });

  it("leaves the section out when no Grow plan can be read", () => {
    expect(renderCompare("en", [], true)).toBe("");
    expect(renderCompare("en", [plan({ interval: "year" })], true)).toBe("");
  });
});

describe("Connect to the tools you already use", () => {
  it.each(LOCALES)("%s: three rows, nineteen logos once each for a screen reader, and the guides link", (locale) => {
    const t = compareIntegrationsCopy(locale).integrations;
    const html = renderToStaticMarkup(createElement(IntegrationsWall, { locale, href: hrefFor(locale) }));
    expect(html).toContain(`<h2 id="rg-motion-heading"`);
    expect(html).toContain(esc(t.title));
    expect(INTEGRATION_ROWS.map((row) => row.length)).toEqual([7, 6, 6]);
    const named = [...html.matchAll(/<img src="([^"]+)" alt="([^"]+)"/g)];
    expect(named).toHaveLength(19);
    expect(new Set(named.map((m) => m[1])).size).toBe(19);
    // The loop's second copy is hidden from screen readers.
    expect(html.match(/<img [^>]*alt=""/g)).toHaveLength(19);
    expect(html.match(/aria-hidden="true"/g)?.length).toBeGreaterThanOrEqual(3);
    expect(html.match(/loading="lazy"/g)).toHaveLength(38);
    expect(html).toContain(`href="${hrefFor(locale)("/docs/integrations")}"`);
    expect(html).toContain(`aria-label="${esc(t.wallLabel.replace("{count}", "8"))}"`);
    expect(html).toContain(`aria-pressed="false"`);
    expect(html).toContain(esc(t.pause));
  });

  it("calls X by its name, not Twitter", () => {
    const html = renderToStaticMarkup(createElement(IntegrationsWall, { locale: "en", href: (p: string) => p }));
    expect(html).toContain('alt="X"');
    expect(html).not.toContain("Twitter");
  });
});
