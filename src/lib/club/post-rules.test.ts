import { describe, expect, it } from "vitest";

import {
  adAfter,
  feedSlots,
  backgroundCss,
  BACKGROUND_SWATCHES,
  checkPostContent,
  mediaProblem,
  pollDraftValid,
  postPath,
  postTopics,
  previewCut,
  shareChannelUrl,
  shareEmbedCode,
  textLimit,
  topicPath,
} from "./post-rules";

/** The feed gap build's pure rules, as the design defines them (repget-network-rewards-edition.html). */

describe("post content", () => {
  it("takes text up to 3,000, or media without text", () => {
    expect(checkPostContent({ body: "  Hello\r\nworld  " })).toEqual({ ok: true, content: { body: "Hello\nworld", background: null, imageUrl: null, images: [], videoUrl: null, videoName: null, videoCoverUrl: null } });
    expect(checkPostContent({ body: "" })).toEqual({ ok: false, error: "empty" });
    expect(checkPostContent({ body: "x".repeat(3001) })).toEqual({ ok: false, error: "too_long" });
    expect(checkPostContent({ body: "", imageUrl: "https://s/x.webp" })).toMatchObject({ ok: true, content: { body: "", imageUrl: "https://s/x.webp" } });
    expect(checkPostContent({ body: "", videoUrl: "https://s/v.mp4", videoName: " clip\n.mp4 " })).toMatchObject({ ok: true, content: { videoName: "clip .mp4" } });
  });

  it("keeps a chosen cover only with its video", () => {
    expect(checkPostContent({ body: "", videoUrl: "https://s/v.mp4", videoCoverUrl: " https://s/c.webp " })).toMatchObject({ ok: true, content: { videoCoverUrl: "https://s/c.webp" } });
    expect(checkPostContent({ body: "Hi", videoCoverUrl: "https://s/c.webp" })).toMatchObject({ ok: true, content: { videoCoverUrl: null } });
  });

  it("keeps a background post to text of up to 500 and no media", () => {
    expect(checkPostContent({ body: "Big news", background: "bg3" })).toMatchObject({ ok: true, content: { background: "bg3" } });
    expect(checkPostContent({ body: "x".repeat(501), background: "bg3" })).toEqual({ ok: false, error: "too_long" });
    expect(checkPostContent({ body: "", background: "bg3" })).toEqual({ ok: false, error: "empty" });
    expect(checkPostContent({ body: "Hi", background: "bg3", imageUrl: "https://s/x.webp" })).toEqual({ ok: false, error: "media" });
    expect(checkPostContent({ body: "Hi", background: "red" })).toEqual({ ok: false, error: "background" });
    expect(checkPostContent({ body: "Hi", imageUrl: "a", videoUrl: "b" })).toEqual({ ok: false, error: "media" });
  });

  it("has the design's 14 swatches: plain, a dark tone and 12 gradients", () => {
    expect(BACKGROUND_SWATCHES).toHaveLength(14);
    expect(BACKGROUND_SWATCHES[0]).toBe("");
    expect(backgroundCss("bg1")).toBe("#20242e");
    expect(backgroundCss("bg13")).toBe("linear-gradient(145deg,#3389e8,#474ec8)");
    expect(backgroundCss("javascript:alert(1)")).toBeNull();
    expect([textLimit("normal"), textLimit("background"), textLimit("poll")]).toEqual([3000, 500, 300]);
  });
});

describe("the composer's checks", () => {
  it("keeps Post disabled until every poll option is filled and distinct", () => {
    expect(pollDraftValid("Which?", ["SEO", "Ads"])).toBe(true);
    expect(pollDraftValid("Which?", ["SEO", ""])).toBe(false);
    expect(pollDraftValid("Which?", ["SEO", "seo "])).toBe(false);
    expect(pollDraftValid("", ["SEO", "Ads"])).toBe(false);
    expect(pollDraftValid("Which?", ["a", "b", "c", "d", "e", "f", "g"])).toBe(false);
    expect(pollDraftValid("Which?", ["x".repeat(101), "b"])).toBe(false);
  });

  it("takes images up to 20 MB (compressed in the browser before upload) and MP4 / MOV / WebM videos up to 50 MB", () => {
    expect(mediaProblem("photo", { type: "image/png", size: 20 * 1024 * 1024 })).toBeNull();
    expect(mediaProblem("photo", { type: "image/png", size: 20 * 1024 * 1024 + 1 })).toBe("photo");
    expect(mediaProblem("photo", { type: "application/pdf", size: 10 })).toBe("photo");
    expect(mediaProblem("video", { type: "video/mp4", size: 50 * 1024 * 1024 })).toBeNull();
    expect(mediaProblem("video", { type: "video/mp4", size: 50 * 1024 * 1024 + 1 })).toBe("video_size");
    expect(mediaProblem("video", { type: "video/x-msvideo", size: 10 })).toBe("video");
  });
});

describe("See more", () => {
  it("cuts at 245 characters on a word boundary", () => {
    const text = `${"word ".repeat(60)}end`;
    const cut = previewCut(text)!;
    expect(cut).toBeLessThanOrEqual(245);
    expect(text[cut]).toBe(" ");
    expect(previewCut("short")).toBeNull();
  });

  it("cuts at the 4th line break when there are more than 4", () => {
    const text = "a\nb\nc\nd\ne\nf";
    expect(previewCut(text)).toBe(7);
    expect(previewCut("a\nb\nc\nd\ne")).toBeNull();
  });
});

