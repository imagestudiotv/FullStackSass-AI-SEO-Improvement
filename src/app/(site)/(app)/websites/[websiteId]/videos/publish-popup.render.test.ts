import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { VIDEOS_COPY } from "@/lib/i18n/videos";

/**
 * The publishing window's copy buttons and Mark as posted answer in place
 * (Daniel, 2026-11-26: "When I click on copy, it's covering the other buttons
 * and I have to wait it disappear; the same happens when I click mark as
 * posted"): each has a polite live region beside it, and the window sends no
 * toast to sonner's bottom-right corner, where the foot is.
 */

const toast = vi.hoisted(() => Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), message: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
// Radix draws a dialog in a portal, which a static render leaves out: plain elements show what it is given.
vi.mock("@/components/ui/dialog", () => {
  const plain = ({ children }: { children?: ReactNode }) => createElement("div", null, children);
  return { Dialog: plain, DialogContent: plain, DialogDescription: plain, DialogTitle: plain };
});
vi.mock("@/lib/video/library-actions", () => ({ saveYoutubeTags: vi.fn() }));
vi.mock("@/lib/video/publish-actions", () => ({
  markVideoPosted: vi.fn(),
  publishVideoIdea: vi.fn(),
  unscheduleVideoIdea: vi.fn(),
  saveVideoAltText: vi.fn(),
  videoPinterestBoards: vi.fn(),
  chooseVideoPinterestBoard: vi.fn(),
  makeVideoSlideshow: vi.fn(),
  saveVideoPinBoard: vi.fn(),
}));
vi.mock("@/lib/video/network-actions", () => ({ videoNetworkState: vi.fn(), shareVideoToNetwork: vi.fn() }));
vi.mock("@/lib/social/network-actions", () => ({ socialNetworkState: vi.fn(), shareSocialToNetwork: vi.fn() }));
vi.mock("./preview", () => ({ reelFrames: () => 300 }));

import { SOCIAL_FORMATS_COPY } from "@/lib/i18n/dec12-s5";
import { SOCIAL_READY_COPY } from "@/lib/i18n/dec16-social";
import { format } from "@/lib/i18n/format";

import { ActionBar, AutoPane, FormatExtras, PublishPopup } from "./publish-popup";
import type { IdeaView } from "./shared";

const idea = {
  id: "idea-1",
  deckKey: "idea-1",
  returned: false,
  format: "reel",
  title: "Three SEO mistakes",
  caption: "Fix them today #SEO",
  status: "ready",
  props: { brand: { name: "RepGet" }, script: { hook: "Your site is losing visitors", points: [{ title: "Slow pages" }], proof: "", cta: "" } },
  videoUrl: "https://x.example/storage/v1/object/public/video-files/v.mp4",
  slideUrls: [],
  coverUrl: null,
  platforms: [],
  scheduledFor: null,
  postedAt: null,
  postedUrls: {},
  stats: {},
  views: 0,
  error: null,
  youtubeTags: null,
  destinations: {},
  nativeAudio: null,
  production: { duration: "short" },
} as unknown as IdeaView;

const render = (locale: (typeof LOCALES)[number], view: IdeaView = idea, formats?: { formatsV2: boolean; pinterestAlt: boolean }) =>
  renderToStaticMarkup(
    createElement(PublishPopup, {
      idea: view,
      websiteId: "w",
      canEdit: true,
      accounts: [],
      bundle: false,
      settings: { platforms: [], slidePlatforms: [], pinBoard: null, priorityTopics: null },
      publishing: { x: { available: false, reason: "disabled" }, instagramAudio: { available: false, reason: "not_configured" }, linkedin: { connected: false, target: null }, ...(formats ? { formats } : {}) },
      priceLabel: "1 credit",
      run: vi.fn(),
      pending: false,
      locale,
      t: VIDEOS_COPY[locale],
      onClose: vi.fn(),
      onConnect: vi.fn(),
      onIdeas: vi.fn(),
    } as unknown as ComponentProps<typeof PublishPopup>),
  );

describe("the publishing window's feedback", () => {
  it.each(LOCALES)("is in each button, with a live region beside it, in %s", (locale) => {
    const html = render(locale);
    const p = VIDEOS_COPY[locale].flow.popup;
    expect(html).not.toMatch(/\{[a-z]+\}|undefined/i);
    // Copy title is not shown for every first tab; Copy text twice (above the text and in the foot), and Mark as posted.
    expect(html.split(`${p.copyText}</button>`).length - 1).toBe(2);
    expect(html).toContain(p.markPosted);
    // A polite region per copy button and one for Mark as posted, empty until something is done.
    const regions = html.match(/<span role="status" aria-live="polite" class="sr-only"><\/span>/g) ?? [];
    expect(regions.length).toBeGreaterThanOrEqual(3);
    expect(html).not.toContain(`>${p.copied}<`);
    expect(toast).not.toHaveBeenCalled();
    expect(toast.success).not.toHaveBeenCalled();
  });
});

