import { describe, expect, it } from "vitest";

import { findLinks, linkHref, POST_TEXT_LINK_REL, textPieces } from "./linkify";
import { linkFollowed, profileLinkRel } from "./links";
import { isListedProfile, PLATFORM_HOST_PATTERN } from "./listing";
import { checkPostContent, cleanPostImages, editedImagesAllowed, fitWithin, frameAround, galleryLayout, NETWORK_POST_MAX_IMAGES, postTopics, previewCut, singleRatio } from "./post-rules";
import { clampCrop, CROP_ASPECT, cleanCrop, cropZoom, defaultCrop, MAX_ZOOM, moveCrop, reframeSource, shownBand, zoomCrop } from "./profile-crop";
import { LIVE_MEMBERSHIP_STATUSES, membershipLive, PRO_PAID_STATUSES } from "./pro-rules";
import { cleanProfileLinks, onWebsite, pageNameFromUrl, parseOtherLinks, shortLinkPath, socialKeyFor, SOCIAL_PLATFORMS, splitPastedUrls } from "./socials";

/** Daniel's 12 Dec 2026 Network ticket: the pure rules. */

describe("links in post text", () => {
  const hrefs = (text: string) => findLinks(text).map((link) => link.href);

  it("finds http(s) links, www. and bare domains", () => {
    expect(hrefs("See https://example.com/page?x=1 now")).toEqual(["https://example.com/page?x=1"]);
    expect(hrefs("Visit www.example.org today")).toEqual(["https://www.example.org/"]);
    expect(hrefs("our site imagestudio.com/film-production is new")).toEqual(["https://imagestudio.com/film-production"]);
    expect(findLinks("x https://a.io y")[0]).toMatchObject({ start: 2, end: 14, text: "https://a.io" });
  });

  it("leaves trailing punctuation and closing brackets out", () => {
    expect(hrefs("Read https://example.com/a.")).toEqual(["https://example.com/a"]);
    expect(hrefs("(see https://example.com/b), then")).toEqual(["https://example.com/b"]);
    expect(hrefs("Wow https://example.com/c!?")).toEqual(["https://example.com/c"]);
    expect(hrefs("https://en.wikipedia.org/wiki/Foo_(bar) is it")).toEqual(["https://en.wikipedia.org/wiki/Foo_(bar)"]);
  });

  it("never links javascript:, emails or plain words", () => {
    expect(hrefs("javascript:alert(1)")).toEqual([]);
    expect(linkHref("javascript:alert(1)")).toBeNull();
    expect(linkHref("data:text/html,hi")).toBeNull();
    expect(hrefs("mail me at someone@example.com")).toEqual([]);
    expect(hrefs("version 1.5 and e.g. this")).toEqual([]);
    expect(linkHref("https://user:pass@example.com")).toBeNull();
  });

  it("keeps hashtags, but not a #part of a link", () => {
    const pieces = textPieces("New #launch at https://example.com/#pricing");
    expect(pieces.filter((piece) => piece.kind === "tag").map((piece) => (piece.kind === "tag" ? piece.topic : ""))).toEqual(["launch"]);
    expect(pieces.filter((piece) => piece.kind === "link")).toHaveLength(1);
    expect(postTopics("Go to https://example.com/#offer #Sale")).toEqual(["Sale"]);
    expect(POST_TEXT_LINK_REL).toBe("nofollow ugc noopener noreferrer");
  });

  it("joins the pieces back into the same text", () => {
    const text = "Hi #one, see www.a.com and https://b.org/x. Bye";
    expect(
      textPieces(text)
        .map((piece) => (piece.kind === "tag" ? `#${piece.topic}` : piece.text))
        .join(""),
    ).toBe(text);
  });

  it('"See more" never cuts inside a link', () => {
    const text = `${"word ".repeat(46)}https://example.com/a-very-long-page-address-that-crosses-the-cut-point ${"more ".repeat(20)}`;
    const cut = previewCut(text)!;
    const link = findLinks(text)[0];
    expect(cut <= link.start || cut >= link.end).toBe(true);
  });
});

