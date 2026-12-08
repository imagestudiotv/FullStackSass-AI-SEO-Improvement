import { afterEach, describe, expect, it, vi } from "vitest";

import { AUTO_RETRY_WINDOW_MS, claimAutoRetry, reportBoundaryError, type RetryStore } from "./error-recovery";

function memoryStore(): RetryStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => void data.set(key, value) };
}

describe("claimAutoRetry", () => {
  it("allows one attempt per address inside the window, then another after it", () => {
    const store = memoryStore();
    expect(claimAutoRetry(store, "rg-auto-retry:/dashboard", 1_000)).toBe(true);
    expect(claimAutoRetry(store, "rg-auto-retry:/dashboard", 1_000 + AUTO_RETRY_WINDOW_MS - 1)).toBe(false);
    expect(claimAutoRetry(store, "rg-auto-retry:/websites", 2_000)).toBe(true);
    expect(claimAutoRetry(store, "rg-auto-retry:/dashboard", 1_000 + AUTO_RETRY_WINDOW_MS)).toBe(true);
  });

  it("makes no automatic attempt without usable storage (no reload loops)", () => {
    expect(claimAutoRetry(null, "k", 1)).toBe(false);
    const throwing: RetryStore = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => undefined,
    };
    expect(claimAutoRetry(throwing, "k", 1)).toBe(false);
  });

  it("treats a garbled stored value as no earlier attempt", () => {
    const store = memoryStore();
    store.data.set("k", "not-a-time");
    expect(claimAutoRetry(store, "k", 5_000)).toBe(true);
    expect(store.data.get("k")).toBe("5000");
  });
});

describe("reportBoundaryError", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("hands an error with the place, address and digest to window.reportError (Sentry's listener)", () => {
    const reportError = vi.fn();
    vi.stubGlobal("window", { reportError });
    const error = Object.assign(new Error("An error occurred in the Server Components render."), { digest: "123456" });
    reportBoundaryError("site-boundary", error, "/dashboard?site=abc");
    expect(reportError).toHaveBeenCalledTimes(1);
    const sent = reportError.mock.calls[0][0] as Error;
    expect(sent.message).toBe("[site-boundary] /dashboard?site=abc: Error: An error occurred in the Server Components render. (digest 123456)");
    expect(sent.cause).toBe(error);
  });

  it("falls back to the console without window.reportError, and never throws", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("window", {
      reportError: () => {
        throw new Error("boom");
      },
    });
    expect(() => reportBoundaryError("global-error", "plain string", "/x")).not.toThrow();
    expect(log).toHaveBeenCalledTimes(1);
    expect((log.mock.calls[0][0] as Error).message).toBe("[global-error] /x: plain string");
    log.mockRestore();
  });
});
