import { describe, expect, it, vi } from "vitest";

import type { ScenePick, ShotPlan, ShotScene } from "../formats";
import { choosePick, MAX_PICKS_PER_IDEA, pickCandidate, pickRequests, pickSceneFootage, toPick, withPicks, type PickDeps } from "./scene-picks";
import type { StockCandidate } from "./types";

/**
 * Footage chosen when the idea is written (client, 2026-12-03: "only writing
 * footage, but which footage no one knows"): which scenes get a pick, which
 * clip, never one twice, the website's earlier clips last, failures = no pick.
 */

const scene = (query: string, source: ShotScene["visual"]["source"] = "stock", kind: "video" | "image" = "video"): ShotScene => ({
  visual: { source, query, kind },
  transition: "cut",
  reaction: null,
  overlay: null,
});

const plan = (direction: ShotPlan["direction"], scenes: ShotScene[], extra: Partial<ShotPlan> = {}): ShotPlan => ({
  direction,
  pacing: "medium",
  captionStyle: "bold",
  musicMood: null,
  scenes,
  recipe: "r",
  ...extra,
});

const clip = (id: string, extra: Partial<StockCandidate> = {}): StockCandidate => ({
  provider: "pixabay",
  providerId: id,
  kind: "video",
  downloadUrl: `https://cdn.pixabay.example/${id}.mp4`,
  width: 1080,
  height: 1920,
  durationMs: 9000,
  sizeBytes: 2_000_000,
  licence: "Pixabay Content License",
  sourceUrl: `https://pixabay.example/videos/${id}`,
  author: "Ann",
  tags: [],
  thumbnailUrl: `https://cdn.pixabay.example/${id}.jpg`,
  ...extra,
});

describe("which scenes get footage picked with the idea", () => {
  it("picks the stock scenes of footage-led ideas, never a POV clip video, the hook clip's opening or the customer's and article's scenes", () => {
    const requests = pickRequests([
      plan("storytelling", [scene("hands typing laptop"), scene("map pin phone"), scene("own", "customer"), scene("pic", "article"), scene("city street night", "stock", "image")]),
      plan("footage", [scene("opening clip"), scene("coffee shop owner")], { hookClip: { type: "danger" } }),
      plan("meme", [scene("raccoon")], { povClip: { id: "x", mirror: false, zoom: 1, hue: 0 } }),
      plan("editorial", [scene("x")]),
      plan("animated", [scene("x")]),
      plan("text_music", [scene("x")]),
      null,
    ]);
    expect(requests).toEqual([
      { idea: 0, scene: 0, query: "hands typing laptop", kind: "video" },
      { idea: 0, scene: 1, query: "map pin phone", kind: "video" },
      { idea: 0, scene: 4, query: "city street night", kind: "image" },
      { idea: 1, scene: 1, query: "coffee shop owner", kind: "video" },
    ]);
  });

  it("picks at most as many scenes as a video may download, and leaves a scene that has its pick", () => {
    const many = plan("voiceover", Array.from({ length: MAX_PICKS_PER_IDEA + 3 }, (_, i) => scene(`scene ${i}`)));
    expect(pickRequests([many])).toHaveLength(MAX_PICKS_PER_IDEA);
    const picked = plan("voiceover", [{ ...scene("a"), pick: toPick(clip("1"), null) }, scene("b")]);
    expect(pickRequests([picked]).map((request) => request.scene)).toEqual([1]);
  });
});

describe("choosing a scene's clip", () => {
  it("never takes one already taken or too short, puts the website's earlier clips last, then ranks as the make does", () => {
    const landscape = clip("wide", { width: 1920, height: 1080 });
    const vertical = clip("tall");
    const short = clip("short", { durationMs: 2000 });
    expect(choosePick([landscape, vertical], new Set(), new Set())?.providerId).toBe("tall");
    expect(choosePick([landscape, vertical], new Set(["pixabay:tall"]), new Set())?.providerId).toBe("wide");
    expect(choosePick([vertical, landscape], new Set(), new Set(["pixabay:tall"]))?.providerId).toBe("wide");
    // Only clips the website used: one of them rather than none.
    expect(choosePick([vertical], new Set(), new Set(["pixabay:tall"]))?.providerId).toBe("tall");
    expect(choosePick([short], new Set(), new Set())).toBeNull();
    expect(choosePick([clip("huge", { sizeBytes: 500_000_000 })], new Set(), new Set())).toBeNull();
  });
});

