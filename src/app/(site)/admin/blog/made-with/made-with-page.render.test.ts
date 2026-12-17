import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Admin -> Blog -> From RepGet's own website: what each state of the page offers. */

const state = vi.hoisted(() => ({ page: null as unknown }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), notFound: vi.fn() }));
vi.mock("@/lib/admin/blog-made-with", () => ({
  ownArticlesPage: async () => state.page,
  approveOwnArticle: vi.fn(),
  skipOwnArticle: vi.fn(),
  restoreOwnArticle: vi.fn(),
  setOwnWebsiteInNetwork: vi.fn(),
}));

import OwnArticlesPage from "./page";

const at = new Date("2026-12-17T10:00:00Z");
const waiting = { id: "a1", title: "How to choose a topic", description: "A short guide.", wordCount: 1200, imageUrl: null, createdAt: at, held: null };
const ready = {
  state: "ready",
  website: { id: "w", domain: "repget.com", workspace: "Image Studio" },
  category: true,
  waiting: [waiting],
  decided: [],
  network: { enabled: false, connected: false },
};
const html = async () => renderToStaticMarkup(await OwnArticlesPage());

beforeEach(() => {
  state.page = ready;
});

describe("From RepGet's own website", () => {
  it("offers a preview, Approve and post, and Skip for each article, and the network switch off", async () => {
    const page = await html();
    expect(page).toContain("How to choose a topic");
    expect(page).toContain('href="/admin/blog/made-with/a1"');
    expect(page).toMatch(/Approve and post<\/button>/);
    expect(page).toMatch(/Skip<\/button>/);
    expect(page).toContain('aria-checked="false"');
  });

  it("sends an article the team has not approved to its review", async () => {
    state.page = { ...ready, waiting: [{ ...waiting, held: "pending_review" }] };
    const page = await html();
    expect(page).toContain("Waiting for the team&#x27;s review");
    expect(page).toContain('href="/admin/network/a1"');
    expect(page).toMatch(/<button[^>]*disabled=""[^>]*>(?:<svg.*?<\/svg>)?Approve and post/);
  });

  it("links a posted article to its blog post and lets a skipped one come back", async () => {
    state.page = {
      ...ready,
      waiting: [],
      decided: [
        { id: "b", title: "B", decision: "posted", decidedBy: "ops@repget.test", decidedAt: at, post: { id: "p1", title: "B on the blog", path: "/blog/b", status: "published" } },
        { id: "c", title: "C", decision: "skipped", decidedBy: "ops@repget.test", decidedAt: at, post: null },
      ],
    };
    const page = await html();
    expect(page).toContain("No articles waiting");
    expect(page).toContain('href="/blog/b"');
    expect(page).toContain('href="/admin/blog/p1"');
    expect(page).toContain("Put back in the list");
  });

  it("says what is missing before the migration, the website or the category", async () => {
    state.page = { state: "not_ready" };
    expect(await html()).toContain("migration 0129");
    state.page = { state: "no_website" };
    expect(await html()).toContain("was not found");
    state.page = { ...ready, category: false };
    expect(await html()).toContain("The category is missing");
  });
});
