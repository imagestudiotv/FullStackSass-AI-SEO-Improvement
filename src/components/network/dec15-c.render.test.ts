import { readFileSync } from "node:fs";
import path from "node:path";

import { createElement, useRef } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { countryLabel, WORLDWIDE } from "@/lib/club/countries";
import { absoluteShareUrl, shareChannelUrl, shareEmbedCode } from "@/lib/club/post-rules";
import { LOCALES } from "@/lib/i18n/config";
import { DEC12_NETWORK_COPY } from "@/lib/i18n/dec12-s3";
import { DEC15_NETWORK_COPY } from "@/lib/i18n/dec15-c";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { FEED_COPY } from "@/lib/i18n/network-feed";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";

/**
 * The 15 Dec 2026 live test of the Network (www.repget.com): the photo limit's toast, the
 * profile's Share address and its phone button, Edit profile's silent Save, and the nits
 * (hidden profile's composer, owner's empty activity, duplicate hashtags, page-name example,
 * Back to top on phones).
 */

vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children: React.ReactNode; [key: string]: unknown }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/network" }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/db", () => ({ db: {}, isDatabaseConfigured: () => false }));
vi.mock("@/lib/club/actions", () => ({ setProfileVisibilityAction: vi.fn() }));
vi.mock("@/lib/club/feed-actions", () => ({}));
vi.mock("@/lib/club/profile-actions", () => ({ saveProfileEditAction: vi.fn(), repositionProfileImageAction: vi.fn(), resetProfileImageAction: vi.fn() }));
vi.mock("./photo-compress", () => ({ compressPhoto: vi.fn(), uploadPostPhoto: vi.fn() }));

import { tooManyPhotos, usePhotoDraft, type PhotoProblem } from "./compose-photos";
import { Composer } from "./composer";
import { chipTopics } from "./post-card";
import { ProfileForm, type ProfileFormCopy } from "./profile-form";
import { backToTopShown } from "./shell-widgets";

describe("BUG 1: the photo limit's toast", () => {
  it("names the real limit with the right plural in all six languages", () => {
    const one = Object.fromEntries(LOCALES.map((locale) => [locale, tooManyPhotos(DEC12_NETWORK_COPY[locale].photos.tooMany, 1)]));
    const ten = Object.fromEntries(LOCALES.map((locale) => [locale, tooManyPhotos(DEC12_NETWORK_COPY[locale].photos.tooMany, 10)]));
    expect(one.en).toBe("A post can have 1 photo.");
    expect(ten.en).toBe("A post can have up to 10 photos.");
    expect(ten.es).toBe("Una publicación puede tener hasta 10 fotos.");
    expect(ten.fr).toBe("Une publication peut contenir jusqu'à 10 photos.");
    expect(ten.it).toBe("Un post può avere fino a 10 foto.");
    expect(ten.de).toBe("Ein Beitrag kann bis zu 10 Fotos haben.");
    expect(ten.ro).toBe("O postare poate avea cel mult 10 fotografii.");
    expect(tooManyPhotos(DEC12_NETWORK_COPY.ro.photos.tooMany, 20)).toBe("O postare poate avea cel mult 20 de fotografii.");
    for (const locale of LOCALES) {
      expect(one[locale]).not.toContain("|");
      expect(one[locale]).not.toMatch(/\b1 (photos|fotos|Fotos)\b/);
      expect(ten[locale]).toContain("10");
    }
  });

  it("reports the limit the files were checked against, not the one the composer opened with", () => {
    const problems: [PhotoProblem, number | undefined][] = [];
    let added = false;
    function Harness() {
      // The composer opens with a limit of 1; the starter bar's 11 photos are added once the switch's 10 arrives.
      const draft = usePhotoDraft({ initial: [], max: 1, uploadAs: null, onProblem: (problem, max) => problems.push([problem, max]) });
      const once = useRef(false);
      if (!once.current && !added) {
        once.current = true;
        added = true;
        draft.add(Array.from({ length: 11 }, (_, i) => new File([new Uint8Array([1])], `p${i}.jpg`, { type: "image/jpeg" })), 10);
      }
      return createElement("span", null, String(draft.tiles.length));
    }
    const html = renderToStaticMarkup(createElement(Harness));
    expect(problems).toEqual([["tooMany", 10]]);
    expect(html).toContain("10");
  });
});

