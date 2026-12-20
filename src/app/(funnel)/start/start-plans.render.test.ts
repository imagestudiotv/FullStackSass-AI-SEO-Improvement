import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * The start funnel's last screen offers the plans /pricing shows (Daniel,
 * 2026-12-18), from the same rows: change a row and both pages change.
 */

vi.mock("next/navigation", () => ({ usePathname: () => "/start/plan", useSearchParams: () => new URLSearchParams(), redirect: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...rest, prefetch: undefined }, children),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }),
}));
vi.mock("@/app/(marketing)/growth-plan/actions", () => ({ suggestSite: vi.fn() }));
vi.mock("@/lib/success-stories/image-studio-read", () => ({ readImageStudioReport: vi.fn() }));
vi.mock("@/lib/billing", () => ({ listPlans: vi.fn() }));

import { PricingView } from "@/app/(marketing)/pricing/pricing-view";
import type { PlanRow } from "@/lib/billing-shared";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { planOfferCopy } from "@/lib/i18n/plan-offer";
import { pricingPageCopy } from "@/lib/i18n/pricing-page";
import { DEFAULT_REPORT } from "@/lib/marketing/case-study-image-studio";
import type { StartAnswers } from "@/lib/start-funnel/state";
import { catalogRows } from "../../../../scripts/plan-catalog.mjs";

import { StartView } from "./start-flow";
import { startContent } from "./start-page";
import { startPlans } from "./start-plans";

/** The catalogue's rows (scripts/plan-catalog.mjs), as listPlans returns them on sale. */
const PLANS = catalogRows().map(
  (row) =>
    ({ id: `${row.tier}_${row.interval}`, currency: "eur", isActive: true, ...row }) as unknown as PlanRow,
);
const ANSWERS: StartAnswers = { hasWebsite: "yes", goal: "content", writer: "nobody", reach: "country", domain: "example.com" };

type Options = { plans?: PlanRow[]; offer?: boolean };

function funnel(locale: Locale, { plans = PLANS, offer = true }: Options = {}): string {
  const content = startContent(locale, DEFAULT_REPORT, { plans, offer });
  return renderToStaticMarkup(
    createElement(StartView, { ...content, step: "plan", ready: true, answers: ANSWERS, search: "utm_source=google", onAnswer: () => {}, onBack: () => {}, onWebsite: () => {} }),
  ).replaceAll("&#x27;", "'");
}

function pricing(locale: Locale, { plans = PLANS, offer = true }: Options = {}): string {
  return renderToStaticMarkup(createElement(PricingView, { locale, plans, testimonials: [], offer })).replaceAll("&#x27;", "'");
}

/** The card names, in the order the screen shows them. */
const names = (html: string) => [...html.matchAll(/<h2[^>]*>([^<]+)<\/h2>/g)].map((match) => match[1]);
const esc = (text: string) => text.replaceAll("&", "&amp;").replaceAll('"', "&quot;");

describe.each(LOCALES)("the plan step's plans (%s)", (locale) => {
  const t = pricingPageCopy(locale);

  it("shows every plan /pricing shows, in its order, with its prices, offer and buttons", () => {
    const html = funnel(locale);
    expect(names(html)).toEqual(["Starter", "Grow", "Scale", "Grow + Visibility"]);
    // The REPGET launch price on every monthly payment, against the regular one; the bundle as it is.
    for (const price of ["€49", "€82", "€89", "€149", "€209", "€349", "€129"]) expect(html).toContain(`>${price}<`);
    expect(html).toContain(esc(t.card.offerBadge));
    expect(html).toContain(esc(t.card.popular));
    expect(html).toContain(esc(t.card.monthlyCaption));
    for (const tier of ["starter", "grow", "scale"] as const) expect(html).toContain(esc(planOfferCopy(locale).tiers[tier].tagline));
    expect(html).toContain(esc(t.plans.starter.cta));
    expect(html).toContain(esc(t.plans.grow.cta));
    expect(html).toContain(esc(t.plans.scale.cta));
    expect(html).toContain(esc(t.bundle.cta));
    expect(html).toContain(esc(t.bundle.noteStrong));
    expect(html).toContain(esc(t.billing.monthly));
    expect(html).toContain(esc(t.billing.yearly));
    expect(html).toContain(esc(t.billing.saving));
    // Scale's perks and the bundle's bonuses, as their cards list them.
    expect(html).toContain(esc(t.plans.scale.perks![0].strong));
    expect(html).toContain(esc(t.bundle.bonuses[0].strong));
    // Each button signs up on its own plan, with the address.
    for (const tier of ["starter", "grow", "scale", "grow_visibility"]) expect(html).toContain(`plan%3D${tier}"`);
    expect(html.match(/domain%3Dexample.com/g)).toHaveLength(4);
    expect(html).toContain(locale === "en" ? 'href="/pricing#compare"' : `href="/${locale}/pricing#compare"`);
    expect(html).not.toMatch(/\{\w+\}|undefined|\*\*/);
  });

  it("offers no Free plan: it is closed for new customers (Daniel, 2026-12-20)", () => {
    const html = funnel(locale);
    expect(html).not.toContain("plan%3Dfree");
    expect(html).not.toContain(">€0<");
    expect(html).not.toContain(">Free<");
  });
});

describe("one source for /pricing and the start funnel", () => {
  it("a changed price, a plan taken off sale or the offer ended shows on both", () => {
    // Grow at EUR 199: no launch coupon covers that price, so neither page discounts it.
    const dearer = PLANS.map((plan) => (plan.tier === "grow" && plan.interval === "month" ? { ...plan, priceCents: 19900 } : plan));
    for (const html of [funnel("en", { plans: dearer }), pricing("en", { plans: dearer })]) {
      expect(html).toContain("€199");
      expect(html).not.toContain(">€89<");
      expect(html).toContain("€209");
    }

    const noBundle = PLANS.filter((plan) => plan.tier !== "grow_visibility");
    for (const html of [funnel("en", { plans: noBundle }), pricing("en", { plans: noBundle })]) {
      expect(html).not.toContain("Grow + Visibility");
      expect(html).not.toContain("grow_visibility");
    }
    expect(names(funnel("en", { plans: noBundle }))).toEqual(["Starter", "Grow", "Scale"]);

    for (const html of [funnel("en", { offer: false }), pricing("en", { offer: false })]) {
      expect(html.toLowerCase()).not.toContain("40% off");
      expect(html).toContain(">€149<");
      expect(html).not.toContain(">€89<");
    }
  });

  it("the yearly figures are /pricing's", () => {
    const grow = startPlans("en", PLANS, true).cards.find((card) => card.tier === "grow")!;
    expect(grow.price).toEqual({ monthly: "€89", yearly: "€74.17" });
    expect(grow.regular).toMatchObject({ monthly: "€149", yearly: "€124.17" });
    expect(grow.caption?.yearly).toBe("Billed €890/year · was €1,490/year");
    const html = pricing("en");
    // The regular price of a year is in its line under the price, not struck beside it.
    for (const figure of ["€74.17", "Billed €890/year · was €1,490/year"]) expect(html).toContain(figure);
  });
});
