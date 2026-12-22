import { describe, expect, it } from "vitest";

import { DEFAULT_SETTINGS, validateVideoSettings, type VideoSettings } from "@/lib/video/settings";

import {
  browse,
  browseKey,
  categoryCounts,
  deckKey,
  downloadUrl,
  manualPlatforms,
  openPlatformUrl,
  PLATFORM_POST_URLS,
  platformText,
  postedOn,
  stripLinks,
  isPageUndo,
  profileChanges,
  settingsChanges,
  settingsProblems,
  splitHashtags,
  undoTarget,
  viralSplit,
  visibleIdeas,
  withoutIdea,
  type ProfileForm,
  type UndoKeyEvent,
} from "./logic";

/**
 * The Social Content page's rules that carry risk: the filters the deck and
 * the chips share, Ctrl/Cmd+Z never taking a field's own undo, and the
 * settings form sending only what changed, validated.
 */

const idea = (id: string, category: string, format: string) => ({ id, category, format });
const IDEAS = [
  idea("a", "viral", "reel"),
  idea("b", "educational", "carousel"),
  idea("c", "viral", "story"),
  idea("d", "promotional", "reel"),
  idea("e", "authority", "reel"),
];

describe("idea filters", () => {
  it("combines the category and the format, and leaves out ideas handled on this screen", () => {
    expect(visibleIdeas(IDEAS, new Set(), "viral", "all").map((i) => i.id)).toEqual(["a", "c"]);
    expect(visibleIdeas(IDEAS, new Set(), "viral", "reel").map((i) => i.id)).toEqual(["a"]);
    expect(visibleIdeas(IDEAS, new Set(["a"]), "viral", "reel")).toEqual([]);
    expect(visibleIdeas(IDEAS, new Set(), "all", "carousel").map((i) => i.id)).toEqual(["b"]);
  });

  it("counts each chip within the chosen format, so a chip never promises hidden ideas", () => {
    expect(categoryCounts(IDEAS, new Set(), "all")).toEqual({ all: 5, viral: 2, educational: 1, authority: 1, promotional: 1 });
    expect(categoryCounts(IDEAS, new Set(["d"]), "reel")).toEqual({ all: 2, viral: 1, educational: 0, authority: 1, promotional: 0 });
  });

  it("browses round the filtered ideas", () => {
    expect(browse(0, -1, 3)).toBe(2);
    expect(browse(2, 1, 3)).toBe(0);
    expect(browse(0, 1, 0)).toBe(0);
  });
});

describe("the deck's arrow keys", () => {
  const key = (change: Partial<UndoKeyEvent> = {}): UndoKeyEvent => ({
    key: "ArrowRight",
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    defaultPrevented: false,
    target: { closest: () => null },
    ...change,
  });

  it("browse with ← and →, and never make or skip anything", () => {
    expect(browseKey(key(), false)).toBe(1);
    expect(browseKey(key({ key: "ArrowLeft" }), false)).toBe(-1);
    expect(browseKey(key({ key: "Enter" }), false)).toBeNull();
  });

  it("leave fields, buttons, modifiers, held keys and open dialogs alone", () => {
    const inside = { closest: (query: string) => (query.includes("textarea") ? {} : null) };
    expect(browseKey(key({ target: inside }), false)).toBeNull();
    expect(browseKey(key({ shiftKey: true }), false)).toBeNull();
    expect(browseKey(key({ repeat: true }), false)).toBeNull();
    expect(browseKey(key(), true)).toBeNull();
  });
});

