import { describe, expect, it } from "vitest";

import { parseWhere } from "./where";

describe("parseWhere", () => {
  it("reads a country in any of the five languages as the market", () => {
    expect(parseWhere("Italia")).toEqual({ country: "Italy", area: null, servesWidely: false });
    expect(parseWhere("Deutschland")).toEqual({ country: "Germany", area: null, servesWidely: false });
    expect(parseWhere("España.")).toEqual({ country: "Spain", area: null, servesWidely: false });
    expect(parseWhere("UK")).toEqual({ country: "United Kingdom", area: null, servesWidely: false });
  });

  it("keeps a place before a country as the area", () => {
    expect(parseWhere("Milano e Lombardia, Italia")).toEqual({ country: "Italy", area: "Milano e Lombardia", servesWidely: false });
  });

  it("keeps a place on its own as the area, and 'everywhere' as serving widely", () => {
    expect(parseWhere("Lyon et sa région")).toEqual({ country: null, area: "Lyon et sa région", servesWidely: false });
    expect(parseWhere("In tutto il mondo")).toEqual({ country: null, area: null, servesWidely: true });
    expect(parseWhere("weltweit, online")).toEqual({ country: null, area: null, servesWidely: true });
    expect(parseWhere("  ")).toEqual({ country: null, area: null, servesWidely: false });
  });
});
