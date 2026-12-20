import { describe, expect, it } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { planOfferCopy } from "@/lib/i18n/plan-offer";
import { catalogRows } from "../../../scripts/plan-catalog.mjs";

import { COMPARE_KEYS, compareValue, IMPACT_PROJECTS, planBullets, questionsFor, type OfferFigures } from "./offer";

/** The plans' words and facts (client, 2026-12-19): complete in every language, every figure from a row. */

const monthly = catalogRows().filter((row) => row.interval === "month") as unknown as OfferFigures[];
const plan = (tier: string) => monthly.find((row) => row.tier === tier)!;

const strings = (value: unknown): string[] =>
  typeof value === "string" ? [value] : value && typeof value === "object" ? Object.values(value).flatMap(strings) : [];

describe("the plans in words", () => {
  it.each(LOCALES)("%s: says everything English says, with the same placeholders", (locale) => {
    const english = strings(planOfferCopy("en"));
    const local = strings(planOfferCopy(locale));
    expect(local).toHaveLength(english.length);
    const marks = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
    local.forEach((text, index) => {
      expect(text.trim(), english[index]).not.toBe("");
      expect(marks(text), english[index]).toEqual(marks(english[index]));
    });
  });

  it.each(LOCALES)("%s: no bullet and no cell is left with a placeholder, and none writes a figure of its own", (locale) => {
    for (const row of monthly) {
      for (const line of planBullets(row, locale)) expect(line).not.toMatch(/[{}]/);
      for (const key of COMPARE_KEYS) {
        const value = compareValue(key, row, locale);
        if (value.kind === "text") expect(value.text, key).not.toMatch(/[{}]/);
      }
    }
    // Figures in the words: the "1 connected website" of every plan and the "40% off" of the offer.
    const t = planOfferCopy(locale);
    for (const text of [...strings(t.tiers), ...strings(t.bundle)]) expect(text.replace(/\{\w+\}/g, "")).not.toMatch(/[02-9]/);
  });

  it.each(LOCALES.filter((locale) => locale !== "en"))("%s: is translated", (locale) => {
    const english = strings(planOfferCopy("en"));
    const same = strings(planOfferCopy(locale)).filter((text, index) => text === english[index] && text.split(" ").length > 3);
    expect(same).toEqual([]);
  });
});

describe("the comparison's facts", () => {
  it("Starter: one audit and one AI check a month, its own figures, and a dash where the app asks for Grow", () => {
    const cell = (key: (typeof COMPARE_KEYS)[number]) => compareValue(key, plan("starter"), "en");
    expect([cell("articles"), cell("posts"), cell("terms")]).toEqual([
      { kind: "text", text: "8" },
      { kind: "text", text: "30" },
      { kind: "text", text: "100" },
    ]);
    for (const key of ["repurposing", "clustering", "calendar", "reports", "blog", "channels", "email", "custom"] as const) expect(cell(key), key).toEqual({ kind: "no" });
    for (const key of ["audits", "visibility"] as const) expect(cell(key).kind, key).toBe("text");
  });

  it("the questions a check asks: what the check really asks on the plan", () => {
    expect(["starter", "grow", "grow_visibility", "scale"].map(questionsFor)).toEqual([10, 20, 20, 50]);
  });

  it("RepGet Impact projects: 1, 5, 5 and 20 (Daniel, 2026-12-20)", () => {
    expect(["starter", "grow", "grow_visibility", "scale"].map((tier) => IMPACT_PROJECTS[tier])).toEqual([1, 5, 5, 20]);
  });
});
