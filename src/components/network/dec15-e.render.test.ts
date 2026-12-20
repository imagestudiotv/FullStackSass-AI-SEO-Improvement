import { readFileSync } from "node:fs";
import path from "node:path";

import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { MemberRail } from "@/lib/club/rail-data";
import { LOCALES } from "@/lib/i18n/config";
import { DEC15_E_COPY } from "@/lib/i18n/dec15-e";
import { FEED_COPY } from "@/lib/i18n/network-feed";
import { SHELL_COPY } from "@/lib/i18n/network-shell";

/**
 * The 15 Dec 2026 live test of the Network, stream E: a deleted comment leaves the thread with a
 * toast, the ranking card's dofollow offer is gone when the link is already dofollow, and the
 * composer's four tools stay on one row on phones. (Leaving /post/<id> after deleting the post:
 * lib/club/dec15-e.test.ts isPostPage.)
 */

vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => "/network" }));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));
vi.mock("@/lib/db", () => ({ db: {}, isDatabaseConfigured: () => false }));
vi.mock("@/lib/club/actions", () => ({}));
vi.mock("@/lib/club/engage-actions", () => ({}));
vi.mock("@/lib/club/thread-actions", () => ({}));
vi.mock("@/lib/club/feed-actions", () => ({}));
vi.mock("./photo-compress", () => ({ compressPhoto: vi.fn(), uploadPostPhoto: vi.fn() }));

import { commentDeleteOutcome, PostEngage, type CommentItem, type CommentsCopy } from "./comments";
import { Composer } from "./composer";
import { postEngageCopy } from "./post-engage";
import { BrandRankingCard } from "./rail-cards";

const html = (node: ReturnType<typeof createElement>) => renderToStaticMarkup(node);

describe("BUG 1: deleting one's own comment", () => {
  const copy = postEngageCopy("en").comments as CommentsCopy;

  it("removes it with a translated toast when the action succeeds", () => {
    expect(commentDeleteOutcome({ ok: true }, copy, "en")).toEqual({ kind: "removed", toast: "Comment deleted" });
    for (const locale of LOCALES) {
      const outcome = commentDeleteOutcome({ ok: true }, copy, locale);
      expect(outcome).toEqual({ kind: "removed", toast: DEC15_E_COPY[locale].comments.deleted });
      if (locale !== "en") expect(DEC15_E_COPY[locale].comments.deleted).not.toBe(DEC15_E_COPY.en.comments.deleted);
    }
  });

  it("keeps it and says why when the action fails or throws; a lost session goes to sign-in", () => {
    expect(commentDeleteOutcome({ ok: false, error: "not_found" }, copy, "en")).toEqual({ kind: "error", message: copy.errors.not_found });
    expect(commentDeleteOutcome({ ok: false, error: "weird" }, copy, "en")).toEqual({ kind: "error", message: copy.generic });
    expect(commentDeleteOutcome(null, copy, "en")).toEqual({ kind: "error", message: copy.generic });
    expect(commentDeleteOutcome({ ok: false, error: "signin" }, copy, "en")).toEqual({ kind: "signin" });
  });

  it("still draws the thread with Delete on one's own comment and Report on others'", () => {
    const comment = (id: string, own: boolean, parentId: string | null = null): CommentItem => ({
      id,
      parentId,
      body: `Comment ${id}`,
      when: "1h",
      upvotes: 0,
      upvoted: false,
      own,
      level: 0,
      author: { handle: "shop", businessName: "Shop", logoUrl: null, href: "/@shop" },
    });
    const engage = postEngageCopy("en");
    const out = html(
      createElement(PostEngage, {
        postId: "p1",
        comments: [comment("c1", true), comment("c2", false, "c1")],
        upvote: null,
        save: null,
        share: null,
        views: 3,
        signIn: null,
        copy: engage.comments as CommentsCopy,
        locale: "en",
        rank: engage.rank,
        discussionHref: "/post/p1",
        full: true,
      }),
    );
    expect(out).toContain("Comment c1");
    expect(out).toContain("Comment c2");
    expect(out).toContain(`> ${(engage.comments as CommentsCopy).remove}</button>`);
    expect(out).toContain(`> ${(engage.comments as CommentsCopy).report}</button>`);
  });
});

