import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Admin -> Blog -> Rewrite posts (Daniel, 2026-12-12) as the administrator
 * sees it: the posts with impressions to choose from (or a CSV to paste), the
 * batch's progress and cost, and each rewrite with its check and its buttons;
 * and a rewrite's preview beside the text it replaces. The data is a fixture.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }), notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));
const data = vi.hoisted(() => ({ admin: null as unknown, rewrite: null as unknown }));
vi.mock("@/lib/admin/blog-rewrite", () => ({
  getBlogRewriteAdmin: async () => data.admin,
  getBlogRewrite: async () => data.rewrite,
  matchRewriteCsv: vi.fn(),
  startBlogRewrites: vi.fn(),
  stopBlogRewrites: vi.fn(),
  applyBlogRewrite: vi.fn(),
  discardBlogRewrite: vi.fn(),
  restoreBlogRewrite: vi.fn(),
}));

import BlogRewritePreviewPage from "./[rewriteId]/page";
import BlogRewritePage from "./page";

const AT = new Date("2026-12-12T09:00:00Z");
const quality = (passed: boolean) => ({
  version: 1 as const,
  passed,
  checkedAt: AT.toISOString(),
  issues: passed ? [] : [{ rule: "word_count" as const, message: "Is 2,400 words; the plan is about 1,500 (1,200 to 1,800 pass). Cut about 900 words.", blocks: [2] }],
  metrics: { words: passed ? 1_480 : 2_400, target: 1_500, h2: 7, faqs: 2, longestParagraph: 70 },
});
const candidate = (id: string, impressions: number, extra: Record<string, unknown> = {}) => ({
  id,
  title: `Post ${id}`,
  slug: `post-${id}`,
  locale: "en",
  status: "published",
  publishedAt: AT,
  impressions,
  clicks: 3,
  lastRewrite: null,
  ...extra,
});
const rewriteRow = (id: string, state: string, extra: Record<string, unknown> = {}) => ({
  id,
  postId: `p-${id}`,
  title: `Rewritten ${id}`,
  locale: "en",
  slug: `post-${id}`,
  postStatus: "published",
  state,
  at: AT,
  quality: quality(true),
  costUsd: 0.41,
  warnings: [],
  appliedAt: null,
  editedSince: false,
  missingPictures: [],
  ...extra,
});
const LIMITS = { maxPosts: 40, estimateUsd: 0.6, defaultCapUsd: 25, maxCapUsd: 200 };

beforeEach(() => {
  data.admin = {
    writerOn: false,
    aiReady: true,
    searchConsole: { domain: "repget.com", through: "2026-12-10", days: 90 },
    candidates: [candidate("a", 34_500), candidate("b", 1_200, { locale: "it", lastRewrite: { id: "r9", state: "pending", at: AT } })],
    batch: null,
    rewrites: [],
    limits: LIMITS,
  };
});

const renderPage = async () => renderToStaticMarkup(await BlogRewritePage());

describe("choosing posts", () => {
  it("lists the posts Google shows, most impressions first, with where the numbers come from", async () => {
    const html = await renderPage();
    expect(html).toContain("Rewrite posts that get Google impressions");
    expect(html).toContain("Impressions from Google Search Console for repget.com, the last 90 days (data through 2026-12-10).");
    expect(html.indexOf("Post a")).toBeLessThan(html.indexOf("Post b"));
    expect(html).toContain("34,500 impressions");
    expect(html).toContain("IT · /post-b · rewrite waiting");
    expect(html).toContain("0 of at most 40 chosen");
    // Off by default: every rewrite waits for the administrator.
    expect(html).toMatch(/<input type="checkbox"[^>]*\/><span><span class="font-medium">Publish when the check passes<\/span>/);
    expect(html).not.toMatch(/<input type="checkbox"[^>]*checked=""[^>]*\/><span><span class="font-medium">Publish when the check passes/);
    expect(html).toContain('value="25"');
    expect(html).toContain("About $0.60 a post at most.");
    expect(html).toContain("No rewrites yet");
  });

  it("asks for a Search Console export when RepGet's site has no stored impressions", async () => {
    data.admin = { ...(data.admin as object), searchConsole: null, candidates: [] };
    const html = await renderPage();
    expect(html).toContain("RepGet&#x27;s own site is not connected to Search Console in the app");
    expect(html).toContain("Paste the CSV");
    expect(html).toContain("Or upload the file");
    expect(html).toContain("No published post has impressions yet.");
  });

  it("says why nothing can start without the AI, or while a batch runs", async () => {
    data.admin = { ...(data.admin as object), aiReady: false };
    expect(await renderPage()).toContain("The AI is not set up on this server (ANTHROPIC_API_KEY).");
  });
});

