import { describe, expect, it } from "vitest";

import type { EditorialImage, ReelProps } from "../lib/video/formats";
import { cleanClipText } from "./clip-text";
import { coverFrame } from "./cover";
import {
  EDITORIAL_FRAMES,
  EDITORIAL_RED,
  editorialAccent,
  editorialAspect,
  editorialBounds,
  editorialDefaultStyle,
  editorialFit,
  editorialImageFor,
  editorialImages,
  editorialHaze,
  editorialLayout,
  editorialScene,
  editorialSettledFrame,
  editorialStyleOf,
  editorialTextFits,
  editorialWords,
  hasHighlight,
  highlightRuns,
  plainScript,
  stripHighlight,
  withoutStars,
  shownWhole,
} from "./editorial";
import { GRID_SAFE, productionTimeline } from "./production";
import { isProduction, type ProductionReelProps } from "./props";

/** The editorial look (client, 2026-11-26): the website's own pictures under big, editable type. */

const image = (n: number): EditorialImage => ({ url: `https://example.com/${n}.jpg`, alt: null, source: "article", pageUrl: null, width: 1200, height: 800 });

describe("highlighted words", () => {
  it("never shows the stars", () => {
    expect(stripHighlight("Instagram just gave you *an advantage*. *Use it*")).toBe("Instagram just gave you an advantage. Use it");
    expect(stripHighlight("a lone * star")).toBe("a lone star");
    expect(stripHighlight("no stars here ")).toBe("no stars here ");
  });

  it("cuts a text into plain and highlighted runs", () => {
    expect(highlightRuns("Gave you *an advantage*. *Use it*")).toEqual([
      { text: "Gave you ", strong: false },
      { text: "an advantage", strong: true },
      { text: ". ", strong: false },
      { text: "Use it", strong: true },
    ]);
    expect(highlightRuns("half *open")).toEqual([{ text: "half open", strong: false }]);
    expect(hasHighlight("*Use it*")).toBe(true);
    expect(hasHighlight("Use it")).toBe(false);
  });

  it("highlights whole words, punctuation included, and picks the closing words when none are starred", () => {
    expect(editorialWords("You got *an advantage*. Use it")).toEqual([
      { text: "You", strong: false },
      { text: "got", strong: false },
      { text: "an", strong: true },
      { text: "advantage.", strong: true },
      { text: "Use", strong: false },
      { text: "it", strong: false },
    ]);
    const auto = editorialWords("Post three carousels every single week");
    expect(auto.some((word) => word.strong)).toBe(true);
    expect(auto[0].strong).toBe(false);
    expect(editorialWords("Post three carousels", false).some((word) => word.strong)).toBe(false);
  });

  it("strips the script for every other look, and leaves the editorial one as written", () => {
    const script = { hook: "*Use it*", points: [{ title: "a *b*", detail: "c *d*", stat: null }], proof: "*p*", cta: "*c*" };
    expect(plainScript(script)).toEqual({ hook: "Use it", points: [{ title: "a b", detail: "c d", stat: null }], proof: "p", cta: "c" });
    const base = { script, production: { ctaText: "*Go*" } } as unknown as ReelProps & Partial<ProductionReelProps>;
    const footage = { ...base, direction: "footage", plan: { scenes: [] } } as unknown as ProductionReelProps;
    expect(withoutStars(footage).script.hook).toBe("Use it");
    expect(withoutStars(footage).production?.ctaText).toBe("Go");
    const editorial = { ...base, direction: "editorial", plan: { images: [] } } as unknown as ProductionReelProps;
    expect(withoutStars(editorial)).toBe(editorial);
  });
});