function rail(linkFollowed: boolean): MemberRail {
  return {
    profile: { id: "me", handle: "my-shop", businessName: "My Shop", logoUrl: null, verified: false, linkFollowed },
    visibility: { views: 0, clicks: 0, followers: 0, strength: null, pro: false },
    rp: { total: 70, achievements: [] },
    ranking: [
      { brand: { id: "a", handle: "alpha", businessName: "Alpha", logoUrl: null, rp: 90, upvotes: 0 }, position: 1, mine: false },
      { brand: { id: "me", handle: "my-shop", businessName: "My Shop", logoUrl: null, rp: 70, upvotes: 0 }, position: null, mine: true },
    ],
    invite: { link: "https://www.repget.com/network/join/my-shop", validated: 0, pending: 0 },
    points: false,
    pro: { kind: "free" },
    proMethods: { month: { card: false, paypal: false, credits: false }, year: { card: false, paypal: false, credits: false } },
  };
}

describe("BUG 3: the ranking card's dofollow offer", () => {
  it("shows while the member's link is nofollow", () => {
    const out = html(createElement(BrandRankingCard, { locale: "en", rail: rail(false), copy: SHELL_COPY.en }));
    expect(out).toContain("ranking-link-offer");
    expect(out).toContain(SHELL_COPY.en.ranking.offerTitle);
  });

  it("is gone when the link is already dofollow (badge, purchase, plan, or one of RepGet's own), in every language", () => {
    for (const locale of LOCALES) {
      const out = html(createElement(BrandRankingCard, { locale, rail: rail(true), copy: SHELL_COPY[locale] }));
      expect(out).not.toContain("ranking-link-offer");
      expect(out).not.toContain(SHELL_COPY[locale].ranking.offerTitle);
      // The rest of the card stays.
      expect(out).toContain(SHELL_COPY[locale].ranking.title);
      expect(out).toContain(SHELL_COPY[locale].ranking.explore.replace(/&/g, "&amp;"));
    }
  });
});

describe("BUG 4: the composer's tools on phones", () => {
  it("keeps all four tools, each with its label as its name", () => {
    const out = html(createElement(Composer, { locale: "en", author: null, visitor: true, join: { signUp: "/sign-up", signIn: "/sign-in" } }));
    const copy = FEED_COPY.en.composer;
    const tools = out.match(/<button type="button" class="compose-tool">/g) ?? [];
    expect(tools).toHaveLength(4);
    for (const label of [copy.photo, copy.video, copy.background, copy.poll]) expect(out).toContain(`<span>${label}</span>`);
  });

  it("puts them in four columns at 600 px and below, labels shown, and leaves the desktop alone", () => {
    const css = readFileSync(path.join(__dirname, "composer-phone.css"), "utf8");
    const phone = css.slice(css.indexOf("@media (max-width: 600px)"));
    expect(css.indexOf("@media (max-width: 600px)")).toBeGreaterThan(-1);
    // Every rule sits inside the phone query (nothing outside it touches the desktop).
    expect(css.slice(0, css.indexOf("@media")).replace(/\/\*[\s\S]*?\*\//g, "").trim()).toBe("");
    expect(phone).toContain("grid-template-columns: repeat(4, minmax(0, 1fr))");
    expect(phone).toMatch(/button\.compose-tool span \{[^}]*display: block/);
    expect(phone).toMatch(/button\.compose-tool \{[^}]*min-width: 0/);
    // One class more than network.css's phone rules (.rgn .composer-social .compose-actions.modern), so the order of loading does not matter.
    expect(phone).toContain(".rgn .composer.composer-social .compose-actions.modern");
    const composer = readFileSync(path.join(__dirname, "composer.tsx"), "utf8");
    expect(composer).toContain('import "./composer-phone.css";');
  });
});
