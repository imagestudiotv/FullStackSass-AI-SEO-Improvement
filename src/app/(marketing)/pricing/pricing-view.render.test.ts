import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { PlanRow } from "@/lib/billing-shared";
import { LOCALES } from "@/lib/i18n/config";
import { planOfferCopy } from "@/lib/i18n/plan-offer";
import { pricingPageCopy } from "@/lib/i18n/pricing-page";
import type { Testimonial } from "@/lib/marketing/testimonials";
import { TRIAL_DAYS } from "@/lib/plans/features";
import { catalogRows } from "../../../../scripts/plan-catalog.mjs";

/**
 * The pricing page (client's design of 2026-12-19, RepGet-Pricing-v4) as each language renders
 * it, from the catalogue's own rows: the offer prices the design shows, the
 * links it names, the bundle only while it is on sale, and every figure from
 * the plan rows.
 */

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) =>
    createElement("a", { href, ...rest, prefetch: undefined }, children),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }),
}));

import { cardPrices } from "./prices";
import { PricingView } from "./pricing-view";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;").replace(/</g, "&lt;");

/** The catalogue's rows (scripts/plan-catalog.mjs), as listPlans returns them on sale. */
const PLANS = catalogRows().map(
  (row, index) =>
    ({
      id: `${row.tier}_${row.interval}`,
      name: row.name,
      tier: row.tier,
      interval: row.interval,
      currency: "eur",
      priceCents: row.priceCents,
      articleLimit: row.articleLimit,
      socialPostLimit: row.socialPostLimit,
      keywordLimit: row.keywordLimit,
      siteLimit: row.siteLimit,
      monthlyCredits: row.monthlyCredits,
      sortOrder: index,
      isActive: true,
    }) as unknown as PlanRow,
);
const WITHOUT_BUNDLE = PLANS.filter((plan) => plan.tier !== "grow_visibility");

const render = (props: Partial<Parameters<typeof PricingView>[0]> = {}) =>
  renderToStaticMarkup(createElement(PricingView, { locale: "en", plans: PLANS, testimonials: [] as Testimonial[], offer: true, ...props }));

/** A plan's card, up to the next one. */
const cardOf = (html: string, tier: string) => {
  const at = html.indexOf(`data-plan="${tier}"`);
  return html.slice(at, html.indexOf("</article>", at));
};
const text = (html: string) => html.replace(/<[^>]+>/g, " ");
/** The comparison's row with this label: its cells, Starter / Grow / Scale. */
const cells = (html: string, label: string) => {
  const table = html.slice(html.indexOf("<table"), html.indexOf("</table>"));
  const at = table.indexOf(`>${esc(label)}<`);
  expect(at, label).toBeGreaterThan(0);
  return [...table.slice(at, table.indexOf("</tr>", at)).matchAll(/<td[^>]*>(.*?)<\/td>/g)].map((m) => m[1].replace(/<[^>]+>/g, ""));
};

describe("the price display", () => {
  const TIER: Record<number, string> = { 9900: "launch", 14900: "grow", 34900: "scale" };
  const month = (cents: number) => ({ tier: TIER[cents] ?? "other", interval: "month", priceCents: cents, currency: "eur" });
  const year = (cents: number) => ({ tier: TIER[cents / 10] ?? "other", interval: "year", priceCents: cents, currency: "eur" });

  it("monthly: 40% off rounded down to the euro, against the regular price", () => {
    expect([9900, 14900, 34900].map((cents) => cardPrices(month(cents), null, true).monthly)).toEqual([
      { regular: "€99", price: "€59" },
      { regular: "€149", price: "€89" },
      { regular: "€349", price: "€209" },
    ]);
  });

  it("yearly: per month as the design quotes it, and the first year's total", () => {
    expect(cardPrices(month(9900), year(99000), true).yearly).toEqual({ regular: "€82.50", price: "€49.17", total: "€590", regularTotal: "€990" });
    expect(cardPrices(month(14900), year(149000), true).yearly).toEqual({ regular: "€124.17", price: "€74.17", total: "€890", regularTotal: "€1,490" });
    expect(cardPrices(month(34900), year(349000), true).yearly).toEqual({ regular: "€290.83", price: "€174.17", total: "€2,090", regularTotal: "€3,490" });
  });

  it("only the discounts checkout applies: a price no coupon covers is shown as it is", () => {
    expect(cardPrices(month(12300), year(123000), true)).toEqual({
      monthly: { regular: "€123", price: "€123" },
      yearly: { regular: "€102.50", price: "€102.50", total: "€1,230", regularTotal: "€1,230" },
    });
  });

  it("without the offer, the regular prices only", () => {
    expect(cardPrices(month(9900), year(99000), false)).toEqual({
      monthly: { regular: "€99", price: "€99" },
      yearly: { regular: "€82.50", price: "€82.50", total: "€990", regularTotal: "€990" },
    });
  });
});