describe("the default style", () => {
  it("is the reference: the Impact-style face in white capitals, left, at the top, valid for the editor", () => {
    for (const format of ["carousel", "reel", "story"] as const) {
      const style = editorialDefaultStyle(format, null);
      expect(style).toMatchObject({ font: "anton", case: "upper", color: "#ffffff", align: "left", bg: "none", accent: EDITORIAL_RED });
      expect(cleanClipText(style)).toEqual(style);
      expect(style.y).toBeLessThan(20);
      const bounds = editorialBounds(format);
      expect(Math.round((style.x / 100) * EDITORIAL_FRAMES[format].width)).toBe(bounds.left);
    }
  });

  it("takes the brand's colour as the highlight when it stands out on black, else red", () => {
    expect(editorialAccent({ primary: "#4f46e5", accent: "#f59e0b" })).toBe("#f59e0b");
    expect(editorialAccent({ primary: "#1f2937", accent: "#94a3b8" })).toBe(EDITORIAL_RED);
    expect(editorialAccent({ primary: "#ffffff", accent: "#eeeeee" })).toBe(EDITORIAL_RED);
    expect(editorialAccent(null)).toBe(EDITORIAL_RED);
  });

  it("keeps the customer's own style, adding a highlight colour when it has none", () => {
    const own = { ...editorialDefaultStyle("reel", null), font: "inter" as const, weight: 900, accent: null };
    const style = editorialStyleOf({ textStyle: own }, "reel", { primary: "#4f46e5", accent: "#f59e0b" });
    expect(style.font).toBe("inter");
    expect(style.accent).toBe("#f59e0b");
    expect(editorialStyleOf({ textStyle: null }, "carousel", null)).toEqual(editorialDefaultStyle("carousel", null));
  });
});

describe("pictures and layouts", () => {
  it("gives the cover the first picture, the next parts the next ones, and never shows one twice", () => {
    const images = [image(1), image(2)];
    expect(editorialImageFor(images, 0)?.url).toBe(images[0].url);
    expect(editorialImageFor(images, 1)?.url).toBe(images[1].url);
    // Client, 2026-12-02: the same picture on every slide looked cheap - a part past the pictures has none.
    expect(editorialImageFor(images, 2)).toBeNull();
    // The closing card darkens the cover's picture.
    expect(editorialImageFor(images, 5, "cta")?.url).toBe(images[0].url);
    expect(editorialImageFor([], 0)).toBeNull();
    expect(editorialImageFor(null, 3)).toBeNull();
    expect(editorialHaze(images)?.url).toBe(images[0].url);
  });

  it("uses the plan's pictures, else the idea's own pictures, never videos", () => {
    expect(editorialImages({ images: [image(1)] }, [{ url: "x.jpg", kind: "image" }])).toHaveLength(1);
    const own = editorialImages({ images: [] }, [{ url: "a.jpg", kind: "image" }, { url: "a.jpg", kind: "image" }, { url: "v.mp4", kind: "video" }]);
    expect(own.map((item) => item.url)).toEqual(["a.jpg"]);
  });

  it("shows a wide picture or a graphic whole, lets a photograph fill the slide, and has no tilted cards", () => {
    const wide = image(1);
    const tall: EditorialImage = { ...image(2), width: 800, height: 1200 };
    const square: EditorialImage = { ...image(3), width: 1000, height: 1000 };
    const graphic: EditorialImage = { ...square, graphic: true };
    expect(shownWhole(wide)).toBe(true);
    expect(shownWhole(graphic)).toBe(true);
    expect(shownWhole(tall)).toBe(false);
    expect(shownWhole(square)).toBe(false);
    expect(shownWhole(null)).toBe(false);
    expect(editorialLayout("hook", wide)).toBe("showcase");
    expect(editorialLayout("point", graphic)).toBe("showcase");
    expect(editorialLayout("hook", tall)).toBe("bleed");
    expect(editorialLayout("point", square)).toBe("bleed");
    expect(editorialLayout("point", null)).toBe("type");
    // The closing card: the photograph darkened, or plain type after a graphic (its words never under the CTA).
    expect(editorialLayout("cta", tall)).toBe("end");
    expect(editorialLayout("cta", wide)).toBe("type");
    expect(editorialAspect(wide)).toBeCloseTo(1.5);
    expect(editorialAspect(null)).toBeCloseTo(1200 / 630);
    expect(editorialAspect({ width: 5000, height: 100 })).toBe(2.4);
  });

  it("keeps the text inside the frame and puts the whole picture on the side with more room, never over the words", () => {
    const style = editorialDefaultStyle("carousel", null);
    const long = "Donaudampfschifffahrtsgesellschaft ".repeat(6);
    for (const layout of ["showcase", "bleed", "end", "type"] as const) {
      const scene = editorialScene(long, "A supporting line that is not short at all, for sure.", style, "carousel", layout);
      expect(scene.text.top).toBeGreaterThanOrEqual(scene.bounds.top);
      expect(scene.text.size).toBeGreaterThanOrEqual(28);
      expect(scene.text.left + scene.text.width).toBeLessThanOrEqual(EDITORIAL_FRAMES.carousel.width);
    }
    const top = editorialScene("Short title", null, style, "carousel", "showcase", 1.5);
    expect(top.textTop).toBe(true);
    expect(top.photo!.top).toBeGreaterThan(top.text.top + top.text.height);
    expect(top.photo!.width / top.photo!.height).toBeCloseTo(1.5, 1);
    expect(top.photo!.top + top.photo!.height).toBeLessThanOrEqual(top.bounds.bottom);
    const low = editorialScene("Short title", null, { ...style, y: 80 }, "carousel", "showcase", 1.5);
    expect(low.textTop).toBe(false);
    expect(low.photo!.top + low.photo!.height).toBeLessThan(low.text.top);
    expect(editorialScene("Short title", null, style, "carousel", "bleed").photo).toBeNull();
  });

  it("shows long words alone and big over the picture blurred rather than shrunk beside it", () => {
    const style = editorialDefaultStyle("carousel", null);
    const short = editorialFit("Post less, *post better*", null, style, "carousel", "hook", image(1));
    expect(short).toMatchObject({ layout: "showcase", crowded: false });
    const long = editorialFit("Most small businesses post every single day and still get no customers from social media at all", null, style, "carousel", "hook", image(1));
    expect(long).toMatchObject({ layout: "type", crowded: true });
    expect(long.scene.text.size).toBeGreaterThan(editorialScene("Most small businesses post every single day and still get no customers from social media at all", null, style, "carousel", "showcase", 1.5).text.size);
    // A photograph filling the slide never crowds the words.
    expect(editorialFit("Most small businesses post every single day and still get no customers", null, style, "carousel", "hook", { ...image(2), width: 800, height: 1200 })).toMatchObject({ layout: "bleed", crowded: false });
    expect(editorialFit("Words", null, style, "carousel", "point", null)).toMatchObject({ layout: "type", crowded: false });
  });

  it("opens a reel inside the band the Instagram grid keeps, and centres a slide of words alone", () => {
    const reel = editorialScene("A hook", null, editorialDefaultStyle("reel", null), "reel", "bleed");
    expect(reel.text.top).toBeGreaterThanOrEqual(GRID_SAFE.top);
    const style = editorialDefaultStyle("carousel", null);
    const centred = editorialScene("Words alone", null, style, "carousel", "type", undefined, true);
    const kept = editorialScene("Words alone", null, style, "carousel", "type");
    expect(centred.text.top).toBeGreaterThan(kept.text.top);
    expect(editorialTextFits(kept, "type")).toBe(true);
  });
});