describe("post photos", () => {
  it("allows up to 10 photos, the first one is the post's image", () => {
    expect(NETWORK_POST_MAX_IMAGES).toBe(10);
    const images = Array.from({ length: 3 }, (_, i) => ({ url: `https://s/p${i}.webp`, thumbUrl: `https://s/t${i}.webp`, width: 1600, height: 900, alt: i === 0 ? " A\nphoto " : "" }));
    const result = checkPostContent({ body: "", images });
    expect(result).toMatchObject({ ok: true, content: { imageUrl: "https://s/p0.webp" } });
    if (result.ok) expect(result.content.images[0]).toEqual({ url: "https://s/p0.webp", thumbUrl: "https://s/t0.webp", width: 1600, height: 900, alt: "A photo" });
    const eleven = Array.from({ length: 11 }, (_, i) => ({ url: `https://s/p${i}.webp`, thumbUrl: null, width: null, height: null, alt: null }));
    expect(checkPostContent({ body: "x", images: eleven })).toEqual({ ok: false, error: "media" });
  });

  it("cleans the photo list", () => {
    expect(cleanPostImages(undefined)).toEqual([]);
    expect(cleanPostImages("nope")).toBeNull();
    expect(cleanPostImages([{ url: "javascript:alert(1)" }])).toBeNull();
    expect(cleanPostImages([{ url: "https://s/a.webp", width: -3, height: "x" }])).toEqual([{ url: "https://s/a.webp", thumbUrl: null, width: null, height: null, alt: null }]);
    expect(cleanPostImages([{ url: "https://s/a.webp" }, { url: "https://s/b.webp" }], 1)).toBeNull();
  });

  it("lets an edit keep a post's own photos past the limit (switch turned off later), but add none while over it", () => {
    const photo = (n: number) => ({ url: `https://s/p${n}.webp`, thumbUrl: null, width: null, height: null, alt: null });
    const stored = [0, 1, 2].map((n) => `https://s/p${n}.webp`);
    // Switch off (limit 1): the 3-photo post can be saved as it is, reordered or with one removed...
    expect(editedImagesAllowed([photo(0), photo(1), photo(2)], 1, stored)).toBe(true);
    expect(editedImagesAllowed([photo(2), photo(0)], 1, stored)).toBe(true);
    // ...but not with a new photo past the limit, nor with more than it had.
    expect(editedImagesAllowed([photo(0), photo(9)], 1, stored)).toBe(false);
    expect(editedImagesAllowed([photo(0), photo(1), photo(2), photo(2)], 1, stored)).toBe(false);
    // Within the limit anything goes (a new single photo), and a new post has no stored photos.
    expect(editedImagesAllowed([photo(9)], 1, stored)).toBe(true);
    expect(editedImagesAllowed([photo(0), photo(1)], 1, [])).toBe(false);
    expect(editedImagesAllowed([photo(0), photo(1)], 10, [])).toBe(true);
  });

  it("lays out 1, 2, 3 and 4+ photos", () => {
    expect(galleryLayout(0).kind).toBe("none");
    expect(galleryLayout(1)).toEqual({ kind: "single", shown: 1, more: 0 });
    expect(galleryLayout(2)).toEqual({ kind: "pair", shown: 2, more: 0 });
    expect(galleryLayout(3)).toEqual({ kind: "trio", shown: 3, more: 0 });
    expect(galleryLayout(4)).toEqual({ kind: "grid", shown: 4, more: 0 });
    expect(galleryLayout(7)).toEqual({ kind: "grid", shown: 4, more: 3 });
  });

  it("keeps one photo's own shape, however tall or wide (16 Dec 2026)", () => {
    expect(singleRatio(1600, 900)).toBeCloseTo(16 / 9);
    expect(singleRatio(900, 1600)).toBeCloseTo(9 / 16);
    expect(singleRatio(3000, 1000)).toBeCloseTo(3);
    expect(singleRatio(null, null)).toBeCloseTo(4 / 3);
  });

  it("scales within a longest side, never up", () => {
    expect(fitWithin(4000, 3000, 2048)).toEqual({ width: 2048, height: 1536 });
    expect(fitWithin(800, 600, 2048)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(0, 600, 2048)).toEqual({ width: 0, height: 0 });
    // A video's own cover: whole, on a frame of the video's shape.
    expect(frameAround(1600, 900, 16 / 9, 2048)).toEqual({ width: 1600, height: 900, x: 0, y: 0, w: 1600, h: 900 });
    expect(frameAround(900, 900, 16 / 9, 2048)).toEqual({ width: 1600, height: 900, x: 350, y: 0, w: 900, h: 900 });
    expect(frameAround(4000, 1000, 1, 2000)).toEqual({ width: 2000, height: 2000, x: 0, y: 750, w: 2000, h: 500 });
  });
});