describe("the pricing page", () => {
  it("shows the design's plans and figures, from the plan rows, Starter first", () => {
    const html = render();
    expect([...html.matchAll(/<article[^>]*data-plan="(\w+)"/g)].map((m) => m[1])).toEqual(["starter", "grow", "scale"]);
    for (const text of ["€49", "€82", "€89", "€149", "€209", "€349"]) expect(html).toContain(`>${text}<`);
    // Yearly: ten months, told per month and as the year's total.
    for (const text of ["€40.83", "€74.17", "€174.17"]) expect(html).toContain(`>${text}<`);
    expect(html).toContain("Billed €490/year · was €820/year");
    expect(html).toContain("Billed €890/year · was €1,490/year");
    expect(html).toContain("Billed €2,090/year · was €3,490/year");
    // Launch is off sale (2026-11-19): its rows are still active, its card is gone.
    expect(html).not.toContain("Billed €590/year");
    expect(html).not.toContain("Launch");
    expect(html.match(/>40% off</g)).toHaveLength(3);
    expect(html).toContain("Start at €49 a month");
    // The plan rows' allowances: articles and social posts on each card.
    const stats = (card: string) => [...card.matchAll(/<b>([\d,]+)<\/b>(?:SEO articles|Social posts) \/ mo/g)].map((m) => m[1]);
    expect(stats(cardOf(html, "starter"))).toEqual(["8", "30"]);
    expect(stats(cardOf(html, "grow"))).toEqual(["30", "90"]);
    expect(stats(cardOf(html, "scale"))).toEqual(["60", "180"]);
    expect(stats(html)).toHaveLength(6);
    expect(text(cardOf(html, "grow"))).toContain("300 search terms per month");
    expect(text(cardOf(html, "scale"))).toContain("1,200 search terms per month");
    expect(text(cardOf(html, "scale"))).toContain("AI checks for up to 50 questions");
  });

  it("each card's button goes straight to the sign-up for that plan, with no dialog in between (Daniel, 21 Dec)", () => {
    const html = render();
    for (const tier of ["starter", "grow", "scale", "grow_visibility"]) {
      const signUp = `href="/sign-up?next=%2Fonboarding%2Fwebsite%3Fplan%3D${tier}"`;
      expect(html, tier).toMatch(new RegExp(`<a[^>]*${signUp.replace(/[?.%]/g, "\\$&")}[^>]*data-choose="${tier}"`));
      expect(html.split(signUp), tier).toHaveLength(2);
    }
    expect(html).not.toContain("popover");
    expect(html).not.toContain('role="dialog"');
    expect(html).toContain('href="/refunds"');
    expect(html).toContain('href="/contact"');
    expect(html).toContain('href="/sign-up"');
  });

  it.each(LOCALES)("%s: the trial plans' buttons say they start the free trial; Grow + Visibility, bought outright, does not (client, 22 Dec)", (locale) => {
    const html = render({ locale });
    const t = planOfferCopy(locale);
    const trial = esc(t.trialCta.replace("{days}", String(TRIAL_DAYS)));
    for (const tier of ["starter", "grow", "scale"]) {
      const card = cardOf(html, tier);
      expect(card, tier).toContain(trial);
      expect(card, tier).not.toContain(esc(t.choose.replace("{plan}", PLANS.find((p) => p.tier === tier)!.name)));
    }
    const band = html.slice(html.indexOf('data-offer="grow_visibility"'), html.indexOf("</aside>"));
    expect(band).not.toContain(trial);
    expect(band).toContain(esc(t.bundle.cta));
  });

  it("Grow + Visibility is the featured offer: EUR 129 a month, no struck price and no saving, not a card of its own", () => {
    const html = render();
    const band = html.slice(html.indexOf('data-offer="grow_visibility"'), html.indexOf("</aside>"));
    expect(band).toContain("Featured offer");
    expect(band).toContain("<b>€129</b>");
    expect(band).toContain("Get 30 articles, 120 social posts and 400 search terms each month");
    expect(band).not.toContain("<s>");
    expect(html).not.toContain("€299");
    expect(html).not.toContain("57%");
    expect(html).not.toContain('data-plan="grow_visibility"');
  });

  it("leaves the bundle, and the questions about it, out while it is not on sale", () => {
    const html = render({ plans: WITHOUT_BUNDLE });
    expect(html).not.toContain("grow_visibility");
    expect(html).not.toContain("Grow + Visibility");
    const all = pricingPageCopy("en").faq.groups.flatMap((group) => group.items);
    const named = all.filter((item) => `${item.q} ${item.a}`.includes("Grow + Visibility"));
    expect(named.length).toBeGreaterThan(0);
    expect(render()).toContain(`${all.length} answers to explore`);
    expect(html).toContain(`${all.length - named.length} answers to explore`);
  });

  it("without the REPGET offer, no discount is claimed", () => {
    const html = render({ offer: false });
    expect(html).not.toContain("40% off");
    expect(html).not.toContain("<s>");
    expect(html).toContain("Start at €82 a month");
    expect(html).toContain("Billed €1,490/year");
  });

  it("the monthly prices stay in the table whatever the switch says, and there is no switch without yearly plans", () => {
    const html = render();
    expect(cells(html, "Monthly price")).toEqual(["€49", "€89", "€209"]);
    const monthlyOnly = render({ plans: PLANS.filter((plan) => plan.interval === "month") });
    expect(monthlyOnly).not.toContain("<fieldset");
    expect(monthlyOnly).not.toContain("/year");
  });

  it("shows no customer stories while none is published, and no plans while none is on sale", () => {
    expect(render()).not.toContain("repget-reviews");
    const empty = render({ plans: [] });
    expect(empty).not.toContain("data-plan=");
    expect(empty).not.toContain("<table");
    expect(empty).not.toContain("popover");
    expect(empty).toContain("Everything to grow.");
    expect(empty).toContain("Start with proof.");
    expect(empty).not.toMatch(/\{\w+\}/);
  });

  it("renders every language, in its own words, with the same figures", () => {
    for (const locale of LOCALES) {
      const t = pricingPageCopy(locale);
      const offer = planOfferCopy(locale);
      const html = render({ locale });
      expect(html).toContain(esc(offer.titleAccent));
      expect(html).toContain(esc(offer.compare.title));
      expect(html).toContain(esc(t.trial.titleLines[0]));
      for (const price of ["€49", "€89", "€209"]) expect(html).toContain(`>${price}<`);
      for (const tier of ["starter", "grow", "scale"] as const) expect(cardOf(html, tier), locale).toContain(esc(offer.tiers[tier].tagline));
      expect(t.faq.groups.flatMap((group) => group.items), locale).toHaveLength(pricingPageCopy("en").faq.groups.flatMap((group) => group.items).length);
      expect(html).not.toMatch(/\{\w+\}|undefined/);
    }
  });
});

