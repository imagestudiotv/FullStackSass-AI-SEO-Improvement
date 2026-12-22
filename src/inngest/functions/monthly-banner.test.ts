import { beforeEach, describe, expect, it, vi } from "vitest";

/** The monthly banner's jobs: their wiring and the switch (the rules themselves: lib/monthly-banner/*.test.ts). */
vi.mock("@/inngest/client", () => ({
  inngest: { createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) },
}));
const lib = vi.hoisted(() => ({
  enabled: true,
  monthlyCandidates: vi.fn(async (month: string) => (month ? ["w1", "w2"] : [])),
  makeMonthlyBanner: vi.fn(async (websiteId: string, month: string) => ({ status: "made", bannerId: websiteId && month ? "b1" : "" }) as { status: string; bannerId?: string; reason?: string }),
  emailMonthlyBanner: vi.fn(async (bannerId: string) => ({ status: "sent", id: `m-${bannerId}` })),
}));
vi.mock("@/lib/monthly-banner/switch", () => ({ monthlyBannerEnabled: async () => lib.enabled }));
vi.mock("@/lib/monthly-banner/store", () => ({ monthlyCandidates: lib.monthlyCandidates, makeMonthlyBanner: lib.makeMonthlyBanner, emailMonthlyBanner: lib.emailMonthlyBanner }));

import { monthlyBannerMake, monthlyBannerSchedule } from "./monthly-banner";

type Fn = { config: { id: string; triggers: unknown[]; concurrency: unknown }; handler: (ctx: unknown) => Promise<unknown> };
const schedule = monthlyBannerSchedule as unknown as Fn;
const make = monthlyBannerMake as unknown as Fn;
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

function steps() {
  const sentEvents: unknown[] = [];
  const ran: string[] = [];
  return {
    sentEvents,
    ran,
    step: {
      run: async (id: string, fn: () => unknown) => (ran.push(id), id === "month" ? "2027-01" : fn()),
      sendEvent: async (_id: string, events: unknown[]) => void sentEvents.push(...events),
    },
  };
}

beforeEach(() => {
  lib.enabled = true;
  lib.monthlyCandidates.mockClear();
  lib.makeMonthlyBanner.mockClear();
  lib.emailMonthlyBanner.mockClear();
});

describe("monthly-banner-schedule", () => {
  it("runs on the 1st of each month at 09:00 UTC, one run at a time", () => {
    expect(schedule.config).toMatchObject({ id: "monthly-banner-schedule", triggers: [{ cron: "0 9 1 * *" }], concurrency: { limit: 1 } });
  });

  it("picks nothing while switched off", async () => {
    lib.enabled = false;
    const { step, sentEvents } = steps();
    expect(await schedule.handler({ step, logger })).toEqual({ month: "2027-01", switchedOff: true, queued: 0 });
    expect(lib.monthlyCandidates).not.toHaveBeenCalled();
    expect(sentEvents).toHaveLength(0);
  });

  it("queues one event per website, its id the website and the month", async () => {
    const { step, sentEvents } = steps();
    expect(await schedule.handler({ step, logger })).toEqual({ month: "2027-01", switchedOff: false, queued: 2 });
    expect(lib.monthlyCandidates).toHaveBeenCalledWith("2027-01");
    expect(sentEvents).toEqual([
      { id: "monthly-banner:w1:2027-01", name: "monthly-banner/website.make", data: { websiteId: "w1", month: "2027-01" } },
      { id: "monthly-banner:w2:2027-01", name: "monthly-banner/website.make", data: { websiteId: "w2", month: "2027-01" } },
    ]);
  });
});

describe("monthly-banner-make", () => {
  it("makes the banner, then emails it, each in its own step", async () => {
    const { step, ran } = steps();
    expect(await make.handler({ event: { data: { websiteId: "w1", month: "2027-01" } }, step, logger })).toEqual({ status: "made", bannerId: "b1", email: "sent" });
    expect(ran).toEqual(["make", "email"]);
    expect(lib.emailMonthlyBanner).toHaveBeenCalledWith("b1");
  });

  it("sends no email for a banner it did not make", async () => {
    lib.makeMonthlyBanner.mockResolvedValueOnce({ status: "skipped", reason: "switched_off" });
    const { step } = steps();
    expect(await make.handler({ event: { data: { websiteId: "w1", month: "2027-01" } }, step, logger })).toEqual({ status: "skipped", reason: "switched_off" });
    expect(lib.emailMonthlyBanner).not.toHaveBeenCalled();
  });

  it("refuses an event without a website or a month", async () => {
    const { step } = steps();
    expect(await make.handler({ event: { data: { websiteId: "w1", month: "January" } }, step, logger })).toEqual({ outcome: "invalid" });
    expect(lib.makeMonthlyBanner).not.toHaveBeenCalled();
  });
});