/**
 * A carousel is slides, never "your video" (client, 2026-11-26: "This is a
 * carousel but when I click approve it says create your video"): while it is
 * made and once it is, the window speaks of the carousel and its slides; a
 * reel keeps the video's words.
 */
describe("the publishing window's words for a carousel", () => {
  const making = { ...idea, status: "making", videoUrl: null, slideUrls: [] } as unknown as IdeaView;
  const carousel = { ...making, format: "carousel" } as unknown as IdeaView;

  it.each(LOCALES)("names the carousel and its slides while it is made, in %s", (locale) => {
    const p = VIDEOS_COPY[locale].flow.popup;
    const html = render(locale, carousel);
    expect(html).not.toMatch(/\{[a-z]+\}|undefined/i);
    for (const text of [p.carousel.making, p.carousel.makingBody, p.carousel.preview, p.carousel.download, p.carousel.manual, p.carousel.waitVideo]) expect(html).toContain(text);
    for (const text of [p.making, p.makingBody, p.preview, p.download, p.modes.manual.body, p.waitVideo]) expect(html).not.toContain(text);
  });

  it.each(LOCALES)("keeps the video's words for a reel, in %s", (locale) => {
    const p = VIDEOS_COPY[locale].flow.popup;
    const html = render(locale, making);
    for (const text of [p.making, p.preview, p.download, p.modes.manual.body]) expect(html).toContain(text);
    expect(html).not.toContain(p.carousel.making);
  });

  it("is the English the client reads", () => {
    const html = render("en", carousel);
    expect(html).toContain("Making your carousel…");
    expect(html).toContain("Download slides");
    expect(html).not.toContain("Making your video");
    expect(html).not.toContain("Download video");
  });
});

/**
 * Slides with the Admin switch social_formats_v2 (Daniel, 2026-12-12: TikTok
 * crossed out on the carousel window): the manual tabs are Instagram,
 * Facebook, LinkedIn, Threads, X, Bluesky and YouTube; off, as before.
 */
describe("the publishing window's platforms for slides", () => {
  const carousel = {
    ...idea,
    format: "carousel",
    videoUrl: null,
    slideUrls: Array.from({ length: 6 }, (_, index) => `https://x.example/storage/v1/object/public/video-files/s${index + 1}.png`),
  } as unknown as IdeaView;
  const tabs = (html: string) => [...html.matchAll(/role="tab"[^>]*>(?:<[^>]+>)*([^<]+)</g)].map((match) => match[1]);

  it("are the old three with the switch off", () => {
    expect(tabs(render("en", carousel))).toEqual(["Instagram", "TikTok", "Facebook"]);
  });

  it.each(LOCALES)("have no TikTok and the new platforms with the switch on, in %s", (locale) => {
    const html = render(locale, carousel, { formatsV2: true, pinterestAlt: true });
    expect(tabs(html)).toEqual(["Instagram", "Facebook", "Pinterest", "YouTube Shorts", "X", "Bluesky", "LinkedIn", "Threads"]);
    expect(html).not.toMatch(/\{[a-z]+\}|undefined/i);
  });

  it("offers Threads and Bluesky for a video only with the switch on", () => {
    expect(tabs(render("en", idea))).not.toContain("Bluesky");
    expect(tabs(render("en", idea, { formatsV2: true, pinterestAlt: false }))).toEqual(["Instagram", "TikTok", "YouTube Shorts", "Facebook", "Pinterest", "LinkedIn", "X", "Threads", "Bluesky"]);
  });
});

/**
 * A Pin posted by hand (Daniel, 2026-12-16): the link and the alt text with
 * their own Copy, the board - the account's, or a name typed without one -
 * reminded beside "Open Pinterest", Pinterest's normal page for a video, and
 * "Publish with RepGet" where the account is connected.
 */