describe("the publishing window", () => {
  const idea = {
    title: "Three product photo mistakes that cost you sales - and the simple fixes every small shop can make this week, today",
    caption: `${"Light sells. ".repeat(30)}Read more https://imagestudio.example/blog/light #photo #light`,
  };

  it("offers every platform by hand, a carousel only where carousels go", () => {
    expect(manualPlatforms("reel")).toEqual(["instagram", "tiktok", "youtube", "facebook", "pinterest", "linkedin", "x"]);
    expect(manualPlatforms("carousel")).toEqual(["instagram", "tiktok", "facebook"]);
    for (const url of Object.values(PLATFORM_POST_URLS)) expect(url).toMatch(/^https:\/\//);
  });

  it("with the Admin switch social_formats_v2 (2026-12-12): Threads and Bluesky, and slides without TikTok", () => {
    expect(manualPlatforms("reel", true)).toEqual(["instagram", "tiktok", "youtube", "facebook", "pinterest", "linkedin", "x", "threads", "bluesky"]);
    expect(manualPlatforms("carousel", true)).toEqual(["instagram", "facebook", "pinterest", "youtube", "x", "bluesky", "linkedin", "threads"]);
  });

  it("opens Pinterest's pin builder with the Pin filled in (switch pinterest_alt_text), the others on their posting page", () => {
    const idea = { coverUrl: "https://files.example/cover.jpg", slideUrls: [], pinLink: "https://example.com/blog/light" };
    // Switch off: Pinterest's own page, as before.
    expect(openPlatformUrl("pinterest", idea, { title: "Light", caption: "Soft light sells" })).toBe(PLATFORM_POST_URLS.pinterest);
    const pin = new URL(openPlatformUrl("pinterest", idea, { title: "Light", caption: "Soft light sells" }, true));
    expect(pin.pathname).toBe("/pin/create/button/");
    expect(Object.fromEntries(pin.searchParams)).toEqual({ url: "https://example.com/blog/light", media: "https://files.example/cover.jpg", description: "Light - Soft light sells" });
    // A carousel without a cover starts from its first slide.
    expect(new URL(openPlatformUrl("pinterest", { coverUrl: null, slideUrls: ["https://files.example/s1.png"] }, { title: null, caption: "x" }, true)).searchParams.get("media")).toBe("https://files.example/s1.png");
    // A video: Pinterest's normal page, where the video itself is uploaded - the builder would save its cover as a Pin (2026-12-16).
    expect(openPlatformUrl("pinterest", { ...idea, videoUrl: "https://files.example/v.mp4" }, { title: "Light", caption: "Soft light sells" }, true)).toBe(PLATFORM_POST_URLS.pinterest);
    expect(openPlatformUrl("instagram", { coverUrl: "https://files.example/cover.jpg", slideUrls: [] }, { title: null, caption: "x" }, true)).toBe(PLATFORM_POST_URLS.instagram);
  });

  it("gives each platform its own text: a title where it has one, X in 280 characters without links", () => {
    const youtube = platformText(idea, "youtube");
    expect(youtube.title).toBe(idea.title.slice(0, 100));
    expect(platformText(idea, "instagram")).toEqual({ title: null, caption: idea.caption });
    const x = platformText(idea, "x");
    expect(x.title).toBeNull();
    expect([...x.caption].length).toBeLessThanOrEqual(280);
    expect(x.caption).not.toContain("https://");
    expect(stripLinks("See https://a.example/x now")).toBe("See now");
  });

  it("counts the platforms a video is on", () => {
    const state = (status: "posted" | "failed") => ({ status, bundlePostId: null, url: null, error: null, attempts: 0 });
    expect(postedOn({ tiktok: state("posted"), x: state("failed") }, manualPlatforms("reel"))).toEqual(["tiktok"]);
  });
});

describe("Ctrl/Cmd+Z", () => {
  const field = (selector: string) => ({ closest: (query: string) => (query.split(",").some((part) => part.trim() === selector) ? {} : null) });
  const press = (change: Partial<UndoKeyEvent> = {}): UndoKeyEvent => ({
    key: "z",
    ctrlKey: true,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    defaultPrevented: false,
    target: { closest: () => null },
    ...change,
  });

  it("is the page's undo on the page itself, with Ctrl or Cmd", () => {
    expect(isPageUndo(press(), false)).toBe(true);
    expect(isPageUndo(press({ ctrlKey: false, metaKey: true, key: "Z" }), false)).toBe(true);
  });

  it("leaves a field's own undo alone", () => {
    expect(isPageUndo(press({ target: field("input") }), false)).toBe(false);
    expect(isPageUndo(press({ target: field("textarea") }), false)).toBe(false);
    expect(isPageUndo(press({ target: field("select") }), false)).toBe(false);
    expect(isPageUndo(press({ target: { closest: () => null, isContentEditable: true } }), false)).toBe(false);
  });

  it("does nothing while a dialog or menu is open, with Shift (redo) or Alt, or on a held key", () => {
    expect(isPageUndo(press(), true)).toBe(false);
    expect(isPageUndo(press({ shiftKey: true }), false)).toBe(false);
    expect(isPageUndo(press({ altKey: true }), false)).toBe(false);
    expect(isPageUndo(press({ repeat: true }), false)).toBe(false);
    expect(isPageUndo(press({ ctrlKey: false }), false)).toBe(false);
  });

  it("takes back a make only within its seconds, and a skip until the next make", () => {
    expect(undoTarget({ kind: "make", id: "a", at: 1_000 }, 10_999, 10)).toEqual({ kind: "make", id: "a", at: 1_000 });
    expect(undoTarget({ kind: "make", id: "a", at: 1_000 }, 11_001, 10)).toBeNull();
    expect(undoTarget({ kind: "skip", id: "b", at: 1_000 }, 999_999, 10)).toEqual({ kind: "skip", id: "b", at: 1_000 });
    expect(undoTarget(null, 0, 10)).toBeNull();
  });
});

describe("content strategy", () => {
  it("shows the daily split the slider means", () => {
    expect(viralSplit(40)).toEqual({ viral: 8, other: 12 });
    expect(viralSplit(0)).toEqual({ viral: 0, other: 20 });
    expect(viralSplit(100)).toEqual({ viral: 20, other: 0 });
  });

  it("splits trailing hashtags from the post text", () => {
    expect(splitHashtags("Plan the light first.\n#wedding #sorrento")).toEqual({ text: "Plan the light first.", hashtags: "#wedding #sorrento" });
    expect(splitHashtags("No tags here")).toEqual({ text: "No tags here", hashtags: "" });
  });
});

describe("settings form", () => {
  const profile: ProfileForm = { targetAudience: "", language: "English", country: "", tone: "", avoid: "", priorityTopics: "", tonePreset: "professional" };

  it("sends only what changed, normalised", () => {
    const form = { ...DEFAULT_SETTINGS, viralMix: 63, defaultCta: "  Follow us  ", platforms: ["instagram", "instagram", "linkedin"] as typeof DEFAULT_SETTINGS.platforms };
    expect(settingsChanges(DEFAULT_SETTINGS, form)).toEqual({ viralMix: 60, defaultCta: "Follow us", platforms: ["instagram", "linkedin"] });
    expect(settingsChanges(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS })).toEqual({});
  });

  it("keeps the older music switch in step with the music direction", () => {
    expect(settingsChanges(DEFAULT_SETTINGS, { ...DEFAULT_SETTINGS, musicDirection: "none" })).toEqual({ musicDirection: "none", music: false });
  });

  it("keeps a legacy null frequency unless the customer picks one", () => {
    const legacy = { ...DEFAULT_SETTINGS, frequency: null };
    expect(settingsChanges(legacy, { ...legacy })).toEqual({});
    expect(settingsChanges(legacy, { ...legacy, frequency: "1_day" })).toEqual({ frequency: "1_day" });
  });

  it("sends only the profile fields that changed, trimmed", () => {
    expect(profileChanges(profile, { ...profile, targetAudience: "  Couples planning a wedding  " })).toEqual({ targetAudience: "Couples planning a wedding" });
    expect(profileChanges({ ...profile, language: "spanish" }, { ...profile, language: "spanish", tonePreset: "bold" })).toEqual({ tonePreset: "bold" });
    expect(profileChanges(profile, { ...profile })).toEqual({});
  });

  it("sends every new setting in a shape the server stores as it is (end to end with validateVideoSettings)", () => {
    const form: VideoSettings = {
      ...DEFAULT_SETTINGS,
      viralMix: 70,
      goal: "reach",
      techniques: ["hot_takes", "storytelling"],
      trendInspired: false,
      humor: "bold",
      allowControversial: true,
      strongLanguage: true,
      requireFactReview: false,
      requireControversyReview: false,
      formats: ["reel", "story"],
      duration: "60-90",
      audioMode: "voiceover",
      narration: "warm",
      captionStyle: "minimal",
      musicDirection: "cinematic",
      showHook: false,
      includeCta: false,
      defaultCta: "Book a call",
      publishMode: "draft",
      platforms: ["instagram", "linkedin"],
      slidePlatforms: ["threads", "youtube"],
      frequency: "2_day",
      voice: "nova",
      captions: false,
      style: "numbers",
    };
    const sent = settingsChanges(DEFAULT_SETTINGS, form);
    const saved = validateVideoSettings(sent, DEFAULT_SETTINGS, { logoAllowed: () => false });
    expect(saved).toEqual({ ok: true, settings: { ...form, music: true } });
  });

  it("refuses a form without a format, an overlong CTA or an unknown value before sending", () => {
    expect(settingsProblems({ ...DEFAULT_SETTINGS, formats: [] }, profile)).toContain("no_format");
    expect(settingsProblems({ ...DEFAULT_SETTINGS, defaultCta: "x".repeat(151) }, profile)).toContain("cta_too_long");
    expect(settingsProblems({ ...DEFAULT_SETTINGS, goal: "fame" as never }, profile)).toContain("bad_value");
    expect(settingsProblems({ ...DEFAULT_SETTINGS, slidePlatforms: ["tiktok"] }, profile)).toContain("bad_value");
    expect(settingsProblems(DEFAULT_SETTINGS, profile)).toEqual([]);
  });
});

