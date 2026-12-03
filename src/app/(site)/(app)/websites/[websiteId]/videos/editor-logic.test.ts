import { describe, expect, it } from "vitest";

import { MUSIC_VOLUME } from "@/lib/video/music";

import type { ProductionChoices, ShotPlan, VideoScript } from "@/lib/video/formats";
import { editorialDefaultStyle } from "@/remotion/editorial";
import { DEFAULT_PRODUCTION, productionTimeline } from "@/remotion/production";
import type { ProductionReelProps } from "@/remotion/props";
import { reelTiming } from "@/remotion/timing";

import {
  audioLock,
  clipSoundChoice,
  clipTextApplies,
  clipTextOf,
  clipTextPart,
  canEditIdea,
  captionsApply,
  ctaSwitchApplies,
  editFromForm,
  editorialLimited,
  editorialText,
  editorProblems,
  formFromIdea,
  hookSwitchApplies,
  isDirty,
  maxPoints,
  musicChoice,
  partFrame,
  partSlide,
  previewMusic,
  previewProps,
  textStyles,
  visibleParts,
  voiceChoice,
  withClipSound,
  withMusicChoice,
  withTextStyle,
  withVoiceChoice,
  type EditorForm,
  type EditorIdea,
} from "./editor-logic";

const SCRIPT: VideoScript = {
  hook: "Your site is invisible",
  points: [
    { title: "Fix your titles", detail: "Search engines read them first.", stat: null },
    { title: "Answer real questions", detail: "People search in questions.", stat: { value: 40, suffix: "%", label: "more clicks" } },
    { title: "Link your pages", detail: "Each page helps the next.", stat: null },
  ],
  proof: "Our customers doubled their visits.",
  cta: "Start today",
};

const production = (change: Partial<ProductionChoices> = {}): ProductionChoices => ({ ...DEFAULT_PRODUCTION, ...change });

const idea = (change: Partial<EditorIdea> = {}): EditorIdea => ({
  title: "Be found on Google",
  caption: "Three quick fixes. #seo",
  style: "bold",
  format: "reel",
  voice: "nova",
  musicTrack: null,
  captions: true,
  category: "educational",
  direction: "animated",
  production: production(),
  overrides: {},
  props: { script: SCRIPT },
  ...change,
});

const PLAN: ShotPlan = {
  direction: "footage",
  pacing: "medium",
  captionStyle: "bold",
  musicMood: null,
  scenes: Array.from({ length: 6 }, () => ({ visual: { source: "stock" as const, query: "office", kind: "video" as const }, transition: "cut" as const, reaction: null, overlay: null })),
  recipe: "test",
};

const BASE: ProductionReelProps = {
  style: "bold",
  brand: { name: "Acme", domain: "acme.test", primary: "#ff6600", accent: "#222222", background: "#ffffff", text: "#111111", logoUrl: null },
  script: SCRIPT,
  voiceUrl: "https://cdn.test/voice.mp3",
  words: [{ text: "Your", startMs: 0, endMs: 200 }],
  sceneStartsMs: [0, 1000, 2000, 3000, 4000, 5000],
  voiceMs: 6000,
  music: null,
  media: [],
  captions: true,
  direction: "footage",
  plan: PLAN,
  production: production(),
  format: "reel",
  concept: false,
};

