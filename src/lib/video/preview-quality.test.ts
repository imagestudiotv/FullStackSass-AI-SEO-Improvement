import { describe, expect, it } from "vitest";

import type { EditorialImage, ProductionChoices, VideoScript } from "./formats";
import { checkEditorialPreview, pictureFits } from "./preview-quality";

/**
 * The look check an editorial idea passes before it is shown (client,
 * 2026-12-02: "previews are very bad ... I skip all of them"): every slide
 * laid out as the video will be, pictures that would look bad moved or left
 * out, a supporting line that cannot fit left out.
 */

const PRODUCTION: ProductionChoices = { audio: "text_music", narration: "natural", captionStyle: "bold", music: "auto", duration: "15-30", showHook: true, includeCta: true, ctaText: null };

const SCRIPT: VideoScript = {
  hook: "Your blog can *bring customers*",
  points: [
    { title: "Answer one question per post", detail: "People search for answers, not essays.", stat: null },
    { title: "Show *real* photos", detail: "Your own pictures build trust.", stat: null },
  ],
  proof: "Posts with photos get more clicks.",
  cta: "Follow for more",
};

const picture = (n: number, width = 1200, height = 630, extra: Partial<EditorialImage> = {}): EditorialImage => ({
  url: `https://store.example/editorial/${n}.jpg`,
  alt: null,
  source: "article",
  pageUrl: null,
  width,
  height,
  ...extra,
});

describe("the preview check", () => {
  it("keeps a good idea as it is", () => {
    const images = [picture(1), picture(2, 1600, 1000), picture(3, 800, 1200)];
    const checked = checkEditorialPreview({ script: SCRIPT, production: PRODUCTION, format: "carousel", images });
    expect(checked.issues).toEqual([]);
    expect(checked.images).toEqual(images);
    expect(checked.script).toEqual(SCRIPT);
  });

  it("never shows the same picture twice, whatever size of it the page linked", () => {
    const checked = checkEditorialPreview({
      script: SCRIPT,
      production: PRODUCTION,
      format: "carousel",
      images: [picture(1), { ...picture(1), url: "https://store.example/editorial/1-300x200.jpg" }, picture(2, 800, 1200)],
    });
    expect(checked.images.map((image) => image.url)).toEqual([picture(1).url, picture(2).url]);
    expect(checked.issues).toEqual([{ part: -1, code: "picture_repeated" }]);
  });

  it("moves a wide picture off a slide whose words leave it too little room, and keeps it for a slide with room", () => {
    const long = "This statement is long enough to fill most of the slide on its own, word after word after word after word";
    const script: VideoScript = { ...SCRIPT, hook: long };
    const strip = picture(1, 2400, 1000);
    const photo = picture(2, 800, 1200);
    expect(pictureFits({ role: "hook", title: long, detail: null }, strip, PRODUCTION, "carousel")).toBe(false);
    expect(pictureFits({ role: "hook", title: long, detail: null }, photo, PRODUCTION, "carousel")).toBe(true);
    const checked = checkEditorialPreview({ script, production: PRODUCTION, format: "carousel", images: [strip, photo] });
    // The photograph fills the cover; the wide picture goes on the next slide, where the words are short.
    expect(checked.images.map((image) => image.url)).toEqual([photo.url, strip.url]);
  });

  it("puts a picture that fits no slide under the crowded words, blurred, and keeps the others for the slides with room", () => {
    const long = "This statement is long enough to fill most of the slide on its own, word after word after word after word";
    const script: VideoScript = { ...SCRIPT, hook: long };
    const wide = [picture(1, 1200, 630), picture(2, 1200, 630)];
    const checked = checkEditorialPreview({ script, production: PRODUCTION, format: "carousel", images: wide });
    // The cover's words are too long for either: the first goes under them blurred, the second is shown whole on the next slide.
    expect(checked.images).toEqual(wide);
    expect(checked.issues).toEqual([{ part: 0, code: "picture_too_small" }]);
    expect(pictureFits({ role: "point", title: SCRIPT.points[0].title, detail: SCRIPT.points[0].detail }, wide[1], PRODUCTION, "carousel")).toBe(true);
  });

  it("leaves out a supporting line that cannot fit even small, never the statement", () => {
    const detail = "A supporting line that goes on and on and on, ".repeat(30);
    const script: VideoScript = { ...SCRIPT, points: [{ ...SCRIPT.points[0], detail }, SCRIPT.points[1]] };
    const checked = checkEditorialPreview({ script, production: PRODUCTION, format: "carousel", images: [] });
    expect(checked.script.points[0]).toMatchObject({ title: SCRIPT.points[0].title, detail: "" });
    expect(checked.script.points[1]).toEqual(SCRIPT.points[1]);
    expect(checked.issues).toEqual([{ part: 1, code: "detail_dropped" }]);
    // The idea it was given is left untouched.
    expect(script.points[0].detail).toBe(detail);
  });
});
