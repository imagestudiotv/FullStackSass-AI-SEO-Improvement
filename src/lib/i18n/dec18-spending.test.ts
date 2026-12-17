import { describe, expect, it } from "vitest";

import { LOCALES } from "./config";
import { DEC18_SPENDING } from "./dec18-spending";

describe("article length and waiting, in every language", () => {
  it.each(LOCALES)("%s has every text, with its numbers filled in by the code", (locale) => {
    const copy = DEC18_SPENDING[locale];
    expect(Object.keys(copy).sort()).toEqual(Object.keys(DEC18_SPENDING.en).sort());
    expect(Object.values(copy).every((value) => value.trim().length > 0)).toBe(true);
    expect(copy.standardHint).toContain("{words}");
    expect(copy.freeRange).toMatch(/\{min\}.*\{max\}/);
    expect(Object.values(copy).join(" ")).not.toMatch(/\d/);
    if (locale !== "en") for (const key of ["freeHint", "writeLonger", "waitingBody", "busy"] as const) expect(copy[key]).not.toBe(DEC18_SPENDING.en[key]);
  });
});
