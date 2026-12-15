import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { page } from "./pages.fixture";
import type { ScanEvent } from "./types";

/**
 * The live scan reports each step when it really happens (Dec 12 ticket):
 * the homepage step ends with the first page read, page counts follow the
 * crawler, and a repeat check within a day reuses the stored report.
 */

const mocks = vi.hoisted(() => ({
  crawl: vi.fn(),
  recent: vi.fn(),
  save: vi.fn(),
  guard: vi.fn(),
  reserve: vi.fn(),
  lease: vi.fn(),
  failure: vi.fn(),
  markFailed: vi.fn(),
  load: vi.fn(),
}));

vi.mock("@/lib/audit/crawler", () => ({ crawlSite: mocks.crawl }));
vi.mock("@/lib/audit/robots", () => ({ fetchRobotsTxt: async () => "User-agent: *\nDisallow:\n" }));
vi.mock("./llms", () => ({ hasLlmsTxt: async () => false }));
vi.mock("./report-store", () => ({
  newReportId: () => "R".repeat(22),
  recentReportId: mocks.recent,
  loadReport: mocks.load,
  saveReport: mocks.save,
  markScanFailed: mocks.markFailed,
  recentScanFailure: mocks.failure,
}));
vi.mock("@/lib/billing/spend-quota", () => ({
  reserveAll: mocks.reserve,
  consumeReservation: async () => "paid",
  acquireLease: mocks.lease,
  releaseLease: async () => true,
}));
vi.mock("@/lib/tools/public-guard", () => ({ guardPublicTool: mocks.guard }));

import { runInteractiveAudit } from "./run";

const collect = async (input = "example.com", signal?: AbortSignal) => {
  const events: ScanEvent[] = [];
  await runInteractiveAudit(input, "visitor", (event) => events.push(event), signal);
  return events;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.recent.mockResolvedValue(null);
  mocks.save.mockResolvedValue(undefined);
  mocks.reserve.mockResolvedValue({ ok: true, reservations: [{ id: "r1", key: "k" }] });
  mocks.lease.mockResolvedValue({ key: "lease", holder: "me" });
  mocks.failure.mockResolvedValue(null);
  mocks.markFailed.mockResolvedValue(undefined);
  mocks.load.mockResolvedValue(null);
  mocks.guard.mockImplementation(async ({ run }: { run: () => Promise<unknown> }) => ({ ok: true, value: await run() }));
  mocks.crawl.mockImplementation(async (_url: string, max: number, onProgress: (crawled: number, found: number) => Promise<void>) => {
    await onProgress(1, 4);
    await onProgress(2, 4);
    return { pages: [page(), page({ finalUrl: "https://example.com/about" })], failures: [], discovered: 4, max };
  });
});