describe("picking a batch's footage", () => {
  const deps = (results: Record<string, StockCandidate[]>, overrides: Partial<PickDeps> = {}): PickDeps & { search: ReturnType<typeof vi.fn> } => {
    const search = vi.fn(async (query: string, kind: "video" | "image") => results[`${kind}|${query}`] ?? []);
    return { search, still: async (candidate) => `https://repget.example/shared/footage-stills/${candidate.providerId}.jpg`, expired: () => false, ...overrides } as PickDeps & { search: ReturnType<typeof vi.fn> };
  };

  it("searches each query once, gives no two scenes the same clip, and copies each pick's still", async () => {
    const d = deps({ "video|office desk": [clip("a"), clip("b")], "video|city": [clip("a"), clip("c")] });
    const picks = await pickSceneFootage(
      [
        { idea: 0, scene: 1, query: "office desk", kind: "video" },
        { idea: 0, scene: 2, query: "office desk", kind: "video" },
        { idea: 1, scene: 1, query: "city", kind: "video" },
      ],
      new Set(),
      d,
    );
    expect(d.search).toHaveBeenCalledTimes(2);
    expect([...picks.entries()].map(([key, pick]) => [key, pick.providerId, pick.stillUrl])).toEqual([
      ["0:1", "a", "https://repget.example/shared/footage-stills/a.jpg"],
      ["0:2", "b", "https://repget.example/shared/footage-stills/b.jpg"],
      ["1:1", "c", "https://repget.example/shared/footage-stills/c.jpg"],
    ]);
  });

  it("tries photos when no clip is found, keeps a pick whose still failed, and stops when the time is up", async () => {
    const photo = clip("p", { kind: "image", durationMs: null });
    const d = deps({ "image|rare thing": [photo], "video|ok": [clip("v")] }, { still: async (candidate) => (candidate.providerId === "v" ? Promise.reject(new Error("down")) : "https://repget.example/p.jpg") });
    const picks = await pickSceneFootage(
      [
        { idea: 0, scene: 0, query: "rare thing", kind: "video" },
        { idea: 0, scene: 1, query: "ok", kind: "video" },
      ],
      new Set(),
      d,
    );
    expect(picks.get("0:0")).toMatchObject({ providerId: "p", kind: "image", stillUrl: "https://repget.example/p.jpg" });
    expect(picks.get("0:1")).toMatchObject({ providerId: "v", stillUrl: null });

    const late = deps({ "video|ok": [clip("v")] }, { expired: () => true });
    expect((await pickSceneFootage([{ idea: 0, scene: 0, query: "ok", kind: "video" }], new Set(), late)).size).toBe(0);
    expect(late.search).not.toHaveBeenCalled();
  });

  it("treats a failed search as nothing found", async () => {
    const d = deps({}, { search: vi.fn(async () => Promise.reject(new Error("429"))) });
    expect((await pickSceneFootage([{ idea: 0, scene: 0, query: "x", kind: "video" }], new Set(), d)).size).toBe(0);
  });

  it("sets the picks on the rows' scenes, the others left as they were", () => {
    const rows = [{ plan: plan("footage", [scene("a"), scene("b")]) }, { plan: plan("footage", [scene("c")]) }];
    const pick: ScenePick = toPick(clip("z"), "https://repget.example/z.jpg");
    const next = withPicks(rows, new Map([["0:1", pick]]));
    expect((next[0].plan as ShotPlan).scenes[1].pick).toEqual(pick);
    expect((next[0].plan as ShotPlan).scenes[0].pick).toBeUndefined();
    expect(next[1]).toBe(rows[1]);
    expect(rows[0].plan.scenes[1].pick).toBeUndefined();
  });

  it("gives the make the same file as a search result", () => {
    const candidate = clip("k");
    expect(pickCandidate(toPick(candidate, "https://repget.example/k.jpg"))).toEqual({ ...candidate, tags: [], thumbnailUrl: undefined });
  });
});