describe("the editor's form", () => {
  it("opens with the idea's fields and saves the same edit the old dialog did", () => {
    const form = formFromIdea(idea(), "coral");
    expect(form.voice).toBe("nova");
    expect(editFromForm(form)).toEqual({
      title: "Be found on Google",
      script: SCRIPT,
      caption: "Three quick fixes. #seo",
      style: "bold",
      format: "reel",
      category: "educational",
      direction: "animated",
      // textStyle null: the look picked for the video.
      production: { ...production(), ctaText: null, textStyle: null },
      overrides: {},
      voice: "nova",
      musicTrack: null,
      captions: true,
    });
  });

  it("reads an idea saved without music as No music, and keeps it that way", () => {
    const form = formFromIdea(idea({ musicTrack: "none" }), "coral");
    expect(form.production.music).toBe("none");
    expect(musicChoice(form)).toBe("mood:none");
    expect(editFromForm(form).musicTrack).toBe("none");
  });

  it("falls back to the website's voice when the idea has none", () => {
    expect(formFromIdea(idea({ voice: null }), "ash").voice).toBe("ash");
  });

  it("trims the title and the call to action, and drops empty overrides", () => {
    const form: EditorForm = {
      ...formFromIdea(idea(), "coral"),
      title: "  Spaced  ",
      production: production({ ctaText: "   " }),
      overrides: { audience: "  ", tone: "friendly" },
    };
    const edit = editFromForm(form);
    expect(edit.title).toBe("Spaced");
    expect(edit.production?.ctaText).toBeNull();
    expect(edit.overrides).toEqual({ tone: "friendly" });
  });

  it("is dirty only after a real change", () => {
    const initial = formFromIdea(idea(), "coral");
    expect(isDirty(initial, { ...initial })).toBe(false);
    expect(isDirty(initial, { ...initial, script: { ...initial.script, hook: "New hook" } })).toBe(true);
    // An empty override is the same as none.
    expect(isDirty(initial, { ...initial, overrides: { tone: "" } })).toBe(false);
  });

  it("says what the server would refuse before saving", () => {
    const form = formFromIdea(idea(), "coral");
    expect(editorProblems(form)).toEqual([]);
    const empty: EditorForm = { ...form, title: " ", caption: "", script: { ...form.script, hook: "", points: [{ ...SCRIPT.points[0], title: "" }, SCRIPT.points[1]] } };
    expect(editorProblems(empty)).toEqual(["title", "hook", "point", "caption"]);
  });

  it("lets only new and failed ideas be edited", () => {
    expect(canEditIdea("new")).toBe(true);
    expect(canEditIdea("failed")).toBe(true);
    for (const status of ["approved", "making", "ready", "scheduled", "posted", "skipped"]) expect(canEditIdea(status)).toBe(false);
  });
});

describe("the simple controls and the fields they stand for", () => {
  it("Voiceover: off is Text + music, a voice is a voiceover with that narrator", () => {
    const form = formFromIdea(idea({ direction: "footage" }), "coral");
    const off = withVoiceChoice(form, "off");
    expect(voiceChoice(off)).toBe("off");
    expect(editFromForm(off)).toMatchObject({ voice: null, production: { audio: "text_music" } });
    const on = withVoiceChoice(off, "onyx");
    expect(voiceChoice(on)).toBe("onyx");
    expect(editFromForm(on)).toMatchObject({ voice: "onyx", production: { audio: "voiceover" } });
  });

  it("Voiceover follows what the look and format force, as the server does", () => {
    expect(audioLock("text_music", "reel")).toBe("text_music");
    expect(audioLock("footage", "carousel")).toBe("text_music");
    expect(audioLock("voiceover", "reel")).toBe("voiceover");
    expect(audioLock("meme", "story")).toBeNull();
    const voiced = withVoiceChoice(formFromIdea(idea({ direction: "voiceover" }), "coral"), "off");
    expect(voiceChoice(voiced)).toBe("nova");
    expect(editFromForm(voiced)).toMatchObject({ voice: "nova", production: { audio: "voiceover" } });
    const carousel = { ...formFromIdea(idea(), "coral"), format: "carousel" };
    expect(voiceChoice(carousel)).toBe("off");
    expect(editFromForm(carousel)).toMatchObject({ voice: null, production: { audio: "text_music" } });
  });

  it("Music: one dropdown for the mood and the library track", () => {
    const form = formFromIdea(idea(), "coral");
    expect(musicChoice(form)).toBe("mood:auto");
    const track = withMusicChoice({ ...form, production: production({ music: "none" }) }, "track:t1");
    expect(musicChoice(track)).toBe("track:t1");
    expect(editFromForm(track)).toMatchObject({ musicTrack: "t1", production: { music: "auto" } });
    const upbeat = withMusicChoice(track, "mood:upbeat");
    expect(editFromForm(upbeat)).toMatchObject({ musicTrack: null, production: { music: "upbeat" } });
    const none = withMusicChoice(upbeat, "mood:none");
    expect(editFromForm(none)).toMatchObject({ musicTrack: "none", production: { music: "none" } });
  });

  it("Text style: the template for the animated look, the captions for the productions, none where the look sets it", () => {
    const animated = formFromIdea(idea(), "coral");
    expect(textStyles(animated)).toEqual({ kind: "template", options: ["bold", "numbers", "story"] });
    expect(editFromForm(withTextStyle(animated, "numbers")).style).toBe("numbers");
    const footage = { ...animated, direction: "footage" as const };
    expect(textStyles(footage)).toEqual({ kind: "captions", options: ["bold", "editorial", "minimal"] });
    const styled = withTextStyle(footage, "editorial");
    expect(editFromForm(styled)).toMatchObject({ style: "bold", production: { captionStyle: "editorial" } });
    expect(textStyles({ ...animated, direction: "text_music" }).kind).toBe("fixed");
    expect(textStyles({ ...footage, format: "carousel" }).kind).toBe("fixed");
  });

  it("offers the hook, CTA and captions switches only where the renderer reads them", () => {
    expect(hookSwitchApplies({ direction: "animated", format: "reel", pov: false })).toBe(false);
    expect(hookSwitchApplies({ direction: "meme", format: "reel", pov: false })).toBe(true);
    expect(hookSwitchApplies({ direction: "meme", format: "carousel", pov: false })).toBe(false);
    expect(ctaSwitchApplies({ direction: "animated", clipOnly: false })).toBe(false);
    expect(ctaSwitchApplies({ direction: "footage", clipOnly: false })).toBe(true);
    expect(captionsApply({ direction: "animated", format: "reel" })).toBe(true);
    expect(captionsApply({ direction: "animated", format: "carousel" })).toBe(false);
    expect(captionsApply({ direction: "footage", format: "reel" })).toBe(false);
  });

  it("saves only the points the look shows", () => {
    const form = formFromIdea(idea({ direction: "footage" }), "coral");
    const six = { ...form, script: { ...SCRIPT, points: [...SCRIPT.points, ...SCRIPT.points] } };
    expect(maxPoints(six)).toBe(6);
    expect(editFromForm(six).script?.points).toHaveLength(6);
    const animated = { ...six, direction: "animated" as const };
    expect(maxPoints(animated)).toBe(4);
    expect(editFromForm(animated).script?.points).toHaveLength(4);
  });
});

