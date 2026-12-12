import { beforeEach, describe, expect, it, vi } from "vitest";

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
}));

vi.mock("@/lib/audit/crawler", () => ({ crawlSite: mocks.crawl }));
vi.mock("@/lib/audit/robots", () => ({ fetchRobotsTxt: async () => "User-agent: *\nDisallow:\n" }));
vi.mock("./llms", () => ({ hasLlmsTxt: async () => false }));
vi.mock("./report-store", () => ({ newReportId: () => "R".repeat(22), recentReportId: mocks.recent, saveReport: mocks.save }));
vi.mock("@/lib/tools/public-guard", () => ({ guardPublicTool: mocks.guard }));

import { runInteractiveAudit } from "./run";

const collect = async (input = "example.com") => {
  const events: ScanEvent[] = [];
  await runInteractiveAudit(input, "visitor", (event) => events.push(event));
  return events;
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.recent.mockResolvedValue(null);
  mocks.save.mockResolvedValue(undefined);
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