describe("profile links: website pages and social networks", () => {
  it("names a page from its address", () => {
    expect(pageNameFromUrl("https://imagestudio.com/film-production")).toBe("Film production");
    expect(pageNameFromUrl("https://imagestudio.com/services/photo_retouching.html")).toBe("Photo retouching");
    expect(pageNameFromUrl("https://www.imagestudio.com/")).toBe("imagestudio.com");
  });

  it("splits pasted addresses, one or many per line", () => {
    expect(splitPastedUrls("https://a.com/x\nhttps://a.com/y, a.com/z")).toEqual(["https://a.com/x", "https://a.com/y", "https://a.com/z"]);
    expect(splitPastedUrls("just words")).toEqual([]);
  });

  it("takes plain addresses in the old text box (the bare-URL error)", () => {
    const result = parseOtherLinks("https://imagestudio.com/film-production\nhttps://imagestudio.com/video-editing", { hasWebsite: true, pro: false });
    expect(result).toEqual({
      ok: true,
      links: [
        { label: "Film production", url: "https://imagestudio.com/film-production" },
        { label: "Video editing", url: "https://imagestudio.com/video-editing" },
      ],
      socials: {},
    });
    expect(parseOtherLinks("Portfolio | https://a.com/p", { hasWebsite: false, pro: false })).toMatchObject({ ok: true, links: [{ label: "Portfolio", url: "https://a.com/p" }] });
    expect(parseOtherLinks("not a link at all", { hasWebsite: false, pro: false })).toEqual({ ok: false, error: "format" });
  });

  it("counts the website as one of 4 (Free) or 8 (Pro) links", () => {
    const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ label: "", url: `https://a.com/p${i}` }));
    expect(cleanProfileLinks(rows(3), { hasWebsite: true, pro: false }).ok).toBe(true);
    expect(cleanProfileLinks(rows(4), { hasWebsite: true, pro: false })).toEqual({ ok: false, error: "limit", limit: 4 });
    expect(cleanProfileLinks(rows(7), { hasWebsite: true, pro: true }).ok).toBe(true);
    expect(cleanProfileLinks(rows(8), { hasWebsite: true, pro: true })).toEqual({ ok: false, error: "limit", limit: 8 });
  });

  it("skips empty rows, names unnamed ones and points at a bad address", () => {
    expect(cleanProfileLinks([{ label: "", url: "" }, { label: "", url: "https://a.com/about-us" }], { hasWebsite: false, pro: false })).toMatchObject({ ok: true, links: [{ label: "About us", url: "https://a.com/about-us" }] });
    expect(cleanProfileLinks([{ label: "Ok", url: "https://a.com" }, { label: "Bad", url: "javascript:alert(1)" }], { hasWebsite: false, pro: false })).toEqual({ ok: false, error: "url", index: 1 });
  });

  it("moves a social network address into its empty social field", () => {
    const result = cleanProfileLinks([{ label: "", url: "https://www.instagram.com/brand" }], { hasWebsite: true, pro: false, socials: {} });
    expect(result).toMatchObject({ ok: true, links: [], socials: { instagram: "https://www.instagram.com/brand" } });
  });

  it("has Bluesky and Threads", () => {
    const keys = SOCIAL_PLATFORMS.map((platform) => platform.key);
    expect(keys).toContain("bluesky");
    expect(keys).toContain("threads");
    expect(socialKeyFor("https://bsky.app/profile/brand.bsky.social")).toBe("bluesky");
  });

  it("shows a short path and knows the profile's own website", () => {
    expect(onWebsite("https://www.imagestudio.com/film", "https://imagestudio.com")).toBe(true);
    expect(onWebsite("https://shop.imagestudio.com/a", "imagestudio.com")).toBe(false);
    expect(onWebsite("https://shop.imagestudio.com/a", "https://imagestudio.com")).toBe(true);
    expect(onWebsite("https://other.com/a", "https://imagestudio.com")).toBe(false);
    expect(shortLinkPath("https://imagestudio.com/film-production/", "https://imagestudio.com")).toBe("/film-production");
    expect(shortLinkPath("https://other.com/page", "https://imagestudio.com")).toBe("other.com/page");
    const long = shortLinkPath(`https://imagestudio.com/${"x".repeat(80)}`, "https://imagestudio.com", 34);
    expect(long.length).toBe(34);
    expect(long).toContain("…");
  });
});

