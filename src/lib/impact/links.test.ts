import { describe, expect, it } from "vitest";

import { channelOf, importedKeys, instagramCode, isShortPostLink, linkedinByTime, linkedinIdTime, postKeys, titleFromUrl, urlKey } from "./links";

describe("a first title for a link", () => {
  it("reads the words of an address", () => {
    expect(titleFromUrl("https://www.example.com/news/ten-breads-for-winter.html")).toBe("Ten breads for winter");
    expect(titleFromUrl("https://example.com/bakery")).toBe("Bakery");
    expect(titleFromUrl("https://www.example.com/")).toBe("example.com");
  });

  it("shows the address when its last part is an id", () => {
    expect(titleFromUrl("https://youtu.be/dQw4w9WgXcQ")).toBe("youtu.be/dQw4w9WgXcQ");
    expect(titleFromUrl("https://www.instagram.com/reel/abc123/")).toBe("instagram.com/reel/abc123");
  });
});

describe("the Instagram post a link opens", () => {
  it("reads the post code of every way a post is linked", () => {
    for (const link of [
      "https://www.instagram.com/p/C9xYz_12-a/",
      "https://instagram.com/reel/C9xYz_12-a",
      "https://www.instagram.com/reels/C9xYz_12-a/?igsh=MWQ1",
      "https://m.instagram.com/tv/C9xYz_12-a/",
      "https://www.instagram.com/hora.ro/p/C9xYz_12-a/",
      "https://www.instagram.com/hora.ro/reel/C9xYz_12-a/?utm_source=ig_web",
    ]) {
      expect(instagramCode(link)).toBe("C9xYz_12-a");
    }
  });

  it("is null for a profile, a story, another website or no link", () => {
    for (const link of ["https://www.instagram.com/hora.ro/", "https://www.instagram.com/stories/hora.ro/3500000000/", "https://example.com/p/C9xYz_12-a/", "https://www.instagram.com/a/b/p/C9xYz_12-a/", "", null]) {
      expect(instagramCode(link)).toBeNull();
    }
  });

  it("makes one link of a post's addresses, so it is added once", () => {
    expect(urlKey("https://www.instagram.com/hora.ro/reel/C9xYz_12-a/?igsh=MWQ1")).toBe("instagram.com/p/C9xYz_12-a");
    expect(urlKey("https://instagram.com/p/C9xYz_12-a")).toBe("instagram.com/p/C9xYz_12-a");
  });
});

