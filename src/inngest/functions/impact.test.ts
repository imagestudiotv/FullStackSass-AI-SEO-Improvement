import { beforeEach, describe, expect, it, vi } from "vitest";

/** RepGet Impact's daily totals: the job's wiring (the totals themselves: lib/impact/impact.test.ts). */
vi.mock("@/inngest/client", () => ({
  inngest: { createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) },
}));
const snapshotBatch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/impact/snapshots", () => ({ snapshotBatch }));
const youtube = vi.hoisted(() => ({ configured: false, refreshVideoBatch: vi.fn() }));
const mailSuggestions = vi.hoisted(() => vi.fn());
vi.mock("@/lib/impact/suggest", () => ({ mailSuggestions }));
vi.mock("@/lib/impact/youtube", () => ({ youtubeConfigured: () => youtube.configured, refreshVideoBatch: youtube.refreshVideoBatch }));

import { impactSnapshotsDaily } from "./impact";

type Fn = { config: { id: string; triggers: unknown[]; concurrency: unknown }; handler: (ctx: unknown) => Promise<unknown> };
const job = impactSnapshotsDaily as unknown as Fn;
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const step = { run: async (id: string, fn: () => unknown) => (id === "day" ? "2026-12-19" : fn()) };

beforeEach(() => {
  snapshotBatch.mockReset();
  youtube.refreshVideoBatch.mockReset();
  youtube.configured = false;
  mailSuggestions.mockReset();
  mailSuggestions.mockResolvedValue({ mailed: 0, more: false });
});

describe("impact-snapshots-daily", () => {
  it("runs once a day, one run at a time", () => {
    expect(job.config).toMatchObject({ id: "impact-snapshots-daily", triggers: [{ cron: "10 23 * * *" }], concurrency: { limit: 1 } });
  });

  it("goes through every batch with the day of its first step", async () => {
    snapshotBatch.mockResolvedValueOnce({ written: 2, failed: ["p1"], next: "p3" }).mockResolvedValueOnce({ written: 1, failed: [], next: null });
    expect(await job.handler({ step, logger })).toEqual({ day: "2026-12-19", written: 3, failed: ["p1"], mailed: 0 });
    expect(snapshotBatch.mock.calls.map(([input]) => input)).toEqual([
      { day: "2026-12-19", after: null },
      { day: "2026-12-19", after: "p3" },
    ]);
  });

  it("reads YouTube's numbers first when there is a key, and writes the totals whatever happens there", async () => {
    const order: string[] = [];
    const noted = { run: async (id: string, fn: () => unknown) => (order.push(id), id === "day" ? "2026-12-19" : fn()) };
    snapshotBatch.mockResolvedValue({ written: 1, failed: [], next: null });
    await job.handler({ step: noted, logger });
    expect(order).toEqual(["day", "projects-0", "suggestions-0"]);
    expect(youtube.refreshVideoBatch).not.toHaveBeenCalled();

    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    youtube.configured = true;
    youtube.refreshVideoBatch.mockResolvedValueOnce({ more: true }).mockRejectedValueOnce(new Error("no answer"));
    order.length = 0;
    expect(await job.handler({ step: noted, logger })).toEqual({ day: "2026-12-19", written: 1, failed: [], mailed: 0 });
    expect(order).toEqual(["day", "videos-0", "videos-1", "projects-0", "suggestions-0"]);
    error.mockRestore();
  });

  it("does nothing before migration 0130, and fails loudly on anything else", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    snapshotBatch.mockRejectedValueOnce(Object.assign(new Error('relation "impact_projects" does not exist'), { code: "42P01" }));
    expect(await job.handler({ step, logger })).toEqual({ day: "2026-12-19", written: 0, failed: [], mailed: 0 });
    snapshotBatch.mockRejectedValueOnce(new Error("connection lost"));
    await expect(job.handler({ step, logger })).rejects.toThrow("connection lost");
    warn.mockRestore();
  });

  it("emails the owners about readers' suggestions last, batch after batch, and a failure there costs nothing else", async () => {
    snapshotBatch.mockResolvedValue({ written: 1, failed: [], next: null });
    mailSuggestions.mockResolvedValueOnce({ mailed: 50, more: true }).mockResolvedValueOnce({ mailed: 3, more: false });
    expect(await job.handler({ step, logger })).toEqual({ day: "2026-12-19", written: 1, failed: [], mailed: 53 });
    expect(mailSuggestions).toHaveBeenCalledTimes(2);

    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    mailSuggestions.mockRejectedValueOnce(new Error('column "suggestions_mailed_at" does not exist'));
    expect(await job.handler({ step, logger })).toEqual({ day: "2026-12-19", written: 1, failed: [], mailed: 0 });
    error.mockRestore();
  });
});