describe("topics and addresses", () => {
  it("lists a post's hashtags once each, whatever the case", () => {
    expect(postTopics("Grow with #SEO and #seo, #Ads! Not mail#tag")).toEqual(["SEO", "Ads"]);
  });

  it("points at the discussion page and the Trending page in the reader's language", () => {
    expect(postPath("en", "p1")).toBe("/post/p1");
    expect(postPath("it", "p1")).toBe("/it/post/p1");
    expect(topicPath("de", "Local SEO")).toBe("/de/network/trending?topic=Local%20SEO");
  });
});

describe("sharing", () => {
  it("builds each channel's share address", () => {
    const url = "https://www.repget.com/post/p1";
    expect(shareChannelUrl("linkedin", url, "Hi", "S")).toBe("https://www.linkedin.com/sharing/share-offsite/?url=https%3A%2F%2Fwww.repget.com%2Fpost%2Fp1");
    expect(shareChannelUrl("facebook", url, "Hi", "S")).toBe("https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fwww.repget.com%2Fpost%2Fp1");
    expect(shareChannelUrl("x", url, "Hi there", "S")).toBe("https://twitter.com/intent/tweet?url=https%3A%2F%2Fwww.repget.com%2Fpost%2Fp1&text=Hi%20there");
    expect(shareChannelUrl("whatsapp", url, "Hi", "S")).toBe("https://wa.me/?text=Hi%0Ahttps%3A%2F%2Fwww.repget.com%2Fpost%2Fp1");
    expect(shareChannelUrl("gmail", url, "Hi", "S")).toContain("https://mail.google.com/mail/?view=cm&fs=1&su=Hi&body=");
    expect(shareChannelUrl("email", url, "Hi", "RepGet Network post")).toBe("mailto:?subject=RepGet%20Network%20post&body=Hi%0A%0Ahttps%3A%2F%2Fwww.repget.com%2Fpost%2Fp1");
  });

  it("embeds a static, escaped excerpt with the orange border and a link to the original", () => {
    const code = shareEmbedCode({ url: "https://www.repget.com/post/p1", name: "A&B <Shop>", text: `<script>x</script>${"y".repeat(1300)}`, kind: "post", onNetwork: "on RepGet Network", viewLabel: "View original post on RepGet Network" });
    expect(code).toContain('<blockquote class="repget-network-post" cite="https://www.repget.com/post/p1" style="border-left:3px solid #ff783d;');
    expect(code).toContain("<strong>A&amp;B &lt;Shop&gt;</strong> on RepGet Network");
    expect(code).not.toContain("<script>");
    expect(code).toContain(">View original post on RepGet Network</a>");
    expect(code).toContain("y".repeat(1182));
    expect(code).not.toContain("y".repeat(1183));
  });
});

describe("feed ads", () => {
  it("goes after every 5th post but never after the last one (first = every)", () => {
    expect(adAfter(4, 6, false, 5)).toBe(true);
    expect(adAfter(4, 5, true, 5)).toBe(true);
    expect(adAfter(3, 10, false, 5)).toBe(false);
    expect(adAfter(9, 10, false, 5)).toBe(false);
  });

  it("starts after the 3rd post, then every 5 (Daniel, 2026-12-11)", () => {
    const at = (total: number, more: boolean) => Array.from({ length: total }, (_, index) => index).filter((index) => adAfter(index, total, more, 5, 3)).map((index) => index + 1);
    expect(at(20, true)).toEqual([3, 8, 13, 18]);
    expect(at(9, false)).toEqual([3, 8]);
    expect(at(8, false)).toEqual([3]);
  });

  it("closes a short feed that ends before its first ad place", () => {
    expect(adAfter(2, 3, false, 5, 3)).toBe(true);
    expect(adAfter(1, 2, false, 5, 3)).toBe(true);
    expect(adAfter(0, 1, false, 5, 3)).toBe(true);
    // More to load: the place is simply further down.
    expect(adAfter(1, 2, true, 5, 3)).toBe(false);
    expect(adAfter(0, 0, false, 5, 3)).toBe(false);
  });
});

describe("the feed's slots between posts (Daniel, 2026-12-08, first ad after 3 since 2026-12-11)", () => {
  const places = (total: number, more: boolean, businesses: boolean, first = 3) =>
    Array.from({ length: total }, (_, index) => ({ index, ...feedSlots(index, total, more, 5, businesses, first) }))
      .filter((slot) => slot.ad || slot.businesses)
      .map((slot) => `${slot.index + 1}:${slot.businesses ? "B" : ""}${slot.ad ? "A" : ""}`);

  it("shows an ad in the live 6-post feed, which had none", () => {
    expect(places(6, false, true)).toEqual(["3:A", "5:B"]);
  });

  it("puts the ads at 3, 8, 13... and the businesses after the 5th post", () => {
    expect(places(12, false, true)).toEqual(["3:A", "5:B", "8:A"]);
    expect(places(20, true, true)).toEqual(["3:A", "5:B", "8:A", "13:A", "18:A"]);
    expect(places(12, false, false)).toEqual(["3:A", "8:A"]);
  });

  it("never both at one place: an ad due with the carousel moves one post down", () => {
    expect(places(12, false, true, 5)).toEqual(["5:B", "6:A", "10:A"]);
    expect(places(6, true, true, 5)).toEqual(["5:B", "6:A"]);
  });

  it("ends a short feed with the ad", () => {
    expect(places(3, false, true)).toEqual(["3:A"]);
    expect(places(2, false, false)).toEqual(["2:A"]);
    expect(places(2, true, false)).toEqual([]);
  });
});
