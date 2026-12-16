import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { recordCredit } from "@/lib/backlinks/credits";
import { walletOf } from "@/lib/credits/spend";
import { brandVoice, creditSettings, videoIdeaBatches, videoIdeas, videoSettings, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * Video ideas after the viral upgrade (client, 2026-11-12), on PGlite: the
 * free extra batches through the action and the job, Romanian ideas, the
 * audio choice, per-video edits and overrides with the review state, the
 * settings Save and Reset, and the profile kept in one place.
 */

const state = vi.hoisted(() => ({ db: null as unknown, access: "owner" }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
}));
async function contextFor(websiteId: string) {
  const db = state.db as TestDb["db"];
  const [site] = await db.select().from(websites).where(eq(websites.id, websiteId));
  if (!site) throw new Error("not found");
  return { site, orgId: site.organizationId, userId: "user_1", access: state.access };
}
vi.mock("@/lib/tenant", () => ({ requireWebsite: vi.fn(contextFor) }));
vi.mock("@/lib/websites/require-editor", () => ({
  requireEditor: vi.fn(async (id: string) => {
    const context = await contextFor(id);
    return context.access === "viewer" ? { ok: false, error: "You have view-only access to this website." } : { ok: true, context };
  }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const queue = vi.hoisted(() => ({ queueJob: vi.fn(async () => true) }));
vi.mock("@/inngest/send", () => queue);
vi.mock("@/lib/ai/client", () => ({
  // stream() answers through create(), so a test mocks one function for both.
  anthropic: (() => {
    const create = vi.fn();
    return { messages: { create, stream: (body: unknown, options: unknown) => ({ finalMessage: () => create(body, options) }) } };
  })(),
  isAiConfigured: () => true,
  MODELS: { GENERATION: "claude-sonnet-5" },
}));

import {
  approveVideoIdea,
  approveVideoReview,
  editVideoIdea,
  requestVideoIdeas,
  resetVideoSettingsAction,
  rewriteVideoIdea,
  saveVideoProfileAction,
  saveVideoSettingsAction,
} from "./actions";
import { HOOK_TECHNIQUES, HOOK_TECHNIQUES_FROM, hookTypeOf, isHookTechnique, type ProductionChoices, type ShotPlan, type VideoScript } from "./formats";
import { AI_POV_LIBRARY, type AiPovClip } from "./footage/ai-library";
import { moveMadeClipsOffPendingIdeas, suggestVideoIdeas, WRITE_CHUNK, writeChunks, writeExtraBatch, type IdeaInput } from "./ideas";
import type { FootagePicker } from "./footage/scene-picks-io";
import { POV_OFFER_SPARE } from "./strategy/pov";
import { maxTokensFor } from "./strategy/prompt";
import { contentHash, reviewBlocksAutoPublish } from "./review";
import { readVideoSettings, savePinBoard } from "./settings";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

const NOW = new Date("2026-11-12T07:00:00Z");

beforeEach(() => {
  state.access = "owner";
  queue.queueJob.mockClear();
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
});
afterEach(() => {
  vi.useRealTimers();
});

const POINTS = [
  { title: "Dark product shots", detail: "Light sells: shoot near a window.", stat: null },
  { title: "Busy backgrounds", detail: "A plain wall keeps the eye on the product.", stat: null },
  { title: "No close-ups", detail: "Show the details people want to touch.", stat: null },
];

/** A writer that follows each slot's plan, with a distinct title and hook per idea. */
function writer(options: { audio?: "voiceover" | "text_music"; tag?: string } = {}) {
  return vi.fn(async (input: IdeaInput) => ({
    ideas: input.slots.map((slot, index) => ({
      slot: slot.slot,
      title: `${options.tag ?? "Idea"} ${index + 1}`,
      article: null,
      direction: slot.direction,
      audio: options.audio ?? ("voiceover" as const),
      hook: `Hook number ${index + 1} for ${options.tag ?? "you"}`,
      points: POINTS,
      proof: "Image Studio photographs products.",
      cta: "Follow Image Studio",
      caption: "Light sells. This is trending everywhere!",
      hashtags: ["photography", "trending"],
      why: slot.category === "viral" ? "A relatable mistake with a quick fix can be worth saving." : null,
      techniques: slot.techniques,
      // As the model does: a clip for a slot with a visual hook.
      visualHook: slot.techniques.map(hookTypeOf).find(Boolean) ? { type: slot.techniques.map(hookTypeOf).find(Boolean)!, clip: "domino chain falling close-up" } : null,
      // The answer format asks every idea for one (client, 2026-11-21); null outside a POV clip slot.
      povClip: null,
      scenes: Array.from({ length: POINTS.length + 3 }, () => ({ query: "photographer adjusting softbox in studio", kind: "video" as const, overlay: "POV: your first shoot", reaction: "wait..." })),
      claims: [],
      controversial: false,
      sensitive: false,
    })),
    usage: { inputTokens: 1000, outputTokens: 2000, model: "claude-sonnet-5" },
  }));
}

async function site(values: Partial<typeof websites.$inferInsert> = {}) {
  const seeded = await seedWebsite(test, { status: "active" });
  await test.db
    .update(websites)
    .set({ brandName: "Image Studio", language: "English", country: "Ireland", status: "ready", services: ["Product photography", "Video"], ...values })
    .where(eq(websites.id, seeded.websiteId));
  return seeded;
}

const ideasOf = (websiteId: string) => test.db.select().from(videoIdeas).where(eq(videoIdeas.websiteId, websiteId));

describe("the day's ideas", () => {
  it("are stored with the footage picked for their scenes (client, 2026-12-03)", async () => {
    const { websiteId } = await site();
    const footage = vi.fn(async <T extends { plan?: unknown }>(rows: T[], site: string) => {
      expect(site).toBe(websiteId);
      return rows.map((row) => {
        const plan = row.plan as ShotPlan;
        return { ...row, plan: { ...plan, scenes: plan.scenes.map((scene) => ({ ...scene, pick: { provider: "pixabay", providerId: "42", kind: "video" as const, downloadUrl: "https://cdn.example/42.mp4", width: 1080, height: 1920, durationMs: 9000, sizeBytes: null, licence: "L", sourceUrl: "s", author: null, stillUrl: "https://repget.example/42.jpg" } })) } } as T;
      });
    });
    expect(await suggestVideoIdeas(websiteId, NOW, { write: writer(), footage: footage as FootagePicker })).toEqual({ created: 20 });
    expect(footage).toHaveBeenCalledTimes(1);
    const rows = await ideasOf(websiteId);
    expect(rows.every((row) => (row.plan as ShotPlan).scenes.every((scene) => scene.pick?.stillUrl === "https://repget.example/42.jpg"))).toBe(true);
  });

  it("follow the viral mix, vary their productions, and are honest about trends", async () => {
    const { websiteId } = await site();
    const write = writer();
    expect(await suggestVideoIdeas(websiteId, NOW, { write })).toEqual({ created: 20 });
    const input = write.mock.calls[0][0];
    expect(input.slots.filter((slot) => slot.category === "viral")).toHaveLength(8);
    const rows = await ideasOf(websiteId);
    expect(rows.filter((row) => row.category === "viral")).toHaveLength(8);
    expect(new Set(rows.map((row) => (row.plan as ShotPlan).recipe)).size).toBe(20);
    const byDirection = new Map<string, number>();
    for (const row of rows) byDirection.set(row.direction, (byDirection.get(row.direction) ?? 0) + 1);
    for (const count of byDirection.values()) expect(count).toBeLessThanOrEqual(8);
    for (const row of rows) {
      expect(row.caption).not.toMatch(/trending/i);
      // A POV clip video (client, 2026-11-21) has no points: hook, proof and CTA scenes.
      expect((row.plan as ShotPlan).scenes).toHaveLength((row.plan as ShotPlan).povClip ? 3 : 6);
      expect(row.batchId).not.toBeNull();
      expect(row.cost).toMatchObject({ budgetUsd: 0.3, reservedUsd: 0, items: [{ kind: "planning", provider: "anthropic", basis: "measured" }] });
      const production = row.production as ProductionChoices;
      // The legacy voice column follows the audio choice.
      expect(row.voice === null).toBe(production.audio === "text_music");
    }
    const viral = rows.find((row) => row.category === "viral")!;
    expect(viral.why).toBeTruthy();
    expect(viral.techniques.length).toBeGreaterThan(0);
  });

  it("open viral reels and Stories on a visual hook, never a carousel or the animated templates", async () => {
    const { websiteId } = await site();
    await test.db.insert(videoSettings).values({ websiteId, viralMix: 100, techniques: [...HOOK_TECHNIQUES], updatedAt: HOOK_TECHNIQUES_FROM });
    const write = writer();
    await suggestVideoIdeas(websiteId, NOW, { write });
    for (const slot of write.mock.calls[0][0].slots) {
      const hooks = slot.techniques.filter(isHookTechnique);
      expect(hooks.length).toBeLessThanOrEqual(1);
      if (slot.format === "carousel" || slot.direction === "animated") expect(hooks).toEqual([]);
      if (hooks.length) expect(slot.alternatives).not.toContain("animated");
    }
    const hooked = (await ideasOf(websiteId)).filter((row) => (row.plan as ShotPlan).hookClip);
    expect(hooked.length).toBeGreaterThan(0);
    for (const row of hooked) {
      const plan = row.plan as ShotPlan;
      expect(row.format).not.toBe("carousel");
      expect(row.direction).not.toBe("animated");
      expect(plan.scenes[0].visual).toEqual({ source: "stock", query: "domino chain falling close-up", kind: "video" });
      expect(row.techniques).toContain(`${plan.hookClip!.type}_hook`);
    }
  });

  it("are written in Romanian for a Romanian website, never silently in English", async () => {
    const { websiteId } = await site({ language: "Română" });
    const write = writer();
    await suggestVideoIdeas(websiteId, NOW, { write });
    expect(write.mock.calls[0][0].language).toBe("Romanian");
    expect((await ideasOf(websiteId)).every((row) => row.language === "ro")).toBe(true);
  });

  it("have no narration when the customer chose Text + Music", async () => {
    const { websiteId } = await site();
    await test.db.insert(videoSettings).values({ websiteId, audioMode: "text_music" });
    await suggestVideoIdeas(websiteId, NOW, { write: writer({ audio: "voiceover" }) });
    const rows = await ideasOf(websiteId);
    expect(rows.every((row) => row.voice === null && (row.production as ProductionChoices).audio === "text_music")).toBe(true);
    expect(rows.some((row) => row.direction === "voiceover")).toBe(false);
  });
});

describe("POV clip videos", () => {
  const LIBRARY: AiPovClip[] = Array.from({ length: 10 }, (_, i) => ({
    id: `2026-11-21-pov-clip-${i}`,
    shows: `A cartoon character number ${i} reacts to a surprise.`,
    tags: ["surprise", `clip${i}`],
    durationMs: 10_000,
    prompt: "p",
    costUsd: 0.7,
    madeOn: "2026-11-21",
  }));

  /** The writer as the model answers a POV slot: a POV line, no points or proof, one scene; every POV idea asks for the same clip. */
  function povWriter() {
    const base = writer({ tag: "Pov" });
    return vi.fn(async (input: IdeaInput) => {
      const answer = await base(input);
      return {
        ...answer,
        ideas: answer.ideas.map((idea, index) =>
          input.slots[index].pov
            ? { ...idea, direction: "storytelling" as const, audio: "voiceover" as const, hook: `POV: customer number ${index + 1} found you`, points: [], proof: "", visualHook: null, povClip: input.povClips![0].id, scenes: [{ query: "x", kind: "video" as const, overlay: "POV", reaction: null }] }
            : { ...idea, povClip: null },
        ),
      };
    });
  }

  it("are half of the viral reels and Stories, accepted without points or proof, each with its own clip", async () => {
    const { websiteId } = await site();
    await test.db.insert(videoSettings).values({ websiteId, viralMix: 100, techniques: [...HOOK_TECHNIQUES], updatedAt: HOOK_TECHNIQUES_FROM });
    const write = povWriter();
    expect(await suggestVideoIdeas(websiteId, NOW, { write, povLibrary: LIBRARY })).toEqual({ created: 20 });
    const input = write.mock.calls[0][0];
    const clipSlots = input.slots.filter((slot) => slot.format !== "carousel");
    const povSlots = input.slots.filter((slot) => slot.pov);
    expect(povSlots).toHaveLength(Math.ceil(clipSlots.length / 2));
    for (const slot of povSlots) {
      expect(slot).toMatchObject({ direction: "meme", alternatives: [], audio: "text_music" });
      expect(slot.techniques.some(isHookTechnique)).toBe(false);
    }
    // Since 2026-11-26 only the website's next clips in order (a new website: the library's first), one per POV slot and a few spare.
    expect(input.povClips).toEqual(LIBRARY.slice(0, povSlots.length + POV_OFFER_SPARE).map(({ id, shows }) => ({ id, shows })));

    const rows = await ideasOf(websiteId);
    const povRows = rows.filter((row) => (row.plan as ShotPlan).povClip);
    expect(povRows).toHaveLength(povSlots.length);
    for (const row of povRows) {
      const plan = row.plan as ShotPlan;
      expect(row).toMatchObject({ direction: "meme", voice: null, format: expect.not.stringMatching(/carousel/) });
      expect((row.production as ProductionChoices).audio).toBe("text_music");
      expect(row.script).toMatchObject({ points: [], proof: "" });
      expect((row.script as VideoScript).hook).toMatch(/^POV: /);
      expect(plan.direction).toBe("meme");
      expect(plan.recipe).toMatch(/|pov$/);
      expect(plan.hookClip).toBeUndefined();
      expect(plan.povClip!.zoom).toBeGreaterThanOrEqual(1);
      expect(plan.povClip!.zoom).toBeLessThanOrEqual(1.12);
    }
    // The writer asked for one clip every time: each POV video still has its own.
    expect(new Set(povRows.map((row) => (row.plan as ShotPlan).povClip!.id)).size).toBe(povRows.length);
    expect(povRows.map((row) => (row.plan as ShotPlan).povClip!.id)).toContain(LIBRARY[0].id);

    // The other viral reels open on a hook clip chosen now, none twice.
    const hooked = rows.filter((row) => (row.plan as ShotPlan).hookClip);
    expect(hooked.length).toBeGreaterThan(0);
    const picks = hooked.map((row) => (row.plan as ShotPlan).hookClip!.pick!);
    for (const pick of picks) expect(["ai", "pixabay"]).toContain(pick.provider);
    expect(new Set(picks.map((pick) => `${pick.provider}:${pick.id}`)).size).toBe(picks.length);
  });

  it("are none while the library is empty", async () => {
    const { websiteId } = await site();
    await test.db.insert(videoSettings).values({ websiteId, viralMix: 100 });
    const write = writer();
    await suggestVideoIdeas(websiteId, NOW, { write, povLibrary: [] });
    expect(write.mock.calls[0][0].slots.some((slot) => slot.pov)).toBe(false);
    expect(write.mock.calls[0][0].povClips).toEqual([]);
    expect((await ideasOf(websiteId)).some((row) => (row.plan as ShotPlan).povClip)).toBe(false);
  });

  /* A website's clip order (client, 2026-11-26: "We don't want same client to having same clips"). */

  const povPlan = (clip: { id: string; shows: string }): ShotPlan =>
    ({
      direction: "meme",
      pacing: "fast",
      captionStyle: "bold",
      musicMood: null,
      recipe: "r|pov",
      scenes: [{ visual: { source: "stock", query: clip.shows, kind: "video" }, transition: "cut", reaction: null, overlay: "POV: x" }],
      povClip: { id: clip.id, mirror: false, zoom: 1, hue: 0 },
    }) as ShotPlan;
  const POV_SCRIPT: VideoScript = { hook: "POV: a customer found you", points: [], proof: "", cta: "" };
  async function stored(websiteId: string, clip: { id: string; shows: string }, values: Partial<typeof videoIdeas.$inferInsert> = {}) {
    const [row] = await test.db
      .insert(videoIdeas)
      .values({ websiteId, day: "2026-11-12", style: "bold", language: "en", title: `Stored ${Math.random()}`, script: POV_SCRIPT, caption: "c", direction: "meme", category: "viral", plan: povPlan(clip), ...values })
      .returning();
    return row;
  }

  it("follow the website's clip order: never a clip it used, except one skipped or deleted before it was made", async () => {
    const BIG: AiPovClip[] = Array.from({ length: 14 }, (_, i) => ({ ...LIBRARY[0], id: `2026-11-26-pov-clip-${String(i).padStart(2, "0")}`, shows: `Clip number ${i}.` }));
    const { websiteId } = await site();
    await test.db.insert(videoSettings).values({ websiteId, viralMix: 100, techniques: [...HOOK_TECHNIQUES], updatedAt: HOOK_TECHNIQUES_FROM });
    await stored(websiteId, BIG[0], { day: "2026-11-10", status: "ready", videoUrl: "https://files.example/v.mp4" });
    await stored(websiteId, BIG[1], { day: "2026-11-11", status: "skipped" });
    await stored(websiteId, BIG[2], { day: "2026-11-11", status: "deleted" });
    await stored(websiteId, BIG[3], { day: "2026-11-11", status: "deleted", videoUrl: "https://files.example/w.mp4", approvedAt: new Date("2026-11-11T08:00:00Z") });
    await stored(websiteId, BIG[4], { day: "2026-11-11", status: "new" });
    await stored(websiteId, BIG[5], { day: "2026-11-09", status: "posted", postedAt: new Date("2026-11-09T10:00:00Z") });
    const write = povWriter();
    await suggestVideoIdeas(websiteId, NOW, { write, povLibrary: BIG });
    const input = write.mock.calls[0][0];
    const povCount = input.slots.filter((slot) => slot.pov).length;
    // Free: never used (6-13), and skipped or deleted before a make (1, 2); then the one only shown in an idea (4).
    const order = [1, 2, 6, 7, 8, 9, 10, 11, 12, 13, 4].map((i) => BIG[i].id);
    expect(povCount).toBeGreaterThan(0);
    expect(povCount).toBeLessThanOrEqual(order.length);
    expect(input.povClips!.map((clip) => clip.id)).toEqual(order.slice(0, Math.min(order.length, povCount + POV_OFFER_SPARE)));
    const written = (await ideasOf(websiteId)).filter((row) => row.day === "2026-11-12" && (row.plan as ShotPlan).povClip);
    // The writer asked for the first clip every time: the others follow the order.
    expect(new Set(written.map((row) => (row.plan as ShotPlan).povClip!.id))).toEqual(new Set(order.slice(0, povCount)));
  });

  it("move off a clip once it is made: the website's other waiting ideas with it get the next one", async () => {
    const { websiteId, orgId } = await site();
    await recordCredit(orgId, { type: "adjustment", amount: 2, note: "test" });
    const [c0, c1, c2, c3] = AI_POV_LIBRARY;
    const approved = await stored(websiteId, c0, { status: "new" });
    const waiting = await stored(websiteId, c0, { status: "new", createdAt: new Date(NOW.getTime() - 3000) });
    const other = await stored(websiteId, c1, { status: "new", createdAt: new Date(NOW.getTime() - 2000) });
    const earlier = new Date(NOW.getTime() - 3_600_000);
    const failed = await stored(websiteId, c0, {
      status: "failed",
      createdAt: new Date(NOW.getTime() - 1000),
      updatedAt: earlier,
      assets: [
        { sceneIndex: 0, provider: "ai", providerId: c0.id, url: "u0" },
        { sceneIndex: 1, provider: "pixabay", providerId: "77", url: "u1" },
      ],
    });
    // Yesterday's idea is no longer offered: left as it is.
    const old = await stored(websiteId, c0, { day: "2026-11-11", status: "new" });
    expect((await approveVideoIdea(websiteId, approved.id)).ok).toBe(true);
    const plans = new Map((await ideasOf(websiteId)).map((row) => [row.id, row]));
    expect((plans.get(approved.id)!.plan as ShotPlan).povClip!.id).toBe(c0.id);
    expect((plans.get(waiting.id)!.plan as ShotPlan).povClip!.id).toBe(c2.id);
    expect((plans.get(waiting.id)!.plan as ShotPlan).scenes[0].visual.query).toBe(c2.shows);
    expect((plans.get(other.id)!.plan as ShotPlan).povClip!.id).toBe(c1.id);
    expect((plans.get(failed.id)!.plan as ShotPlan).povClip!.id).toBe(c3.id);
    // Its stored copy of the old clip goes, so a retry loads the new one; how long it stays offered does not change.
    expect(plans.get(failed.id)!.assets).toEqual([{ sceneIndex: 1, provider: "pixabay", providerId: "77", url: "u1" }]);
    expect(plans.get(failed.id)!.updatedAt.getTime()).toBe(earlier.getTime());
    expect((plans.get(old.id)!.plan as ShotPlan).povClip!.id).toBe(c0.id);
    // Nothing left to move.
    expect(await moveMadeClipsOffPendingIdeas(websiteId, NOW)).toBe(0);
  });
});

describe("extra ideas", () => {
  it("are three batches of ten a day at the new-ideas price, each written and paid once, never counted in the day's twenty", async () => {
    const { websiteId, orgId } = await site();
    // No admin price saved: a batch costs 1 credit (PRICE_DEFAULTS, client 2026-11-21).
    await test.db.delete(creditSettings);
    await recordCredit(orgId, { type: "adjustment", amount: 3, note: "test" });
    await suggestVideoIdeas(websiteId, NOW, { write: writer() });
    expect(await requestVideoIdeas(websiteId)).toEqual({ ok: false, error: "day_full" });

    const first = await requestVideoIdeas(websiteId, "viral", "click-1");
    expect(first).toMatchObject({ ok: true, data: { slot: 1, kind: "viral", reused: false } });
    const batchId = first.ok ? first.data!.batchId : "";
    expect(queue.queueJob).toHaveBeenCalledWith({ id: `video-ideas-batch:${batchId}:0`, name: "video/ideas.requested", data: { websiteId, batchId } });
    // The same click again: the same batch.
    expect(await requestVideoIdeas(websiteId, "viral", "click-1")).toMatchObject({ ok: true, data: { batchId, reused: true } });
    // The daily twenty were free; the click was charged once, not twice.
    expect((await walletOf(test.db, orgId)).available).toBe(2);
    // Another click while it is being written.
    expect(await requestVideoIdeas(websiteId, "mixed", "click-2")).toMatchObject({ ok: false, error: "busy" });

    expect(await writeExtraBatch(batchId, NOW, { write: writer({ tag: "Viral" }) })).toEqual({ created: 10 });
    // A second job for it writes nothing more.
    expect(await writeExtraBatch(batchId, NOW, { write: writer({ tag: "Again" }) })).toMatchObject({ created: 0 });
    const extra = (await ideasOf(websiteId)).filter((row) => row.batchId === batchId);
    expect(extra).toHaveLength(10);
    expect(extra.every((row) => row.category === "viral")).toBe(true);
    const [batch] = await test.db.select().from(videoIdeaBatches).where(eq(videoIdeaBatches.id, batchId));
    expect(batch).toMatchObject({ status: "done", created: 10, attempts: 1 });

    // Too soon after the last request; then fine.
    vi.setSystemTime(new Date(NOW.getTime() + 5_000));
    expect(await requestVideoIdeas(websiteId, "website")).toMatchObject({ ok: false, error: "too_soon", retryAt: expect.any(String) });
    for (const [index, kind] of (["website", "mixed"] as const).entries()) {
      vi.setSystemTime(new Date(NOW.getTime() + (index + 1) * 60_000));
      const next = await requestVideoIdeas(websiteId, kind);
      expect(next).toMatchObject({ ok: true, data: { slot: index + 2, extraLeft: 1 - index } });
      await writeExtraBatch(next.ok ? next.data!.batchId : "", new Date(), { write: writer({ tag: kind }) });
    }
    vi.setSystemTime(new Date(NOW.getTime() + 5 * 60_000));
    expect(await requestVideoIdeas(websiteId, "viral")).toEqual({ ok: false, error: "extra_used_up" });
    expect(await ideasOf(websiteId)).toHaveLength(50);
    expect((await walletOf(test.db, orgId)).available).toBe(0);
  });

  it("are not for a viewer", async () => {
    const { websiteId } = await site();
    state.access = "viewer";
    expect(await requestVideoIdeas(websiteId, "viral")).toEqual({ ok: false, error: "view_only" });
    expect(await saveVideoSettingsAction(websiteId, { viralMix: 50 })).toEqual({ ok: false, error: "view_only" });
  });
});

describe("one video's changes", () => {
  async function oneIdea() {
    const { websiteId } = await site();
    await suggestVideoIdeas(websiteId, NOW, { write: writer() });
    const [row] = (await ideasOf(websiteId)).filter((idea) => idea.format === "reel" && !(idea.plan as ShotPlan).povClip);
    return { websiteId, row };
  }

  it("change its production and overrides only, never the settings", async () => {
    const { websiteId, row } = await oneIdea();
    const before = await readVideoSettings(websiteId);
    expect(
      await editVideoIdea(websiteId, row.id, {
        direction: "text_music",
        production: { captionStyle: "minimal", ctaText: "Book a shoot" },
        overrides: { audience: "Etsy sellers", tonePreset: "playful" },
      }),
    ).toEqual({ ok: true, data: null });
    const [saved] = await test.db.select().from(videoIdeas).where(eq(videoIdeas.id, row.id));
    expect(saved).toMatchObject({ direction: "text_music", voice: null, overrides: { audience: "Etsy sellers", tonePreset: "playful" } });
    expect(saved.production).toMatchObject({ audio: "text_music", captionStyle: "minimal", ctaText: "Book a shoot" });
    expect((saved.plan as ShotPlan).direction).toBe("text_music");
    expect(await readVideoSettings(websiteId)).toEqual(before);
    expect(await editVideoIdea(websiteId, row.id, { overrides: { tone: "x".repeat(301) } })).toEqual({ ok: false, error: "bad_script" });
    expect(await editVideoIdea(websiteId, row.id, { production: { duration: "2 minutes" } })).toEqual({ ok: false, error: "bad_script" });
  });

  it("need the review again when reviewed words change", async () => {
    const { websiteId, row } = await oneIdea();
    await test.db.update(videoIdeas).set({ reviewStatus: "required", reviewReasons: ["controversial"] }).where(eq(videoIdeas.id, row.id));
    expect(await approveVideoReview(websiteId, row.id)).toEqual({ ok: true, data: null });
    let [saved] = await test.db.select().from(videoIdeas).where(eq(videoIdeas.id, row.id));
    const view = () => ({ ...saved, script: saved.script as VideoScript, plan: saved.plan as ShotPlan, production: saved.production as ProductionChoices });
    expect(saved).toMatchObject({ reviewStatus: "approved", reviewedBy: "user_1" });
    expect(saved.reviewedHash).toBe(contentHash(view()));
    expect(reviewBlocksAutoPublish(view())).toBe(false);
    await editVideoIdea(websiteId, row.id, { caption: "A sharper take." });
    [saved] = await test.db.select().from(videoIdeas).where(eq(videoIdeas.id, row.id));
    expect(saved.reviewStatus).toBe("required");
    expect(reviewBlocksAutoPublish(view())).toBe(true);
  });

  it("can be rewritten for free, ten times a day", async () => {
    const { websiteId, row } = await oneIdea();
    // The real writer is mocked at the AI client: answer one rewritten idea.
    const { anthropic } = await import("@/lib/ai/client");
    const create = anthropic.messages.create as unknown as ReturnType<typeof vi.fn>;
    create.mockImplementation(async (body: { system: string }) => {
      expect(body.system).toContain("Write exactly 1 ideas");
      const [idea] = (await writer({ tag: "Rewritten" })({ slots: [{ slot: 1, category: "educational", direction: row.direction, alternatives: [], format: "reel", audio: "voiceover", techniques: [], length: { seconds: { min: 30, max: 45 }, words: { min: 72, max: 108 }, points: { min: 3, max: 4 } } }] } as unknown as IdeaInput)).ideas;
      return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ ideas: [idea] }) }], usage: { input_tokens: 10, output_tokens: 20 } };
    });
    for (let i = 0; i < 10; i++) expect(await rewriteVideoIdea(websiteId, row.id)).toMatchObject({ ok: true, data: { rewritesLeft: 9 - i } });
    expect(await rewriteVideoIdea(websiteId, row.id)).toEqual({ ok: false, error: "rewrites_used_up" });
    const [saved] = await test.db.select().from(videoIdeas).where(eq(videoIdeas.id, row.id));
    expect(saved.title).toBe("Rewritten 1");
    expect((saved.cost as { items: unknown[] }).items.length).toBe(11);
  });
});

