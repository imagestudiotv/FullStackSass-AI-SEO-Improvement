import { and, eq } from "drizzle-orm";
import sharp from "sharp";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { platformControls, providerSpend, providerSpendEvents, socialAccounts, socialTeams, videoIdeas, videoSettings } from "@/lib/db/schema";
import { PINTEREST_ALT_CONTROL_KEY, SOCIAL_FORMATS_CONTROL_KEY } from "@/lib/social/capabilities";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * Publishing that is safe to switch on for every customer (2026-12-16), on a
 * real database with a fake bundle.social that keeps its posts by reference
 * key as the real one does: one network refused never takes the others with
 * it, a lost answer never posts twice, only an account's own problem pauses
 * it, and slides go out by themselves only where they were asked for.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/inngest/send", () => ({ queueJob: vi.fn(async () => true) }));
vi.mock("@/lib/ai/client", () => ({ anthropic: { messages: { create: vi.fn() } }, isAiConfigured: () => true, MODELS: { GENERATION: "claude-sonnet-5" } }));
vi.mock("./slideshow", () => ({ makeSlideshowVersion: vi.fn(async () => "https://files.example/slideshow.mp4"), SLIDESHOW_CLAIM_MS: 360_000 }));

import { asksToCheck } from "@/lib/social/streak";

import { customerNote } from "./customer-view";
import { readDestinations } from "./destinations";
import { finishMaking } from "./make";
import { checkVideoPublished, publishVideo, sendKey } from "./publish";

