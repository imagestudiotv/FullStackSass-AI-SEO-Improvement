import { createElement, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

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
vi.mock("@/lib/club/profile-actions", () => ({ saveProfileEditAction: vi.fn() }));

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
  initial: { businessName: "First Shop", handle: "first-shop", description: "First tagline", about: "First about", websiteUrl: "https://first.example", category: "Bakery", country: "Italy", email: "hello@first.example", links: "https://first.example/blog" },
};
const SECOND = {
  profileId: "22222222-2222-4222-8222-222222222222",
  initial: { businessName: "Second Studio", handle: "second-studio", description: "Second tagline", about: "Second about", websiteUrl: "https://second.example", category: "Photography", country: "Spain", email: "", links: "" },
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