const escaped = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
const ON = { formatsV2: true, pinterestAlt: true };
const account = (platform: string, over: Record<string, unknown> = {}) => ({ platform, username: platform, connected: true, paused: false, resumable: false, board: null, ...over });
const pin = (over: Record<string, unknown> = {}) => ({ alt: "A bright kitchen", onAlt: vi.fn(), onAltDone: vi.fn(async () => undefined), suggested: false, board: null, onBoard: vi.fn(), connected: false, onPublish: null, ...over });
const pane = (locale: (typeof LOCALES)[number], over: Record<string, unknown> = {}) =>
  ({
    idea: { ...idea, pinLink: "https://example.com/blog/light" },
    websiteId: "w",
    canEdit: true,
    accounts: [],
    bundle: true,
    settings: { platforms: [], slidePlatforms: [], pinBoard: null, priorityTopics: null },
    publishing: { x: { available: false, reason: "disabled" }, instagramAudio: { available: false, reason: "not_configured" }, linkedin: { connected: false, target: null }, formats: ON },
    priceLabel: "1 credit",
    run: vi.fn(),
    pending: false,
    locale,
    t: VIDEOS_COPY[locale],
    onClose: vi.fn(),
    onConnect: vi.fn(),
    making: false,
    files: true,
    pin: pin(),
    ...over,
  }) as never;

describe("a Pin posted by hand", () => {
  const extras = (locale: (typeof LOCALES)[number], over: Record<string, unknown> = {}) => renderToStaticMarkup(createElement(FormatExtras, pane(locale, { platform: "pinterest", ...over })));

  it.each(LOCALES)("has its link and alt text to copy, and a board to type without an account, in %s", (locale) => {
    const ready = SOCIAL_READY_COPY[locale];
    const html = extras(locale, { pin: pin({ board: "Social" }) });
    expect(html).toContain(escaped(ready.pin.copyAlt));
    expect(html).toContain(escaped(ready.pin.copyLink));
    expect(html).toContain('value="https://example.com/blog/light"');
    expect(html).toContain(">A bright kitchen</textarea>");
    expect(html).toContain(escaped(SOCIAL_FORMATS_COPY[locale].board.label));
    expect(html).toContain('value="Social"');
    expect(html).toContain(escaped(ready.board.typedHelp));
    expect(html).not.toContain(escaped(ready.publish.action));
    expect(html).not.toMatch(/\{[a-z]+\}|undefined/i);
  });

  it("with the account connected: its own boards, and Publish with RepGet straight to the chosen one", () => {
    const ready = SOCIAL_READY_COPY.en;
    const html = extras("en", { pin: pin({ connected: true, board: "Social", onPublish: vi.fn() }) });
    expect(html).toContain(escaped(SOCIAL_FORMATS_COPY.en.board.loading));
    expect(html).not.toContain(escaped(ready.board.typedHelp));
    expect(html).toContain(escaped(ready.publish.action));
    expect(html).toContain(escaped(format(ready.publish.body, { board: "Social" })));
    // No board yet: said, and the button waits for it.
    const none = extras("en", { pin: pin({ connected: true, onPublish: vi.fn() }) });
    expect(none).toContain(escaped(ready.publish.bodyNoBoard));
    expect(none).toMatch(/<button[^>]* disabled=""[^>]*>(?:(?!<\/button>).)*Publish with RepGet/);
  });

  const foot = (over: Record<string, unknown> = {}) =>
    renderToStaticMarkup(createElement(ActionBar, pane("en", { mode: "manual", active: "pinterest", text: { title: "Light", caption: "Soft light sells" }, board: null, ...over })));

  it("reminds of the board beside Open, only for Pinterest and only with the switch on", () => {
    const ready = SOCIAL_READY_COPY.en;
    expect(foot({ board: "Social" })).toContain("On Pinterest, choose the board: Social");
    expect(foot()).toContain(ready.board.remindNone);
    expect(foot({ active: "instagram", board: "Social" })).not.toContain("choose the board");
    const off = pane("en", { mode: "manual", active: "pinterest", text: { title: null, caption: "x" }, board: "Social" }) as unknown as { publishing: object };
    expect(renderToStaticMarkup(createElement(ActionBar, { ...off, publishing: { ...off.publishing, formats: undefined } } as never))).not.toContain("choose the board");
  });

  it("opens Pinterest's normal page for a video, and the builder with the picture filled in for a picture", () => {
    const video = foot({ idea: { ...idea, coverUrl: "https://files.example/cover.jpg", pinLink: "https://example.com/blog/light" } });
    expect(video).toContain('href="https://www.pinterest.com/pin-creation-tool/"');
    expect(video).not.toContain("/pin/create/button/");
    const picture = foot({ idea: { ...idea, videoUrl: null, slideUrls: ["https://files.example/s1.png"], pinLink: "https://example.com/blog/light" } });
    expect(picture).toContain("https://www.pinterest.com/pin/create/button/?url=https%3A%2F%2Fexample.com%2Fblog%2Flight");
  });
});