let test: TestDb;
let slide: Buffer;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  slide = await sharp({ create: { width: 1080, height: 1350, channels: 3, background: "#e85d2a" } }).png().toBuffer();
});
beforeEach(async () => {
  vi.stubEnv("BUNDLE_SOCIAL_API_KEY", "test-key");
  await test.db.delete(platformControls);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const NOW = new Date("2026-12-16T07:00:00Z");
const LATER = new Date(NOW.getTime() + 3 * 60_000);
const DAY = 24 * 60 * 60 * 1000;
const VIDEO = "https://files.example/reel.mp4";
const SLIDES = Array.from({ length: 6 }, (_, index) => `https://files.example/slide-${index + 1}.png`);

async function switchOn(...keys: string[]) {
  for (const key of keys) await test.db.insert(platformControls).values({ key, enabled: true, updatedBy: "admin@example.test" });
}

async function ready(platforms: string[], idea: Partial<typeof videoIdeas.$inferInsert> = {}) {
  const { websiteId } = await seedWebsite(test);
  for (const platform of platforms) {
    await test.db.insert(socialAccounts).values({
      websiteId,
      platform,
      username: `${platform}_user`,
      bundleAccountId: `acc_${platform}`,
      target: platform === "linkedin" ? "organization" : platform === "pinterest" ? "Social" : null,
      warmupEndsAt: new Date(NOW.getTime() - DAY),
    });
  }
  await test.db.insert(socialTeams).values({ websiteId, teamId: `team_${websiteId.slice(0, 6)}` });
  const [row] = await test.db
    .insert(videoIdeas)
    .values({
      websiteId,
      day: "2026-12-16",
      style: "bold",
      language: "en",
      title: "Three mistakes",
      script: { hook: "Three photo mistakes", points: [{ title: "Dark shots", detail: "Light sells.", stat: null }], proof: "", cta: "Follow" },
      caption: "Light sells. #photo",
      status: "scheduled",
      scheduledFor: NOW,
      platforms,
      videoUrl: VIDEO,
      durationMs: 30_000,
      ...idea,
    })
    .returning();
  return { websiteId, row };
}
const carousel = { format: "carousel", videoUrl: null, slideUrls: SLIDES, durationMs: null };

type Body = { referenceKey: string; socialAccountTypes: string[]; data: Record<string, Record<string, unknown>> };
type Post = { id: string; status: string; error: string | null; errors: Record<string, string> | null; errorsVerbose?: unknown; externalData: Record<string, unknown> | null };
/** What a POST /post/ answers instead of accepting: a refusal, or an answer that never arrives (the post made or not). */
type Answer = { status: number; message: string; type?: string } | "lost" | "lost before it was made" | null;

/** bundle.social as documented: one post per reference key (409 for another), found again by its key. */
function fakeBundle(answer: (body: Body, call: number) => Answer = () => null) {
  const posts = new Map<string, { body: Body; post: Post }>();
  const sent: Body[] = [];
  const uploads: { name: string; bytes: number; type: string }[] = [];
  const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: string, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/upload/from-url")) return json({ id: `up:${JSON.parse(String(init!.body)).url}`, url: `https://storage.example/${uploads.length}` });
      if (url.endsWith("/upload/")) {
        const file = (init!.body as FormData).get("file") as File;
        uploads.push({ name: file.name, bytes: file.size, type: file.type });
        return json({ id: `jpeg:${uploads.length}:${file.name}` });
      }
      if (url.includes("/misc/tiktok/post-settings")) return json({ privacyLevelOptions: ["PUBLIC_TO_EVERYONE"], commentDisabled: false, duetDisabled: false, stitchDisabled: false });
      if (url.endsWith("/post/") && init?.method === "POST") {
        const body = JSON.parse(String(init.body)) as Body;
        sent.push(body);
        if (posts.has(body.referenceKey)) return json({ message: "Post with this reference key already exists" }, 409);
        const told = answer(body, sent.length);
        if (told && typeof told === "object") return json({ message: told.message, type: told.type }, told.status);
        if (told === "lost before it was made") throw new DOMException("The operation timed out", "TimeoutError");
        const post: Post = { id: `post_${posts.size + 1}`, status: "SCHEDULED", error: null, errors: null, externalData: null };
        posts.set(body.referenceKey, { body, post });
        if (told === "lost") throw new DOMException("The operation timed out", "TimeoutError");
        return json(post);
      }
      if (url.includes("/post/reference-key/")) {
        const found = posts.get(decodeURIComponent(url.split("/post/reference-key/")[1]));
        return found ? json(found.post) : json({ message: "Post not found" }, 404);
      }
      if (url.includes("/post/")) {
        const id = decodeURIComponent(url.split("/post/")[1]);
        return json([...posts.values()].find((item) => item.post.id === id)!.post);
      }
      if (SLIDES.includes(url)) return new Response(new Uint8Array(slide), { status: 200 });
      throw new Error(`unexpected ${url}`);
    }),
  );
  return {
    sent,
    uploads,
    /** The networks each kept post goes to: what is really online. */
    online: () => [...posts.values()].flatMap((item) => item.body.socialAccountTypes).sort(),
    posts,
    /** Every kept post published, except the networks named with their error. */
    settle(errors: Record<string, { message: string; code?: string; userFacing?: string }> = {}) {
      for (const { body, post } of posts.values()) {
        const failed = body.socialAccountTypes.filter((type) => errors[type]);
        post.status = failed.length > 0 ? "ERROR" : "POSTED";
        post.errors = failed.length > 0 ? Object.fromEntries(failed.map((type) => [type, errors[type].message])) : null;
        post.errorsVerbose = Object.fromEntries(failed.map((type) => [type, { code: errors[type].code ?? null, errorMessage: errors[type].message, userFacingMessage: errors[type].userFacing ?? null }]));
        post.externalData = Object.fromEntries(body.socialAccountTypes.filter((type) => !errors[type]).map((type) => [type, { id: "1", permalink: `https://social.example/${type}` }]));
      }
    },
  };
}

async function saved(id: string) {
  const [row] = await test.db.select().from(videoIdeas).where(eq(videoIdeas.id, id));
  return { ...row, dest: readDestinations(row.destinations) };
}
async function paused(websiteId: string) {
  const rows = await test.db.select().from(socialAccounts).where(eq(socialAccounts.websiteId, websiteId));
  return rows.filter((row) => row.pausedAt).map((row) => row.platform);
}
const ticked = (websiteId: string, platforms: string[], publishMode = "auto") => test.db.insert(videoSettings).values({ websiteId, publishMode, platforms });

