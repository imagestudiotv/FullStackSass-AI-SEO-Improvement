import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { achievementsFor, type ProfileStats } from "@/lib/club/engage-rules";
import type { FeedPost } from "@/lib/club/feed";
import type { NotificationView } from "@/lib/club/notifications";
import type { OwnedProfile } from "@/lib/club/ownership";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";
import { SHELL_COPY } from "@/lib/i18n/network-shell";

/**
 * The engagement wave's pages as a member sees them (design:
 * repget-network-rewards-edition.html): reputation with rewards, milestones,
 * achievements and the invitation link; challenges; verification with the
 * three proofs and the badge; notifications; saved; and a post card with
 * its poll, comments, reputation emblem and bookmark - in another language
 * too.
 */

vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, scroll: _s, prefetch: _p, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/db", () => ({ db: {}, isDatabaseConfigured: () => false }));
vi.mock("@/lib/club/actions", () => ({}));
vi.mock("@/lib/club/engage-actions", () => ({}));
vi.mock("@/lib/club/thread-actions", () => ({}));
// The feed gap build's server actions (lib/club/feed-actions.ts; components/network/feed-load.ts).
vi.mock("@/lib/club/feed-actions", () => ({}));
vi.mock("./feed-load", () => ({}));

import { ChallengesView } from "./challenges-page";
import { notificationWords, NotificationsView } from "./notifications-page";
import { PostCard } from "./post-card";
import { postEngageCopy, postEngageProps } from "./post-engage";
import { ReputationView, type ReputationData } from "./reputation-page";
import { SavedView } from "./saved-page";
import { VerifyView } from "./verify-page";

const OWNED: OwnedProfile = { id: "11111111-1111-4111-8111-111111111111", handle: "my-shop", businessName: "My Shop", logoUrl: null, visibility: "visible", websiteId: "w1", organizationId: "o1" };
const NOW = new Date("2026-12-04T12:00:00Z");

const stats: ProfileStats = {
  createdAt: new Date("2026-12-01T00:00:00Z"),
  verified: false,
  complete: true,
  firstPost: true,
  rp: 620,
  followers: 2,
  following: 0,
  helpful: 1,
  replies: 0,
  comments: 1,
  postUpvotes: 3,
  posts: 1,
  referrals: 0,
  views: 0,
  clicks: 0,
  collaborations: 0,
  weekly: 0,
  feedback: 0,
};

const reputation = (extra: Partial<ReputationData> = {}): ReputationData => ({
  profile: { id: OWNED.id, handle: OWNED.handle, businessName: OWNED.businessName, logoUrl: null },
  owned: [OWNED],
  total: 620,
  month: 120,
  activity: [
    { id: "e1", reason: "post_upvote", amount: 5, createdAt: NOW, source: { handle: "other", businessName: "Other Co" } },
    { id: "e2", reason: "profile_complete", amount: 50, createdAt: NOW, source: null },
  ],
  rewards: {
    streak: { current: 8, best: 8, today: "2026-12-04", active: true },
    todayTasks: ["contribution"],
    milestones: [
      { id: "streak-7", current: 8, target: 7, claimed: false, ready: true, blocked: false },
      { id: "streak-14", current: 8, target: 14, claimed: false, ready: false, blocked: false },
      { id: "streak-30", current: 8, target: 30, claimed: false, ready: false, blocked: false },
      { id: "referral-5", current: 0, target: 5, claimed: false, ready: false, blocked: false },
    ],
    referrals: 0,
  },
  achievements: achievementsFor(stats),
  done: ["profile_complete", "first_post"],
  credits: 12,
  collabWaiting: 1,
  ...extra,
});

const html = (element: ReturnType<typeof createElement>) => renderToStaticMarkup(element);

