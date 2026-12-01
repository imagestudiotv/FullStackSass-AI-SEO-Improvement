import { describe, expect, it } from "vitest";

import { ownerConfirmedFacts, prefilledForForm } from "./voice-prefill";

describe("facts the writer may state as the owner's word", () => {
  it("leaves out facts still exactly as the site reader prefilled them", () => {
    const prefilled = { facts: ["Founded in 2009", "Studio in Milan"], at: "2026-12-01T00:00:00Z" };
    expect(ownerConfirmedFacts(["Founded in 2009", "Studio in Milan"], prefilled)).toEqual([]);
  });

  it("keeps facts the customer added or changed", () => {
    const prefilled = { facts: ["Founded in 2009", "Studio in Milan"], at: "2026-12-01T00:00:00Z" };
    expect(ownerConfirmedFacts(["Founded in 2008", "Studio in Milan", "12 staff"], prefilled)).toEqual(["Founded in 2008", "12 staff"]);
  });

  it("keeps every fact when nothing was prefilled, as today", () => {
    expect(ownerConfirmedFacts(["Founded in 2009"], null)).toEqual(["Founded in 2009"]);
    expect(ownerConfirmedFacts(["Founded in 2009"], { tone: "warm", at: "x" })).toEqual(["Founded in 2009"]);
    expect(ownerConfirmedFacts("not a list", null)).toEqual([]);
  });

  it("still marks prefilled values for the form", () => {
    expect(prefilledForForm({ facts: ["A"], at: "x" }).facts).toBeTypeOf("string");
  });
});
