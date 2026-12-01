import { describe, expect, it, vi } from "vitest";

import { googleView, parseGoogleView, googleViewPrompt, type GoogleViewInput } from "./google-view";

const INPUT: GoogleViewInput = { brandName: "Studio Esempio", domain: "studio.example", industry: "wedding videography studio", country: "Italy", area: null, language: "Italian" };
const ENV = { GOOGLE_AI_API_KEY: "test-key-not-real" };

/** A Gemini answer as the Generative Language API returns it. */
function gemini(text: string, searches = 2) {
  return new Response(
    JSON.stringify({
      modelVersion: "gemini-flash-test",
      candidates: [
        {
          content: { parts: [{ text }] },
          groundingMetadata: { webSearchQueries: Array.from({ length: searches }, (_, i) => `q${i}`), groundingChunks: [{ web: { uri: "https://maps.google.com/x" } }] },
        },
      ],
      usageMetadata: { promptTokenCount: 500, candidatesTokenCount: 300 },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

const GOOD = JSON.stringify({
  listing: { name: "Studio Esempio", mapsUrl: "https://maps.google.com/?cid=1", rating: 4.84, reviewCount: 127, address: "Via Roma 1, Milano" },
  city: "Milano",
  competitors: [
    { name: "Rivale Film", url: "https://www.rivale.example" },
    { name: "Studio Esempio", url: "https://studio.example" },
    { name: "Senza Sito", url: null },
    { name: "rivale film", url: "rivale2.example" },
  ],
});

describe("googleView", () => {
  it("is null without the key, and asks nothing", async () => {
    const http = vi.fn();
    expect(await googleView(INPUT, { env: {}, fetch: http as unknown as typeof fetch })).toBeNull();
    expect(http).not.toHaveBeenCalled();
  });

  it("is null when the call fails, errors or never searched - never throws", async () => {
    expect(await googleView(INPUT, { env: ENV, fetch: vi.fn().mockRejectedValue(new Error("offline")) })).toBeNull();
    expect(await googleView(INPUT, { env: ENV, fetch: vi.fn().mockResolvedValue(new Response("quota", { status: 429 })) })).toBeNull();
    expect(await googleView(INPUT, { env: ENV, fetch: vi.fn().mockResolvedValue(gemini(GOOD, 0)) })).toBeNull();
    expect(await googleView(INPUT, { env: ENV, fetch: vi.fn().mockResolvedValue(gemini("I could not find it.")) })).toBeNull();
  });

  it("reads the listing, the city and real local competitors, with Google Search on", async () => {
    const http = vi.fn().mockResolvedValue(gemini("```json\n" + GOOD + "\n```"));
    const view = await googleView(INPUT, { env: ENV, fetch: http as unknown as typeof fetch });
    const [url, init] = http.mock.calls[0];
    expect(url).toContain("models/gemini-flash-latest:generateContent");
    expect(JSON.parse(init.body).tools).toEqual([{ google_search: {} }]);
    expect(init.headers["x-goog-api-key"]).toBe("test-key-not-real");
    expect(view?.listing).toEqual({ name: "Studio Esempio", mapsUrl: "https://maps.google.com/?cid=1", rating: 4.8, reviewCount: 127, address: "Via Roma 1, Milano" });
    expect(view?.city).toBe("Milano");
    // Not the business itself, and one entry per name.
    expect(view?.competitors).toEqual([
      { name: "Rivale Film", url: "https://www.rivale.example/" },
      { name: "Senza Sito", url: null },
    ]);
    expect(view?.searches).toBe(2);
    expect(view?.costUsd).toBeGreaterThan(0);
  });

  it("takes QUALITY_GEMINI_MODEL", async () => {
    const http = vi.fn().mockResolvedValue(gemini(GOOD));
    await googleView(INPUT, { env: { ...ENV, QUALITY_GEMINI_MODEL: "gemini-4-carbon" }, fetch: http as unknown as typeof fetch });
    expect(http.mock.calls[0][0]).toContain("models/gemini-4-carbon:");
  });
});

describe("parseGoogleView", () => {
  it("drops an impossible rating or count rather than storing it", () => {
    const view = parseGoogleView({ listing: { name: "X", rating: 7, reviewCount: -3 }, city: null, competitors: [] }, "x.example");
    expect(view?.listing).toEqual({ name: "X", mapsUrl: null, rating: null, reviewCount: null, address: null });
  });

  it("names only public facts about the business in the question", () => {
    expect(googleViewPrompt(INPUT)).toContain('"Studio Esempio", website studio.example');
  });
});
