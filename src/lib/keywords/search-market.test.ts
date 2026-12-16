import { expect, it } from "vitest";

import { searchMarket } from "./search-market";

it.each([
  ["its own", "Romania", "Romanian", { location: "Romania", language: "Romanian", substituteFor: null }],
  ["its own, in a language RepGet's list does not name", "Ukraine", "Ukrainian", { location: "Ukraine", language: "Ukrainian", substituteFor: null }],
  ["another country's, marked", "Italy", "English", { location: "United States", language: "English", substituteFor: "pair_unsupported" }],
  ["another country's, marked, with no country", null, "Italian", { location: "Italy", language: "Italian", substituteFor: "no_country" }],
  ["none in the language", "Kenya", "Swahili", null],
  ["none without a language", "Italy", null, null],
])("reads %s", (_name, country, language, expected) => {
  expect(searchMarket({ country, language })).toEqual(expected);
});

it("fills what the website did not set from what was read on it", () => {
  const read = { country: "Romania", area: null, language: "Romanian", servesWidely: false };
  expect(searchMarket({ country: null, language: null }, read)).toMatchObject({ location: "Romania", substituteFor: null });
});