describe("the Free plan is closed for new customers (Daniel, 2026-12-20)", () => {
  it.each(LOCALES)("%s: no Free card, column, price or sign-up, and no answer about it", (locale) => {
    const html = render({ locale });
    expect(html).not.toContain("plan%3Dfree");
    expect(html).not.toContain(">€0<");
    expect(html).not.toContain(">Free<");
    // Plan names stay in English in every language, so the name alone would give it away.
    if (locale !== "en") expect(text(html)).not.toMatch(/\bFree\b/);
    else expect(text(html)).not.toMatch(/Free plan|FREE FOREVER|[Nn]o credit card|on Free\b/);
  });
});

describe("the comparison (client, 2026-12-19)", () => {
  it("what Starter leaves to Grow is a dash, its audit and AI check are once a month", () => {
    const html = render();
    expect(cells(html, "SEO site audits")).toEqual(["1 per month", "✓", "✓"]);
    for (const row of ["Automatic content repurposing", "Keyword clustering"]) expect(cells(html, row), row).toEqual(["—", "✓", "✓"]);
    expect(cells(html, "Websites per subscription")).toEqual(["1", "1", "1"]);
    expect(cells(html, "Search terms researched per month")).toEqual(["100", "300", "1,200"]);
  });

  it("has the RepGet Impact projects: 1, 5 and 20", () => {
    for (const locale of LOCALES) expect(cells(render({ locale }), planOfferCopy(locale).compare.rows.impact.label), locale).toEqual(["1", "5", "20"]);
  });

  it("the visibility perks are Scale's (Priority) and the bundle's, never Grow's", () => {
    for (const locale of LOCALES) {
      const offer = planOfferCopy(locale);
      const html = render({ locale });
      for (const key of ["blog", "channels", "email"] as const) {
        expect(cells(html, offer.compare.rows[key].label), `${locale} ${key}`).toEqual(["—", "—", esc(offer.compare.priority)]);
      }
      expect(cells(html, offer.compare.rows.partners.label), locale).toEqual(["✓", "✓", "✓"]);
    }
  });
});

describe("no unverified claims (2026-11-19)", () => {
  it("claims no follower count, domain rating, round-the-clock support or promotion terms", () => {
    for (const locale of LOCALES) {
      const html = render({ locale });
      expect(html, locale).not.toMatch(/40K|DR ?-?60|24\/7|24 ?h\/24|rund um die Uhr/);
      expect(html, locale).not.toMatch(/promotion terms|offer terms|campaign terms|condiciones de (promoción|la oferta|campaña)|conditions (de promotion|de l&#x27;offre|de campagne)|condizioni (di promozione|dell&#x27;offerta|di campagna)|Werbebedingungen|Angebotsbedingungen|Kampagnenbedingungen/);
    }
  });

  it("the FAQ says where the visibility perks are: never that Grow has them", () => {
    for (const locale of LOCALES) {
      const items = pricingPageCopy(locale).faq.groups.at(-1)!.items;
      const [which, priority, bundle] = items;
      expect(which.a, locale).toContain("Grow + Visibility");
      expect(which.a, locale).toMatch(/Grow (does not include|no las incluye|ne les comprend pas|non include|enthält diese Vorteile nicht|nu le include)/);
      expect(priority.a, locale).not.toContain("Grow");
      expect(bundle.q, locale).toContain("Grow + Visibility");
      expect(bundle.a, locale).toMatch(/Grow (on its own does not|por sí solo no|seule ne|da solo non|allein enthält|singur nu)/);
      for (const item of items) expect(item.a, locale).not.toMatch(/[\u2013\u2014]/);
    }
  });
});
