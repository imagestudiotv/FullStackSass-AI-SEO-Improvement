import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { isChunkLoadError, reloadOnceForChunkError, RELOAD_GUARD_MS, takeReloadedChunkError } from "./client-errors";

const pathname = vi.hoisted(() => ({ value: "/network" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.value }));

/** A pages left open across a deploy (client, 2026-12-08: "/network: Something went wrong"). */

function memoryStore() {
  const map = new Map<string, string>();
  return { getItem: (key: string) => map.get(key) ?? null, setItem: (key: string, value: string) => void map.set(key, value), removeItem: (key: string) => void map.delete(key) };
}
const chunk = Object.assign(new Error("Loading chunk 4821 failed.\n(error: https://www.repget.com/_next/static/chunks/4821.js)"), { name: "ChunkLoadError" });

describe("isChunkLoadError", () => {
  it("knows the browsers' words for a script file that could not be loaded", () => {
    expect(isChunkLoadError(chunk)).toBe(true);
    expect(isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://x/_next/static/chunks/a.js"))).toBe(true);
    expect(isChunkLoadError(new TypeError("error loading dynamically imported module"))).toBe(true);
    expect(isChunkLoadError(new TypeError("Importing a module script failed."))).toBe(true);
    expect(isChunkLoadError(new Error("Loading CSS chunk 12 failed"))).toBe(true);
    for (const other of [new Error("Cannot read properties of undefined"), null, undefined, 42, { digest: "123" }]) expect(isChunkLoadError(other)).toBe(false);
  });
});

describe("reloadOnceForChunkError", () => {
  it("reloads once for a chunk error, never twice in a row on the same address, and never for anything else", () => {
    const store = memoryStore();
    const reload = vi.fn();
    expect(reloadOnceForChunkError(new Error("boom"), { store, path: "/network", reload, now: 1_000 })).toBe(false);
    expect(reload).not.toHaveBeenCalled();

    expect(reloadOnceForChunkError(chunk, { store, path: "/network", reload, now: 1_000 })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
    // The new page fails the same way at once: the screen shows, no loop.
    expect(reloadOnceForChunkError(chunk, { store, path: "/network", reload, now: 5_000 })).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);
    // Another address, or a minute later (the next deploy): reloads again.
    expect(reloadOnceForChunkError(chunk, { store, path: "/network/explore", reload, now: 6_000 })).toBe(true);
    expect(reloadOnceForChunkError(chunk, { store, path: "/network/explore", reload, now: 6_000 + RELOAD_GUARD_MS })).toBe(true);
    expect(reload).toHaveBeenCalledTimes(3);
  });

  it("does not reload without storage to guard the loop", () => {
    const reload = vi.fn();
    expect(reloadOnceForChunkError(chunk, { store: null, path: "/", reload })).toBe(false);
    const broken = { getItem: () => null, setItem: () => { throw new Error("quota"); }, removeItem: () => {} };
    expect(reloadOnceForChunkError(chunk, { store: broken, path: "/", reload })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });

  it("hands the error to the reloaded page to report, once", () => {
    const store = memoryStore();
    reloadOnceForChunkError(chunk, { store, path: "/network", reload: () => {}, now: 1_000 });
    const reported = takeReloadedChunkError(store);
    expect(reported?.name).toBe("ChunkLoadError");
    expect(reported?.message).toContain("Loading chunk 4821 failed");
    expect(reported?.message).toContain("/network");
    expect(takeReloadedChunkError(store)).toBeNull();
    expect(takeReloadedChunkError(memoryStore())).toBeNull();
  });
});

describe("the public site's error screen", () => {
  it("keeps a way on, in the address's language, with the reference and never the message", async () => {
    const { SiteErrorPanel } = await import("@/components/site-error-panel");
    const error = Object.assign(new Error("db password=secret"), { digest: "abc123" });
    let html = renderToStaticMarkup(createElement(SiteErrorPanel, { error, retry: () => {} }));
    expect(html).toContain("Something went wrong");
    expect(html).toContain("<code");
    expect(html).toContain("abc123");
    expect(html).not.toContain("secret");
    expect(html).toContain('href="/"');
    expect(html).toContain("Try again");

    pathname.value = "/it/network";
    html = renderToStaticMarkup(createElement(SiteErrorPanel, { error: new Error("x"), retry: () => {} }));
    expect(html).toContain("Qualcosa è andato storto");
    expect(html).toContain('href="/it"');
  });
});
