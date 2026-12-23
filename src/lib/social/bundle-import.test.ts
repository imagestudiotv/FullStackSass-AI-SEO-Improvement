import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { importedPosts, refreshImportedPost } from "./bundle";

/**
 * bundle.social's post import as RepGet calls it (lib/impact/connected.ts).
 * A stand-in for bundle.social: no request leaves the computer.
 */

type Sent = { url: string; method: string; body: unknown };

function answering(json: unknown, status = 200) {
  const sent: Sent[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      sent.push({ url, method: String(init.method), body: init.body ? JSON.parse(String(init.body)) : null });
      return new Response(JSON.stringify(json), { status, headers: { "content-type": "application/json" } });
    }),
  );
  return sent;
}

beforeEach(() => vi.stubEnv("BUNDLE_SOCIAL_API_KEY", "test-key"));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("bundle.social's imported posts", () => {
  it("asks for fresh numbers with the imported post's id alone", async () => {
    // With a platform type too bundle.social answers 400: "Use either importedPostId OR postId + platformType, not both."
    const sent = answering({ views: 0, impressions: 1201, likes: 68, comments: 16, shares: 5, saves: 2, updatedAt: "2026-12-22T01:00:00Z" });
    expect(await refreshImportedPost("imp_1")).toEqual({ views: 1201, likes: 68, comments: 16, shares: 5, saves: 2, at: "2026-12-22T01:00:00Z" });
    expect(sent).toEqual([{ url: "https://api.bundle.social/api/v1/analytics/post/force", method: "POST", body: { importedPostId: "imp_1" } }]);
  });

  it("reads each post's address, platform id, publishing time and latest numbers", async () => {
    const sent = answering({
      posts: [
        {
          id: "imp_2",
          permalink: "/r/baking/comments/abc123/fresh_bread/",
          externalId: "t3_abc123",
          publishedAt: "2026-12-19T08:30:00.000Z",
          analytics: [
            { views: 10, likes: 1, comments: 0, shares: 0, saves: 0, updatedAt: "2026-12-20T00:00:00Z" },
            { views: 30, likes: 4, comments: 2, shares: 1, saves: 0, updatedAt: "2026-12-21T00:00:00Z" },
          ],
        },
        { id: "imp_3", permalink: null, analytics: [] },
      ],
      total: 2,
    });
    expect(await importedPosts("team_1", "REDDIT", 0, 100)).toEqual({
      posts: [
        { id: "imp_2", permalink: "/r/baking/comments/abc123/fresh_bread/", externalId: "t3_abc123", numbers: { views: 30, likes: 4, comments: 2, shares: 1, saves: 0, at: "2026-12-21T00:00:00Z" }, publishedAt: "2026-12-19T08:30:00.000Z" },
        { id: "imp_3", permalink: null, externalId: null, numbers: null, publishedAt: null },
      ],
      total: 2,
    });
    expect(sent[0].url).toBe("https://api.bundle.social/api/v1/post-history-import/posts?teamId=team_1&socialAccountType=REDDIT&offset=0&limit=100");
  });
});
