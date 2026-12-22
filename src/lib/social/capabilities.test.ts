import { describe, expect, it } from "vitest";

import {
  ALT_TEXT_MAX,
  altTextProblem,
  CAPABILITIES,
  CAPABILITY_PLATFORMS,
  cleanAltText,
  pinAltText,
  pinBuilderUrl,
  slidePlatforms,
  slideshowTiming,
  SOURCES,
  splitSlides,
  takesSlides,
  videoPlatformOffered,
} from "./capabilities";

/**
 * The shared map of what each platform takes through bundle.social (Daniel's
 * ticket of 2026-12-12), and the pure rules built on it: where slides go,
 * how X and Bluesky split them, the slideshow's timing, a Pin's alt text and
 * Pinterest's pin builder.
 */

describe("the capability map", () => {
  it("has every platform, each fact with a documented source", () => {
    expect(Object.keys(CAPABILITIES).sort()).toEqual([...CAPABILITY_PLATFORMS].sort());
    for (const platform of CAPABILITY_PLATFORMS) {
      const capability = CAPABILITIES[platform];
      // Quora has no API: nothing of bundle.social's to cite.
      if (capability.bundleType) expect(capability.sources.length, platform).toBeGreaterThan(0);
      for (const source of capability.sources) expect(SOURCES[source], `${platform} ${source}`).toMatch(/^https:\/\//);
    }
  });

  it("keeps bundle.social's documented limits", () => {
    expect(CAPABILITIES.instagram.slides).toMatchObject({ mode: "carousel", max: 20 });
    expect(CAPABILITIES.facebook.slides).toMatchObject({ max: 20 });
    expect(CAPABILITIES.linkedin.slides).toMatchObject({ mode: "multi_image", max: 10 });
    expect(CAPABILITIES.threads.slides).toMatchObject({ mode: "multi_image", max: 10 });
    expect(CAPABILITIES.x.slides).toMatchObject({ mode: "thread", perPost: 4 });
    expect(CAPABILITIES.bluesky.slides).toMatchObject({ mode: "first_only", perPost: 4, max: 4 });
    expect(CAPABILITIES.youtube.slides).toMatchObject({ mode: "slideshow" });
    expect(CAPABILITIES.pinterest.altText).toEqual({ image: "altText", video: "altText", max: 500 });
    expect(CAPABILITIES.pinterest.boards).toBe(true);
    expect(CAPABILITIES.bluesky.altText).toMatchObject({ image: null, video: "videoAlt" });
    expect(CAPABILITIES.threads.captionMax).toBe(500);
    expect(CAPABILITIES.bluesky.captionMax).toBe(300);
    // Quora has no bundle.social channel: a manual tab only.
    expect(CAPABILITIES.quora.auto).toEqual({ text: false, image: false, slides: false, video: false });
  });
});

describe("where slides go", () => {
  it("is unchanged with the switch off", () => {
    expect(slidePlatforms(false)).toEqual(["instagram", "tiktok", "facebook"]);
    expect(takesSlides("tiktok", false)).toBe(true);
    expect(takesSlides("linkedin", false)).toBe(false);
  });

  it("drops TikTok and adds Pinterest, YouTube, X, Bluesky, LinkedIn and Threads with it on, in the client's order (22 Dec 2026)", () => {
    expect(slidePlatforms(true)).toEqual(["instagram", "facebook", "pinterest", "youtube", "x", "bluesky", "linkedin", "threads"]);
    expect(takesSlides("tiktok", true)).toBe(false);
    expect(takesSlides("youtube", true)).toBe(true);
  });

  it("offers Threads and Bluesky videos only with the switch on", () => {
    expect(videoPlatformOffered("threads", false)).toBe(false);
    expect(videoPlatformOffered("bluesky", false)).toBe(false);
    expect(videoPlatformOffered("instagram", false)).toBe(true);
    expect(videoPlatformOffered("bluesky", true)).toBe(true);
  });
});

describe("splitting slides", () => {
  const slides = (n: number) => Array.from({ length: n }, (_, index) => `s${index + 1}`);

  it("sends X 4 a post and the rest as replies of 4", () => {
    expect(splitSlides("x", slides(3))).toEqual({ first: ["s1", "s2", "s3"], replies: [], manual: [] });
    expect(splitSlides("x", slides(10))).toEqual({
      first: ["s1", "s2", "s3", "s4"],
      replies: [
        ["s5", "s6", "s7", "s8"],
        ["s9", "s10"],
      ],
      manual: [],
    });
  });

  it("sends Bluesky the first 4, the rest by hand", () => {
    expect(splitSlides("bluesky", slides(6))).toEqual({ first: ["s1", "s2", "s3", "s4"], replies: [], manual: ["s5", "s6"] });
  });

  it("caps Threads and LinkedIn at 10", () => {
    expect(splitSlides("threads", slides(12)).first).toHaveLength(10);
    expect(splitSlides("threads", slides(12)).manual).toEqual(["s11", "s12"]);
    expect(splitSlides("linkedin", slides(8)).first).toHaveLength(8);
  });

  it("gives a platform without slides nothing to send", () => {
    expect(splitSlides("quora", slides(3))).toEqual({ first: [], replies: [], manual: ["s1", "s2", "s3"] });
  });

  it("puts the first 5 slides in one carousel Pin and leaves the rest for the customer (bundle.social: 2-5 images a carousel Pin)", () => {
    expect(splitSlides("pinterest", slides(7))).toEqual({ first: ["s1", "s2", "s3", "s4", "s5"], replies: [], manual: ["s6", "s7"] });
    expect(splitSlides("pinterest", slides(3))).toEqual({ first: ["s1", "s2", "s3"], replies: [], manual: [] });
    expect(takesSlides("pinterest", true)).toBe(true);
    expect(takesSlides("pinterest", false)).toBe(false);
  });
});

describe("the slideshow's timing", () => {
  it("is 3 seconds a slide, overlapping by the half-second fade", () => {
    expect(slideshowTiming(1)).toEqual({ starts: [0], totalSeconds: 3 });
    expect(slideshowTiming(4)).toEqual({ starts: [0, 2.5, 5, 7.5], totalSeconds: 10.5 });
    expect(slideshowTiming(0)).toEqual({ starts: [], totalSeconds: 0 });
  });
});

describe("a Pin's alt text", () => {
  it("is checked as typed", () => {
    expect(altTextProblem("")).toBe("empty");
    expect(altTextProblem("   ")).toBe("empty");
    expect(altTextProblem("x".repeat(ALT_TEXT_MAX + 1))).toBe("too_long");
    expect(altTextProblem("See https://example.com")).toBe("has_link");
    expect(altTextProblem("See www.example.com")).toBe("has_link");
    expect(altTextProblem("A bright kitchen with a wooden table")).toBeNull();
  });

  it("is cleaned to one line of at most 500 characters", () => {
    expect(cleanAltText("  A  kitchen\n with  light ")).toBe("A kitchen with light");
    expect([...cleanAltText("é".repeat(600))]).toHaveLength(ALT_TEXT_MAX);
  });

  it("falls back to the title, as Pins were sent before", () => {
    expect(pinAltText("A bright kitchen", "Title")).toBe("A bright kitchen");
    expect(pinAltText(null, "**Three** mistakes")).toBe("Three mistakes");
    expect(pinAltText("see https://example.com", "Title")).toBe("Title");
    expect(pinAltText(null, null)).toBeNull();
  });
});

describe("Pinterest's pin builder", () => {
  it("opens prefilled with the picture, the link and the description", () => {
    const url = new URL(pinBuilderUrl({ media: "https://files.example/cover.jpg", link: "https://example.com/blog/post", description: "Three mistakes & how to fix them" }));
    expect(url.origin + url.pathname).toBe("https://www.pinterest.com/pin/create/button/");
    expect(url.searchParams.get("media")).toBe("https://files.example/cover.jpg");
    expect(url.searchParams.get("url")).toBe("https://example.com/blog/post");
    expect(url.searchParams.get("description")).toBe("Three mistakes & how to fix them");
  });

  it("caps the description and leaves out a missing link", () => {
    const url = new URL(pinBuilderUrl({ media: "https://files.example/a.jpg", link: null, description: "d".repeat(900) }));
    expect(url.searchParams.has("url")).toBe(false);
    expect(url.searchParams.get("description")).toHaveLength(500);
  });

  it("without a picture, opens Pinterest's own Pin creation page", () => {
    expect(pinBuilderUrl({ media: null, link: "https://example.com", description: "x" })).toBe("https://www.pinterest.com/pin-creation-tool/");
  });
});
