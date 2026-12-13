import { describe, expect, it } from "vitest";

import { FREE_PLAN_LOCKED, FREE_PLAN_PAUSED, FREE_PLAN_PAUSED_TODAY } from "@/lib/plans/free-plan";

import { adminFailureReason, isFreeLimitFailure } from "./article-failure";

describe("adminFailureReason (Admin -> Articles, 10 Dec 2026)", () => {
  it("names Free's own refusals plainly", () => {
    expect(adminFailureReason(FREE_PLAN_PAUSED)).toBe("Free monthly AI limit reached");
    expect(adminFailureReason(FREE_PLAN_PAUSED_TODAY)).toBe("Free daily AI budget used (all Free websites)");
    expect(adminFailureReason(FREE_PLAN_LOCKED)).toBe("Needs a paid plan");
  });

  it("names a lapsed plan, and shortens anything else", () => {
    expect(adminFailureReason("This website's subscription is not active, so nothing further was spent.")).toBe("No active subscription");
    expect(adminFailureReason("x".repeat(200))).toHaveLength(90);
    expect(adminFailureReason("first line\nstack")).toBe("first line");
    expect(adminFailureReason(null)).toBeNull();
    expect(adminFailureReason("  ")).toBeNull();
  });
});

describe("isFreeLimitFailure (Write anyway, 12 Dec 2026)", () => {
  it("is true only for the Free AI limits that Write anyway lifts", () => {
    expect(isFreeLimitFailure(FREE_PLAN_PAUSED)).toBe(true);
    expect(isFreeLimitFailure(FREE_PLAN_PAUSED_TODAY)).toBe(true);
    expect(isFreeLimitFailure(FREE_PLAN_LOCKED)).toBe(false);
    expect(isFreeLimitFailure("Timeout")).toBe(false);
    expect(isFreeLimitFailure(null)).toBe(false);
  });
});