describe("the live preview", () => {
  it("is silent and follows the form's words, look and format", () => {
    const form = { ...formFromIdea(idea({ direction: "footage" }), "coral"), format: "story", script: { ...SCRIPT, hook: "Edited" } };
    const props = previewProps(BASE, form, [{ url: "https://cdn.test/a.jpg", kind: "image" }]);
    expect(props).toMatchObject({ voiceUrl: null, words: [], voiceMs: 0, concept: true, format: "story", direction: "footage", captions: true });
    expect(props.script.hook).toBe("Edited");
    expect(props.media).toHaveLength(1);
    expect(props.plan).toBe(PLAN);
  });

  it("shows the selected text: the frame is inside that part's scene", () => {
    const form = formFromIdea(idea({ direction: "footage" }), "coral");
    const props = previewProps(BASE, form, []);
    const timeline = productionTimeline(props);
    for (const [index, part] of timeline.parts.entries()) {
      const frame = partFrame(props, part.part);
      const end = index + 1 < timeline.starts.length ? timeline.starts[index + 1] : timeline.durationInFrames;
      expect(frame).toBeGreaterThanOrEqual(timeline.starts[index]);
      expect(frame).toBeLessThan(end);
    }
    const animated = previewProps(BASE, formFromIdea(idea(), "coral"), []);
    const timing = reelTiming(animated);
    expect(partFrame(animated, 2)).toBeGreaterThanOrEqual(timing.starts[2]);
    expect(partFrame(animated, 2)).toBeLessThan(timing.starts[3]);
  });

  it("skips a part the video leaves out to the next one shown", () => {
    const form = { ...formFromIdea(idea({ direction: "footage" }), "coral"), production: production({ showHook: false, includeCta: false }) };
    const props = previewProps(BASE, form, []);
    expect(visibleParts(props)).toEqual([1, 2, 3, 4]);
    expect(partFrame(props, 0)).toBe(partFrame(props, 1));
    expect(partSlide(props, 0)).toBe(0);
    // The closing line is gone: the last part shown stands in for it.
    expect(partSlide(props, 5)).toBe(3);
  });

  it("puts a carousel's hook on the cover even with the hook switched off", () => {
    const form = { ...formFromIdea(idea({ direction: "footage" }), "coral"), format: "carousel", production: production({ showHook: false }) };
    const props = previewProps(BASE, form, []);
    expect(visibleParts(props)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(partSlide(props, 4)).toBe(4);
  });
});

/** Viral clip videos in the editor (client, 2026-11-21 and 2026-11-23). */
describe("the editor for a Viral clip video", () => {
  it("knows a POV clip video (its one line is the hook) and hides the closing line", () => {
    const form = formFromIdea({ ...idea({ direction: "meme" }), props: { script: SCRIPT, plan: { ...PLAN, direction: "meme", povClip: { id: "pov", mirror: false, zoom: 1, hue: 0 } } } }, "coral");
    expect(form).toMatchObject({ pov: true, clipOnly: true });
    expect(ctaSwitchApplies(form)).toBe(false);
  });

  it("hides the closing line of a video opening on a hook clip, but keeps its points", () => {
    const form = formFromIdea({ ...idea({ direction: "footage" }), props: { script: SCRIPT, plan: { ...PLAN, hookClip: { type: "danger" } } } }, "coral");
    expect(form).toMatchObject({ pov: false, clipOnly: true });
    expect(ctaSwitchApplies(form)).toBe(false);
  });

  it("keeps the closing line for every other production", () => {
    const form = formFromIdea(idea({ direction: "footage" }), "coral");
    expect(form).toMatchObject({ pov: false, clipOnly: false });
    expect(ctaSwitchApplies(form)).toBe(true);
  });
});

describe("the editor preview's music", () => {
  const base = { ...BASE, plan: PLAN, music: { url: "/video-music/own.mp3", volume: 0.45 } };
  const initial = formFromIdea(idea({ direction: "footage" }), "coral");

  it("is the idea's own until it is changed, then the choice: another track, or none", () => {
    expect(previewMusic("idea-1", base, initial, initial)).toBe(base.music);
    expect(previewMusic("idea-1", base, initial, withMusicChoice(initial, "track:cat-walk"))?.url).toBe("/video-music/mixkit-cat-walk.mp3");
    expect(previewMusic("idea-1", base, initial, withMusicChoice(initial, "mood:none"))).toBeNull();
    expect(previewMusic("idea-1", base, initial, withMusicChoice(initial, "mood:cinematic"))?.url).toContain("/video-music/");
  });
});

describe("the sound of an AI clip in the editor (client, 2026-12-03)", () => {
  const POV_PLAN = { ...PLAN, direction: "meme", povClip: { id: "2026-12-03-pov-alpaca-unimpressed" } } as unknown as ShotPlan;
  const povBase: ProductionReelProps = { ...BASE, direction: "meme", plan: POV_PLAN, clipSound: "original", music: null };
  const initial = formFromIdea({ ...idea({ direction: "meme" }), props: { script: SCRIPT, plan: POV_PLAN } }, "coral");

  it("is offered only on an AI clip, its own sound by default", () => {
    expect(clipSoundChoice(initial, povBase)).toBe("original");
    expect(clipSoundChoice(initial, { ...povBase, clipSound: null })).toBe("original");
    expect(clipSoundChoice(initial, { ...BASE, plan: PLAN })).toBeNull();
  });

  it("plays no music under a POV clip on its own sound; the music once chosen, quieter under the clip with both", () => {
    expect(previewMusic("idea-1", povBase, initial, initial)).toBeNull();
    const music = withClipSound(initial, "music");
    expect(previewMusic("idea-1", povBase, initial, music)?.url).toContain("/video-music/");
    expect(previewMusic("idea-1", povBase, initial, withClipSound(initial, "both"))?.volume).toBe(MUSIC_VOLUME.underClip);
    expect(previewProps(povBase, music, []).clipSound).toBe("music");
    expect(editFromForm(music).production?.clipSound).toBe("music");
    expect(isDirty(initial, music)).toBe(true);
  });
});

describe("the text on a Viral clip", () => {
  const pov = formFromIdea({ ...idea({ direction: "meme" }), props: { script: SCRIPT, plan: { ...PLAN, direction: "meme", povClip: { id: "pov", mirror: false, zoom: 1, hue: 0 } } } }, "coral");
  const hook = formFromIdea({ ...idea({ direction: "footage" }), props: { script: SCRIPT, plan: { ...PLAN, hookClip: { type: "danger" } } } }, "coral");

  it("can be styled on a POV or hook clip video only", () => {
    expect(clipTextApplies(pov)).toBe(true);
    expect(hookSwitchApplies(pov)).toBe(false);
    expect(clipTextApplies(hook)).toBe(true);
    expect(clipTextApplies({ ...hook, format: "carousel" })).toBe(false);
    expect(clipTextApplies({ ...hook, direction: "animated" })).toBe(false);
    expect(clipTextApplies(formFromIdea(idea({ direction: "footage" }), "coral"))).toBe(false);
  });

  it("starts as the look picked for the video, is previewed and saved once changed, and reset clears it", () => {
    const plan = { ...PLAN, direction: "meme" as const, povClip: { id: "pov", mirror: false, zoom: 1, hue: 0 } };
    const auto = clipTextOf(pov, plan);
    expect(auto).toMatchObject({ align: "center", x: 7.4, w: 79.6 });
    expect(editFromForm(pov).production?.textStyle).toBeNull();
    const style = { ...auto, color: "#ff0000", size: 100, y: 60 };
    const changed = { ...pov, production: { ...pov.production, textStyle: style } };
    expect(clipTextOf(changed, plan)).toEqual(style);
    expect(editFromForm(changed).production?.textStyle).toEqual(style);
    expect(previewProps({ ...BASE, plan }, changed, []).production?.textStyle).toEqual(style);
    expect(isDirty(pov, changed)).toBe(true);
    expect(isDirty(pov, { ...changed, production: { ...changed.production, textStyle: null } })).toBe(false);
  });

  it("is dragged on the part that shows it", () => {
    expect(clipTextPart(pov, 0)).toBe(SCRIPT.hook);
    expect(clipTextPart(hook, 0)).toBe(SCRIPT.hook);
    expect(clipTextPart(hook, 1)).toBeNull();
    expect(clipTextPart(hook, SCRIPT.points.length + 1)).toBe(SCRIPT.proof);
    expect(clipTextPart({ ...hook, production: { ...hook.production, showHook: false } }, 0)).toBeNull();
    expect(clipTextPart(formFromIdea(idea({ direction: "footage" }), "coral"), 0)).toBeNull();
  });
});

/** The editorial look (client, 2026-11-26: "the edits should be as we edit the video now, with different font and size"). */
describe("the text of an editorial video", () => {
  const plan: ShotPlan = { ...PLAN, direction: "editorial", scenes: [] };
  const SCRIPT_STARS: VideoScript = { ...SCRIPT, hook: "Your site is *invisible*" };
  const reel = formFromIdea({ ...idea({ direction: "editorial" }), props: { script: SCRIPT_STARS, plan } }, "coral");
  const carousel = { ...reel, format: "carousel" };
  const brand = { primary: "#4f46e5", accent: "#f59e0b" };

  it("is styled with the text controls, in a carousel and a reel, and has no caption styles to pick", () => {
    expect(clipTextApplies(reel)).toBe(true);
    expect(clipTextApplies(carousel)).toBe(true);
    expect(editorialText(reel)).toBe(true);
    expect(editorialText(formFromIdea(idea({ direction: "footage" }), "coral"))).toBe(false);
    expect(textStyles(reel).kind).toBe("fixed");
  });

  it("starts from the editorial default for its format, with the brand's highlight colour", () => {
    expect(clipTextOf(reel, plan, brand)).toEqual(editorialDefaultStyle("reel", brand));
    expect(clipTextOf(carousel, plan, brand)).toEqual(editorialDefaultStyle("carousel", brand));
    expect(clipTextOf(reel, plan, brand).accent).toBe("#f59e0b");
    const own = { ...editorialDefaultStyle("reel", brand), font: "inter" as const, weight: 900, accent: "#00ff00" };
    const changed = { ...reel, production: { ...reel.production, textStyle: own } };
    expect(clipTextOf(changed, plan, brand)).toEqual(own);
    expect(editFromForm(changed).production?.textStyle).toEqual(own);
  });

  it("drags the text of every part, as typed (stars kept in the editor)", () => {
    const n = SCRIPT.points.length;
    expect(clipTextPart(reel, 0)).toBe("Your site is *invisible*");
    expect(clipTextPart(reel, 2)).toBe(SCRIPT.points[1].title);
    expect(clipTextPart(reel, n + 1)).toBe(SCRIPT.proof);
    expect(clipTextPart(reel, n + 2)).toBe(SCRIPT.cta);
    expect(clipTextPart({ ...reel, production: { ...reel.production, ctaText: "Call us" } }, n + 2)).toBe("Call us");
  });

  it("says when a title is drawn smaller than chosen", () => {
    const style = editorialDefaultStyle("reel", brand);
    expect(editorialLimited(reel, style, "Short")).toBe(false);
    expect(editorialLimited(reel, { ...style, size: 160 }, "Donaudampfschifffahrtsgesellschaftskapitaen")).toBe(true);
  });
});
