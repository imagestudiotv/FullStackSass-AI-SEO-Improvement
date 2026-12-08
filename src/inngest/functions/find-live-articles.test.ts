import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The find-live-articles job's wiring: once a day, the websites listed, then
 * checked a few at a time, each batch its own step.
 */

vi.mock("@/inngest/client", () => ({
  inngest: { createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) },
}));
const check = vi.hoisted(() => ({ pendingLiveChecks: vi.fn(), checkSites: vi.fn() }));
vi.mock("@/lib/indexing/live-check", () => check);

import { findLiveArticles, SITES_PER_STEP } from "./find-live-articles";

type Fn = { config: { id: string; triggers: unknown[]; concurrency: unknown }; handler: (ctx: unknown) => Promise<unknown> };
const job = findLiveArticles as unknown as Fn;
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const steps: string[] = [];
const step = { run: async (id: string, fn: () => unknown) => (steps.push(id), fn()) };

beforeEach(() => {
  steps.length = 0;
  check.pendingLiveChecks.mockReset();
  check.checkSites.mockReset();
});

describe("find-live-articles", () => {
  it("runs once a day, one run at a time", () => {
    expect(job.config.id).toBe("find-live-articles");
    expect(job.config.triggers).toEqual([{ cron: "40 4 * * *" }]);
    expect(job.config.concurrency).toEqual({ limit: 1 });
  });

  it("checks the websites in batches, each its own step, and adds up what was found", async () => {
    const sites = Array.from({ length: SITES_PER_STEP + 2 }, (_, i) => ({ websiteId: `w${i}`, url: "https://a.test", domain: "a.test", sitemapUrl: null, articles: [] }));
    check.pendingLiveChecks.mockResolvedValue(sites);
    check.checkSites.mockImplementation(async (batch: unknown[]) => ({ sites: batch.length, found: 1, requests: 3 }));

    expect(await job.handler({ step, logger })).toEqual({ sites: SITES_PER_STEP + 2, found: 2, requests: 6 });
    expect(steps).toEqual(["list-websites", "check-0", "check-1"]);
    expect(check.checkSites.mock.calls.map(([batch]) => (batch as unknown[]).length)).toEqual([SITES_PER_STEP, 2]);
  });

  it("nothing to look for: no batch at all", async () => {
    check.pendingLiveChecks.mockResolvedValue([]);
    expect(await job.handler({ step, logger })).toEqual({ sites: 0, found: 0, requests: 0 });
    expect(steps).toEqual(["list-websites"]);
  });
});
