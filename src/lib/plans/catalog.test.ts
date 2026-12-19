import { describe, expect, it } from "vitest";

import { activationProblems, BUNDLES, CATALOG_VERSION, catalogRows, isBundleTier, TIERS } from "../../../scripts/plan-catalog.mjs";
import { planHasVisibilityPerks } from "./benefits";
import { GROW_VISIBILITY_TIER, isDirectPurchaseTier, planFeatures, signUpForPlan } from "./features";

/** What the plans table should hold for a catalog that is ready to sell. */
const readyRows = () =>
  catalogRows().map((row) => ({
    tier: row.tier,
    interval: row.interval,
    currency: "eur",
    price_cents: row.priceCents,
    article_limit: row.articleLimit,
    social_post_limit: row.socialPostLimit,
    keyword_limit: row.keywordLimit,
    monthly_credits: row.monthlyCredits,
    stripe_price_id: `price_${row.tier}_${row.interval}`,
  }));

describe("the plan catalog", () => {
  it("is the client's line-up (designs of 2026-11-04 and, with Starter, 2026-12-19; allowances of 2026-11-21)", () => {
    expect(TIERS.map((t) => [t.name, t.monthlyCents, t.articleLimit, t.socialPostLimit, t.keywordLimit])).toEqual([
      ["Starter", 8200, 8, 30, 100],
      ["Launch", 9900, 30, 60, 300],
      ["Grow", 14900, 30, 90, 300],
      ["Scale", 34900, 60, 180, 1200],
    ]);
  });

  it("is a new version, so no plan a subscriber holds is repriced", () => {
    expect(CATALOG_VERSION).toBeGreaterThan(1);
  });

  it("gives every tier a monthly row and an annual row at ten months' price, and each bundle a monthly row", () => {
    const rows = catalogRows();
    expect(rows).toHaveLength(TIERS.length * 2 + BUNDLES.length);
    for (const tier of TIERS) {
      const annual = rows.find((row) => row.tier === tier.tier && row.interval === "year");
      expect(annual?.priceCents).toBe(tier.monthlyCents * 10);
      expect(annual?.name).toBe(`${tier.name} (Annual)`);
    }
  });

  it("gives each plan enough credits for the social posts it advertises, at the client's 1 credit a post", () => {
    for (const tier of TIERS) expect(tier.monthlyCredits).toBeGreaterThanOrEqual(tier.socialPostLimit);
  });

  it("gets more expensive and larger up the line", () => {
    const by = (key: "monthlyCents" | "articleLimit" | "socialPostLimit") => TIERS.map((t) => t[key]);
    for (const key of ["monthlyCents", "articleLimit", "socialPostLimit"] as const) {
      expect(by(key)).toEqual([...by(key)].sort((a, b) => a - b));
    }
  });
});

describe("Grow + Visibility (client, 2026-11-11)", () => {
  const bundle = catalogRows().filter((row) => row.tier === GROW_VISIBILITY_TIER);
  const grow = TIERS.find((tier) => tier.tier === "grow")!;

  it("has visibility perks, as Scale does and Launch and Grow do not, as the pricing page lists them (2026-11-24)", () => {
    expect(planHasVisibilityPerks(GROW_VISIBILITY_TIER)).toBe(true);
    expect(planHasVisibilityPerks("grow")).toBe(false);
    expect(planHasVisibilityPerks("scale")).toBe(true);
    expect(planHasVisibilityPerks("launch")).toBe(false);
    // Starter, on sale since 2026-12-19: the design's table says no to all three.
    expect(planHasVisibilityPerks("starter")).toBe(false);
    expect(planHasVisibilityPerks(null)).toBe(false);
  });

  it("is one monthly row at EUR 99, a direct purchase in the app too", () => {
    expect(bundle).toHaveLength(1);
    expect(bundle[0]).toMatchObject({ name: "Grow + Visibility", interval: "month", priceCents: 12900 });
    expect(isBundleTier(GROW_VISIBILITY_TIER)).toBe(true);
    expect(isDirectPurchaseTier(GROW_VISIBILITY_TIER)).toBe(true);
    expect(isDirectPurchaseTier("grow")).toBe(false);
  });

  it("has the Grow plan's articles, sites and credits, and more social posts and search terms (client, 2026-11-21)", () => {
    for (const key of ["articleLimit", "siteLimit", "monthlyCredits"] as const) {
      expect(bundle[0][key]).toBe(grow[key]);
    }
    expect(bundle[0]).toMatchObject({ articleLimit: 30, socialPostLimit: 120, keywordLimit: 400 });
    expect(bundle[0].socialPostLimit).toBeGreaterThan(grow.socialPostLimit);
    expect(bundle[0].keywordLimit).toBeGreaterThan(grow.keywordLimit);
    // Credits cover its social posts at 1 credit a post, as for the tiers.
    expect(bundle[0].monthlyCredits).toBeGreaterThanOrEqual(bundle[0].socialPostLimit);
  });

  it("states the page's search terms: Starter 100, Launch 300, Grow 300, Scale 1,200", () => {
    expect(TIERS.map((tier) => tier.keywordLimit)).toEqual([100, 300, 300, 1200]);
  });

  it("goes through sign-up straight to its own plan step", () => {
    expect(signUpForPlan(GROW_VISIBILITY_TIER)).toBe("/sign-up?next=%2Fonboarding%2Fwebsite%3Fplan%3Dgrow_visibility");
  });
});

