import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { videoIdeas } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * One slideshow render per idea (2026-12-12 review): the manual button and
 * a scheduled publish never render the same slideshow twice. A render takes
 * video_ideas.slideshow_rendering_at; another caller waits for its file or
 * is told it is busy; a failure gives the claim back; an old claim (its
 * function stopped before it could) expires. The render machine is a fake.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
}));
const render = vi.hoisted(() => ({ renderSlidesShort: vi.fn(async () => ({ file: Buffer.from("mp4"), runtimeMs: 60_000, vcpus: 4 })), SLIDES_SHORT_LIFETIME_MS: 300_000 }));
vi.mock("./render", () => render);
const storage = vi.hoisted(() => ({ storeVideoFile: vi.fn(async () => "https://files.example/slideshow.mp4") }));
vi.mock("./storage", () => storage);
vi.mock("./cost", () => ({ recordCost: vi.fn(async () => undefined) }));
vi.mock("./make", () => ({ appUrl: () => "https://app.example" }));

import { makeSlideshowVersion, SLIDESHOW_CLAIM_MS, SlideshowBusyError } from "./slideshow";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(() => {
  render.renderSlidesShort.mockClear();
});

async function carousel(values: Partial<typeof videoIdeas.$inferInsert> = {}) {
  const { websiteId } = await seedWebsite(test);
  const [row] = await test.db
    .insert(videoIdeas)
    .values({
      websiteId,
      day: "2026-12-12",
      style: "bold",
      language: "en",
      title: "Three mistakes",
      script: { hook: "Three mistakes", points: [], proof: "", cta: "" },
      caption: "Light sells",
      status: "ready",
      format: "carousel",
      musicTrack: "none",
      slideUrls: ["https://files.example/1.png", "https://files.example/2.png"],
      ...values,
    })
    .returning();
  return row;
}
const saved = async (id: string) => (await test.db.select().from(videoIdeas).where(eq(videoIdeas.id, id)))[0];

describe("the slideshow's render claim", () => {
  it("renders once, stores the file and gives the claim back", async () => {
    const row = await carousel();
    expect(await makeSlideshowVersion(row.id)).toBe("https://files.example/slideshow.mp4");
    expect(await saved(row.id)).toMatchObject({ slideshowUrl: "https://files.example/slideshow.mp4", slideshowRenderingAt: null });
    // Made: the next caller gets the file without a render.
    expect(await makeSlideshowVersion(row.id)).toBe("https://files.example/slideshow.mp4");
    expect(render.renderSlidesShort).toHaveBeenCalledTimes(1);
  });

  it("while another render holds it: busy for the button, the file for a caller that waits", async () => {
    const row = await carousel({ slideshowRenderingAt: new Date() });
    await expect(makeSlideshowVersion(row.id)).rejects.toBeInstanceOf(SlideshowBusyError);
    let clock = Date.now();
    const sleep = vi.fn(async (ms: number) => {
      clock += ms;
      // The other render finishes while this one waits.
      await test.db.update(videoIdeas).set({ slideshowUrl: "https://files.example/other.mp4", slideshowRenderingAt: null }).where(eq(videoIdeas.id, row.id));
    });
    expect(await makeSlideshowVersion(row.id, { waitMs: 60_000, now: () => clock, sleep })).toBe("https://files.example/other.mp4");
    expect(render.renderSlidesShort).not.toHaveBeenCalled();
  });

  it("takes over a claim older than its expiry", async () => {
    const row = await carousel({ slideshowRenderingAt: new Date(Date.now() - SLIDESHOW_CLAIM_MS - 1000) });
    expect(await makeSlideshowVersion(row.id)).toBe("https://files.example/slideshow.mp4");
    expect(render.renderSlidesShort).toHaveBeenCalledTimes(1);
  });

  it("gives the claim back when the render fails, so the next try can render", async () => {
    const row = await carousel();
    render.renderSlidesShort.mockRejectedValueOnce(new Error("The slideshow took too long to render"));
    await expect(makeSlideshowVersion(row.id)).rejects.toThrow("too long");
    expect((await saved(row.id)).slideshowRenderingAt).toBeNull();
    expect(await makeSlideshowVersion(row.id)).toBe("https://files.example/slideshow.mp4");
  });
});