describe("a connected platform's post, from the link people copy", () => {
  it("reads the post id or code of every platform", () => {
    const cases: [Parameters<typeof postKeys>[0], string, string[]][] = [
      ["tiktok", "https://www.tiktok.com/@bakery/video/7312345678901234567?is_from_webapp=1", ["7312345678901234567"]],
      ["tiktok", "https://www.tiktok.com/@bakery/photo/7312345678901234568", ["7312345678901234568"]],
      ["threads", "https://www.threads.net/@bakery/post/C9abcDEF12", ["C9abcDEF12"]],
      ["threads", "https://www.threads.com/@bakery/post/C9abcDEF12?xmt=1", ["C9abcDEF12"]],
      ["pinterest", "https://ro.pinterest.com/pin/123456789012/", ["123456789012"]],
      ["pinterest", "https://www.pinterest.co.uk/pin/fresh-bread--123456789012/", ["123456789012"]],
      ["reddit", "https://www.reddit.com/r/baking/comments/abc123/fresh_bread/", ["abc123"]],
      ["reddit", "https://redd.it/abc123", ["abc123"]],
      ["bluesky", "https://bsky.app/profile/bakery.bsky.social/post/3kabcdefg2x", ["3kabcdefg2x"]],
      ["linkedin", "https://www.linkedin.com/feed/update/urn:li:activity:7100000000000000001/", ["7100000000000000001"]],
      ["linkedin", "https://www.linkedin.com/posts/bakery_fresh-bread-activity-7100000000000000001-AbCd", ["7100000000000000001"]],
      ["linkedin", "https://www.linkedin.com/posts/jane-doe_activity-7100000000000000003-Xy_Z?utm_source=share&utm_medium=member_desktop", ["7100000000000000003"]],
      ["linkedin", "https://www.linkedin.com/posts/bakery_ugcPost-7100000000000000004-AbCd", ["7100000000000000004"]],
      ["facebook", "https://www.facebook.com/bakery/posts/pfbid02abcDEFghiJKLmnoPQR", ["pfbid02abcDEFghiJKLmnoPQR"]],
      ["facebook", "https://www.facebook.com/bakery/videos/fresh-bread/1234567890123/", ["1234567890123"]],
      ["facebook", "https://www.facebook.com/reel/1234567890123", ["1234567890123"]],
      ["facebook", "https://www.facebook.com/watch/?v=1234567890123", ["1234567890123"]],
      ["facebook", "https://www.facebook.com/permalink.php?story_fbid=1234567890123&id=100064", ["1234567890123"]],
      ["instagram", "https://www.instagram.com/hora.ro/reel/C9xYz_12-a/", ["C9xYz_12-a"]],
    ];
    for (const [channel, link, keys] of cases) expect(postKeys(channel, link), link).toEqual(keys);
  });

  it("knows a platform's short link from a post's full address", () => {
    for (const short of ["https://lnkd.in/p/aB3cD4eF", "https://pin.it/3xYz", "https://vm.tiktok.com/ZMabc/", "https://vt.tiktok.com/ZSabc/", "https://www.tiktok.com/t/ZTabc/", "https://fb.watch/abc123/", "https://www.facebook.com/share/r/1AbC/", "https://m.facebook.com/share/p/1AbC/"]) expect(isShortPostLink(short)).toBe(true);
    for (const full of ["https://www.linkedin.com/posts/bakery_bread-activity-7312345678901234567-AbCd", "https://www.tiktok.com/@bakery/video/7312345678901234567", "https://www.facebook.com/reel/1234567890123456", "https://www.pinterest.com/pin/123456789012/", "https://www.facebook.com/sharer/sharer.php?u=x", "not a link"]) expect(isShortPostLink(full)).toBe(false);
  });

  it("reads nothing from a short link, a profile or another platform", () => {
    const cases: [Parameters<typeof postKeys>[0], string][] = [
      ["tiktok", "https://vm.tiktok.com/ZMabc123/"],
      ["pinterest", "https://pin.it/abc123"],
      ["linkedin", "https://lnkd.in/abc123"],
      ["facebook", "https://www.facebook.com/share/p/abc123/"],
      ["facebook", "https://www.facebook.com/bakery"],
      ["reddit", "https://www.reddit.com/r/baking/s/abc123"],
      ["tiktok", "https://www.instagram.com/p/C9xYz_12-a/"],
    ];
    for (const [channel, link] of cases) expect(postKeys(channel, link), link).toEqual([]);
  });

  it("knows an imported post by its address and its platform id", () => {
    expect(importedKeys("reddit", "/r/baking/comments/abc123/fresh_bread/", "t3_abc123")).toEqual(["abc123"]);
    expect(importedKeys("bluesky", null, "at://did:plc:abc123/app.bsky.feed.post/3kabcdefg2x")).toEqual(["3kabcdefg2x"]);
    expect(importedKeys("facebook", null, "123456789012_987654321098")).toEqual(["987654321098"]);
    expect(importedKeys("linkedin", null, "urn:li:ugcPost:7100000000000000002")).toEqual(["7100000000000000002"]);
    expect(importedKeys("tiktok", null, "7312345678901234567")).toEqual(["7312345678901234567"]);
    expect(importedKeys("threads", "https://www.threads.net/@example/post/abcDE1", "17890000000000000")).toEqual(["abcDE1"]);
  });
});

describe("a Google Maps link", () => {
  it("goes to Other: Google Business Profile is no longer a channel", () => {
    for (const link of ["https://maps.app.goo.gl/abc123", "https://www.google.com/maps/place/Bakery", "https://g.page/bakery", "https://maps.google.com/?cid=123"]) expect(channelOf(link), link).toBe("other");
  });
});

describe("LinkedIn post times", () => {
  const made = Date.parse("2026-03-04T10:00:00.000Z");
  const id = (ms: number, low = 7) => ((BigInt(ms) << BigInt(22)) | BigInt(low)).toString();

  it("reads the moment a post was made out of its number", () => {
    expect(linkedinIdTime(id(made))).toBe(made);
    expect(linkedinIdTime("12345")).toBeNull();
    expect(linkedinIdTime("1234567890123456")).toBeNull();
    expect(linkedinIdTime("abc")).toBeNull();
  });

  it("finds the one post made within a few seconds, by its number or its publishing time", () => {
    const posts = [
      { item: "share", permalink: null, externalId: `urn:li:share:${id(made + 2)}` },
      { item: "dated", permalink: null, externalId: "urn:li:ugcPost:99", publishedAt: new Date(made + 7_200_000 + 900).toISOString() },
      { item: "old", permalink: `https://www.linkedin.com/feed/update/urn:li:share:${id(made - 60_000)}/`, externalId: null },
    ];
    expect(linkedinByTime([id(made)], posts)).toBe("share");
    expect(linkedinByTime([id(made + 7_200_000)], posts)).toBe("dated");
    expect(linkedinByTime([id(made + 30_000)], posts)).toBeNull();
    expect(linkedinByTime(["not-a-number"], posts)).toBeNull();
    // Two posts that close: none, rather than the wrong one.
    expect(linkedinByTime([id(made)], [...posts, { item: "twin", permalink: null, externalId: `urn:li:share:${id(made - 3_000)}` }])).toBeNull();
  });
});