describe("the reputation page", () => {
  it("shows the score, the level, rewards with a claim button, the earn list, achievements and the invitation", () => {
    const out = html(createElement(ReputationView, { locale: "en", data: reputation() }));
    expect(out).toContain("YOUR NETWORK REPUTATION");
    expect(out).toContain("Level 2 · Contributor");
    expect(out).toContain("620 / 2,000 Reputation");
    expect(out).toContain("1,380 Reputation to Established");
    expect(out).toContain("+120 Reputation");
    expect(out).toContain("Network Rewards");
    expect(out).toContain("8 <span>days</span>");
    expect(out).toContain("1/3 complete");
    expect(out).toContain("Claim reward");
    expect(out).toContain("6 to go");
    expect(out).toContain("7 days of Business Pro");
    // One-time tasks done, the rest with their actions.
    expect(out.match(/class="rp-done"/g)).toHaveLength(2);
    expect(out).toContain('href="/network/verify"');
    expect(out).toContain("Community upvote · Other Co");
    expect(out).toContain("Earned, never purchased");
    expect(out).toContain("Rising Star");
    // The invitation panel is in the Network rail, not on the page (design reputationPage).
    expect(out).not.toContain("invite-friends-panel");
    expect(out).toContain("Reputation never guarantees a followed backlink.");
    expect(out).not.toContain("Demo");
  });

  it("is in the member's language", () => {
    const out = html(createElement(ReputationView, { locale: "it", data: reputation() }));
    expect(out).toContain(ENGAGE_COPY.it.rp.kicker);
    expect(out).toContain(ENGAGE_COPY.it.rewards.title);
    expect(out).toContain(ENGAGE_COPY.it.levels.contributor.name);
  });
});

describe("the challenges page", () => {
  it("offers to join, to complete, and to share once complete", () => {
    const out = html(createElement(ChallengesView, { locale: "en", owned: [OWNED], profile: OWNED, progress: { "landing-feedback": "joined", "visibility-week": "complete" } }));
    expect(out).toContain("The 7-day growth sprint");
    expect(out).toContain("Join challenge");
    expect(out).toContain("Mark complete");
    expect(out).toContain("Share your results");
    expect(out).toContain("Self-reported completion does not grant reputation points.");
  });
});

describe("the verification page", () => {
  it("shows the ownership steps, the integrations, the verify dialog's button, the link visibility block and the link-boost panel", () => {
    const out = html(
      createElement(VerifyView, {
        locale: "en",
        data: {
          owned: [OWNED],
          profile: OWNED,
          websiteUrl: "https://myshop.com/",
          verification: { domain: "myshop.com", token: "repget-verify-abc", verified: false, method: null, verifiedAt: null, lastCheckedAt: null, lastError: null },
          badge: { ok: false, checkedAt: null, code: '<a href="https://www.repget.com/@my-shop">RepGet Network: My Shop</a>' },
        },
        linkBoost: createElement("p", null, "LINK-BOOST-PANEL"),
      }),
    );
    expect(out).toContain("Website ownership");
    expect(out).toContain("Not verified");
    expect(out).toContain("myshop.com");
    // The methods are in the "Verify your website" dialog behind this button (closed on first render).
    expect(out).toContain("Verify website");
    expect(out).not.toContain("Value: repget-verify-abc");
    expect(out).toContain("Open integrations");
    expect(out).toContain("Connect / manage integration");
    expect(out).toContain(OWNED.websiteId ? `/websites/${OWNED.websiteId}/integrations` : 'href="/dashboard"');
    expect(out).toContain("Website link visibility");
    expect(out).toContain("Your free profile already includes a website link. Enhance its placement in your profile and Explore.");
    expect(out).toContain("Manage website link");
    expect(out.match(/LINK-BOOST-PANEL/g)).toHaveLength(1);
  });

  it("says when and how it was verified", () => {
    const out = html(
      createElement(VerifyView, {
        locale: "de",
        data: {
          owned: [OWNED],
          profile: OWNED,
          websiteUrl: "https://myshop.com/",
          verification: { domain: "myshop.com", token: "t", verified: true, method: "meta", verifiedAt: NOW, lastCheckedAt: NOW, lastError: null },
          badge: { ok: true, checkedAt: NOW, code: "<a></a>" },
        },
      }),
    );
    expect(out).toContain(ENGAGE_COPY.de.verify.verified);
    expect(out).toContain("(Meta-Tag)");
    expect(out).toContain(ENGAGE_COPY.de.verify.badgeOk);
  });
});

