import { describe, expect, it } from "vitest";

import { withoutDeleted } from "./engage-rules";
import { linkFollowed, profileLinkFollowed } from "./links";
import { isPostPage } from "./post-rules";

/**
 * The 15 Dec 2026 Network fixes, stream E (pure rules): a deleted comment leaves the thread,
 * deleting a post on its own page leaves that page, and the rail's dofollow offer follows the
 * same rule as the "Your website link" box.
 */

const ID = "0f4a2c4e-1b2d-4c3e-8f9a-123456789abc";

describe("withoutDeleted (BUG 1)", () => {
  const thread = [
    { id: "a", parentId: null },
    { id: "b", parentId: "a" },
    { id: "c", parentId: null },
  ];

  it("drops the deleted comments and keeps their replies", () => {
    expect(withoutDeleted(thread, new Set(["a"]))).toEqual([
      { id: "b", parentId: "a" },
      { id: "c", parentId: null },
    ]);
  });

  it("returns the same list when nothing was deleted", () => {
    expect(withoutDeleted(thread, new Set())).toBe(thread);
    expect(withoutDeleted(thread, new Set(["zzz"]))).toEqual(thread);
  });
});

describe("isPostPage (BUG 2)", () => {
  it("is the post's own discussion page, in every language prefix", () => {
    expect(isPostPage(`/post/${ID}`, ID)).toBe(true);
    expect(isPostPage(`/it/post/${ID}`, ID)).toBe(true);
    expect(isPostPage(`/ro/post/${ID}/`, ID)).toBe(true);
  });

  it("is not a list (the feed, a profile, saved) nor another post's page", () => {
    expect(isPostPage("/network", ID)).toBe(false);
    expect(isPostPage("/@my-shop", ID)).toBe(false);
    expect(isPostPage("/network/saved", ID)).toBe(false);
    expect(isPostPage("/post/11111111-1111-4111-8111-111111111111", ID)).toBe(false);
    expect(isPostPage(`/post/${ID}`, "")).toBe(false);
  });
});

describe("profileLinkFollowed (BUG 3)", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  const base = { dofollowSource: "none" as const, dofollowUntil: null, websiteUrl: "https://shop.example", team: false };

  it("is nofollow without a source", () => {
    expect(profileLinkFollowed(base, false, now)).toBe(false);
  });

  it("is dofollow by badge, purchase or plan while it lasts", () => {
    expect(profileLinkFollowed({ ...base, dofollowSource: "badge", dofollowUntil: new Date("2026-12-20T00:00:00Z") }, false, now)).toBe(true);
    expect(profileLinkFollowed({ ...base, dofollowSource: "purchase", dofollowUntil: null }, false, now)).toBe(true);
    expect(profileLinkFollowed({ ...base, dofollowSource: "plan", dofollowUntil: "2027-01-01T00:00:00Z" }, false, now)).toBe(true);
    expect(profileLinkFollowed({ ...base, dofollowSource: "badge", dofollowUntil: new Date("2026-12-01T00:00:00Z") }, false, now)).toBe(false);
  });

  it("is dofollow for RepGet's own (team) profiles, unless Force nofollow is on", () => {
    expect(profileLinkFollowed({ ...base, team: true }, false, now)).toBe(true);
    expect(profileLinkFollowed({ ...base, team: true }, true, now)).toBe(false);
    expect(profileLinkFollowed({ ...base, dofollowSource: "purchase" }, true, now)).toBe(false);
  });

  it("matches the edit page's box rule (isDofollow, then linkFollowed)", () => {
    for (const team of [false, true]) {
      for (const forced of [false, true]) {
        expect(profileLinkFollowed({ ...base, team }, forced, now)).toBe(linkFollowed(false, base.websiteUrl, team, forced));
      }
    }
  });
});
