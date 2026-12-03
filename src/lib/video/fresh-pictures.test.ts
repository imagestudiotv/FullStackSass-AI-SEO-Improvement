import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import { addUses } from "./editorial-images";
import type { StockCandidate } from "./footage";
import { findFreshPictures, freshPicturePrompt, freshQuery, MAX_AI_PER_BATCH, pickFreshStock, type FreshDeps, type FreshRequest } from "./fresh-pictures";

/**
 * A cover of its own for an idea whose website has no unused picture left
 * (client, 2026-12-03: "Each content should have a different picture"): a
 * stock photo searched with the idea's words, else one RepGet makes.
 */

const photo = (id: string, tags: string[], extra: Partial<StockCandidate> = {}): StockCandidate => ({
  provider: "pixabay",
  providerId: id,
  kind: "image",
  downloadUrl: `https://cdn.pixabay.example/${id}.jpg`,
  width: 1920,
  height: 1280,
  durationMs: null,
  sizeBytes: null,
  licence: "Pixabay Content License",
  sourceUrl: `https://pixabay.example/photos/${id}`,
  author: "someone",
  tags,
  ...extra,
});

const SITE = { id: "w1", organizationId: "o1", url: "https://shop.example/", industry: "photography studio" };
const request = (key: string, title: string, keyword: string | null = null): FreshRequest => ({ key, title, keyword });

function fakes(found: Record<string, StockCandidate[]>, extra: Partial<FreshDeps> = {}) {
  const deps: FreshDeps = {
    search: vi.fn(async (query: string) => found[query] ?? []),
    copy: vi.fn(async (url: string) => ({ url: `https://store.example/shared/editorial/w1/${url.split("/").pop()}`, width: 1600, height: 1067, graphic: false })),
    make: vi.fn(async () => ({ data: Buffer.from("png"), costUsd: 0.011 })),
    keep: vi.fn(async () => ({ url: "https://store.example/shared/editorial/w1/made.jpg", width: 1024, height: 1536 })),
    recordCost: vi.fn(async () => undefined),
    expired: () => false,
    ...extra,
  };
  return deps;
}

describe("the search for an idea's own picture", () => {
  it("is its article's keyword, else its title's words worth a search, four at most", () => {
    expect(freshQuery({ title: "Why your wedding photos look flat", keyword: "wedding photography lighting" })).toBe("wedding photography lighting");
    expect(freshQuery({ title: "Why your wedding photos look flat", keyword: null })).toBe("wedding photos look flat");
    expect(freshQuery({ title: "How to get the best of it", keyword: null })).toBe("");
  });

  it("takes a big enough photo no idea of the website had, the one sharing most of the idea's words first", () => {
    const used = new Map<string, number>();
    addUses(used, [{ url: "https://store.example/a.jpg", credit: { provider: "pixabay", providerId: "1" } }]);
    const found = [
      photo("1", ["wedding", "photos"]),
      photo("2", ["camera"], { width: 400, height: 300 }),
      photo("3", ["flowers"]),
      photo("4", ["wedding", "couple", "photos"]),
      photo("5", ["wedding"], { kind: "video" }),
    ];
    expect(pickFreshStock(found, { title: "Wedding photos that look alive", keyword: null }, used, new Set())?.providerId).toBe("4");
    expect(pickFreshStock(found, { title: "Wedding photos that look alive", keyword: null }, used, new Set(["credit:pixabay:4"]))?.providerId).toBe("3");
    expect(pickFreshStock([found[0], found[1]], { title: "x", keyword: null }, used, new Set())).toBeNull();
  });

  it("asks the image model for a photograph with no words in it", () => {
    const prompt = freshPicturePrompt({ title: "Light your product shots like a pro" }, "photography studio");
    expect(prompt).toContain('"Light your product shots like a pro" for a photography studio business');
    expect(prompt).toMatch(/no text/i);
  });
});

describe("an idea's own picture", () => {
  it("is a stock photo copied as the pool's are, its credit kept, never the same one twice in a batch", async () => {
    const deps = fakes({ "product photography": [photo("9", ["product", "photography"]), photo("10", ["product", "photography", "studio"])] });
    const found = await findFreshPictures(
      SITE,
      [request("1", "Product shots that sell", "product photography"), request("2", "More product shots", "product photography")],
      new Map(),
      deps,
    );
    expect(found.get("1")).toMatchObject({ url: "https://store.example/shared/editorial/w1/9.jpg", source: "stock", credit: { provider: "pixabay", providerId: "9" }, articleId: null });
    expect(found.get("2")?.credit?.providerId).toBe("10");
    expect(deps.make).not.toHaveBeenCalled();
  });

  it("is one RepGet makes when no stock photo fits, its cost recorded, at most a few a batch", async () => {
    const deps = fakes({});
    const requests = Array.from({ length: MAX_AI_PER_BATCH + 2 }, (_, i) => request(String(i + 1), `Idea number ${i + 1} about lighting`));
    const found = await findFreshPictures(SITE, requests, new Map(), deps);
    expect(found.size).toBe(MAX_AI_PER_BATCH);
    expect(found.get("1")).toMatchObject({ source: "stock", alt: "Idea number 1 about lighting", credit: { provider: "ai", author: null } });
    expect(deps.recordCost).toHaveBeenCalledTimes(MAX_AI_PER_BATCH);
    expect(deps.make).toHaveBeenCalledWith(expect.stringContaining("photography studio business"));
  });

  it("is simply missing when nothing works or the time is up - never a failed batch", async () => {
    const failing = fakes({}, { make: vi.fn(async () => { throw new Error("model down"); }), search: vi.fn(async () => { throw new Error("search down"); }) });
    expect((await findFreshPictures(SITE, [request("1", "Studio lighting basics")], new Map(), failing)).size).toBe(0);
    const late = fakes({ lighting: [photo("1", ["lighting"])] }, { expired: () => true });
    expect((await findFreshPictures(SITE, [request("1", "Studio lighting", "lighting")], new Map(), late)).size).toBe(0);
    const noModel = fakes({}, { make: vi.fn(async () => null) });
    expect((await findFreshPictures(SITE, [request("1", "Studio lighting")], new Map(), noModel)).size).toBe(0);
  });
});