describe("BUG 2: the profile's Share gets an absolute address", () => {
  it("makes a site path absolute and keeps an absolute one", () => {
    expect(absoluteShareUrl("/@repget-2")).toBe("https://www.repget.com/@repget-2");
    expect(absoluteShareUrl("/it/@repget-2")).toBe("https://www.repget.com/it/@repget-2");
    expect(absoluteShareUrl("@repget-2")).toBe("https://www.repget.com/@repget-2");
    expect(absoluteShareUrl("https://www.repget.com/post/1")).toBe("https://www.repget.com/post/1");
  });

  it("gives LinkedIn, Facebook, X, WhatsApp and the embed a working address", () => {
    const url = absoluteShareUrl("/@repget-2");
    expect(shareChannelUrl("linkedin", url, "Hi", "s")).toBe("https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fwww.repget.com%2F%40repget-2");
    expect(shareChannelUrl("facebook", url, "Hi", "s")).toContain("u=https%3A%2F%2Fwww.repget.com%2F%40repget-2");
    expect(shareChannelUrl("x", url, "Hi", "s")).toContain("url=https%3A%2F%2Fwww.repget.com%2F%40repget-2");
    expect(shareChannelUrl("whatsapp", url, "Hi", "s")).toContain(encodeURIComponent("https://www.repget.com/@repget-2"));
    expect(shareEmbedCode({ url, name: "RepGet", text: "x", kind: "profile", onNetwork: "on", viewLabel: "View" })).toContain('href="https://www.repget.com/@repget-2"');
  });

  it("the profile page hands Share the absolute address and keeps `here` for navigation", () => {
    const source = readFileSync(path.join(__dirname, "profile-page.tsx"), "utf8");
    expect(source).toContain("<ShareMenu url={absoluteShareUrl(here)}");
    expect(source).not.toMatch(/<ShareMenu url=\{here\}/);
  });
});

describe("BUG 3: Share on phones", () => {
  it("keeps Share in the phone's icon row; Copy link steps aside for it (Share's menu starts with Copy link)", () => {
    const css = readFileSync(path.join(__dirname, "network-dec12.css"), "utf8");
    const phone = css.slice(css.indexOf("@media(max-width:767px){"), css.indexOf("@media(max-width:360px){"));
    expect(phone).not.toContain(".profile-share-btn{display:none}");
    expect(phone).toContain(".profile-actions .profile-copy-btn{display:none}");
    expect(css).not.toContain(".profile-share-btn{display:none}");
  });
});

describe("BUG 4: Edit profile without a country", () => {
  const copy: ProfileFormCopy = {
    ...PROFILE_COPY.en.edit,
    handle: NETWORK_COPY.en.edit.handle,
    save: NETWORK_COPY.en.edit.save,
    saved: NETWORK_COPY.en.edit.saved,
    hide: NETWORK_COPY.en.edit.hide,
    show: NETWORK_COPY.en.edit.show,
    generic: PROFILE_COPY.en.common.generic,
  };
  const props = {
    profileId: "11111111-1111-4111-8111-111111111111",
    initial: { businessName: "Shop", handle: "shop", description: "Tagline", about: "", websiteUrl: "", category: "Bakery", country: "", email: "" },
    visible: true,
    copy,
    extra: DEC12_NETWORK_COPY.en,
  };

  it("starts the empty country at Worldwide, as the public page shows it", () => {
    const html = renderToStaticMarkup(createElement(ProfileForm, props));
    expect(html).toMatch(/<input id="f-country"[^>]*name="country" value="Worldwide"/);
  });

  it("keeps a country that is set", () => {
    const html = renderToStaticMarkup(createElement(ProfileForm, { ...props, initial: { ...props.initial, country: "Italy" } }));
    expect(html).toMatch(/<input id="f-country"[^>]*name="country" value="Italy"/);
  });

  it("leaves the checks to the form's own words, not the browser's silent ones", () => {
    const html = renderToStaticMarkup(createElement(ProfileForm, props));
    expect(html).toMatch(/<form[^>]*noValidate=""|<form[^>]*novalidate=""/i);
  });

  it("shows a stored Worldwide in the page's language", () => {
    expect(countryLabel("", "Weltweit")).toBe("Weltweit");
    expect(countryLabel(null, "Weltweit")).toBe("Weltweit");
    expect(countryLabel(WORLDWIDE, "Weltweit")).toBe("Weltweit");
    expect(countryLabel("Italy", "Weltweit")).toBe("Italy");
  });
});

