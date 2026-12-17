import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

/** One account, several profiles (18 Dec 2026): who writes a comment, whose comment it is, and what its deletion says. */

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/network" }));
vi.mock("@/lib/club/actions", () => ({}));
vi.mock("@/lib/club/engage-actions", () => ({}));
vi.mock("@/lib/club/thread-actions", () => ({}));
vi.mock("@/lib/club/feed-actions", () => ({}));
vi.mock("server-only", () => ({}));

import { LOCALES } from "@/lib/i18n/config";
import { DEC18_BLOG_COPY, DEC18_NETWORK_COPY } from "@/lib/i18n/dec18-network";
import { firstPicture } from "@/lib/club/post-video";

import { PostEngage, type CommentItem, type CommentWriters } from "./comments";
import { postEngageCopy } from "./post-engage";

const comment = (id: string, name: string, extra: Partial<CommentItem> = {}): CommentItem => ({
  id,
  parentId: null,
  body: `Words of ${name}`,
  when: "1 h",
  upvotes: 0,
  upvoted: false,
  own: false,
  level: 0,
  rp: 0,
  author: { handle: name.toLowerCase(), businessName: name, logoUrl: null, href: `/@${name.toLowerCase()}` },
  ...extra,
});

const writers: CommentWriters = {
  current: "p2",
  profiles: [
    { id: "p1", name: "Brightframe Studio", handle: "brightframe", logoUrl: null },
    { id: "p2", name: "Shop Example", handle: "shop-example", logoUrl: null },
  ],
};

const render = (props: { writers?: CommentWriters | null; comments?: CommentItem[]; locale?: "en" | "it" }) => {
  const locale = props.locale ?? "en";
  const engage = postEngageCopy(locale);
  return renderToStaticMarkup(
    createElement(PostEngage, {
      postId: "20000000-0000-4000-8000-000000000001",
      comments: props.comments ?? [],
      upvote: null,
      save: null,
      share: null,
      views: 0,
      signIn: null,
      copy: engage.comments,
      locale,
      rank: engage.rank,
      discussionHref: "/post/1",
      full: true,
      writers: props.writers,
    }),
  );
};

describe("the comment box", () => {
  it("says who is writing, with a choice for a member with several profiles", () => {
    const html = render({ writers });
    expect(html).toContain("Commenting as");
    expect(html).toMatch(/<select name="as"[^>]*>/);
    expect(html).toContain('<option value="p1">Brightframe Studio</option>');
    expect(html).toContain('<option value="p2" selected="">Shop Example</option>');
    expect(render({ writers, locale: "it" })).toContain(DEC18_NETWORK_COPY.it.comments.as);
  });

  it("only names the profile of a member with one", () => {
    const html = render({ writers: { current: "p1", profiles: writers.profiles.slice(0, 1) } });
    expect(html).toContain("<b>Brightframe Studio</b>");
    expect(html).not.toContain("<select");
    expect(render({ writers: null })).not.toContain("Commenting as");
  });
});

describe("a comment of another profile of the account", () => {
  it("can be deleted, with its author named; a stranger's can only be reported", () => {
    const html = render({ writers, comments: [comment("c1", "Brightframe", { manage: true }), comment("c2", "Stranger")] });
    expect(html.match(/Delete comment by Brightframe/g)?.length).toBeGreaterThan(0);
    expect(html).not.toContain("Delete comment by Stranger");
  });
});

describe("a video without its still", () => {
  it("asks for its first picture, once", () => {
    expect(firstPicture("https://cdn.example/v.mp4")).toBe("https://cdn.example/v.mp4#t=0.1");
    expect(firstPicture("https://cdn.example/v.mp4#t=0.1")).toBe("https://cdn.example/v.mp4#t=0.1");
  });
});

describe("the words", () => {
  it("are there in every language, with their places", () => {
    for (const locale of LOCALES) {
      const network = DEC18_NETWORK_COPY[locale];
      for (const text of [network.post.edit, network.post.delete, network.post.author, network.comments.delete, network.feedback.delete, network.profile.yours, network.profile.actAs, DEC18_BLOG_COPY[locale].replyTo]) expect(text).toContain("{name}");
      if (locale !== "en") expect(DEC18_BLOG_COPY[locale].reply).not.toBe(DEC18_BLOG_COPY.en.reply);
    }
  });
});