describe("one network refused", () => {
  it("fails alone: the others are sent by themselves, and nothing is sent twice", async () => {
    const { websiteId, row } = await ready(["instagram", "facebook", "linkedin"]);
    const bundle = fakeBundle((body) => (body.socialAccountTypes.includes("LINKEDIN") ? { status: 400, message: "LINKEDIN: text is too long" } : null));
    expect((await publishVideo(row.id, NOW, { manual: true })).outcome).toBe("posting");
    expect(bundle.sent.map((body) => body.socialAccountTypes)).toEqual([["INSTAGRAM", "FACEBOOK", "LINKEDIN"], ["INSTAGRAM"], ["FACEBOOK"], ["LINKEDIN"]]);
    expect(new Set(bundle.sent.map((body) => body.referenceKey)).size).toBe(4);
    expect(bundle.online()).toEqual(["FACEBOOK", "INSTAGRAM"]);
    bundle.settle();
    expect(await checkVideoPublished(row.id, LATER)).toBe("partly");
    const after = await saved(row.id);
    expect(after.status).toBe("posted");
    expect(after.dest.linkedin).toMatchObject({ status: "failed", error: expect.stringContaining("too long") });
    expect(Object.keys(after.postedUrls ?? {}).sort()).toEqual(["facebook", "instagram"]);
    // It was the post, not an account.
    expect(await paused(websiteId)).toEqual([]);
  });

  it("over its account pauses that account only", async () => {
    const { websiteId, row } = await ready(["instagram", "facebook"]);
    const bundle = fakeBundle((body) => (body.socialAccountTypes.includes("FACEBOOK") ? { status: 400, message: "Please reconnect the account", type: "RECONNECT_REQUIRED" } : null));
    await publishVideo(row.id, NOW, { manual: true });
    expect(bundle.online()).toEqual(["INSTAGRAM"]);
    expect(await paused(websiteId)).toEqual(["facebook"]);
  });

  it("with a cover: tried without it first, and each network alone gets its cover back", async () => {
    const { row } = await ready(["instagram", "facebook"], { coverUrl: "https://files.example/cover.jpg" });
    const bundle = fakeBundle((body) => (body.data.FACEBOOK?.thumbnail ? { status: 400, message: "Invalid thumbnail" } : null));
    await publishVideo(row.id, NOW, { manual: true });
    expect(bundle.sent.map((body) => body.referenceKey)).toEqual([`video:${row.id}:fb1-ig1`, `video:${row.id}:fb1-ig1:nocover`]);
    expect(bundle.online()).toEqual(["FACEBOOK", "INSTAGRAM"]);
  });

  it("is not tried one by one when the refusal is RepGet's own: the key pauses nobody, the month's posts pause until they are back", async () => {
    const key = await ready(["instagram", "facebook"]);
    let bundle = fakeBundle(() => ({ status: 401, message: "Unauthorized" }));
    expect((await publishVideo(key.row.id, NOW, { manual: true })).outcome).toBe("failed");
    expect(bundle.sent).toHaveLength(1);
    expect(await paused(key.websiteId)).toEqual([]);

    const month = await ready(["instagram", "facebook"]);
    bundle = fakeBundle(() => ({ status: 403, message: "Monthly post limit reached. Limit for this month is 20 posts." }));
    await publishVideo(month.row.id, NOW, { manual: true });
    expect(bundle.sent).toHaveLength(1);
    expect((await paused(month.websiteId)).sort()).toEqual(["facebook", "instagram"]);
  });
});

describe("an answer that never came", () => {
  it("after the post was accepted: the same key finds it, and it is there once", async () => {
    const { websiteId, row } = await ready(["instagram", "facebook"]);
    const bundle = fakeBundle(() => "lost");
    expect((await publishVideo(row.id, NOW, { manual: true })).outcome).toBe("posting");
    // Tried again with the same key, refused as a second post (409) and read back.
    expect(bundle.sent.map((body) => body.referenceKey)).toEqual([`video:${row.id}:fb1-ig1`, `video:${row.id}:fb1-ig1`]);
    expect(bundle.online()).toEqual(["FACEBOOK", "INSTAGRAM"]);
    bundle.settle();
    expect(await checkVideoPublished(row.id, LATER)).toBe("posted");
    expect(await paused(websiteId)).toEqual([]);
  });

  it("and no post either: stays on its way until the next check, then can be published again - never called published", async () => {
    const { websiteId, row } = await ready(["instagram"]);
    const bundle = fakeBundle(() => "lost before it was made");
    expect((await publishVideo(row.id, NOW, { manual: true })).outcome).toBe("posting");
    expect((await saved(row.id)).dest.instagram).toMatchObject({ status: "posting", bundlePostId: null, ref: `video:${row.id}:ig1` });
    // The job run again meanwhile follows it and sends nothing.
    const calls = bundle.sent.length;
    expect((await publishVideo(row.id, NOW, { manual: true })).outcome).toBe("posting");
    expect(bundle.sent).toHaveLength(calls);
    expect(await checkVideoPublished(row.id, LATER)).toBe("failed");
    expect((await saved(row.id)).dest.instagram).toMatchObject({ status: "failed", attempts: 1 });
    expect(await paused(websiteId)).toEqual([]);
  });

  it("is never followed by a second try on each network: they may all have it", async () => {
    const { row } = await ready(["instagram", "facebook"]);
    const bundle = fakeBundle((_body, call) => (call === 1 ? "lost before it was made" : { status: 502, message: "Bad gateway" }));
    expect((await publishVideo(row.id, NOW, { manual: true })).outcome).toBe("posting");
    expect(new Set(bundle.sent.map((body) => body.referenceKey)).size).toBe(1);
  });

  it("on X keeps its money reserved until it is known, and gives it back when nothing was made", async () => {
    await test.db.delete(providerSpendEvents);
    await test.db.delete(providerSpend);
    vi.stubEnv("X_VIDEO_POSTS_ENABLED", "1");
    vi.stubEnv("X_VIDEO_MONTHLY_LIMIT_USD", "1");
    vi.stubEnv("X_VIDEO_COST_PER_POST_USD", "0.02");
    const { row } = await ready(["x"]);
    fakeBundle(() => "lost before it was made");
    await publishVideo(row.id, NOW, { manual: true });
    let [spend] = await test.db.select().from(providerSpend);
    expect(Number(spend.reservedUsd)).toBeCloseTo(0.02, 6);
    expect(await checkVideoPublished(row.id, LATER)).toBe("failed");
    [spend] = await test.db.select().from(providerSpend);
    expect(Number(spend.reservedUsd)).toBeCloseTo(0, 6);
    expect(Number(spend.spentUsd)).toBeCloseTo(0, 6);
  });
});

