import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { LOCALES } from "@/lib/i18n/config";
import { NETWORK_SHARE_COPY } from "@/lib/i18n/dec22-network-share";
import { format } from "@/lib/i18n/format";

/**
 * "RepGet Network" in Review & publish (client, 22 Dec 2026): the button on
 * a website with a Network profile, "Posted" with a link once it is there,
 * "Join RepGet Network" without a profile, and the one-photo note for slides.
 */

vi.mock("@/lib/video/network-actions", () => ({ videoNetworkState: vi.fn(), shareVideoToNetwork: vi.fn() }));
vi.mock("@/lib/social/network-actions", () => ({ socialNetworkState: vi.fn(), shareSocialToNetwork: vi.fn() }));

import { networkShareError, NetworkShareView } from "./network-share-card";

const base = { carousel: false, canEdit: true, pending: false, error: null, trimmed: 0, onShare: () => undefined };
const profile = { name: "Sunny Bakery", handle: "sunny-bakery" };

describe("NetworkShareView", () => {
  it.each(LOCALES)("offers the post button with the profile's name (%s)", (locale) => {
    const copy = NETWORK_SHARE_COPY[locale];
    const html = renderToStaticMarkup(createElement(NetworkShareView, { ...base, copy, state: { profile, shared: null, multiPhoto: true } }));
    expect(html).toContain(copy.post);
    expect(html).toContain(format(copy.body, { name: "Sunny Bakery" }).replace(/'/g, "&#x27;"));
    expect(html).not.toContain(copy.firstSlideOnly);
  });

  it.each(LOCALES)("says it is posted and links the post (%s)", (locale) => {
    const copy = NETWORK_SHARE_COPY[locale];
    const html = renderToStaticMarkup(createElement(NetworkShareView, { ...base, copy, trimmed: 2, state: { profile, shared: { postId: "p-1" }, multiPhoto: false } }));
    expect(html).toContain(copy.posted);
    expect(html).toContain('href="/post/p-1"');
    expect(html).not.toContain(copy.post + "<");
    expect(html).toContain(format(copy.trimmed, { count: 2 }).replace(/'/g, "&#x27;"));
  });

  it.each(LOCALES)("without a profile shows only Join RepGet Network (%s)", (locale) => {
    const copy = NETWORK_SHARE_COPY[locale];
    const html = renderToStaticMarkup(createElement(NetworkShareView, { ...base, copy, state: { profile: null, shared: null, multiPhoto: true } }));
    expect(html).toContain('href="/network/profile"');
    expect(html).toContain(copy.join);
    expect(html).not.toContain(copy.post);
  });

  it("tells slides go as one photo while the multi-photo switch is off", () => {
    const copy = NETWORK_SHARE_COPY.en;
    const off = renderToStaticMarkup(createElement(NetworkShareView, { ...base, copy, carousel: true, state: { profile, shared: null, multiPhoto: false } }));
    expect(off).toContain(copy.firstSlideOnly);
    const on = renderToStaticMarkup(createElement(NetworkShareView, { ...base, copy, carousel: true, state: { profile, shared: null, multiPhoto: true } }));
    expect(on).not.toContain(copy.firstSlideOnly);
  });

  it("hides the button from someone who may only view", () => {
    const copy = NETWORK_SHARE_COPY.en;
    const html = renderToStaticMarkup(createElement(NetworkShareView, { ...base, copy, canEdit: false, state: { profile, shared: null, multiPhoto: true } }));
    expect(html).not.toContain(copy.post);
  });

  it("names every refusal in words", () => {
    const copy = NETWORK_SHARE_COPY.en;
    expect(networkShareError(copy, "rate")).toBe(copy.errors.rate);
    expect(networkShareError(copy, "view_only")).toBe(copy.errors.generic);
    expect(networkShareError(copy, null)).toBe(copy.errors.generic);
  });
});
