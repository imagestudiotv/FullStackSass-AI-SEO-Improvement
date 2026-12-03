import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { videoIdeas } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

import type { ShotPlan } from "../formats";

/** The website's earlier scene picks (client, 2026-11-26: "We don't want same client to having same clips"), on PGlite; and nothing picked without a provider or storage. */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
}));

const { canPickFootage, readSitePicks, withScenePicks } = await import("./scene-picks-io");

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
afterEach(() => {
  vi.unstubAllEnvs();
});

const pick = (id: string) => ({ provider: "pixabay", providerId: id, kind: "video", downloadUrl: `https://cdn.example/${id}.mp4`, width: 1080, height: 1920, durationMs: 9000, sizeBytes: null, licence: "L", sourceUrl: "s", author: null, stillUrl: null });
const plan = (...ids: (string | null)[]): ShotPlan =>
  ({
    direction: "storytelling",
    pacing: "medium",
    captionStyle: "bold",
    musicMood: null,
    recipe: "r",
    scenes: ids.map((id) => ({ visual: { source: "stock", query: "q", kind: "video" }, transition: "cut", reaction: null, overlay: null, ...(id ? { pick: pick(id) } : {}) })),
  }) as ShotPlan;

describe("the website's earlier scene picks", () => {
  it("counts every idea not skipped or deleted, of this website, one idea left out", async () => {
    const { websiteId } = await seedWebsite(test);
    const other = await seedWebsite(test);
    const add = async (site: string, p: ShotPlan, status = "new") => {
      const [row] = await test.db
        .insert(videoIdeas)
        .values({ websiteId: site, day: "2026-12-03", style: "bold", language: "en", title: `t ${Math.random()}`, script: { hook: "h", points: [] }, caption: "c", direction: "storytelling", category: "educational", plan: p, status })
        .returning();
      return row.id;
    };
    const kept = await add(websiteId, plan("1", null, "2"));
    await add(websiteId, plan("3"), "skipped");
    await add(websiteId, plan("4"), "ready");
    await add(websiteId, { ...plan(), scenes: undefined } as unknown as ShotPlan);
    await add(other.websiteId, plan("9"));
    expect([...(await readSitePicks(websiteId))].sort()).toEqual(["pixabay:1", "pixabay:2", "pixabay:4"]);
    expect([...(await readSitePicks(websiteId, kept))].sort()).toEqual(["pixabay:4"]);
  });

  it("picks nothing, and calls nothing, without a stock provider or storage", async () => {
    vi.stubEnv("PIXABAY_API_KEY", "");
    vi.stubEnv("PEXELS_API_KEY", "");
    expect(canPickFootage()).toBe(false);
    const rows = [{ plan: plan(null, null) }];
    expect(await withScenePicks(rows, "00000000-0000-0000-0000-000000000000")).toBe(rows);
  });
});