describe("the notifications page", () => {
  const item = (extra: Partial<NotificationView>): NotificationView => ({
    id: "n1",
    kind: "post_upvote",
    profileId: OWNED.id,
    postId: "p1",
    data: {},
    createdAt: new Date(NOW.getTime() - 2 * 60 * 60 * 1000),
    read: false,
    actor: { handle: "other", businessName: "Other Co", logoUrl: null },
    handle: OWNED.handle,
    ...extra,
  });

  it("words each kind and links to what it is about", () => {
    const out = html(
      createElement(NotificationsView, {
        locale: "en",
        items: [item({}), item({ id: "n2", kind: "level_up", data: { level: 1 }, actor: null, read: true }), item({ id: "n3", kind: "reward", data: { milestone: "streak-7" }, actor: null }), item({ id: "n4", kind: "message" })],
        unread: 3,
        filter: "all",
        hasProfile: true,
        now: NOW,
      }),
    );
    expect(out).toContain("Other Co upvoted your post");
    expect(out).toContain("Level 2 unlocked");
    expect(out).toContain("You are now Contributor on RepGet Network.");
    expect(out).toContain("5 credits was added to your account.");
    expect(out).toContain("New message from Other Co");
    expect(out).toContain("Unread (3)");
    expect(out).toContain("Mark all as read");
    expect(out.match(/class="unread-dot"/g)).toHaveLength(3);
  });

  it("words feedback, collaborations and the weekly award in every language", () => {
    const items = [
      item({ id: "f1", kind: "feedback", postId: null }),
      item({ id: "c1", kind: "collab_request", postId: null, data: { title: "Joint webinar" } }),
      item({ id: "c2", kind: "collab_confirmed", postId: null, data: { title: "Joint webinar" } }),
      item({ id: "w1", kind: "weekly_award", postId: null, actor: null, data: { week: "2026-11-30" } }),
    ];
    const en = html(createElement(NotificationsView, { locale: "en", items, unread: 4, filter: "all", hasProfile: true, now: NOW }));
    expect(en).toContain(`Other Co left feedback on @${OWNED.handle}.`);
    // Each opens what it is about (the rows navigate on click, so the links are read from the words).
    expect(items.map((entry) => notificationWords(entry, "en").href)).toEqual([`/@${OWNED.handle}?tab=feedback#profileFeedbackPanel`, "/network/collaborations", "/network/collaborations", "/network/reputation"]);
    expect(en).toContain("Other Co asks you to confirm the collaboration: Joint webinar.");
    expect(en).toContain("Collaboration confirmed");
    expect(en).toContain("Contributor of the week: +250 Reputation.");
    for (const locale of ["es", "fr", "it", "de", "ro"] as const) {
      const out = html(createElement(NotificationsView, { locale, items, unread: 4, filter: "all", hasProfile: true, now: NOW }));
      const words = SHELL_COPY[locale].notifications;
      for (const title of [words.feedback, words.collabRequest, words.collabConfirmed, words.weeklyAward]) expect(out).toContain(title);
    }
  });

  it("is all caught up when empty", () => {
    const out = html(createElement(NotificationsView, { locale: "fr", items: [], unread: 0, filter: "unread", hasProfile: true, now: NOW }));
    expect(out).toContain(ENGAGE_COPY.fr.notifications.emptyUnreadTitle);
  });
});

const post = (extra: Partial<FeedPost> = {}): FeedPost => ({
  id: "20000000-0000-4000-8000-000000000001",
  body: "Which channel works best? #Growth",
  linkUrl: null,
  createdAt: new Date(NOW.getTime() - 60 * 60 * 1000),
  upvotes: 4,
  author: { id: "00000000-0000-4000-8000-000000000001", handle: "biz-1", businessName: "Business 1", logoUrl: null, team: false },
  ...extra,
});

