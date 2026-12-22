import { describe, expect, it } from "vitest";

import { isMonth, monthlyEligibility, monthOf, monthStart, type MonthlyCandidate } from "./rules";
import { bannerImageToken, checkBannerImageToken } from "./token";

const active: MonthlyCandidate = { plan: "paid", ownerConfirmed: false, ownWebsite: true, hasThisMonth: false };

describe("which websites get a monthly banner", () => {
  it("paid and trial websites, and Free only with a confirmed account", () => {
    expect(monthlyEligibility(active)).toEqual({ eligible: true });
    expect(monthlyEligibility({ ...active, plan: "trial" })).toEqual({ eligible: true });
    expect(monthlyEligibility({ ...active, plan: "free" })).toEqual({ eligible: false, reason: "free_unconfirmed" });
    expect(monthlyEligibility({ ...active, plan: "free", ownerConfirmed: true })).toEqual({ eligible: true });
    expect(monthlyEligibility({ ...active, plan: "none", ownerConfirmed: true })).toEqual({ eligible: false, reason: "no_plan" });
  });

  it("never a social page, and never twice in a month", () => {
    expect(monthlyEligibility({ ...active, ownWebsite: false })).toEqual({ eligible: false, reason: "not_a_website" });
    expect(monthlyEligibility({ ...active, hasThisMonth: true })).toEqual({ eligible: false, reason: "done_this_month" });
  });
});

describe("the month", () => {
  it("is the UTC calendar month", () => {
    expect(monthOf(new Date("2027-01-01T00:00:00Z"))).toBe("2027-01");
    // Late on 31 December in New York is already January in UTC.
    expect(monthOf(new Date("2026-12-31T23:30:00-05:00"))).toBe("2027-01");
    expect(monthOf(new Date("2026-12-31T23:59:59Z"))).toBe("2026-12");
    expect(monthStart("2027-02").toISOString()).toBe("2027-02-01T00:00:00.000Z");
    expect(isMonth("2027-13")).toBe(false);
    expect(isMonth("2027-09")).toBe(true);
  });
});

describe("the email picture's token", () => {
  it("opens one banner only, and nothing without the secret", () => {
    const token = bannerImageToken("b1", "secret-one");
    expect(checkBannerImageToken("b1", token, "secret-one")).toBe(true);
    expect(checkBannerImageToken("b2", token, "secret-one")).toBe(false);
    expect(checkBannerImageToken("b1", token, "secret-two")).toBe(false);
    expect(checkBannerImageToken("b1", null, "secret-one")).toBe(false);
    expect(bannerImageToken("b1", null)).toBeNull();
  });
});
