import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { SOCIAL_FORMATS_COPY } from "@/lib/i18n/dec12-s5";
import { format } from "@/lib/i18n/format";

/**
 * The parts of Review & publish from Daniel's ticket of 2026-12-12, drawn as
 * the window draws them: the Pin's alt text with its count and checks, the
 * board picker, the slideshow Short's download and the notes on how slides
 * go to each platform - in every language.
 */

vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn() }) }));
vi.mock("@/lib/video/publish-actions", () => ({ chooseVideoPinterestBoard: vi.fn(), makeVideoSlideshow: vi.fn(), videoPinterestBoards: vi.fn(), saveVideoPinBoard: vi.fn() }));

import { formatsErrorText, PinAltField, PinBoardPicker, SlideshowDownload, slidesNote } from "./social-formats";

/** Text as React writes it into the markup. */
const html = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");

const alt = (locale: (typeof LOCALES)[number], value: string, suggested = false) =>
  renderToStaticMarkup(createElement(PinAltField, { value, onChange: vi.fn(), onDone: vi.fn(), suggested, canEdit: true, copy: SOCIAL_FORMATS_COPY[locale] }));

describe("the Pin's alt text field", () => {
  it.each(LOCALES)("is labelled and counted, in %s", (locale) => {
    const copy = SOCIAL_FORMATS_COPY[locale];
    const markup = alt(locale, "A bright kitchen");
    expect(markup).toContain(html(copy.alt.label));
    expect(markup).toContain(html(copy.alt.help));
    expect(markup).toContain(html(format(copy.alt.count, { count: "16", max: "500" })));
    expect(markup).not.toMatch(/\{[a-z]+\}|undefined/i);
    expect(alt(locale, "A bright kitchen", true)).toContain(html(copy.alt.suggested));
    // On a Bluesky video's tab the same text goes with that video, and the help says so.
    const bluesky = renderToStaticMarkup(createElement(PinAltField, { value: "A bright kitchen", onChange: vi.fn(), onDone: vi.fn(), suggested: false, canEdit: true, copy, bluesky: true }));
    expect(bluesky).toContain(html(copy.alt.blueskyHelp));
  });

  it.each(LOCALES)("says what is wrong as it is typed, in %s", (locale) => {
    const { problems } = SOCIAL_FORMATS_COPY[locale].alt;
    expect(alt(locale, "x".repeat(501))).toContain(html(problems.too_long));
    expect(alt(locale, "see https://example.com")).toContain(html(problems.has_link));
    expect(alt(locale, "x".repeat(501))).toContain('aria-invalid="true"');
    // An empty field only says so once something was typed and removed: it starts quiet.
    expect(alt(locale, "")).not.toContain(html(problems.empty));
  });
});

describe("the board picker", () => {
  it("waits for the account's boards when it asks for them", () => {
    const copy = SOCIAL_FORMATS_COPY.en;
    const markup = renderToStaticMarkup(createElement(PinBoardPicker, { websiteId: "w", canEdit: true, copy }));
    expect(markup).toContain(html(copy.board.loading));
  });

  it("lists the boards it is given, the current one chosen, and says when there are none", () => {
    const copy = SOCIAL_FORMATS_COPY.en;
    const markup = renderToStaticMarkup(
      createElement(PinBoardPicker, { websiteId: "w", canEdit: true, copy, source: { boards: ["Ideas", "Recipes"], current: "Recipes", save: vi.fn() } }),
    );
    expect(markup).toContain(copy.board.label);
    // The chosen board shows in the closed list (its options open in a popover).
    expect(markup).toContain('<span data-slot="select-value" style="pointer-events:none">Recipes</span>');
    expect(markup).not.toContain(copy.board.loading);
    const none = renderToStaticMarkup(createElement(PinBoardPicker, { websiteId: "w", canEdit: true, copy, source: { boards: [], current: null, save: vi.fn() } }));
    expect(none).toContain(html(copy.board.none));
  });
});

describe("the slideshow Short", () => {
  it.each(LOCALES)("is made on request, then downloaded, in %s", (locale) => {
    const copy = SOCIAL_FORMATS_COPY[locale];
    const make = renderToStaticMarkup(createElement(SlideshowDownload, { websiteId: "w", ideaId: "i", title: "Three mistakes", url: null, canEdit: true, copy }));
    expect(make).toContain(html(copy.slideshow.title));
    expect(make).toContain(html(format(copy.slideshow.body, { seconds: "3" })));
    expect(make).toContain(html(copy.slideshow.make));
    const url = "https://x.example/storage/v1/object/public/video-files/s.mp4";
    const ready = renderToStaticMarkup(createElement(SlideshowDownload, { websiteId: "w", ideaId: "i", title: "Three mistakes", url, canEdit: true, copy }));
    expect(ready).toContain(html(copy.slideshow.download));
    expect(ready).toContain(`${url}?download=three-mistakes.mp4`);
  });
});

describe("how slides go to each platform", () => {
  const copy = SOCIAL_FORMATS_COPY.en;
  it("is said where it differs from one carousel post", () => {
    expect(slidesNote("instagram", 7, copy)).toBeNull();
    expect(slidesNote("x", 4, copy)).toBeNull();
    expect(slidesNote("x", 7, copy)).toBe(copy.slides.x);
    expect(slidesNote("bluesky", 7, copy)).toBe(format(copy.slides.bluesky, { count: "7" }));
    expect(slidesNote("bluesky", 3, copy)).toBeNull();
    expect(slidesNote("threads", 7, copy)).toBe(copy.slides.threads);
    expect(slidesNote("linkedin", 7, copy)).toBe(copy.slides.linkedin);
    expect(slidesNote("youtube", 7, copy)).toBe(copy.slides.youtube);
    // Pinterest (22 Dec 2026): a carousel Pin of 5; the rest by hand.
    expect(slidesNote("pinterest", 7, copy)).toBe(format(copy.slides.pinterest, { count: "7" }));
    expect(slidesNote("pinterest", 5, copy)).toBeNull();
    expect(slidesNote("tiktok", 7, copy)).toBeNull();
  });
});

describe("what an action answered, in words", () => {
  it.each(LOCALES)("names the alt text's problem or the switch, else the part's failure, in %s", (locale) => {
    const copy = SOCIAL_FORMATS_COPY[locale];
    expect(formatsErrorText(copy, { ok: false, error: "has_link" }, copy.failed)).toBe(copy.alt.problems.has_link);
    expect(formatsErrorText(copy, { ok: false, error: "not_available" }, copy.failed)).toBe(copy.errors.not_available);
    expect(formatsErrorText(copy, { ok: false, error: "slideshow_failed" }, copy.failed)).toBe(copy.errors.slideshow_failed);
    expect(formatsErrorText(copy, { ok: false, error: "view_only" }, copy.board.failed)).toBe(copy.board.failed);
    expect(formatsErrorText(copy, null, copy.slideshow.failed)).toBe(copy.slideshow.failed);
  });
});