describe("settings", () => {
  it("refuse a value a field cannot have, and save the rest exactly", async () => {
    const { websiteId } = await site();
    for (const [field, value] of [
      ["viralMix", 45],
      ["viralMix", 110],
      ["goal", "fame"],
      ["techniques", ["curiosity_hooks", "clickbait"]],
      ["formats", []],
      ["defaultCta", "x".repeat(151)],
      ["priorityTopics", "x".repeat(501)],
      ["publishMode", "always"],
      ["humor", "dark"],
      ["frequency", "10_day"],
      ["showHook", "yes"],
    ] as const) {
      expect(await saveVideoSettingsAction(websiteId, { [field]: value })).toEqual({ ok: false, error: "bad_settings", field });
    }
    expect(await saveVideoSettingsAction(websiteId, { viralMix: 60, goal: "reach", formats: ["reel", "reel"], musicDirection: "none", publishMode: "draft", defaultCta: "  Follow us  " })).toEqual({ ok: true, data: null });
    const saved = await readVideoSettings(websiteId);
    expect(saved).toMatchObject({ viralMix: 60, goal: "reach", formats: ["reel"], musicDirection: "none", music: false, publishMode: "draft", defaultCta: "Follow us" });
  });

  it("reset to the defaults without switching posting on or adding platforms", async () => {
    const { websiteId } = await site();
    await saveVideoSettingsAction(websiteId, { viralMix: 100, humor: "bold", requireFactReview: false, platforms: ["instagram"], publishMode: "manual", frequency: null });
    const reset = await resetVideoSettingsAction(websiteId);
    expect(reset).toMatchObject({ ok: true, data: { viralMix: 40, humor: "light", requireFactReview: true, platforms: ["instagram"], publishMode: "manual", frequency: null } });
  });

  it("keep the networks ticked for slides and the board typed by hand, each saved without touching the other (2026-12-16)", async () => {
    const { websiteId } = await site();
    const before = await readVideoSettings(websiteId);
    expect(before).toMatchObject({ slidePlatforms: [], pinBoard: null });
    // Before any settings were saved, the board alone changes nothing else.
    expect(await savePinBoard(websiteId, " Wedding  ideas ")).toBe("Wedding ideas");
    expect(await readVideoSettings(websiteId)).toEqual({ ...before, pinBoard: "Wedding ideas" });
    expect(await saveVideoSettingsAction(websiteId, { platforms: ["instagram"], slidePlatforms: ["threads", "linkedin"] })).toEqual({ ok: true, data: null });
    expect(await readVideoSettings(websiteId)).toMatchObject({ platforms: ["instagram"], slidePlatforms: ["threads", "linkedin"], pinBoard: "Wedding ideas" });
    await savePinBoard(websiteId, "Portraits");
    await resetVideoSettingsAction(websiteId);
    expect(await readVideoSettings(websiteId)).toMatchObject({ platforms: ["instagram"], slidePlatforms: ["threads", "linkedin"], pinBoard: "Portraits" });
    expect(await savePinBoard(websiteId, "")).toBeNull();
    for (const wrong of ["tiktok", "instagram", "nowhere"]) {
      expect(await saveVideoSettingsAction(websiteId, { slidePlatforms: [wrong] })).toEqual({ ok: false, error: "bad_settings", field: "slidePlatforms" });
    }
  });

  it("keep audience, language and tone in the profile and Brand Voice", async () => {
    const { websiteId } = await site();
    await test.db.insert(brandVoice).values({ websiteId, tone: "Warm", facts: ["Since 2015"] });
    expect(await saveVideoProfileAction(websiteId, { language: "Klingon" })).toEqual({ ok: false, error: "bad_language", field: "language" });
    expect(
      await saveVideoProfileAction(websiteId, { targetAudience: "Online shops", language: "ro", tone: "Friendly", priorityTopics: "Lighting", tonePreset: "bold" }),
    ).toEqual({ ok: true, data: null });
    const [stored] = await test.db.select().from(websites).where(eq(websites.id, websiteId));
    expect(stored).toMatchObject({ targetAudience: "Online shops", language: "Romanian", country: "Ireland" });
    const [voice] = await test.db.select().from(brandVoice).where(eq(brandVoice.websiteId, websiteId));
    expect(voice).toMatchObject({ tone: "Friendly", facts: ["Since 2015"] });
    expect(await readVideoSettings(websiteId)).toMatchObject({ priorityTopics: "Lighting", tonePreset: "bold" });
  });
});

describe("writing a batch", () => {
  const input = (count: number) => ({ count, slots: Array.from({ length: count }, (_, i) => ({ slot: i + 1 })) }) as unknown as IdeaInput;

  it("splits a day's twenty into calls of five that keep their slot numbers", () => {
    const chunks = writeChunks(input(20));
    expect(chunks.map((chunk) => chunk.count)).toEqual([5, 5, 5, 5]);
    expect(chunks.flatMap((chunk) => chunk.slots.map((slot) => slot.slot))).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    expect(writeChunks(input(12)).map((chunk) => chunk.count)).toEqual([5, 5, 2]);
    expect(writeChunks(input(3))).toHaveLength(1);
  });

  it("gives a call of five room for thinking and the answer, within the cap", () => {
    expect(maxTokensFor(WRITE_CHUNK)).toBe(27_000);
    expect(maxTokensFor(20)).toBe(32_000);
  });
});