describe("a batch", () => {
  it("shows each post's progress, the cost against the cap, and Stop while it runs", async () => {
    data.admin = {
      ...(data.admin as object),
      batch: {
        id: "b1",
        status: "running",
        error: null,
        startedAt: AT,
        finishedAt: null,
        spentUsd: 0.82,
        detail: {
          kind: "rewrite-batch",
          requestedBy: "admin@repget.test",
          publishWhenPasses: false,
          costCapUsd: 25,
          source: "search-console",
          items: [
            { postId: "pa", title: "Post a", locale: "en", impressions: 34_500, status: "done", rewriteId: "r1", passed: true, applied: false, costUsd: 0.41 },
            { postId: "pb", title: "Post b", locale: "it", impressions: 1_200, status: "writing" },
            { postId: "pc", title: "Post c", locale: "en", impressions: 90, status: "failed", error: "The plan has 2 sections, not 6 to 8. Try again." },
          ],
        },
      },
    };
    const html = await renderPage();
    expect(html).toContain("Rewriting now");
    expect(html).toContain("2 of 3 done · AI cost $0.82 of the $25.00 cap");
    expect(html).toContain("check passed, waiting for you");
    expect(html).toContain('href="/admin/blog/rewrite/r1"');
    expect(html).toContain(">Writing</span>");
    expect(html).toContain("The plan has 2 sections");
    expect(html).toContain(">Stop</button>");
    expect(html).toContain("A batch is running. Wait for it to finish, or stop it.");
  });
});

describe("the rewrites", () => {
  it("show their state, check and the buttons that fit it", async () => {
    data.admin = {
      ...(data.admin as object),
      rewrites: [
        rewriteRow("1", "pending", { quality: quality(false) }),
        rewriteRow("2", "applied"),
        rewriteRow("3", "pending", { editedSince: true }),
        rewriteRow("4", "discarded"),
      ],
    };
    const html = await renderPage();
    expect(html).toContain("Waiting for you");
    expect(html).toContain("Quality check: 1 issue");
    expect(html).toContain("Length:</span> Is 2,400 words");
    expect(html).toContain("Quality check passed");
    expect((html.match(/>Apply<\/button>/g) ?? []).length).toBe(2);
    expect((html.match(/>Discard<\/button>/g) ?? []).length).toBe(2);
    expect(html).toMatch(/>(?:<svg[^>]*>(?:(?!<\/svg>)[\s\S])*<\/svg>)?Restore<\/button>/);
    // Edited since it was written: Apply is off, and the row says why.
    expect(html).toContain("The post was edited after this was written");
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*title="The post was edited after this rewrite was written"[^>]*>Apply<\/button>/);
    expect(html).toContain("Discarded");
  });
});

describe("a rewrite's preview", () => {
  const preview = (state: string) => ({
    ...rewriteRow("1", state, { quality: { ...quality(true), firstPass: { passed: false, issues: [] } }, warnings: ["The description is 110 characters; 120 to 158 shows best in search results."] }),
    rewrite: { description: "New description.", shortAnswer: "New short answer.", tldr: ["New point."], bodyHtml: "<p>New answer first.</p><h2>One</h2><p>New text.</p>", faqs: [{ question: "New question?", answer: "<p>New answer.</p>" }] },
    backup: { description: "Old description.", shortAnswer: "Old short answer.", tldr: [], bodyHtml: "<p>Old opening.</p><h2>Old</h2><p>Old text.</p>", faqs: [] },
  });

  it("shows the new text beside the one it replaces, with what stays", async () => {
    data.rewrite = preview("pending");
    const html = renderToStaticMarkup(await BlogRewritePreviewPage({ params: Promise.resolve({ rewriteId: "1" }) } as never));
    expect(html).toContain("Rewritten 1");
    expect(html).toContain("/blog/post-1");
    expect(html).toContain("The rewrite");
    expect(html).toContain("The text it replaces");
    expect(html).toContain("<p>New answer first.</p>");
    expect(html).toContain("<p>Old opening.</p>");
    expect(html).toContain("Quality check passed after one fix");
    expect(html).toContain("1 thing to check");
    expect(html).toContain("The title, search title, keyword, category, author, address, language, publish date, cover picture and translations stay as they are.");
    expect(html).toContain(">Apply</button>");
  });

  it("warns, naming them, when the post's pictures could not all be carried over", async () => {
    data.rewrite = { ...preview("pending"), missingPictures: ["An inline chart"] };
    const html = renderToStaticMarkup(await BlogRewritePreviewPage({ params: Promise.resolve({ rewriteId: "1" }) } as never));
    expect(html).toContain("1 of the post&#x27;s pictures could not be carried into the rewrite, so it was not applied by itself.");
    expect(html).toContain("<li>An inline chart</li>");
    data.admin = { ...(data.admin as object), rewrites: [rewriteRow("1", "pending", { missingPictures: ["An inline chart"] })] };
    expect(await renderPage()).toContain("1 of the post&#x27;s pictures could not be carried over: applying it would lose them.");
  });

  it("calls the old text the one Restore puts back once the rewrite is on the post", async () => {
    data.rewrite = preview("applied");
    const html = renderToStaticMarkup(await BlogRewritePreviewPage({ params: Promise.resolve({ rewriteId: "1" }) } as never));
    expect(html).toContain("Before the rewrite (kept for Restore)");
    expect(html).toContain("Restore</button>");
  });

  it("is a 404 for a rewrite that does not exist", async () => {
    data.rewrite = null;
    await expect(BlogRewritePreviewPage({ params: Promise.resolve({ rewriteId: "x" }) } as never)).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