describe("a post card in the engagement wave", () => {
  it("shows the poll results once voted, the author's emblem, the comment count and the bookmark", () => {
    const p = post();
    const extras = {
      comments: new Map([
        [
          p.id,
          [
            { id: "c1", postId: p.id, parentId: null, body: "SEO for us", createdAt: NOW, upvotes: 2, upvoted: false, own: false, author: { id: "a2", handle: "biz-2", businessName: "Business 2", logoUrl: null } },
          ],
        ],
      ]),
      polls: new Map([[p.id, { options: ["SEO", "Ads"], counts: [3, 1], total: 4, mine: 0, author: false }]]),
      rp: new Map([[p.author.id, 2500]]),
      saved: new Set([p.id]),
    };
    const props = postEngageProps(p, extras, "en", NOW, postEngageCopy("en"), true);
    const out = html(
      createElement(PostCard, { post: p, locale: "en", copy: NETWORK_COPY.en.feed, when: "1h ago", upvoted: false, following: false, own: false, signIn: null, engage: props }),
    );
    expect(out).toContain("Business 1: Established reputation badge. View levels.");
    expect(out).toContain("75%");
    expect(out).toContain("4 votes");
    expect(out).toContain("Vote recorded");
    expect(out).toContain("Discussion (1)");
    expect(out).toContain("SEO for us");
    expect(out).toContain('title="Remove from saved" aria-label="Remove from saved" aria-pressed="true"');
    expect(out).toContain("Add a useful comment…");
    // The discussion page's form is the one its Comments button scrolls to.
    expect(out).toContain('id="commentForm"');
    expect(out).toContain('id="commentsSection"');
  });

  it("opens a feed card's comments in place: the Comments link keeps the discussion's address but toggles the thread (Daniel, 2026-12-08)", () => {
    const p = post();
    const extras = { comments: new Map([[p.id, [{ id: "c1", postId: p.id, parentId: null, body: "SEO for us", createdAt: NOW, upvotes: 0, upvoted: false, own: false, author: { id: "a2", handle: "biz-2", businessName: "Business 2", logoUrl: null } }]]]), polls: new Map(), rp: new Map(), saved: new Set<string>() };
    const out = html(
      createElement(PostCard, { post: p, locale: "en", copy: NETWORK_COPY.en.feed, when: "1h ago", upvoted: false, following: false, own: false, signIn: null, engage: postEngageProps(p, extras, "en", NOW, postEngageCopy("en")) }),
    );
    expect(out).toMatch(new RegExp(`<a class="post-action" href="[^"]*/post/${p.id}#commentsSection" aria-expanded="false" aria-controls="comments-${p.id}"`));
    // Closed until clicked; no second "commentForm" id on a feed of many posts.
    expect(out).not.toContain("SEO for us");
    expect(out).not.toContain('id="commentForm"');
  });

  it("lets a visitor see the choices, which lead to sign-in", () => {
    const p = post();
    const extras = { comments: new Map(), polls: new Map([[p.id, { options: ["SEO", "Ads"], counts: [0, 0], total: 0, mine: null, author: false }]]), rp: new Map(), saved: new Set<string>() };
    const out = html(
      createElement(PostCard, {
        post: p,
        locale: "es",
        copy: NETWORK_COPY.es.feed,
        when: "1 h",
        upvoted: false,
        following: false,
        own: false,
        signIn: "/sign-in?next=%2Fes%2Fnetwork",
        engage: postEngageProps(p, extras, "es", NOW, postEngageCopy("es")),
      }),
    );
    expect(out).toContain('class="poll-choice"');
    expect(out).toContain(ENGAGE_COPY.es.polls.choose);
  });

  it("lets the author vote in their own poll, then shows the results (Daniel, 2026-12-08)", () => {
    const p = post();
    const render = (poll: { mine: number | null; counts: number[]; total: number }) =>
      html(
        createElement(PostCard, {
          post: p,
          locale: "en",
          copy: NETWORK_COPY.en.feed,
          when: "1 h",
          upvoted: false,
          following: false,
          own: true,
          signIn: null,
          engage: postEngageProps(p, { comments: new Map(), polls: new Map([[p.id, { options: ["SEO", "Ads"], author: true, voters: [], ...poll }]]), rp: new Map(), saved: new Set<string>() }, "en", NOW, postEngageCopy("en")),
        }),
      );
    const before = render({ mine: null, counts: [2, 1], total: 3 });
    expect(before).toContain('class="poll-choice"');
    expect(before).not.toContain("poll-result");
    expect(before).toContain(ENGAGE_COPY.en.polls.choose);
    const after = render({ mine: 1, counts: [2, 2], total: 4 });
    expect(after).not.toContain('class="poll-choice"');
    expect(after).toContain("poll-result my-vote");
    expect(after).toContain(ENGAGE_COPY.en.polls.recorded);
  });
});

describe("the saved page", () => {
  it("invites to explore when empty and lists saved profiles", () => {
    const empty = html(createElement(SavedView, { locale: "en", tab: "posts", posts: [], profiles: [], extras: null, ownProfileIds: [], now: NOW }));
    expect(empty).toContain("Nothing saved yet");
    expect(empty).toContain('href="/network/explore"');
    const profiles = html(
      createElement(SavedView, {
        locale: "ro",
        tab: "profiles",
        posts: [],
        profiles: [{ id: "p9", handle: "lake", businessName: "Lake Studio", description: "Photos", logoUrl: null, category: "Photography", upvotes: 12 }],
        extras: null,
        ownProfileIds: [],
        now: NOW,
      }),
    );
    expect(profiles).toContain("Lake Studio");
    expect(profiles).toContain('href="/ro/@lake"');
    expect(profiles).toContain(ENGAGE_COPY.ro.saved.profiles);
  });
});