describe("what a network answered after accepting", () => {
  it("about the post fails the post; about the account pauses it", async () => {
    const { websiteId, row } = await ready(["instagram", "facebook", "youtube"]);
    const bundle = fakeBundle();
    await publishVideo(row.id, NOW, { manual: true });
    bundle.settle({ INSTAGRAM: { message: "Duplicate content" }, FACEBOOK: { message: "Error validating access token", code: "META:190" } });
    expect(await checkVideoPublished(row.id, LATER)).toBe("partly");
    expect(await paused(websiteId)).toEqual(["facebook"]);
    expect((await saved(row.id)).dest.instagram).toMatchObject({ status: "failed", error: "Duplicate content" });
  });

  it("cut off midway: the customer is told to look before publishing again", async () => {
    const { websiteId, row } = await ready(["instagram"]);
    const bundle = fakeBundle();
    await publishVideo(row.id, NOW, { manual: true });
    bundle.settle({ INSTAGRAM: { message: "Publishing was interrupted. It may already be live", code: "PUBLISH:INTERRUPTED" } });
    expect(await checkVideoPublished(row.id, LATER)).toBe("failed");
    const after = await saved(row.id);
    expect(after.dest.instagram).toMatchObject({ status: "failed", error: "unconfirmed" });
    expect(customerNote(after.error)).toBe("unconfirmed");
    expect(await paused(websiteId)).toEqual([]);
  });
});

describe("a network refusing without a reason anybody knows", () => {
  it("fails the video each time, and pauses the account after the third in a row", async () => {
    const { websiteId, row } = await ready(["instagram", "facebook"]);
    for (let n = 1; n <= 3; n += 1) {
      expect(await paused(websiteId)).toEqual([]);
      await test.db.update(videoIdeas).set({ status: "scheduled", platforms: ["instagram", "facebook"], destinations: {} }).where(eq(videoIdeas.id, row.id));
      const bundle = fakeBundle();
      await publishVideo(row.id, NOW, { manual: true });
      bundle.settle({ FACEBOOK: { message: "Something odd" } });
      expect(await checkVideoPublished(row.id, LATER)).toBe("partly");
    }
    expect(await paused(websiteId)).toEqual(["facebook"]);
    const [account] = await test.db.select().from(socialAccounts).where(and(eq(socialAccounts.websiteId, websiteId), eq(socialAccounts.platform, "facebook")));
    expect(asksToCheck(account.pausedReason)).toBe(true);
  });

  it("counts a request turned down the same way, and starts again once a video is out", async () => {
    const { websiteId, row } = await ready(["instagram"]);
    const go = async (message: string | null) => {
      await test.db.update(videoIdeas).set({ status: "scheduled", platforms: ["instagram"], destinations: {} }).where(eq(videoIdeas.id, row.id));
      const bundle = fakeBundle(() => (message ? { status: 400, message } : null));
      await publishVideo(row.id, NOW, { manual: true });
      bundle.settle();
      if (!message) await checkVideoPublished(row.id, LATER);
    };
    for (const message of ["Nope", "Nope", null, "Nope", "Nope", "The aspect ratio is wrong", "The aspect ratio is wrong"]) await go(message);
    expect(await paused(websiteId)).toEqual([]);
    await go("Nope");
    expect(await paused(websiteId)).toEqual(["instagram"]);
  });

  it("reads the platform's own sentence too", async () => {
    const { websiteId, row } = await ready(["instagram"]);
    const bundle = fakeBundle();
    await publishVideo(row.id, NOW, { manual: true });
    bundle.settle({ INSTAGRAM: { message: "Error 4711", userFacing: "User is suspended" } });
    await checkVideoPublished(row.id, LATER);
    expect(await paused(websiteId)).toEqual(["instagram"]);
  });
});