describe("Nit a: a hidden profile's composer says so up front", () => {
  const author = { id: "11111111-1111-4111-8111-111111111111", name: "Shop", handle: "shop", logoUrl: null };
  const join = { signUp: "/sign-up", signIn: "/sign-in" };

  it("shows the notice and where to show the profile", () => {
    const html = renderToStaticMarkup(
      createElement(Composer, { locale: "en", author, visitor: false, join, hidden: { text: FEED_COPY.en.composer.errors.hidden, action: NETWORK_COPY.en.edit.show, href: "/network/profile?id=1" } }),
    );
    expect(html).toContain("composer-hidden-note");
    expect(html).toContain(FEED_COPY.en.composer.errors.hidden);
    expect(html).toContain('href="/network/profile?id=1"');
    expect(html).toContain(NETWORK_COPY.en.edit.show);
  });

  it("shows nothing extra for a visible profile", () => {
    const html = renderToStaticMarkup(createElement(Composer, { locale: "en", author, visitor: false, join }));
    expect(html).not.toContain("composer-hidden-note");
  });
});

describe("Nit b: the owner's empty Recent activity", () => {
  it("has its own words in all six languages", () => {
    for (const locale of LOCALES) {
      const text = DEC15_NETWORK_COPY[locale].profile.ownerNoPosts;
      expect(text.length).toBeGreaterThan(20);
      expect(text).not.toBe(PROFILE_COPY[locale].activity.noPostsFollow);
      if (locale !== "en") expect(text).not.toBe(DEC15_NETWORK_COPY.en.profile.ownerNoPosts);
    }
    const source = readFileSync(path.join(__dirname, "profile-page.tsx"), "utf8");
    expect(source).toContain("owner ? DEC15_NETWORK_COPY[locale].profile.ownerNoPosts : pcopy.activity.noPostsFollow");
  });
});

describe("Nit d: hashtags are not shown twice", () => {
  const tags = "#RepGet #BusinessGrowth #SEO";
  it("no chips when the whole text (with its linked hashtags) shows", () => {
    expect(chipTopics(`Growing with RepGet.\n\n${tags}`, { background: false, full: false })).toEqual([]);
    expect(chipTopics(`${"word ".repeat(80)}\n${tags}`, { background: false, full: true })).toEqual([]);
  });

  it("chips for the hashtags hidden behind See more, and all of them under a background card", () => {
    const long = `#Intro ${"word ".repeat(80)}\n${tags}`;
    expect(chipTopics(long, { background: false, full: false })).toEqual(["RepGet", "BusinessGrowth", "SEO"]);
    expect(chipTopics(`Hello ${tags}`, { background: true, full: false })).toEqual(["RepGet", "BusinessGrowth", "SEO"]);
  });
});

describe("Nit e: a neutral page-name example", () => {
  it("no longer suggests Image Studio's film production", () => {
    for (const locale of LOCALES) expect(DEC12_NETWORK_COPY[locale].links.pageNamePh).not.toMatch(/film|vídeo|vidéo|video|Video/i);
  });
});

describe("Nit f: Back to top on phones", () => {
  it("shows on a computer from 350px", () => {
    expect(backToTopShown(200, 100, false, false)).toBe(false);
    expect(backToTopShown(400, 300, false, false)).toBe(true);
  });

  it("on a phone shows while scrolling back up and steps aside while reading on", () => {
    expect(backToTopShown(800, 700, true, false)).toBe(false);
    expect(backToTopShown(700, 800, true, false)).toBe(true);
    expect(backToTopShown(701, 700, true, true)).toBe(true);
    expect(backToTopShown(760, 700, true, true)).toBe(false);
    expect(backToTopShown(300, 800, true, true)).toBe(false);
  });
});
