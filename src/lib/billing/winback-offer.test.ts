import { describe, expect, it } from "vitest";

import { WINBACK_PERCENT_OFF, WINBACK_TIERS, winbackCouponFor, winbackCovers, winbackFirstPaymentCents } from "@/lib/billing/winback-offer";
import { TIERS, WINBACK_STRIPE_COUPONS } from "../../../scripts/plan-catalog.mjs";

/** The win-back coupons: every plan it covers has exactly one that its Stripe product is in. */
describe("which win-back coupon a plan gets", () => {
  it("is the coupon the setup script limits to that plan's product", () => {
    expect([...WINBACK_TIERS].sort()).toEqual(TIERS.map((tier) => tier.tier).sort());
    for (const tier of WINBACK_TIERS) {
      const made = WINBACK_STRIPE_COUPONS.filter((coupon) => coupon.tiers.includes(tier));
      expect(made.map((coupon) => coupon.id)).toEqual([winbackCouponFor({ tier })]);
      expect(made[0].percentOff).toBe(WINBACK_PERCENT_OFF);
    }
  });

  it("leaves the coupon that exists at Stripe as it was: Launch, Grow and Scale", () => {
    expect(WINBACK_STRIPE_COUPONS[0]).toEqual({ id: "WINBACK20", percentOff: 20, tiers: ["launch", "grow", "scale"] });
  });

  it("covers Starter, 20% off its regular EUR 82, and never the bundle", () => {
    expect(winbackFirstPaymentCents({ tier: "starter", interval: "month", currency: "eur", priceCents: 8200 })).toBe(6560);
    expect(winbackCovers({ tier: "grow_visibility" })).toBe(false);
  });
});
