import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { platformControls, providerSpend, providerSpendEvents, socialAccounts, socialTeams, videoIdeas, websites } from "@/lib/db/schema";
import { PINTEREST_ALT_CONTROL_KEY, SOCIAL_FORMATS_CONTROL_KEY } from "@/lib/social/capabilities";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * Daniel's ticket of 2026-12-12 on a real database, with bundle.social
 * answered from recorded shapes (no live call): slides to LinkedIn, X (a
 * thread) and YouTube (the slideshow Short) only with the Admin switch
 * social_formats_v2 on, and a Pin's alt text only with pinterest_alt_text on.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
}));
async function contextFor(websiteId: string) {
  const db = state.db as TestDb["db"];
  const [site] = await db.select().from(websites).where(eq(websites.id, websiteId));
  if (!site) throw new Error("not found");
  return { site, orgId: site.organizationId, userId: "user_1", access: "owner" };
}
vi.mock("@/lib/tenant", () => ({ requireWebsite: vi.fn(contextFor) }));
vi.mock("@/lib/websites/require-editor", () => ({ requireEditor: vi.fn(async (id: string) => ({ ok: true, context: await contextFor(id) })) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/inngest/send", () => ({ queueJob: vi.fn(async () => true) }));
vi.mock("@/lib/ai/client", () => ({ anthropic: { messages: { create: vi.fn() } }, isAiConfigured: () => true, MODELS: { GENERATION: "claude-sonnet-5" } }));
const slideshow = vi.hoisted(() => ({ makeSlideshowVersion: vi.fn(async (): Promise<string> => "https://files.example/slideshow.mp4"), SLIDESHOW_CLAIM_MS: 360_000 }));
vi.mock("./slideshow", () => slideshow);

import { checkVideoPublished, publishVideo, X_THREAD_PARTLY } from "./publish";
import { publishVideoIdea } from "./publish-actions";
import { readDestinations } from "./destinations";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  vi.stubEnv("BUNDLE_SOCIAL_API_KEY", "test-key");
  slideshow.makeSlideshowVersion.mockClear();
  await test.db.delete(platformControls);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const NOW = new Date("2026-12-12T07:00:00Z");
const DAY = 24 * 60 * 60 * 1000;
const SLIDES = Array.from({ length: 6 }, (_, index) => `https://files.example/slide-${index + 1}.png`);

async function switchOn(...keys: string[]) {
  for (const key of keys) await test.db.insert(platformControls).values({ key, enabled: true, updatedBy: "admin@example.test" });
}

type Options = { platforms: string[]; targets?: Record<string, string | null>; idea?: Partial<typeof videoIdeas.$inferInsert> };

async function ready({ platforms, targets = {}, idea = {} }: Options) {
  const seeded = await seedWebsite(test);
  for (const platform of platforms) {
    await test.db.insert(socialAccounts).values({
      websiteId: seeded.websiteId,
      platform,
      username: `${platform}_user`,
      bundleAccountId: `acc_${platform}`,
      target: platform in targets ? targets[platform] : platform === "linkedin" ? "organization" : null,
      warmupEndsAt: new Date(NOW.getTime() - DAY),
    });
  }
  await test.db.insert(socialTeams).values({ websiteId: seeded.websiteId, teamId: `team_${seeded.websiteId.slice(0, 6)}` });
  const [row] = await test.db
    .insert(videoIdeas)
    .values({
      websiteId: seeded.websiteId,
      day: "2026-12-12",
      style: "bold",
      language: "en",
      title: "Three mistakes",
      script: { hook: "Three photo mistakes", points: [{ title: "Dark shots", detail: "Light sells.", stat: null }], proof: "", cta: "Follow" },
      caption: "Light sells. See https://example.test/blog #photo #light",
      status: "ready",
      format: "carousel",
      slideUrls: SLIDES,
      ...idea,
    })
    .returning();
  return { ...seeded, row };
}

function bundle(posts: string[], final: Record<string, Record<string, unknown>> = {}) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const path = String(url);
    if (path.includes("/upload/from-url")) {
      const body = JSON.parse(String(init?.body));
      return new Response(JSON.stringify({ id: `up:${body.url}` }), { status: 200 });
    }
    if (path.endsWith("/post/") && init?.method === "POST") {
      const id = posts.shift();
      if (!id) throw new Error("unexpected post");
      return new Response(JSON.stringify({ id, status: "SCHEDULED", error: null, errors: null, externalData: null }), { status: 200 });
    }
    const id = decodeURIComponent(path.split("/post/")[1] ?? "");
    return new Response(JSON.stringify(final[id] ?? { id, status: "POSTED", error: null, errors: null, externalData: {} }), { status: 200 });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}
const bodies = (fetch: ReturnType<typeof bundle>) =>
  fetch.mock.calls.filter(([url, init]) => String(url).endsWith("/post/") && init?.method === "POST").map(([, init]) => JSON.parse(String(init!.body)));
const up = (url: string) => `up:${url}`;

describe("slides with the switch off", () => {
  it("go where they went before: LinkedIn and YouTube are left out", async () => {
    const { websiteId, row } = await ready({ platforms: ["linkedin", "youtube"] });
    expect(await publishVideoIdea(websiteId, row.id, { platforms: ["linkedin", "youtube"], when: "now" })).toEqual({ ok: false, error: "no_accounts" });
  });
});

describe("slides with the switch on", () => {
  it("go to LinkedIn as one post of pictures and to YouTube as the slideshow Short", async () => {
    await switchOn(SOCIAL_FORMATS_CONTROL_KEY);
    const { websiteId, row } = await ready({ platforms: ["instagram", "linkedin", "youtube"] });
    expect(await publishVideoIdea(websiteId, row.id, { platforms: ["instagram", "linkedin", "youtube"], when: "now" })).toMatchObject({ ok: true });
    const fetch = bundle(["post_main"]);
    await publishVideo(row.id, NOW, { manual: true });
    const [main] = bodies(fetch);
    expect(main.data.INSTAGRAM).toMatchObject({ type: "POST", uploadIds: SLIDES.map(up) });
    expect(main.data.LINKEDIN).toEqual({ text: "Light sells. See https://example.test/blog #photo #light", uploadIds: SLIDES.map(up), privacy: "PUBLIC" });
    expect(main.data.YOUTUBE).toMatchObject({ type: "SHORT", uploadIds: [up("https://files.example/slideshow.mp4")] });
    // A render already under way (the manual button) is waited for, not repeated.
    expect(slideshow.makeSlideshowVersion).toHaveBeenCalledWith(row.id, { waitMs: 360_000 });
    expect(await checkVideoPublished(row.id, NOW)).toBe("posted");
  });

  it("without a slideshow, YouTube alone fails and the others still go", async () => {
    await switchOn(SOCIAL_FORMATS_CONTROL_KEY);
    slideshow.makeSlideshowVersion.mockRejectedValueOnce(new Error("render failed"));
    const { websiteId, row } = await ready({ platforms: ["instagram", "youtube"] });
    await publishVideoIdea(websiteId, row.id, { platforms: ["instagram", "youtube"], when: "now" });
    const fetch = bundle(["post_main"]);
    await publishVideo(row.id, NOW, { manual: true });
    const [main] = bodies(fetch);
    expect(Object.keys(main.data)).toEqual(["INSTAGRAM"]);
    const [after] = await test.db.select().from(videoIdeas).where(eq(videoIdeas.id, row.id));
    expect(readDestinations(after.destinations).youtube).toMatchObject({ status: "failed" });
  });

  it("go to X as a thread of 4 pictures a post, each post reserved", async () => {
    await test.db.delete(providerSpendEvents);
    await test.db.delete(providerSpend);
    vi.stubEnv("X_VIDEO_POSTS_ENABLED", "1");
    vi.stubEnv("X_VIDEO_MONTHLY_LIMIT_USD", "1");
    vi.stubEnv("X_VIDEO_COST_PER_POST_USD", "0.02");
    await switchOn(SOCIAL_FORMATS_CONTROL_KEY);
    const { websiteId, row } = await ready({ platforms: ["x"] });
    expect(await publishVideoIdea(websiteId, row.id, { platforms: ["x"], when: "now" })).toMatchObject({ ok: true });
    const fetch = bundle(["post_x"]);
    await publishVideo(row.id, NOW, { manual: true });
    const [x] = bodies(fetch);
    expect(x.data.TWITTER).toEqual({
      text: "Light sells. See #photo #light",
      uploadIds: SLIDES.slice(0, 4).map(up),
      thread: [{ text: "2/2", uploadIds: SLIDES.slice(4).map(up) }],
    });
    const [spend] = await test.db.select().from(providerSpend);
    expect(Number(spend.reservedUsd) + Number(spend.spentUsd)).toBeCloseTo(0.04, 6);
  });

  it("with its first post live and a reply refused, is posted with a warning, charged, and never sent again", async () => {
    await test.db.delete(providerSpendEvents);
    await test.db.delete(providerSpend);
    vi.stubEnv("X_VIDEO_POSTS_ENABLED", "1");
    vi.stubEnv("X_VIDEO_MONTHLY_LIMIT_USD", "1");
    vi.stubEnv("X_VIDEO_COST_PER_POST_USD", "0.02");
    await switchOn(SOCIAL_FORMATS_CONTROL_KEY);
    const { websiteId, row } = await ready({ platforms: ["x"] });
    await publishVideoIdea(websiteId, row.id, { platforms: ["x"], when: "now" });
    bundle(["post_x"], {
      // bundle.social's shape: the post's own id, and the refusal for the whole TWITTER entry (nothing per reply).
      post_x: { id: "post_x", status: "ERROR", error: null, errors: { TWITTER: "Reply could not be posted" }, externalData: { TWITTER: { id: "9", permalink: "https://x.com/i/status/9" } } },
    });
    await publishVideo(row.id, NOW, { manual: true });
    expect(await checkVideoPublished(row.id, NOW)).toBe("partly");
    const [after] = await test.db.select().from(videoIdeas).where(eq(videoIdeas.id, row.id));
    expect(readDestinations(after.destinations).x).toMatchObject({ status: "posted", url: "https://x.com/i/status/9", error: `${X_THREAD_PARTLY}: Reply could not be posted` });
    expect(after.postedUrls).toEqual({ x: "https://x.com/i/status/9" });
    const [spend] = await test.db.select().from(providerSpend);
    expect(Number(spend.spentUsd)).toBeCloseTo(0.04, 6);
    expect(Number(spend.reservedUsd)).toBeCloseTo(0, 6);
    // Never sent again: the account is not paused, and X is already on its platform.
    const [account] = await test.db.select().from(socialAccounts).where(eq(socialAccounts.websiteId, websiteId));
    expect(account.pausedAt).toBeNull();
    expect(await publishVideoIdea(websiteId, row.id, { platforms: ["x"], when: "now" })).toEqual({ ok: false, error: "already_handled" });
  });

  it("chosen for Threads, and the switch turned off before it went: Threads is left out with the reason", async () => {
    await switchOn(SOCIAL_FORMATS_CONTROL_KEY);
    const { websiteId, row } = await ready({ platforms: ["instagram", "threads"] });
    expect(await publishVideoIdea(websiteId, row.id, { platforms: ["instagram", "threads"], when: "now" })).toMatchObject({ ok: true });
    await test.db.delete(platformControls);
    const fetch = bundle(["post_main"]);
    await publishVideo(row.id, NOW, { manual: true });
    expect(Object.keys(bodies(fetch)[0].data)).toEqual(["INSTAGRAM"]);
    const [after] = await test.db.select().from(videoIdeas).where(eq(videoIdeas.id, row.id));
    expect(readDestinations(after.destinations).threads).toMatchObject({ status: "skipped", error: "not_available" });
  });
});

describe("a Bluesky video's alt text", () => {
  const video = { platforms: ["bluesky"], idea: { format: "reel", slideUrls: null, videoUrl: "https://files.example/reel.mp4", durationMs: 30_000, altText: "A bright kitchen" } };

  it("is sent only with pinterest_alt_text on, where the window shows it", async () => {
    await switchOn(SOCIAL_FORMATS_CONTROL_KEY);
    const off = await ready(video);
    await publishVideoIdea(off.websiteId, off.row.id, { platforms: ["bluesky"], when: "now" });
    let fetch = bundle(["post_b1"]);
    await publishVideo(off.row.id, NOW, { manual: true });
    expect(bodies(fetch)[0].data.BLUESKY).not.toHaveProperty("videoAlt");

    await switchOn(PINTEREST_ALT_CONTROL_KEY);
    const on = await ready(video);
    await publishVideoIdea(on.websiteId, on.row.id, { platforms: ["bluesky"], when: "now" });
    fetch = bundle(["post_b2"]);
    await publishVideo(on.row.id, NOW, { manual: true });
    expect(bodies(fetch)[0].data.BLUESKY).toMatchObject({ videoAlt: "A bright kitchen" });
  });
});

describe("a Pin's alt text", () => {
  const pin = { platforms: ["pinterest"], targets: { pinterest: "Ideas" }, idea: { format: "reel", slideUrls: null, videoUrl: "https://files.example/reel.mp4", durationMs: 30_000, altText: "A bright kitchen with a wooden table" } };

  it("is not sent with the switch off, as before", async () => {
    const { websiteId, row } = await ready(pin);
    await publishVideoIdea(websiteId, row.id, { platforms: ["pinterest"], when: "now" });
    const fetch = bundle(["post_pin"]);
    await publishVideo(row.id, NOW, { manual: true });
    expect(bodies(fetch)[0].data.PINTEREST).not.toHaveProperty("altText");
  });

  it("is the one written for it with the switch on", async () => {
    await switchOn(PINTEREST_ALT_CONTROL_KEY);
    const { websiteId, row } = await ready(pin);
    await publishVideoIdea(websiteId, row.id, { platforms: ["pinterest"], when: "now" });
    const fetch = bundle(["post_pin"]);
    await publishVideo(row.id, NOW, { manual: true });
    expect(bodies(fetch)[0].data.PINTEREST).toMatchObject({ boardName: "Ideas", altText: "A bright kitchen with a wooden table" });
  });
});
