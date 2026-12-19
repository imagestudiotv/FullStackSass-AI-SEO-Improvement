import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { FeedPost } from "@/lib/club/feed";
import type { NotificationView } from "@/lib/club/notifications";
import { DEC12_NETWORK_COPY } from "@/lib/i18n/dec12-s3";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";
import { NETWORK_COPY } from "@/lib/i18n/network";

/**
 * Daniel's 12 Dec 2026 Network ticket as members see it: links in posts and
 * comments, the photo gallery, notification rows that are real links, the
 * own-comment upvote that explains itself, the crop editor and the visitor's
 * left panels.
 */

vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, scroll: _s, prefetch: _p, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/network" }));
vi.mock("@/lib/db", () => ({ db: {}, isDatabaseConfigured: () => false }));
vi.mock("@/lib/club/actions", () => ({}));
vi.mock("@/lib/club/engage-actions", () => ({}));
vi.mock("@/lib/club/thread-actions", () => ({}));
vi.mock("@/lib/club/feed-actions", () => ({}));
vi.mock("@/lib/club/profile-actions", () => ({ repositionProfileImageAction: vi.fn(), resetProfileImageAction: vi.fn() }));
vi.mock("./feed-load", () => ({}));

import { NotificationsView } from "./notifications-page";
import { PostCard } from "./post-card";
import { postEngageCopy, postEngageProps } from "./post-engage";
import { PostText } from "./post-text";
import { CropEditor } from "./profile-crop";
import { GrowPanel, JoinPanel } from "./join-panel";

const NOW = new Date("2026-12-12T12:00:00Z");
const html = (node: ReturnType<typeof createElement>) => renderToStaticMarkup(node);

const post = (extra: Partial<FeedPost> = {}): FeedPost => ({
  id: "20000000-0000-4000-8000-000000000001",
  body: "Hello",
  linkUrl: null,
  createdAt: new Date(NOW.getTime() - 60 * 60 * 1000),
  upvotes: 0,
  author: { id: "00000000-0000-4000-8000-000000000001", handle: "biz-1", businessName: "Business 1", logoUrl: null, team: false },
  ...extra,
});

const card = (p: FeedPost) => html(createElement(PostCard, { post: p, locale: "en", copy: NETWORK_COPY.en.feed, when: "1h ago", upvoted: false, following: false, own: false, signIn: null }));

describe("hashtags in posts", () => {
  const links = (out: string, topic: string) => out.split(`topic=${topic}"`).length - 1;
  it("are links once each: in the text, or below it while See more hides them", () => {
    const short = card(post({ body: "Live now #Aurora #Harbor" }));
    expect([links(short, "Aurora"), links(short, "Harbor")]).toEqual([1, 1]);
    const long = card(post({ body: `#Aurora ${"word ".repeat(80)} #aurora #Harbor` }));
    expect([links(long, "Aurora"), links(long, "aurora"), links(long, "Harbor")]).toEqual([1, 0, 1]);
    expect(long).toContain('class="post-tags"');
    const coloured = card(post({ body: "Big news #Aurora", background: "bg4" }));
    expect(links(coloured, "Aurora")).toBe(1);
    expect(coloured).not.toContain('class="post-tags"');
  });
});

describe("links in posts", () => {
  it("makes addresses clickable, nofollow ugc, in a new tab, and keeps hashtags", () => {
    const out = html(createElement(PostText, { text: "Our new page imagestudio.com/film-production is live. #Film", locale: "en", full: true }));
    expect(out).toContain('<a class="post-link" href="https://imagestudio.com/film-production" target="_blank" rel="nofollow ugc noopener noreferrer">imagestudio.com/film-production</a>');
    expect(out).toContain(" is live. ");
    expect(out).toContain('href="/network/trending?topic=Film"');
  });

  it("never makes a javascript: link", () => {
    const out = html(createElement(PostText, { text: "javascript:alert(1) and https://ok.example", locale: "en", full: true }));
    expect(out).not.toContain('href="javascript');
    expect(out).toContain('href="https://ok.example/"');
  });
});

describe("the photo gallery", () => {
  const photos = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ url: `https://cdn.example/p${i}.webp`, thumbUrl: `https://cdn.example/t${i}.webp`, width: 1600, height: 1200, alt: i === 0 ? "Our studio" : null }));

  it("shows one photo at its own shape, with the thumbnail and the full size in srcset", () => {
    const out = card(post({ imageUrl: "https://cdn.example/p0.webp", images: photos(1) }));
    expect(out).toContain('class="post-visual rgn-gallery rgn-gallery-single" style="aspect-ratio:1.3333333333333333"');
    expect(out).toContain('src="https://cdn.example/t0.webp"');
    expect(out).toContain("https://cdn.example/p0.webp 1600w");
    expect(out).toContain('alt="Our studio"');
    expect(out).toContain('width="1600" height="1200"');
  });

  it("lays out 2 side by side, 3 as one large and two small, 5 as a 2x2 grid with +1", () => {
    expect(card(post({ images: photos(2) }))).toContain("rgn-gallery-pair");
    expect(card(post({ images: photos(3) }))).toContain("rgn-gallery-trio");
    const five = card(post({ images: photos(5) }));
    expect(five).toContain("rgn-gallery-grid");
    expect(five.match(/class="rgn-gallery-tile"/g)).toHaveLength(4);
    expect(five).toContain('<span class="rgn-gallery-more" aria-hidden="true">+1</span>');
    expect(five).toContain('aria-label="Photos (5)"');
    expect(five).toContain('aria-label="Open photo 2 of 5"');
    // The alt text is part of the button's name (the image inside it is not read out).
    expect(five).toContain('aria-label="Open photo 1 of 5: Our studio"');
  });
});