describe("dofollow for RepGet's own profiles", () => {
  it("follows RepGet's host and team profiles, whatever their own state", () => {
    expect(linkFollowed(false, "https://www.repget.com", false)).toBe(true);
    expect(linkFollowed(false, "https://imagestudio.com", true)).toBe(true);
    expect(linkFollowed(false, "https://imagestudio.com", false)).toBe(false);
    expect(profileLinkRel(false, "https://imagestudio.com", true)).toBeUndefined();
    expect(profileLinkRel(false, "https://imagestudio.com", false)).toBe("nofollow ugc noopener");
  });

  it("lets Admin's Force-nofollow switch win over the profile's state and the team exception, never over RepGet itself", () => {
    expect(linkFollowed(true, "https://imagestudio.com", false, true)).toBe(false);
    expect(linkFollowed(false, "https://author.example", true, true)).toBe(false);
    expect(profileLinkRel(false, "https://author.example", true, true)).toBe("nofollow ugc noopener");
    expect(linkFollowed(false, "https://www.repget.com/blog", true, true)).toBe(true);
    expect(linkFollowed(true, "https://imagestudio.com", false, false)).toBe(true);
  });
});

describe("business badge / Pro: paid only", () => {
  const now = new Date("2026-12-12T12:00:00Z");
  it("never counts a trial", () => {
    expect(PRO_PAID_STATUSES).toEqual(["active", "past_due"]);
    expect(membershipLive({ status: "trialing", currentPeriodEnd: null }, now)).toBe(false);
    expect(membershipLive({ status: "active", currentPeriodEnd: null }, now)).toBe(true);
    expect(membershipLive({ status: "past_due", currentPeriodEnd: null }, now)).toBe(true);
    // A purchase's own checks still see a trial as live.
    expect(LIVE_MEMBERSHIP_STATUSES).toContain("trialing");
  });
});

describe("ghost profiles", () => {
  it("lists team profiles, and others only with members and a real website", () => {
    expect(isListedProfile({ team: true, organizationHasMembers: false, websiteUrl: "https://vm.tiktok.com/x" })).toBe(true);
    expect(isListedProfile({ team: false, organizationHasMembers: false, websiteUrl: "https://imagestudio.com" })).toBe(false);
    expect(isListedProfile({ team: false, organizationHasMembers: true, websiteUrl: "https://vm.tiktok.com/ZM123" })).toBe(false);
    expect(isListedProfile({ team: false, organizationHasMembers: true, websiteUrl: "m.facebook.com/page" })).toBe(false);
    expect(isListedProfile({ team: false, organizationHasMembers: true, websiteUrl: "https://imagestudio.com" })).toBe(true);
    expect(isListedProfile({ team: false, organizationHasMembers: true, websiteUrl: null })).toBe(true);
  });

  it("has the same hosts as a Postgres pattern", () => {
    const pattern = new RegExp(PLATFORM_HOST_PATTERN);
    expect(pattern.test("vm.tiktok.com")).toBe(true);
    expect(pattern.test("www.facebook.com")).toBe(true);
    expect(pattern.test("nottiktok.com")).toBe(false);
    expect(pattern.test("imagestudio.com")).toBe(false);
  });
});

