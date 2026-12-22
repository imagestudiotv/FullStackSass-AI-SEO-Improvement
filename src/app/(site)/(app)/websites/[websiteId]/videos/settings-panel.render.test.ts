import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { SOCIAL_READY_COPY } from "@/lib/i18n/dec16-social";
import { format } from "@/lib/i18n/format";
import { VIDEOS_COPY } from "@/lib/i18n/videos";

/**
 * Settings > Publishing (2026-12-16): the newer networks take slides by
 * themselves only once ticked here, none ticked for anyone, and the
 * Pinterest board is chosen here with or without a connected account.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock("@/lib/video/actions", () => ({ addVideoMedia: vi.fn(), prepareVideoUpload: vi.fn(), removeVideoMedia: vi.fn(), resetVideoSettingsAction: vi.fn(), saveVideoProfileAction: vi.fn(), saveVideoSettingsAction: vi.fn() }));
vi.mock("@/lib/video/publish-actions", () => ({ connectVideoPlatform: vi.fn(), disconnectVideoPlatform: vi.fn(), resumeVideoPlatform: vi.fn(), saveVideoPinBoard: vi.fn(), chooseVideoPinterestBoard: vi.fn(), makeVideoSlideshow: vi.fn(), videoPinterestBoards: vi.fn() }));
vi.mock("@/lib/social/actions", () => ({ loadPinterestBoards: vi.fn(), setPinterestBoard: vi.fn() }));
vi.mock("./preview", () => ({ reelFrames: () => 300 }));

import { SettingsPanel } from "./settings-panel";

const ON = { formatsV2: true, pinterestAlt: true };
function publishing(locale: (typeof LOCALES)[number], over: { formats?: unknown; settings?: Record<string, unknown>; accounts?: unknown[]; bundle?: boolean } = {}) {
  const settings = {
    ...{ voice: "aria", style: "bold", music: true, captions: true, publishMode: "auto", platforms: ["instagram", "tiktok", "youtube", "facebook"], logoUrl: null, viralMix: 40, goal: "balanced", techniques: [], trendInspired: true, priorityTopics: null, avoid: null },
    ...{ tonePreset: null, humor: "light", allowControversial: false, strongLanguage: false, requireFactReview: true, requireControversyReview: true, formats: ["reel", "carousel"], duration: "30-60", audioMode: "music", narration: "warm", captionStyle: "bold" },
    ...{ musicDirection: "auto", showHook: true, includeCta: true, defaultCta: null, frequency: "5_week", slidePlatforms: [], pinBoard: null },
    ...over.settings,
  };
  return renderToStaticMarkup(
    createElement(SettingsPanel, {
      websiteId: "w",
      canEdit: true,
      bundle: over.bundle ?? true,
      settings,
      profile: { targetAudience: "", language: "English", country: "Ireland", tone: "", priorityTopics: "", tonePreset: "professional", avoid: "" },
      publishing: { x: { available: false, reason: "disabled" }, instagramAudio: { available: false, reason: "not_configured" }, linkedin: { connected: false, target: null }, formats: over.formats ?? ON },
      brand: { colors: [], logoUrl: null },
      media: [],
      accounts: over.accounts ?? [],
      pane: "publishing",
      onPane: vi.fn(),
      run: vi.fn(),
      pending: false,
      locale,
      t: VIDEOS_COPY[locale],
    } as unknown as ComponentProps<typeof SettingsPanel>),
  );
}
/** The checkbox rows of one legend: label -> ticked. */
function checks(html: string, legend: string) {
  const start = html.indexOf(`>${legend}</legend>`);
  expect(start).toBeGreaterThan(0);
  const part = html.slice(start, html.indexOf("</fieldset>", start));
  return [...part.matchAll(/<label[^>]*>(.*?)<\/label>/g)].map((match) => ({ label: match[1].replace(/<[^>]+>/g, "").trim(), ticked: /checked=""|data-state="checked"|aria-checked="true"/.test(match[1]) }));
}

describe("the publishing settings", () => {
  it.each(LOCALES)("offer the newer networks for slides in %s, without TikTok and with nothing ticked", (locale) => {
    const copy = SOCIAL_READY_COPY[locale].slides;
    const html = publishing(locale);
    const rows = checks(html, copy.title);
    expect(rows).toHaveLength(6);
    expect(rows.map((row) => row.label).join(" ")).not.toContain("TikTok");
    expect(rows.some((row) => row.ticked)).toBe(false);
    expect(html).not.toMatch(/\{[a-z]+\}|undefined/i);
  });

  it("show the ones the customer ticked", () => {
    const rows = checks(publishing("en", { settings: { slidePlatforms: ["threads", "bluesky"] } }), SOCIAL_READY_COPY.en.slides.title);
    expect(rows.filter((row) => row.ticked).map((row) => row.label)).toEqual(["Bluesky", "Threads"]);
  });

  it("take the board's name by hand while Pinterest is not connected, and show the one remembered", () => {
    const html = publishing("en", { settings: { pinBoard: "Wedding ideas" } });
    expect(html).toContain('value="Wedding ideas"');
    expect(html).toContain(SOCIAL_READY_COPY.en.board.typedPlaceholder);
  });

  it.each(LOCALES)("ask in %s to check an account its network refused three times, beside the button that resumes it", (locale) => {
    const facebook = { platform: "facebook", username: "brand", connected: true, paused: true, resumable: true, board: null };
    const words = format(SOCIAL_READY_COPY[locale].checkAccount, { platform: "Facebook" }).replaceAll("'", "&#x27;");
    const html = publishing(locale, { accounts: [{ ...facebook, check: true }], formats: { formatsV2: false, pinterestAlt: false } });
    expect(html).toContain(words);
    expect(html).toContain(VIDEOS_COPY[locale].resume);
    expect(publishing(locale, { accounts: [facebook] })).not.toContain(words);
  });

  it("are as before with the switches off", () => {
    const html = publishing("en", { formats: { formatsV2: false, pinterestAlt: false } });
    expect(html).not.toContain(SOCIAL_READY_COPY.en.slides.title);
    expect(html).not.toContain(SOCIAL_READY_COPY.en.board.typedPlaceholder);
    expect(html).toContain(VIDEOS_COPY.en.carouselNote.slice(0, 20).replaceAll("'", "&#x27;"));
  });
});
