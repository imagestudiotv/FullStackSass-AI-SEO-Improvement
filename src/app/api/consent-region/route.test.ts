import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { GET } from "./route";

/** /api/consent-region: yes or no from Vercel's country header, never the country itself, never cached. */
describe("GET /api/consent-region", () => {
  const ask = async (country?: string) => {
    const response = GET(new NextRequest("https://www.repget.com/api/consent-region", { headers: country ? { "x-vercel-ip-country": country } : {} }));
    return { body: await response.json(), cache: response.headers.get("cache-control") };
  };

  it("asks visitors in the EU, the EEA, the UK and Switzerland, and when the country is unknown", async () => {
    for (const country of ["FR", "NO", "GB", "CH", undefined]) expect((await ask(country)).body, String(country)).toEqual({ ask: true });
  });

  it("does not ask elsewhere, and says nothing more", async () => {
    expect(await ask("US")).toEqual({ body: { ask: false }, cache: "private, no-store" });
  });
});