describe("the editorial reel", () => {
  const props = {
    style: "story",
    brand: { name: "Rankwell", domain: "rankwell.io", primary: "#4f46e5", accent: "#f59e0b", background: "#eef0ff", text: "#14141c", logoUrl: null },
    script: { hook: "Gave you *an advantage*", points: [{ title: "One", detail: "d", stat: null }, { title: "Two", detail: "", stat: null }], proof: "Proof", cta: "Follow" },
    voiceUrl: null,
    words: [],
    sceneStartsMs: [],
    voiceMs: 0,
    music: null,
    media: [],
    captions: true,
    direction: "editorial",
    plan: { direction: "editorial", pacing: "medium", images: [image(1)] },
  } as unknown as ProductionReelProps;

  it("is a production even without scenes", () => {
    expect(isProduction(props)).toBe(true);
    expect(isProduction({ ...props, direction: "footage" })).toBe(false);
    expect(productionTimeline(props).parts.map((part) => part.role)).toEqual(["hook", "point", "point", "proof", "cta"]);
  });

  it("takes its cover once the hook's words are up", () => {
    expect(coverFrame(props)).toBeGreaterThanOrEqual(editorialSettledFrame(3));
    expect(coverFrame(props)).toBeLessThan(productionTimeline(props).starts[1]);
  });
});
