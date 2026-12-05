import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { CollabView } from "@/lib/club/collaborations";
import { achievementsFor, type ProfileStats } from "@/lib/club/engage-rules";
import type { OwnedProfile } from "@/lib/club/ownership";
import { ENGAGE_COPY } from "@/lib/i18n/network";
import { GROWTH_COPY } from "@/lib/i18n/network-growth";

/**
 * The growth gap build as a member sees it (design repget-network-rewards-edition.html):
 * the reputation page's Credits wallet card, tasks 7-8 and the invitation /
 * composer links, the Pro reward waiting while on Pro, the challenge's
 * "Share your results", and the collaborations page.
 */

vi.mock("next/link", async () => {
  const { createElement: h } = await import("react");
  return { default: ({ href, children, scroll: _s, prefetch: _p, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => h("a", { href, ...rest }, children) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/db", () => ({ db: {}, isDatabaseConfigured: () => false }));
vi.mock("@/lib/club/actions", () => ({}));
vi.mock("@/lib/club/engage-actions", () => ({}));
vi.mock("@/lib/club/collab-actions", () => ({}));

import { ChallengesView } from "./challenges-page";
import { CollaborationsView } from "./collaborations-page";
import { ReputationView, type ReputationData } from "./reputation-page";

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
  referrals: 5,
  views: 1500,
  clicks: 10,
  collaborations: 1,
  weekly: 0,
  feedback: 0,
};

const reputation = (extra: Partial<ReputationData> = {}): ReputationData => ({
  profile: { id: OWNED.id, handle: OWNED.handle, businessName: OWNED.businessName, logoUrl: null },
  owned: [OWNED],
  total: 620,
  month: 120,
  activity: [{ id: "e1", reason: "collaboration", amount: 150, createdAt: NOW, source: { handle: "other", businessName: "Other Co" } }],
  rewards: {
    streak: { current: 2, best: 2, today: "2026-12-04", active: true },
    todayTasks: [],
    milestones: [
      { id: "streak-7", current: 2, target: 7, claimed: false, ready: false, blocked: false },
      { id: "streak-14", current: 2, target: 14, claimed: false, ready: false, blocked: false },
      { id: "streak-30", current: 2, target: 30, claimed: false, ready: false, blocked: false },
      { id: "referral-5", current: 5, target: 5, claimed: false, ready: true, blocked: true },
    ],
    referrals: 5,
  },
  achievements: achievementsFor(stats),
  done: [],
  referrals: { validated: 5, pending: 0 },
  inviteLink: "https://www.repget.com/network/join/my-shop",
  credits: 12,
  collabWaiting: 2,
  ...extra,
});

const html = (element: ReturnType<typeof createElement>) => renderToStaticMarkup(element);

describe("the reputation page (growth)", () => {
  it("shows the Credits wallet card, tasks 7-8, the invitation dialog and composer links, and 30 achievements", () => {
    const out = html(createElement(ReputationView, { locale: "en", data: reputation() }));
    expect(out).toContain("Spendable promotion wallet");
    expect(out).toContain(`href="/network/credits?id=${OWNED.id}"`);
    expect(out).toContain(">12<");
    expect(out).toContain("Complete a collaboration");
    expect(out).toContain("+150 Reputation");
    expect(out).toContain("Find partners");
    expect(out).toContain('href="/network/explore"');
    expect(out).toContain("Contributor of the week");
    expect(out).toContain("+250 Reputation");
    expect(out).toContain('href="/network/collaborations"');
    expect(out).toContain("2 waiting for you");
    expect(out).toContain('href="/network/reputation?invite=1"');
    expect(out).toContain('href="/network?compose=1"');
    expect(out).not.toContain('href="#invite-friends"');
    expect(out).toContain("Confirmed collaboration · Other Co");
    expect(out).toContain(" / 30");
  });

  it("keeps the Pro reward waiting while the profile has Pro", () => {
    const out = html(createElement(ReputationView, { locale: "en", data: reputation() }));
    expect(out).toContain("Available when on Free");
    expect(out).not.toContain("Claim reward");
    const fr = html(createElement(ReputationView, { locale: "fr", data: reputation() }));
    expect(fr).toContain(ENGAGE_COPY.fr.rewards.availableOnFree);
  });
});

describe("challenges (growth)", () => {
  it("opens the composer to share the results", () => {
    const out = html(createElement(ChallengesView, { locale: "en", owned: [OWNED], profile: OWNED, progress: { "visibility-week": "complete" } }));
    expect(out).toContain('href="/network?compose=1"');
    expect(out).toContain("Share your results");
  });
});

describe("the collaborations page", () => {
  const other = { id: "22222222-2222-4222-8222-222222222222", handle: "partner-co", businessName: "Partner Co", logoUrl: null };
  const item = (extra: Partial<CollabView>): CollabView => ({
    id: "c1",
    side: "partner",
    status: "pending",
    title: "Joint webinar",
    other,
    myReview: null,
    theirReview: null,
    completedAt: null,
    createdAt: NOW,
    ...extra,
  });

  it("lists requests to confirm, reviews to write, completed and sent ones, with the request form", () => {
    const out = html(
      createElement(CollaborationsView, {
        locale: "en",
        owned: [OWNED],
        profile: OWNED,
        partner: "@partner-co",
        items: [
          item({}),
          item({ id: "c2", status: "confirmed", side: "requester", theirReview: "A reliable and fast partner." }),
          item({ id: "c3", status: "confirmed", side: "requester", completedAt: NOW, theirReview: "Great to work with them." }),
          item({ id: "c4", status: "declined", side: "requester" }),
        ],
      }),
    );
    expect(out).toContain("Waiting for your confirmation");
    expect(out).toContain("</svg> Confirm</button>");
    expect(out).toContain("Decline");
    expect(out).toContain("Review by Partner Co:");
    expect(out).toContain("Your review of Partner Co");
    expect(out).toContain("Completed on 4 Dec 2026 · +150 Reputation each");
    expect(out).toContain("Declined");
    expect(out).toContain('value="@partner-co"');
    expect(out).toContain('href="/@partner-co"');
  });

  it("explains the flow when there is none yet, in the member's language", () => {
    const out = html(createElement(CollaborationsView, { locale: "it", owned: [OWNED], profile: OWNED, partner: "", items: [] }));
    expect(out).toContain(GROWTH_COPY.it.collab.empty);
    expect(out).toContain(GROWTH_COPY.it.collab.requestTitle);
  });
});
