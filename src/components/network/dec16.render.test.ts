import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { FeedPost } from "@/lib/club/feed";
import { NETWORK_COPY } from "@/lib/i18n/network";

/**
 * Daniel's 16 Dec 2026 Network ticket as members see it: the sizes offered
 * for new and old photos, the video's still, links on a coloured card, and
 * pictures that live on somebody else's server.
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
vi.mock("./feed-load", () => ({}));

import { Avatar } from "./avatar";
import { PostCard } from "./post-card";
import { photoSources } from "./post-gallery";
import { CoverPicture } from "./remote-picture";

const STORE = "https://s.test/storage/v1/object/public";
const html = (node: ReturnType<typeof createElement>) => renderToStaticMarkup(node);
const card = (extra: Partial<FeedPost>) =>
  html(
    createElement(PostCard, {
      post: { id: "20000000-0000-4000-8000-000000000001", body: "Hello", linkUrl: null, createdAt: new Date("2026-12-16T11:00:00Z"), upvotes: 0, author: { id: "00000000-0000-4000-8000-000000000001", handle: "brightframe", businessName: "Brightframe Studio", logoUrl: null, team: false }, ...extra } as FeedPost,
      locale: "en",
      copy: NETWORK_COPY.en.feed,
      when: "1h ago",
      upvoted: false,
      following: false,
      own: false,
      signIn: null,
    }),
  );

describe("photo sizes", () => {
  const folder = `${STORE}/article-images/network/posts/p1`;

  it("offers a new photo's three files at their true widths", () => {
    const tall = { url: `${folder}/1765000000000-abc123-v1080.webp`, thumbUrl: `${folder}/t.webp`, width: 1000, height: 1600, alt: null };
    expect(photoSources(tall)).toEqual({ src: tall.thumbUrl, srcSet: `${tall.thumbUrl} 400w, ${folder}/1765000000000-abc123-w1080.webp 675w, ${tall.url} 1000w` });
  });

  it("offers an older photo the two files it has, and one without a thumbnail itself", () => {
    const old = { url: `${folder}/1765000000000-abc123.webp`, thumbUrl: `${folder}/t.webp`, width: 1600, height: 1200, alt: null };
    expect(photoSources(old)).toEqual({ src: old.thumbUrl, srcSet: `${old.thumbUrl} 640w, ${old.url} 1600w` });
    expect(photoSources({ ...old, thumbUrl: null })).toEqual({ src: old.url });
  });

  it("keeps a tall photo's own proportions", () => {
    expect(card({ images: [{ url: `${folder}/a.webp`, thumbUrl: null, width: 900, height: 1600, alt: null }] })).toContain('rgn-gallery-single" style="aspect-ratio:0.5625"');
  });
});

describe("videos", () => {
  const base = `${STORE}/video-files/network-00000000-0000-4000-8000-000000000001/media/1765000000000-abcd1234`;

  it("shows the still and loads nothing of the video before Play", () => {
    const out = card({ videoUrl: `${base}-p1080x1920.mp4` });
    expect(out).toContain(`poster="${base}-p1080x1920.jpg"`);
    expect(out).toContain('preload="none"');
    expect(out).toContain("aspect-ratio:1080 / 1920");
  });

  it("shows the cover its author chose instead of the still", () => {
    const cover = `${STORE}/article-images/network/posts/00000000-0000-4000-8000-000000000001/1765000000000-abc123-v1080.webp`;
    const out = card({ videoUrl: `${base}-p1080x1920.mp4`, videoCoverUrl: cover });
    expect(out).toContain(`poster="${cover.replace("-v1080", "-w1080")}"`);
    expect(out).not.toContain("-p1080x1920.jpg");
    // A video without a still has one now too, and no "#t" picture.
    expect(card({ videoUrl: `${base}.mp4`, videoCoverUrl: cover })).toContain(`src="${base}.mp4"`);
  });

  it("leaves a video from before as it was", () => {
    const out = card({ videoUrl: `${base}.mp4` });
    expect(out).not.toContain("poster=");
    expect(out).toContain('preload="metadata"');
  });
});

describe("a coloured card", () => {
  it("makes its web addresses and hashtags links, and repeats no hashtag below the card", () => {
    const out = card({ background: "bg3", body: "New: https://brightframe.example/film #Launch" });
    const copy = /<div class="bg-copy">(.*?)<\/div>/.exec(out)?.[1] ?? "";
    expect(copy).toMatch(/<a class="post-link" href="https:\/\/brightframe\.example\/film" target="_blank" rel="nofollow ugc noopener noreferrer">[^<]*brightframe\.example\/film<\/a>/);
    expect(copy).toContain('<a href="/network/trending?topic=Launch" class="post-hashtag">#Launch</a>');
    expect(copy.match(/<a /g)).toHaveLength(2);
    expect(out.match(/topic=Launch"/g)).toHaveLength(1);
  });
});

describe("logos and covers", () => {
  const avatar = (logoUrl: string | null) => html(createElement(Avatar, { name: "Brightframe Studio", handle: "brightframe", logoUrl }));

  it("offers the small logo of a new upload, and the one file of an older one", () => {
    const logo = `${STORE}/article-images/network/p1/logo-1765000000000-abc123`;
    expect(avatar(`${logo}-v160.webp`)).toContain(`${logo}-w160.webp 160w`);
    expect(avatar(`${STORE}/article-images/network/p1/logo.webp`)).not.toContain("srcSet");
  });

  it("asks another server without a referrer, lazily", () => {
    const out = avatar("https://brightframe.example/favicon.ico");
    expect(out).toContain('referrerPolicy="no-referrer"');
    expect(out).toContain('loading="lazy"');
    expect(html(createElement(CoverPicture, { src: "https://brightframe.example/og.jpg", alt: "", className: "c", fallback: null }))).toContain('referrerPolicy="no-referrer"');
    expect(html(createElement(CoverPicture, { src: `${STORE}/article-images/network/p1/cover.webp`, alt: "", className: "c", fallback: null }))).not.toContain("referrerPolicy");
  });
});
