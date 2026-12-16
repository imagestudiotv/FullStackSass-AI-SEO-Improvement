import { describe, expect, it } from "vitest";

import { illustrationOnly } from "./scene";

/** A made picture in a guarded article never passes for proof of the business (scene.ts). */
describe("an illustration, not evidence", () => {
  it.each([
    ["a plain scene is kept", "A platter of cheese on an oak table, no signs or logos in view.", "Un platou cu brânzeturi pe o masă", "Un platou cu brânzeturi pe o masă"],
    ["a certificate is refused", "A caterer beside framed certificates on a wall.", "Un bucătar", null],
    ["price tags are refused", "Trays with price tags on a counter.", "Tăvi pe o tejghea", null],
    ["an alt text that names a price is replaced", "Trays of food on a table.", "Platou de 180 lei", "Ilustrație: Platouri festive"],
    ["an alt text that speaks for the business is replaced", "Trays of food on a table.", "Platourile noastre", "Ilustrație: Platouri festive"],
  ])("%s", (_case, scene, alt, expected) => {
    expect(illustrationOnly({ scene, alt }, "Platouri festive", "Romanian")?.alt ?? null).toBe(expected);
  });
});
