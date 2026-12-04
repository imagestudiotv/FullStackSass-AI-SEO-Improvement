import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The menu's count beside "Planned Articles" (client design, 2026-12-04).
 * The app layout reads it on every page, so a failed read must cost the badge
 * and nothing else.
 */

const load = vi.hoisted(() => vi.fn());
vi.mock("./publishing-queue", () => ({ loadPublishingQueue: load }));

import { plannedArticlesCount } from "./publishing-queue-count";

beforeEach(() => {
  load.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("plannedArticlesCount", () => {
  it("is the queue's ready count for the website", async () => {
    load.mockResolvedValue({ ready: 4 });
    await expect(plannedArticlesCount("w1")).resolves.toBe(4);
    expect(load).toHaveBeenCalledWith("w1");
  });

  it("is null, not an error, when the queue cannot be read", async () => {
    load.mockRejectedValue(new Error("database down"));
    await expect(plannedArticlesCount("w1")).resolves.toBeNull();
    expect(console.error).toHaveBeenCalled();
  });

  it("reads nothing without a website", async () => {
    await expect(plannedArticlesCount(null)).resolves.toBeNull();
    expect(load).not.toHaveBeenCalled();
  });
});
