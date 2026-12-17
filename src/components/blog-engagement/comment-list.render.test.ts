import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/**
 * A comment written as one of RepGet's blog profiles (Daniel, 2026-12-02)
 * shows the profile's round picture, its name linked to its link and its
 * label; a link to another site is marked like links in posts (new tab,
 * noopener nofollow). A member's comment is unchanged.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("@/lib/blog/engagement-actions", () => ({}));

import { CommentCompose, CommentList, commentThreads, shownCount, withoutComment } from "@/components/blog-engagement/blog-engagement";
import type { PublicComment } from "@/lib/blog/engagement";
import { COMMENTS_COPY } from "@/lib/i18n/blog-engagement";

const base = { createdAt: "2026-12-02T10:00:00.000Z", upvotes: 2, upvoted: false, own: false };
const comments: PublicComment[] = [
  {
    ...base,
    id: "c1",
    authorName: "Image Studio",
    body: "As Image Studio.",
    badge: "partner",
    profile: { pictureUrl: "/images/blog-profiles/image-studio.webp", href: "https://imagestudio.com/", external: true },
  },
  { ...base, id: "c2", authorName: "RepGet", body: "As RepGet.", badge: "team", profile: { pictureUrl: null, href: "https://www.repget.com", external: false } },
  { ...base, id: "c3", authorName: "A reader", body: "A reader's comment." },
  { ...base, id: "c4", authorName: "The Founder", body: "As the founder.", badge: "founder", profile: { pictureUrl: null, href: null, external: false } },
];

function render(locale: "en" | "it") {
  const engagement = {
    state: { postId: "p", upvotes: 0, upvoted: false, signedIn: false, comments },
    busy: null,
    confirming: null,
    setConfirming: () => {},
    voteComment: () => {},
    remove: () => {},
  } as unknown as Parameters<typeof CommentList>[0]["engagement"];
  return renderToStaticMarkup(createElement(CommentList, { engagement, copy: COMMENTS_COPY[locale], locale }));
}

describe("a blog profile's comment", () => {
  it("shows its picture, linked name and label", () => {
    const html = render("en");
    expect(html).toContain('<img');
    expect(html).toContain('src="/images/blog-profiles/image-studio.webp"');
    expect(html).toMatch(/<a [^>]*href="https:\/\/imagestudio.com\/"[^>]*target="_blank"[^>]*rel="noopener nofollow"/);
    expect(html).toContain(">Partner<");
    // RepGet's own site: a plain link, no new tab.
    expect(html).toMatch(/<a class="[^"]*" href="https:\/\/www.repget.com">/);
    expect(html).toContain(">RepGet team<");
    // The founder's profile (client, 2026-12-04).
    expect(html).toContain(">RepGet Founder<");
    // A reader: a plain name, no link, no label.
    expect(html).toMatch(/<span class="[^"]*">A reader<\/span>/);
  });

  it("labels it in the page's language", () => {
    const html = render("it");
    expect(html).toContain(">Team RepGet<");
    expect(html).toContain(">Fondatore di RepGet<");
    expect(html).toContain(">Partner<");
  });
});

describe("replies (18 Dec 2026)", () => {
  const item = (id: string, extra: Partial<PublicComment> = {}): PublicComment => ({ ...base, id, authorName: `Reader ${id}`, body: `Words ${id}`, ...extra });
  const gone = (id: string) => item(id, { authorName: "", body: "", upvotes: 0, gone: true });
  // As the server lists them: newest first.
  const list = [item("r2", { parentId: "a" }), item("b"), item("r1", { parentId: "a" }), item("r3", { parentId: "x" }), gone("x"), item("a")];

  const show = (items: PublicComment[], extra: object = {}) => {
    const engagement = {
      state: { postId: "p", upvotes: 0, upvoted: false, signedIn: true, comments: items, writers: { account: "Ana", profiles: [{ id: "p1", name: "Shop Example", pictureUrl: "https://cdn.example/logo.webp" }] } },
      body: "",
      replyBody: "",
      writeAs: "",
      ...extra,
    } as unknown as Parameters<typeof CommentList>[0]["engagement"];
    return {
      list: renderToStaticMarkup(createElement(CommentList, { engagement, copy: COMMENTS_COPY.en, locale: "en" })),
      compose: renderToStaticMarkup(createElement(CommentCompose, { engagement, copy: COMMENTS_COPY.en })),
    };
  };

  it("stand under their comment, oldest first, and a removed one keeps its place", () => {
    expect(commentThreads(list).map((thread) => [thread.comment.id, thread.replies.map((reply) => reply.id)])).toEqual([
      ["b", []],
      ["x", ["r3"]],
      ["a", ["r1", "r2"]],
    ]);
    expect(shownCount(list)).toBe(5);
    const html = show(list).list;
    expect(html).toContain("This comment was removed.");
    expect(html.match(/>Reply<\/button>/g)).toHaveLength(5);
    expect(html.indexOf("Words a")).toBeLessThan(html.indexOf("Words r1"));
    expect(html.indexOf("Words r1")).toBeLessThan(html.indexOf("Words r2"));
  });

  it("stay when their comment is deleted, and its place goes with the last one", () => {
    const left = withoutComment(list, "a");
    expect(left.find((comment) => comment.id === "a")).toMatchObject({ gone: true, body: "", authorName: "" });
    expect(withoutComment(withoutComment(left, "r1"), "r2").some((comment) => comment.id === "a")).toBe(false);
    expect(withoutComment(list, "b").some((comment) => comment.id === "b")).toBe(false);
  });

  it("are written in a box under the comment, under the chosen name", () => {
    const { list: html, compose } = show(list, { replyTo: "b", writeAs: "p1" });
    expect(html).toContain('placeholder="Reply to Reader b…"');
    expect(html).toContain("Post reply");
    expect(compose).toContain("Commenting as");
    expect(compose).toContain('src="https://cdn.example/logo.webp"');
    expect(compose).toContain('<option value="">Ana</option>');
    expect(compose).toContain('<option value="p1" selected="">Shop Example</option>');
  });
});