describe("the live scan", () => {
  it("emits each step as it happens, with the crawler's page counts, then the report", async () => {
    const events = await collect();
    const lines = events.map((e) => (e.type === "step" ? `${e.step}:${e.status}` : e.type === "pages" ? `pages ${e.crawled}/${e.max}` : e.type));
    expect(lines.slice(0, 5)).toEqual(["homepage:running", "homepage:done", "pages:running", "pages 1/5", "pages 2/5"]);
    expect(lines).toContain("pages:done");
    for (const step of ["technical", "content", "onpage", "speed", "ai", "local", "report"]) {
      expect(lines.indexOf(`${step}:running`)).toBeLessThan(lines.indexOf(`${step}:done`));
    }
    expect(events.at(-1)).toEqual({ type: "done", reportId: "R".repeat(22) });
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.save.mock.calls[0][0]).toMatchObject({ domain: "example.com", pagesChecked: 2, speed: { available: false } });
  });

  it("reuses a report from the last day without crawling", async () => {
    mocks.recent.mockResolvedValue("C".repeat(22));
    const events = await collect();
    expect(mocks.crawl).not.toHaveBeenCalled();
    expect(events[0]).toEqual({ type: "cached" });
    expect(events.at(-1)).toEqual({ type: "done", reportId: "C".repeat(22) });
  });

  it("a reused report says how many pages its check read, like the report does (live test, 15 Dec)", async () => {
    mocks.recent.mockResolvedValue("C".repeat(22));
    mocks.load.mockResolvedValue({ pagesChecked: 1 });
    const events = await collect();
    expect(events.slice(0, 2)).toEqual([{ type: "cached" }, { type: "pages", crawled: 1, found: 1, max: 5 }]);
    expect(mocks.load).toHaveBeenCalledWith("C".repeat(22));
  });

  it("a reused report whose page count cannot be read still opens, without a made-up count", async () => {
    mocks.recent.mockResolvedValue("C".repeat(22));
    mocks.load.mockRejectedValue(new Error("db down"));
    const events = await collect();
    expect(events.some((event) => event.type === "pages")).toBe(false);
    expect(events.at(-1)).toEqual({ type: "done", reportId: "C".repeat(22) });
  });

  it("refuses an invalid address, and an unreadable site, without a report", async () => {
    expect((await collect("not a url")).at(-1)).toMatchObject({ type: "error", kind: "invalid_url" });
    mocks.crawl.mockResolvedValue({ pages: [], failures: [], discovered: 0 });
    expect((await collect()).at(-1)).toMatchObject({ type: "error", kind: "unreachable" });
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it("passes the free tools' limits on as rate_limited, and a switched-off tool as disabled", async () => {
    mocks.guard.mockResolvedValue({ ok: false, refusal: { kind: "busy", message: "busy" } });
    expect((await collect()).at(-1)).toMatchObject({ type: "error", kind: "rate_limited" });
    mocks.guard.mockResolvedValue({ ok: false, refusal: { kind: "unavailable", message: "off" } });
    expect((await collect()).at(-1)).toMatchObject({ type: "error", kind: "disabled" });
  });
});

describe("waiting behind another check of the same site", () => {
  const IN_PROGRESS = { ok: false, refusal: { kind: "in_progress", message: "in progress", retryAfterSeconds: 15 } };

  beforeEach(() => {
    vi.useFakeTimers();
    mocks.guard.mockResolvedValue(IN_PROGRESS);
  });
  afterEach(() => vi.useRealTimers());

  /** Runs the scan while the clock moves on in 2-second polls. */
  const waitOut = async (signal?: AbortSignal, polls = 50) => {
    const pending = collect("example.com", signal);
    for (let i = 0; i < polls; i += 1) await vi.advanceTimersByTimeAsync(2000);
    return pending;
  };

  it("is admitted on its own quota first: over it, refused at once with no polling", async () => {
    mocks.reserve.mockResolvedValue({ ok: false, rule: { key: "interactive-audit:wait:visitor:visitor", limit: 10, window: { seconds: 3600 } } });
    const events = await collect();
    expect(events.at(-1)).toMatchObject({ type: "error", kind: "rate_limited" });
    expect(mocks.recent).toHaveBeenCalledTimes(1);
    expect(mocks.lease).not.toHaveBeenCalled();
  });

  it("only a few may wait on one site", async () => {
    mocks.lease.mockResolvedValue(null);
    const events = await collect();
    expect(events.at(-1)).toMatchObject({ type: "error", kind: "rate_limited" });
    expect(mocks.lease).toHaveBeenCalledTimes(3);
  });

  it("gets the other check's report when it lands", async () => {
    mocks.recent.mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValue("W".repeat(22));
    const events = await waitOut(undefined, 3);
    expect(events.at(-1)).toEqual({ type: "done", reportId: "W".repeat(22) });
    expect(mocks.crawl).not.toHaveBeenCalled();
  });

  it("stops as soon as the other check fails", async () => {
    mocks.failure.mockResolvedValue("unreachable");
    const events = await waitOut(undefined, 2);
    expect(events.at(-1)).toMatchObject({ type: "error", kind: "unreachable" });
    expect(mocks.failure.mock.calls[0][1]).toBeInstanceOf(Date);
  });

  it("stops when the visitor leaves, without an error line", async () => {
    const controller = new AbortController();
    const pending = collect("example.com", controller.signal);
    await vi.advanceTimersByTimeAsync(2000);
    controller.abort();
    await vi.advanceTimersByTimeAsync(10);
    const events = await pending;
    expect(events).toEqual([]);
    expect(mocks.recent.mock.calls.length).toBeLessThanOrEqual(2);
  });

  it("runs the check itself once the site's lease is free (e.g. the classic audit finished)", async () => {
    let calls = 0;
    mocks.guard.mockImplementation(async ({ run }: { run: () => Promise<unknown> }) => {
      calls += 1;
      return calls < 2 ? IN_PROGRESS : { ok: true, value: await run() };
    });
    const events = await waitOut(undefined, 6);
    expect(mocks.crawl).toHaveBeenCalledTimes(1);
    expect(events.at(-1)).toEqual({ type: "done", reportId: "R".repeat(22) });
  });

  it("marks a failed scan so its waiters stop", async () => {
    vi.useRealTimers();
    mocks.guard.mockImplementation(async ({ run }: { run: () => Promise<unknown> }) => ({ ok: true, value: await run() }));
    mocks.crawl.mockResolvedValue({ pages: [], failures: [], discovered: 0 });
    await collect();
    expect(mocks.markFailed).toHaveBeenCalledWith("example.com", "unreachable");
  });
});
