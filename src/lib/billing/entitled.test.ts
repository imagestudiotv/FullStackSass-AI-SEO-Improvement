import { beforeEach, describe, expect, it, vi } from "vitest";

import { FREE_PLAN_LOCKED, FREE_PLAN_PAUSED, FREE_PLAN_PAUSED_TODAY } from "@/lib/plans/free-plan";

const limit = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
const pause = vi.hoisted(() => ({ value: { paused: false } as { paused: boolean; reason?: string } }));

vi.mock("@/lib/usage", () => ({ checkLimit: vi.fn(async () => limit.value) }));
vi.mock("@/lib/plans/free-plan-server", () => ({ freePlanPause: vi.fn(async () => pause.value) }));
vi.mock("@/lib/billing/internal-testing", () => ({ isInternalTestingWebsite: vi.fn(async () => false) }));

import { requireEntitledForSpend } from "./entitled";

/**
 * 10 Dec 2026: a Free website past its monthly AI budget had its article fail
 * with "This website's subscription is not active" - it never had one.
 */
describe("requireEntitledForSpend's refusal says why", () => {
  beforeEach(() => {
    limit.value = { ok: true, free: true };
    pause.value = { paused: false };
  });

  it("keeps Free's monthly and daily limits in their own words", async () => {
    pause.value = { paused: true, reason: "monthly_cap" };
    await expect(requireEntitledForSpend("w", { freeArticles: true })).rejects.toThrow(FREE_PLAN_PAUSED);
    pause.value = { paused: true, reason: "daily_budget" };
    await expect(requireEntitledForSpend("w", { freeArticles: true })).rejects.toThrow(FREE_PLAN_PAUSED_TODAY);
  });

  it("says a paid feature needs a plan on Free", async () => {
    await expect(requireEntitledForSpend("w")).rejects.toThrow(FREE_PLAN_LOCKED);
  });

  it("still says a lapsed subscription is not active", async () => {
    limit.value = { ok: false, reason: "subscription_inactive" };
    await expect(requireEntitledForSpend("w", { freeArticles: true })).rejects.toThrow("subscription is not active");
  });

  it("lets an allowed spend through", async () => {
    await expect(requireEntitledForSpend("w", { freeArticles: true })).resolves.toBeUndefined();
  });
});