describe("notifications", () => {
  it("are real links, so every row opens what it is about", () => {
    const item: NotificationView = {
      id: "n1",
      kind: "post_upvote",
      profileId: "11111111-1111-4111-8111-111111111111",
      postId: "p1",
      data: {},
      createdAt: new Date(NOW.getTime() - 60 * 60 * 1000),
      read: false,
      actor: { handle: "other", businessName: "Other Co", logoUrl: null },
      handle: "my-shop",
    };
    const out = html(createElement(NotificationsView, { locale: "en", items: [item, { ...item, id: "n2", kind: "follow", read: true }], unread: 1, filter: "all", hasProfile: true, now: NOW }));
    expect(out).toContain('<a class="notification-row unread" href="/post/p1"');
    expect(out).toMatch(/<a class="notification-row" href="\/@other"/);
    expect(out).not.toContain('role="button"');
  });
});

describe("comments", () => {
  it("explains why one's own comment can't be upvoted and shows its count", () => {
    const p = post();
    const extras = {
      comments: new Map([[p.id, [{ id: "c1", postId: p.id, parentId: null, body: "See https://example.com/guide.", createdAt: NOW, upvotes: 3, upvoted: false, own: true, author: { id: "a2", handle: "biz-2", businessName: "Business 2", logoUrl: null } }]]]),
      polls: new Map(),
      rp: new Map(),
      saved: new Set<string>(),
    };
    const out = html(
      createElement(PostCard, { post: p, locale: "en", copy: NETWORK_COPY.en.feed, when: "1h ago", upvoted: false, following: false, own: false, signIn: null, engage: postEngageProps(p, extras, "en", NOW, postEngageCopy("en"), true) }),
    );
    expect(out).toContain("You can&#x27;t upvote your own comment");
    expect(out).toContain('aria-disabled="true"');
    expect(out).toContain('<b class="comment-vote-count">3</b>');
    expect(out).toContain('<a class="post-link" href="https://example.com/guide"');
  });
});

describe("the crop editor", () => {
  it("frames the cover at 4.5:1 with the part the profile shows, keyboard-reachable", () => {
    const out = html(createElement(CropEditor, { kind: "cover", src: "blob:x", width: 2880, height: 1620, copy: DEC12_NETWORK_COPY.en.images, onSave: () => undefined, onCancel: () => undefined }));
    expect(out).toContain('class="rgn-crop-frame" style="aspect-ratio:4.5" tabindex="0" role="group"');
    expect(out).toContain('aria-label="Picture frame: arrow keys move the picture, + and - zoom"');
    expect(out).toContain("Visible on your profile");
    expect(out).toContain('type="range" min="1" max="5"');
  });

  it("frames the logo as a square without that band", () => {
    const out = html(createElement(CropEditor, { kind: "logo", src: "blob:x", width: 1000, height: 600, copy: DEC12_NETWORK_COPY.en.images, onSave: () => undefined, onCancel: () => undefined }));
    expect(out).toContain('style="aspect-ratio:1"');
    expect(out).not.toContain("rgn-crop-shown");
    // 600 x 600 from x 200: the picture is 1000/600 of the frame wide, moved left by a third.
    expect(out).toContain("width:166.66666666666669%;left:-33.33333333333333%;top:0%");
  });
});

describe("the visitor's left panels (16 Dec 2026 design)", () => {
  it("invite to a free business profile and to RepGet itself, in every language", () => {
    for (const locale of ["en", "es", "fr", "it", "de", "ro"] as const) {
      const words = DEC17_NETWORK_COPY[locale];
      const escaped = (text: string) => text.replace(/'/g, "&#x27;");
      const join = html(createElement(JoinPanel, { locale, signUpHref: "/sign-up?source=network" }));
      for (const text of [words.join.eyebrow, words.join.title, words.join.body, ...words.join.benefits, words.join.cta, words.join.note]) expect(join).toContain(escaped(text));
      expect(join).toContain(`repget.com/<strong>${words.join.handle}</strong>`);
      expect(join).toContain('href="/sign-up?source=network"');
      const grow = html(createElement(GrowPanel, { locale }));
      for (const text of [words.grow.brand, words.grow.title, words.grow.body, words.grow.cta]) expect(grow).toContain(escaped(text));
      expect(grow).toContain(`href="${locale === "en" ? "/" : `/${locale}`}"`);
    }
  });
});