describe("logo and cover crop", () => {
  const W = 2880;
  const H = 1620;
  const aspect = CROP_ASPECT.cover;

  it("starts with the largest centred crop of the output's shape", () => {
    const crop = defaultCrop(W, H, aspect);
    expect(crop.width).toBe(2880);
    expect(crop.height).toBe(640);
    expect(crop.x).toBe(0);
    expect(crop.y).toBe(490);
    expect(cropZoom(crop, W, H, aspect)).toBeCloseTo(1);
    expect(defaultCrop(1000, 600, CROP_ASPECT.logo)).toEqual({ x: 200, y: 0, width: 600, height: 600 });
  });

  it("zooms around the centre between 1 and MAX_ZOOM", () => {
    const start = defaultCrop(W, H, aspect);
    const zoomed = zoomCrop(start, 2, W, H, aspect);
    expect(zoomed.width).toBeCloseTo(1440);
    expect(zoomed.x + zoomed.width / 2).toBeCloseTo(start.x + start.width / 2);
    expect(zoomCrop(start, 99, W, H, aspect).width).toBeCloseTo(2880 / MAX_ZOOM);
    expect(zoomCrop(start, 0.1, W, H, aspect).width).toBeCloseTo(2880);
  });

  it("never moves outside the picture", () => {
    const start = zoomCrop(defaultCrop(W, H, aspect), 2, W, H, aspect);
    const moved = moveCrop(start, -99999, 99999, W, H, aspect);
    expect(moved.x).toBe(0);
    expect(moved.y + moved.height).toBeCloseTo(H);
    expect(clampCrop({ x: Number.NaN, y: 5, width: 1e9, height: 1 }, W, H, aspect).width).toBe(2880);
  });

  it("checks a crop sent by the browser", () => {
    expect(cleanCrop(null, W, H, aspect)).toBeNull();
    expect(cleanCrop({ x: "a", y: 0, width: 100, height: 10 }, W, H, aspect)).toBeNull();
    expect(cleanCrop({ x: 10.4, y: 20.6, width: 1440, height: 999 }, W, H, aspect)).toEqual({ x: 10, y: 21, width: 1440, height: 320 });
  });

  it("offers Reposition only for a picture in the profile's own folder", () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const pathOf = (url: string) => (url.includes("/article-images/") ? url.split("/article-images/")[1] : null);
    const store = (path: string) => `https://x.supabase.co/storage/v1/object/public/article-images/${path}`;
    const crop = { x: 0, y: 0, width: 100, height: 100 };
    expect(reframeSource(id, { shown: store(`network/${id}/logo-a.webp`), kept: store(`network/${id}/logo-original-a.webp`), crop }, pathOf)).toEqual({ url: store(`network/${id}/logo-original-a.webp`), crop });
    // Uploaded before originals were kept: the shown picture, no crop.
    expect(reframeSource(id, { shown: store(`network/${id}/logo-a.webp`), kept: null, crop }, pathOf)).toEqual({ url: store(`network/${id}/logo-a.webp`), crop: null });
    // A team logo or one set from an address, another profile's folder, no picture: none.
    expect(reframeSource(id, { shown: "https://www.repget.com/logo.png" }, pathOf)).toBeNull();
    expect(reframeSource(id, { shown: store("network/22222222-2222-4222-8222-222222222222/logo.webp") }, pathOf)).toBeNull();
    expect(reframeSource(id, { shown: store(`network/${id}/../x/logo.webp`) }, pathOf)).toBeNull();
    expect(reframeSource(id, { shown: null }, pathOf)).toBeNull();
  });

  it("marks the middle band the profile's header shows", () => {
    const band = shownBand();
    expect(band.height).toBeCloseTo(4.5 / 6.3);
    expect(band.top).toBeCloseTo((1 - 4.5 / 6.3) / 2);
    expect(shownBand(7)).toEqual({ top: 0, height: 1 });
  });
});