/** The rows as they were on sale before Starter (2026-12-19). Never repriced, never given other limits: subscribers are on them. */
describe("Starter beside the plans people already pay for (client, 2026-12-19)", () => {
  const rowOf = (tier: string, interval: string) => catalogRows().find((row) => row.tier === tier && row.interval === interval)!;
  const figures = (tier: string, interval = "month") => {
    const { priceCents, articleLimit, socialPostLimit, keywordLimit, siteLimit, monthlyCredits } = rowOf(tier, interval);
    return [priceCents, articleLimit, socialPostLimit, keywordLimit, siteLimit, monthlyCredits];
  };

  it("leaves every row a subscriber can be on exactly as it was", () => {
    expect(CATALOG_VERSION).toBe(2);
    expect(figures("launch")).toEqual([9900, 30, 60, 300, 3, 250]);
    expect(figures("launch", "year")).toEqual([99000, 30, 60, 300, 3, 250]);
    expect(figures("grow")).toEqual([14900, 30, 90, 300, 3, 250]);
    expect(figures("grow", "year")).toEqual([149000, 30, 90, 300, 3, 250]);
    expect(figures("scale")).toEqual([34900, 60, 180, 1200, 10, 700]);
    expect(figures("scale", "year")).toEqual([349000, 60, 180, 1200, 10, 700]);
    expect(figures("grow_visibility")).toEqual([12900, 30, 120, 400, 3, 250]);
  });

  it("is EUR 82 a month and EUR 820 a year before the launch price: 8 articles, 30 posts, 100 terms, 1 website, 100 credits", () => {
    expect(figures("starter")).toEqual([8200, 8, 30, 100, 1, 100]);
    expect(figures("starter", "year")).toEqual([82000, 8, 30, 100, 1, 100]);
  });

  it("stays off sale until it has its Stripe prices", () => {
    const rows = readyRows().map((row) => (row.tier === "starter" ? { ...row, stripe_price_id: null } : row));
    expect(activationProblems(rows)).toEqual(["starter/month: no Stripe price - run stripe:setup", "starter/year: no Stripe price - run stripe:setup"]);
  });

  it("is refused with other credits or search terms than the page states", () => {
    const rows = readyRows().map((row) => (row.tier === "starter" && row.interval === "month" ? { ...row, monthly_credits: 250 } : row));
    expect(activationProblems(rows)).toEqual(["starter/month: differs from scripts/plan-catalog.mjs - run db:seed"]);
  });
});

describe("activating a catalog", () => {
  it("allows a complete catalog with every Stripe price", () => {
    expect(activationProblems(readyRows())).toEqual([]);
  });

  it("refuses a plan nobody could pay for, unless told this is a local database", () => {
    const rows = readyRows().map((row) => (row.tier === "launch" ? { ...row, stripe_price_id: null } : row));
    expect(activationProblems(rows)).toEqual([
      "launch/month: no Stripe price - run stripe:setup",
      "launch/year: no Stripe price - run stripe:setup",
    ]);
    expect(activationProblems(rows, { requireStripe: false })).toEqual([]);
  });

  it("keeps the bundle off sale until it has its Stripe price", () => {
    const rows = readyRows().map((row) => (row.tier === GROW_VISIBILITY_TIER ? { ...row, stripe_price_id: null } : row));
    expect(activationProblems(rows)).toEqual(["grow_visibility/month: no Stripe price - run stripe:setup"]);
  });

  it("refuses a missing row, even locally", () => {
    const rows = readyRows().filter((row) => !(row.tier === "scale" && row.interval === "year"));
    expect(activationProblems(rows, { requireStripe: false })).toEqual(["scale/year: not in the database - run db:seed"]);
  });

  it("refuses a row that has drifted from the catalog, even locally", () => {
    const rows = readyRows().map((row) => (row.tier === "grow" && row.interval === "month" ? { ...row, price_cents: 9900 } : row));
    expect(activationProblems(rows, { requireStripe: false })).toEqual(["grow/month: differs from scripts/plan-catalog.mjs - run db:seed"]);
  });
});

describe("the plan surfaces", () => {
  const picker = { id: "p", name: "Grow", currency: "eur", interval: "month", priceCents: 14900, keywordLimit: 300, siteLimit: 3, monthlyCredits: 250 };

  it("carries a plan's button through the website step to the plan step", () => {
    expect(signUpForPlan("launch")).toBe("/sign-up?next=%2Fonboarding%2Fwebsite%3Fplan%3Dlaunch");
  });

  it("states the plan's own articles and social posts", () => {
    const features = planFeatures({ ...picker, tier: "grow", articleLimit: 30, socialPostLimit: 90 });
    expect(features).toContain("30 branded articles a month - one a day");
    // A cover image is added only when image generation is available, so none is promised.
    expect(features.join(" ")).not.toMatch(/image/i);
    expect(features).toContain("90 social posts a month");
  });

  it("states no social posts for a plan from before they were stated", () => {
    const features = planFeatures({ ...picker, tier: "grow", articleLimit: 30, socialPostLimit: 0 });
    expect(features.some((line) => line.includes("social posts"))).toBe(false);
  });
});
