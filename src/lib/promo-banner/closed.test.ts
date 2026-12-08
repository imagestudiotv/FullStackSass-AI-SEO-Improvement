import { describe, expect, it } from "vitest";

import { PROMO_CLOSED_ATTRIBUTE, PROMO_CLOSED_KEY, PROMO_CLOSED_SCRIPT, promoClosedCss } from "./closed";

/** The offer bar's ×, remembered before the first paint (lib/promo-banner/closed.ts). */

function run(storage: { getItem: (key: string) => string | null }) {
  const attributes = new Map<string, string>();
  const document = { documentElement: { setAttribute: (name: string, value: string) => attributes.set(name, value) } };
  new Function("localStorage", "document", PROMO_CLOSED_SCRIPT)(storage, document);
  return Object.fromEntries(attributes);
}

describe("the early stay-closed script", () => {
  it("marks <html> with the closed offer's id", () => {
    expect(run({ getItem: (key) => (key === PROMO_CLOSED_KEY ? "1x9z" : null) })).toEqual({ [PROMO_CLOSED_ATTRIBUTE]: "1x9z" });
  });

  it("does nothing without one, or with anything that is not an id", () => {
    expect(run({ getItem: () => null })).toEqual({});
    expect(run({ getItem: () => '"]{}body{display:none' })).toEqual({});
  });

  it("never throws when storage is refused", () => {
    expect(
      run({
        getItem: () => {
          throw new Error("SecurityError");
        },
      }),
    ).toEqual({});
  });
});

describe("the bar's own hiding rule", () => {
  it("names its offer, and nothing that is not an id", () => {
    expect(promoClosedCss("abc123", "[data-promo-bar]")).toBe('html[data-promo-closed="abc123"] [data-promo-bar]{display:none}');
    expect(promoClosedCss('x"]{}', "[data-promo-bar]")).toBe("");
  });
});