describe("what is ticked under Auto publish", () => {
  const auto = (over: Record<string, unknown>) => renderToStaticMarkup(createElement(AutoPane, pane("en", { only: null, ...over })));
  const ticked = (html: string) => [...html.matchAll(/<input type="checkbox"([^>]*)\/>(?:<[^>]+>)*([^<]+)</g)].filter((match) => match[1].includes("checked")).map((match) => match[2]);
  const carousel = { ...idea, format: "carousel", videoUrl: null, slideUrls: ["https://files.example/s1.png"], platforms: ["instagram", "youtube", "linkedin", "tiktok"] };
  const accounts = ["instagram", "youtube", "linkedin", "threads", "tiktok"].map((platform) => account(platform));
  const linkedin = { x: { available: false, reason: "disabled" }, instagramAudio: { available: false, reason: "not_configured" }, linkedin: { connected: true, target: "profile" }, formats: ON };

  it("slides: only the networks ticked for slides, though the post carries the ones ticked for videos", () => {
    const settings = { platforms: ["instagram", "youtube", "linkedin", "tiktok"], slidePlatforms: [] as string[], pinBoard: null, priorityTopics: null };
    const html = auto({ idea: carousel, accounts, settings, publishing: linkedin });
    expect(ticked(html)).toEqual(["Instagram"]);
    // The others are offered, and TikTok's absence is said.
    for (const name of ["YouTube Shorts", "LinkedIn", "Threads"]) expect(html).toContain(name);
    expect(html).toContain(SOCIAL_READY_COPY.en.slides.tiktok);
    expect(ticked(auto({ idea: carousel, accounts, settings: { ...settings, slidePlatforms: ["youtube", "threads"] }, publishing: linkedin }))).toEqual(["Instagram", "YouTube Shorts", "Threads"]);
  });

  it("nothing at all when none of the chosen networks is connected: a network nobody chose is never ticked", () => {
    const html = auto({ accounts: [account("facebook"), account("bluesky")], settings: { platforms: ["instagram"], slidePlatforms: [], pinBoard: null, priorityTopics: null } });
    expect(ticked(html)).toEqual([]);
    expect(html).toContain(SOCIAL_READY_COPY.en.pick);
  });

  it("with the switch off, as before: every connected network when none of the chosen ones can be used", () => {
    const off = { x: { available: false, reason: "disabled" }, instagramAudio: { available: false, reason: "not_configured" }, linkedin: { connected: false, target: null }, formats: { formatsV2: false, pinterestAlt: false } };
    const html = auto({ accounts: [account("facebook"), account("youtube")], settings: { platforms: ["instagram"], slidePlatforms: [], pinBoard: null, priorityTopics: null }, publishing: off });
    expect(ticked(html)).toEqual(["Facebook", "YouTube Shorts"]);
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Publish now/);
    expect(html).not.toContain(SOCIAL_READY_COPY.en.pick);
    const slides = auto({ idea: { ...carousel, platforms: [] }, accounts: [account("facebook")], settings: { platforms: ["instagram"], slidePlatforms: [], pinBoard: null, priorityTopics: null }, publishing: off });
    expect(ticked(slides)).toEqual(["Facebook"]);
  });

  it("Pinterest alone when the Pin is published from its tab", () => {
    const html = auto({ only: "pinterest", accounts: [account("instagram"), account("pinterest", { board: "Social" })], settings: { platforms: ["instagram"], slidePlatforms: [], pinBoard: null, priorityTopics: null }, pin: pin({ connected: true, board: "Social" }) });
    expect(ticked(html)).toEqual(["Pinterest"]);
    expect(html).not.toContain(SOCIAL_READY_COPY.en.pick);
  });

  it("holds Publish while the alt text has a link in it", () => {
    const view = (alt: string) => auto({ only: "pinterest", accounts: [account("pinterest", { board: "Social" })], pin: pin({ connected: true, board: "Social", alt }) });
    const publish = /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*Publish now/;
    expect(view("see https://example.com")).toMatch(publish);
    expect(view("A bright kitchen")).not.toMatch(publish);
  });
});

describe("why slides came back", () => {
  it.each(LOCALES)("is said in the window, whatever way to publish is open, in %s", (locale) => {
    for (const code of ["slides_no_tiktok", "slides_no_network", "unconfirmed"] as const) {
      expect(render(locale, { ...idea, error: code } as IdeaView)).toContain(escaped(SOCIAL_READY_COPY[locale].notes[code]));
    }
  });
});
