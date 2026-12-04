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

import { CommentList } from "@/components/blog-engagement/blog-engagement";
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