describe("slides going out by themselves", () => {
  it("keep a network the customer picked by hand, also when an older automatic job gets there first", async () => {
    await switchOn(SOCIAL_FORMATS_CONTROL_KEY);
    const { websiteId, row } = await ready(["instagram", "threads"], {
      ...carousel,
      destinations: Object.fromEntries(["instagram", "threads"].map((platform) => [platform, { status: "scheduled", bundlePostId: null, url: null, error: null, attempts: 0 }])),
    });
    await ticked(websiteId, ["instagram"]);
    const bundle = fakeBundle();
    await publishVideo(row.id, NOW);
    expect(bundle.online()).toEqual(["INSTAGRAM", "THREADS"]);
  });

  it("skip every network ticked for videos only, also when scheduled before the switch", async () => {
    await switchOn(SOCIAL_FORMATS_CONTROL_KEY);
    const { websiteId, row } = await ready(["instagram", "youtube", "linkedin"], carousel);
    await ticked(websiteId, ["instagram", "tiktok", "youtube", "facebook", "linkedin"]);
    const bundle = fakeBundle();
    await publishVideo(row.id, NOW);
    expect(bundle.online()).toEqual(["INSTAGRAM"]);
    const { dest } = await saved(row.id);
    expect(dest.youtube).toMatchObject({ status: "skipped", error: "not_chosen" });
    expect(dest.linkedin).toMatchObject({ status: "skipped", error: "not_chosen" });
  });

  it("go to the ones ticked for slides, and to whatever the customer picks by hand", async () => {
    await switchOn(SOCIAL_FORMATS_CONTROL_KEY);
    const auto = await ready(["instagram", "youtube", "linkedin"], carousel);
    await ticked(auto.websiteId, ["instagram", "youtube", "slides:linkedin"]);
    let bundle = fakeBundle();
    await publishVideo(auto.row.id, NOW);
    expect(bundle.online()).toEqual(["INSTAGRAM", "LINKEDIN"]);

    const hand = await ready(["youtube"], carousel);
    await ticked(hand.websiteId, ["instagram"], "manual");
    bundle = fakeBundle();
    await publishVideo(hand.row.id, NOW, { manual: true });
    expect(bundle.online()).toEqual(["YOUTUBE"]);
  });

  it("come back with the reason when TikTok was the only network", async () => {
    await switchOn(SOCIAL_FORMATS_CONTROL_KEY);
    const { websiteId, row } = await ready(["tiktok"], carousel);
    await ticked(websiteId, ["instagram", "tiktok"]);
    const bundle = fakeBundle();
    expect((await publishVideo(row.id, NOW)).outcome).toBe("skipped");
    expect(bundle.sent).toEqual([]);
    const after = await saved(row.id);
    expect(after).toMatchObject({ status: "ready", scheduledFor: null, error: "slides_no_tiktok" });
    expect(customerNote(after.error)).toBe("slides_no_tiktok");
  });

  it("are scheduled only for the networks ticked for slides once made; with none they wait, and say why", async () => {
    await switchOn(SOCIAL_FORMATS_CONTROL_KEY);
    const some = await ready(["instagram", "youtube"], { ...carousel, slideUrls: null, status: "making", scheduledFor: null });
    await ticked(some.websiteId, ["instagram", "tiktok", "youtube", "slides:threads"]);
    expect((await finishMaking(some.row.id, { slideUrls: SLIDES }, NOW)).autoAt).not.toBeNull();
    expect(await saved(some.row.id)).toMatchObject({ status: "scheduled", platforms: ["instagram", "threads"], error: null });

    const none = await ready(["tiktok"], { ...carousel, slideUrls: null, status: "making", scheduledFor: null });
    await ticked(none.websiteId, ["tiktok", "youtube"]);
    expect((await finishMaking(none.row.id, { slideUrls: SLIDES }, NOW)).autoAt).toBeNull();
    expect(await saved(none.row.id)).toMatchObject({ status: "ready", error: "slides_no_tiktok" });
  });

  it("with the switch off go where they went before", async () => {
    const { websiteId, row } = await ready(["instagram", "tiktok"], { ...carousel, slideUrls: null, status: "making", scheduledFor: null });
    await ticked(websiteId, ["instagram", "tiktok", "youtube"]);
    await finishMaking(row.id, { slideUrls: SLIDES }, NOW);
    expect((await saved(row.id)).platforms).toEqual(["instagram", "tiktok", "youtube"]);
  });
});

