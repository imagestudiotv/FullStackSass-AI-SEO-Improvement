import { createElement, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { DEC12_NETWORK_COPY } from "@/lib/i18n/dec12-s3";
import { NETWORK_PROFILE_DEC17_COPY } from "@/lib/i18n/dec17-network-profile";
import { NETWORK_SEARCH_COPY } from "@/lib/i18n/dec17-network-search";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";

/**
 * 8 Dec: an owner of several profiles opened /network/profile, picked the
 * second profile (?id=, a client navigation) and the header changed but every
 * field still showed the first profile's values - Save would have written them
 * into the second profile. The form is now keyed by its profile id, so a new
 * id mounts fresh fields seeded from that profile (React remounts on a key
 * change), while the same id (router.refresh after a save) keeps the edits.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/db", () => ({ db: {}, isDatabaseConfigured: () => false }));
vi.mock("@/lib/club/actions", () => ({ setProfileVisibilityAction: vi.fn() }));
vi.mock("@/lib/club/profile-actions", () => ({ saveProfileEditAction: vi.fn(), repositionProfileImageAction: vi.fn(), resetProfileImageAction: vi.fn() }));

import { ProfileForm, type ProfileFormCopy } from "./profile-form";

const copy: ProfileFormCopy = {
  ...PROFILE_COPY.en.edit,
  handle: NETWORK_COPY.en.edit.handle,
  save: NETWORK_COPY.en.edit.save,
  saved: NETWORK_COPY.en.edit.saved,
  hide: NETWORK_COPY.en.edit.hide,
  show: NETWORK_COPY.en.edit.show,
  generic: PROFILE_COPY.en.common.generic,
};

const FIRST = {
  profileId: "11111111-1111-4111-8111-111111111111",
  initial: { businessName: "First Shop", handle: "first-shop", description: "First tagline", about: "First about", websiteUrl: "https://first.example", category: "Bakery", country: "Italy", email: "hello@first.example" },
  links: [{ label: "Blog", url: "https://first.example/blog" }],
};
const SECOND = {
  profileId: "22222222-2222-4222-8222-222222222222",
  initial: { businessName: "Second Studio", handle: "second-studio", description: "Second tagline", about: "Second about", websiteUrl: "https://second.example", category: "Photography", country: "Spain", email: "" },
  links: [],
};

function form(profile: typeof FIRST) {
  return ProfileForm({ ...profile, visible: true, copy });
}

describe("ProfileForm with several profiles", () => {
  it("keys its fields by the profile id, so switching profiles remounts them", () => {
    const first = form(FIRST);
    const second = form(SECOND);
    expect(isValidElement(first) && isValidElement(second)).toBe(true);
    expect(first.key).toBe(FIRST.profileId);
    expect(second.key).toBe(SECOND.profileId);
    expect(first.type).toBe(second.type);
    // Same profile again (router.refresh after a save): same key, the edits are kept.
    expect(form(FIRST).key).toBe(first.key);
  });

  it("shows the chosen profile's own values, not another profile's", () => {
    const html = renderToStaticMarkup(createElement(ProfileForm, { ...SECOND, visible: true, copy }));
    expect(html).toContain('value="Second Studio"');
    expect(html).toContain('value="second-studio"');
    expect(html).toContain('value="Photography"');
    expect(html).toContain("Second about");
    expect(html).not.toContain("First Shop");
    expect(html).not.toContain("first-shop");
    expect(html).not.toContain("hello@first.example");
  });
});

describe("Edit profile's links and pictures (12 Dec 2026)", () => {
  const props = {
    ...FIRST,
    links: [
      { label: "Film production", url: "https://first.example/film-production" },
      { label: "Blog", url: "https://first.example/blog" },
    ],
    socials: { instagram: "https://instagram.com/first" },
    visible: true,
    copy,
    extra: DEC12_NETWORK_COPY.en,
  };

  it("splits website pages (name + address rows) from the social network links", () => {
    const html = renderToStaticMarkup(createElement(ProfileForm, props));
    expect(html).toContain('role="tablist"');
    expect(html).toContain("Additional website pages");
    expect(html).toContain("Social network links");
    expect(html).toContain('value="Film production"');
    expect(html).toContain('value="https://first.example/film-production"');
    expect(html).toContain('value="https://instagram.com/first"');
    for (const label of ["Bluesky", "Threads", "Instagram"]) expect(html).toContain(label);
    // Free: 4 links with the website - 1 for the website, 2 pages, 1 left.
    expect(html).toContain("1 left");
    // No old "Label | URL" text box.
    expect(html).not.toContain('id="f-links"');
  });

  it("ticks what the business is open to, when the page gives it (16 Dec 2026)", () => {
    expect(renderToStaticMarkup(createElement(ProfileForm, props))).not.toContain("n17-open-to");
    const openTo = { values: ["partnerships" as const], ...NETWORK_PROFILE_DEC17_COPY.en.openTo, options: NETWORK_SEARCH_COPY.en.intents };
    const html = renderToStaticMarkup(createElement(ProfileForm, { ...props, openTo }));
    const part = /<fieldset class="n17-open-to">[\s\S]*?<\/fieldset>/.exec(html)?.[0] ?? "";
    expect(part).toContain("<legend>Open to</legend>");
    expect(part.match(/type="checkbox"/g)).toHaveLength(5);
    expect(part.match(/checked=""/g)).toHaveLength(1);
    expect(part).toMatch(/checked=""\/><span>Partnerships/);
  });

  it("allows 8 on Pro and says when the limit is reached", () => {
    expect(renderToStaticMarkup(createElement(ProfileForm, { ...props, pro: true }))).toContain("5 left");
    const full = renderToStaticMarkup(createElement(ProfileForm, { ...props, links: [1, 2, 3].map((n) => ({ label: `P${n}`, url: `https://first.example/p${n}` })) }));
    expect(full).toContain("rgn-limit-full");
  });

  it("has the logo and cover with the reframe editor when the page gives them", () => {
    const none = renderToStaticMarkup(createElement(ProfileForm, props));
    expect(none).not.toContain("rgn-profile-images");
    const html = renderToStaticMarkup(
      createElement(ProfileForm, {
        ...props,
        images: { logoUrl: "https://cdn.example/logo.webp", coverUrl: null, logoSource: { url: "https://cdn.example/logo-original.webp", crop: null }, coverSource: null },
      }),
    );
    expect(html).toContain('<fieldset class="rgn-profile-images">');
    expect(html).toContain("Logo and cover");
    expect(html).toContain('src="https://cdn.example/logo.webp"');
    expect(html).toContain("Reposition");
    expect(html).toContain("No image yet");
  });

  it("offers Reposition only for a picture that can be reframed (one in the profile's own folder)", () => {
    const html = renderToStaticMarkup(createElement(ProfileForm, { ...props, images: { logoUrl: "https://cdn.example/team-logo.png", coverUrl: null, logoSource: null, coverSource: null } }));
    expect(html).toContain('src="https://cdn.example/team-logo.png"');
    expect(html).not.toContain("Reposition");
  });
});
