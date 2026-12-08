import { notFound, redirect } from "next/navigation";
import { afterEach, describe, expect, it, vi } from "vitest";

import { safeSection } from "./safe-section";

describe("safeSection", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns what the section loads", async () => {
    await expect(safeSection("unread count", async () => 3, 0)).resolves.toBe(3);
    await expect(safeSection("sync value", () => "x", "fallback")).resolves.toBe("x");
  });

  it("logs a failure and returns the fallback instead of throwing (async and sync)", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(safeSection("planned articles count", async () => Promise.reject(new Error("db down")), null)).resolves.toBeNull();
    await expect(
      safeSection(
        "referral cookie",
        () => {
          throw new Error("bad cookie");
        },
        false,
      ),
    ).resolves.toBe(false);
    expect(log).toHaveBeenCalledTimes(2);
    expect(String(log.mock.calls[0][0])).toContain("planned articles count");
  });

  it("lets Next's redirect and notFound through (they are not failures)", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(safeSection("needs sign-in", () => redirect("/sign-in"), null)).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
    await expect(safeSection("missing", () => notFound(), null)).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_HTTP_ERROR_FALLBACK") });
    expect(log).not.toHaveBeenCalled();
  });
});