describe("an idea brought back because it could not be made", () => {
  const first = { id: "a", deckKey: "a", category: "viral", format: "reel" };
  const back = { ...first, deckKey: "a@1000" };

  it("is a new card: the one approved here stays handled, and Undo takes both back", () => {
    const gone = new Set([deckKey(first), "b"]);
    expect(visibleIdeas([first], gone, "all", "all")).toEqual([]);
    expect(visibleIdeas([back], gone, "all", "all")).toEqual([back]);
    expect(categoryCounts([back], gone, "all").viral).toBe(1);
    const both = new Set([...gone, deckKey(back)]);
    expect(visibleIdeas([back], both, "all", "all")).toEqual([]);
    expect([...withoutIdea(both, "a")]).toEqual(["b"]);
    expect(deckKey({ id: "c" })).toBe("c");
  });
});

describe("a download", () => {
  const url = "https://x.example/storage/v1/object/public/video-files/w/v.mp4";

  it("asks our storage for the file, named after the video", () => {
    expect(downloadUrl(url, "POV: Your Socials & Nap")).toBe(`${url}?download=pov-your-socials-nap.mp4`);
    expect(downloadUrl(url.replace(".mp4", ".png"), "Élan", 2)).toBe(`${url.replace(".mp4", ".png")}?download=elan-3.png`);
    expect(downloadUrl(url, "视频")).toMatch(/[?]download=video[.]mp4$/);
  });

  it("leaves any other address as it is", () => {
    expect(downloadUrl("http://localhost:3001/dev-video-files/v.mp4", "x")).toBe("http://localhost:3001/dev-video-files/v.mp4");
  });
});