describe("the pictures a set of slides is sent as", () => {
  it("are JPEGs: one set for the networks that share it, Bluesky's own first four under its limit", async () => {
    await switchOn(SOCIAL_FORMATS_CONTROL_KEY);
    const { row } = await ready(["instagram", "linkedin", "bluesky"], carousel);
    const bundle = fakeBundle();
    await publishVideo(row.id, NOW, { manual: true });
    const [{ data }] = bundle.sent;
    expect(data.INSTAGRAM.uploadIds).toHaveLength(6);
    expect(data.LINKEDIN.uploadIds).toEqual(data.INSTAGRAM.uploadIds);
    expect(data.BLUESKY.uploadIds).toHaveLength(4);
    expect(bundle.uploads).toHaveLength(10);
    expect(bundle.uploads.every((file) => file.type === "image/jpeg" && file.name.endsWith(".jpg"))).toBe(true);
    expect(bundle.uploads.slice(6).every((file) => file.bytes < 1_000_000)).toBe(true);
  });

  it("stay the originals with the switch off", async () => {
    const { row } = await ready(["instagram"], carousel);
    const bundle = fakeBundle();
    await publishVideo(row.id, NOW, { manual: true });
    expect(bundle.uploads).toEqual([]);
    expect(bundle.sent[0].data.INSTAGRAM.uploadIds).toEqual(SLIDES.map((url) => `up:${url}`));
  });
});

describe("a Bluesky video's alt text", () => {
  it("is the one the window shows, from the title when none was written", async () => {
    await switchOn(SOCIAL_FORMATS_CONTROL_KEY, PINTEREST_ALT_CONTROL_KEY);
    const { row } = await ready(["bluesky", "pinterest"]);
    const bundle = fakeBundle();
    await publishVideo(row.id, NOW, { manual: true });
    expect(bundle.sent[0].data.BLUESKY.videoAlt).toBe("Three mistakes");
    expect(bundle.sent[0].data.PINTEREST).toMatchObject({ boardName: "Social", altText: "Three mistakes" });
  });
});

describe("a reference key", () => {
  it("names the platforms and their try, whatever their order, within bundle.social's 128 characters", () => {
    const id = "00000000-0000-4000-8000-000000000000";
    const all = (["instagram", "tiktok", "youtube", "facebook", "pinterest", "linkedin", "threads", "bluesky"] as const).map((platform) => ({ platform, tries: 12 }));
    expect(sendKey(id, all)).toBe(sendKey(id, [...all].reverse()));
    expect(`${sendKey(id, all)}:nocover`.length).toBeLessThanOrEqual(128);
    expect(sendKey(id, [{ platform: "instagram", tries: 1 }])).not.toBe(sendKey(id, [{ platform: "instagram", tries: 2 }]));
  });

  it("is new for a network added later, so it is not mistaken for the first post", async () => {
    const { websiteId, row } = await ready(["instagram", "facebook"], { platforms: ["instagram"] });
    const bundle = fakeBundle();
    await publishVideo(row.id, NOW, { manual: true });
    bundle.settle();
    await checkVideoPublished(row.id, LATER);
    await test.db.update(videoIdeas).set({ status: "scheduled", platforms: ["facebook"] }).where(eq(videoIdeas.id, row.id));
    await publishVideo(row.id, LATER, { manual: true });
    expect(bundle.online()).toEqual(["FACEBOOK", "INSTAGRAM"]);
    const [account] = await test.db.select().from(socialAccounts).where(and(eq(socialAccounts.websiteId, websiteId), eq(socialAccounts.platform, "facebook")));
    expect(account.pausedAt).toBeNull();
  });
});
