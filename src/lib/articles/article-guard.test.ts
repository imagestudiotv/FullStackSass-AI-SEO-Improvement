import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import { GUARD_ALL_KEY, GUARD_CHOSEN_KEY, GUARD_SITE_PREFIX, guardCovers, guardSettingsFrom } from "./article-guard";

const on = (key: string) => ({ key, enabled: true });
const off = (key: string) => ({ key, enabled: false });
const A = `${GUARD_SITE_PREFIX}a`;

describe("the safer articles switch", () => {
  it.each([
    ["missing rows", [], "off", [], false, false],
    ["a listed website, but no mode", [on(A)], "off", ["a"], false, false],
    ["chosen with an empty list is nobody", [on(GUARD_CHOSEN_KEY)], "chosen", [], false, false],
    ["chosen covers the listed website only", [on(GUARD_CHOSEN_KEY), on(A)], "chosen", ["a"], true, false],
    ["a disabled website row", [on(GUARD_CHOSEN_KEY), off(A)], "chosen", [], false, false],
    ["a website row without an id", [on(GUARD_CHOSEN_KEY), on(GUARD_SITE_PREFIX)], "chosen", [], false, false],
    ["all", [on(GUARD_ALL_KEY), off(GUARD_CHOSEN_KEY)], "all", [], true, true],
    ["both on: all wins", [on(GUARD_CHOSEN_KEY), on(GUARD_ALL_KEY), on(A)], "all", ["a"], true, true],
    ["turned off again, list kept", [off(GUARD_ALL_KEY), off(GUARD_CHOSEN_KEY), on(A)], "off", ["a"], false, false],
  ])("%s", (_name, rows, mode, websiteIds, coversA, coversB) => {
    const settings = guardSettingsFrom(rows);
    expect(settings).toEqual({ mode, websiteIds });
    expect(guardCovers(settings, "a")).toBe(coversA);
    expect(guardCovers(settings, "b")).toBe(coversB);
    expect(guardCovers(settings, "")).toBe(false);
  });
});
