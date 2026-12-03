import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

const { pickedStills, previewClip, previewSceneProps } = await import("./preview-media");
const { AI_HOOK_LIBRARY, AI_POV_LIBRARY } = await import("./footage/ai-library");
const { HOOK_LIBRARY } = await import("./footage/hook-library");

/** The clip an idea's preview plays before the video is made (client, 2026-11-21: the viral videos must show on the dashboard). */
describe("an idea's preview clip", () => {
  const aiUrl = (id: string) => `https://storage.example/shared/ai-clips/${id}.mp4`;
  const base = { direction: "meme" as const, pacing: "medium" as const, captionStyle: "bold" as const, musicMood: null, scenes: [], recipe: "r" };

  it("plays a POV clip video's AI clip for its whole length", () => {
    const clip = AI_POV_LIBRARY[0];
    expect(previewClip({ ...base, povClip: { id: clip.id, mirror: true, zoom: 1.05, hue: 3 } }, aiUrl, new Map())).toEqual({ url: aiUrl(clip.id), kind: "video", source: "stock", durationMs: clip.durationMs });
  });

  it("plays the hook clip picked for the idea: an AI clip with its climax, or a Pixabay clip RepGet has stored", () => {
    const ai = AI_HOOK_LIBRARY[0];
    expect(previewClip({ ...base, hookClip: { type: ai.type, pick: { provider: "ai", id: ai.id } } }, aiUrl, new Map())).toMatchObject({ url: aiUrl(ai.id), climaxMs: ai.climaxMs });
    const stock = HOOK_LIBRARY[0];
    const stored = new Map([[stock.id, { url: "https://storage.example/shared/stock/pixabay/x.mp4", durationMs: 12000 }]]);
    expect(previewClip({ ...base, hookClip: { type: stock.type, pick: { provider: "pixabay", id: stock.id } } }, aiUrl, stored)).toMatchObject({ url: "https://storage.example/shared/stock/pixabay/x.mp4", durationMs: 12000, climaxMs: stock.climaxMs });
    // Not stored yet: the placeholder stays.
    expect(previewClip({ ...base, hookClip: { type: stock.type, pick: { provider: "pixabay", id: stock.id } } }, aiUrl, new Map())).toBeNull();
  });

  it("has none without a pick, or for a clip no longer in the library", () => {
    expect(previewClip({ ...base, hookClip: { type: "danger" } }, aiUrl, new Map())).toBeNull();
    expect(previewClip({ ...base, povClip: { id: "2026-01-01-pov-gone", mirror: false, zoom: 1, hue: 0 } }, aiUrl, new Map())).toBeNull();
    expect(previewClip(null, aiUrl, new Map())).toBeNull();
  });
});

/** The stills of the footage picked with the idea (client, 2026-12-03: "which footage no one knows"). */
describe("an idea's preview with its picked footage", () => {
  const script = { hook: "Myth: local SEO is just a map pin.", points: [{ title: "Reviews matter", detail: "" }, { title: "Meet our clients", detail: "" }, { title: "Photos count", detail: "" }], proof: "", cta: "Book a call" };
  const production = { audio: "voiceover", narration: "full", captionStyle: "bold", music: "auto", duration: 30, showHook: true, includeCta: true, ctaText: "Book a call" } as never;
  const pick = (id: string, still: string | null) => ({ provider: "pixabay", providerId: id, kind: "video" as const, downloadUrl: `https://cdn.example/${id}.mp4`, width: 1080, height: 1920, durationMs: 9000, sizeBytes: null, licence: "L", sourceUrl: "s", author: null, stillUrl: still });
  const scene = (p?: ReturnType<typeof pick>) => ({ visual: { source: "stock" as const, query: "q", kind: "video" as const }, transition: "cut" as const, reaction: null, overlay: null, ...(p ? { pick: p } : {}) });
  const plan = (scenes: ReturnType<typeof scene>[], extra = {}) => ({ direction: "storytelling" as const, pacing: "medium" as const, captionStyle: "bold" as const, musicMood: null, scenes, recipe: "r", ...extra });

  it("shows each picked scene's still, people under 'our clients' marked illustrative, the others left to the media around them", () => {
    const media = pickedStills(plan([scene(pick("a", "https://repget.example/a.jpg")), scene(), scene(pick("b", "https://repget.example/b.jpg")), scene(pick("c", null))]), script as never, production);
    expect(media?.slice(0, 4)).toEqual([
      { url: "https://repget.example/a.jpg", kind: "image", source: "stock" },
      null,
      { url: "https://repget.example/b.jpg", kind: "image", source: "stock", illustrative: true },
      null,
    ]);
    expect(pickedStills(plan([scene(), scene()]), script as never, production)).toBeNull();
  });

  it("keeps the hook clip on the opening, and a POV clip video's own clip", () => {
    const clip = { url: "https://repget.example/hook.mp4", kind: "video" as const, source: "stock" as const };
    const withPicks = plan([scene(), scene(pick("a", "https://repget.example/a.jpg"))], { hookClip: { type: "danger" } });
    expect(previewSceneProps(false, withPicks as never, script as never, production, "reel", clip).sceneMedia?.slice(0, 2)).toEqual([clip, { url: "https://repget.example/a.jpg", kind: "image", source: "stock" }]);
    const pov = plan([scene(pick("a", "https://repget.example/a.jpg"))], { povClip: { id: "x", mirror: false, zoom: 1, hue: 0 } });
    expect(previewSceneProps(false, pov as never, script as never, production, "reel", clip)).toEqual({ sceneMedia: [clip] });
    // Once voiced, the made assets apply.
    expect(previewSceneProps(true, withPicks as never, script as never, production, "reel", clip)).toEqual({});
  });
});
