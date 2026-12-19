import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The Earn Credits page's first render (client design and ticket, 2026-11-05):
 * the account's own code, link and balance, never the design's demo figures;
 * the share kit; and a daily card that is honest for every state of the plan.
 * The claim itself is tested on real Postgres (lib/credits/daily.concurrency.test.ts).
 */

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: ReactNode; [key: string]: unknown }) => createElement("a", { href, ...rest }, children),
}));
vi.mock("next/image", () => ({
  default: ({ src, alt }: { src: string; alt: string }) => createElement("img", { src, alt }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/db", () => ({ db: {} }));
vi.mock("@/lib/auth-guard", () => ({ requireSession: async () => ({ user: { id: "user_1" } }) }));
vi.mock("@/lib/tenant", () => ({ requireOrg: async () => ({ orgId: "org_1" }) }));
vi.mock("@/lib/websites/accessible", () => ({ hasOnlySharedWork: async () => false }));
vi.mock("@/lib/i18n/app-locale", async () => {
  const { getMessages } = await import("@/lib/i18n/messages");
  return { getAppMessages: async () => ({ locale: "en", t: getMessages("en") }) };
});
vi.mock("@/lib/credits/daily-actions", () => ({ claimDailyCreditsAction: vi.fn() }));

const claimAction = vi.hoisted(() => ({ submit: vi.fn(), enter: vi.fn() }));
vi.mock("@/lib/earn/actions", () => ({
  canEnterReferralCode: async () => false,
  listEarnClaims: async () => [],
  submitEarnClaim: claimAction.submit,
  enterReferralCode: claimAction.enter,
}));
const discover = vi.hoisted(() => ({ state: null as unknown, upvote: vi.fn(), comment: vi.fn(), draft: vi.fn(), claim: vi.fn() }));
vi.mock("@/lib/earn/discover", () => ({ loadDiscover: async () => discover.state }));
vi.mock("@/lib/earn/discover-actions", () => ({
  discoverUpvoteAction: discover.upvote,
  discoverCommentAction: discover.comment,
  discoverDraftAction: discover.draft,
  claimDiscoverBonusAction: discover.claim,
}));
const rewarded = vi.hoisted(() => ({ state: null as unknown }));
vi.mock("@/lib/earn/rewarded-ads", () => ({ loadRewardedAdState: async () => rewarded.state }));
vi.mock("@/lib/earn/rewarded-ads-actions", () => ({ startRewardedAdAction: vi.fn(), claimRewardedAdAction: vi.fn(), endRewardedAdAction: vi.fn() }));
vi.mock("@/lib/referrals/actions", () => ({
  getReferralSummary: async () => ({ code: "OWN1CODE", earned: 0, pending: 0, referrals: [] }),
}));

const paid = { plan: "paid", eligible: true, perDay: 7, paidPerDay: 7, today: 0, claimable: true, nextAt: null, streak: 0, progress: [], trialEndsAt: null };
const state = vi.hoisted(() => ({ overview: null as unknown }));
vi.mock("@/lib/credits/overview-request", () => ({ creditOverviewForRequest: async () => state.overview }));

import EarnCreditsPage from "./page";

async function render(daily: Record<string, unknown>) {
  state.overview = { balance: 41, reserved: 0, available: 41, daily: { ...paid, ...daily }, settings: {} };
  return renderToStaticMarkup(await EarnCreditsPage());
}

const story = (postId: string, extra: Record<string, unknown> = {}) => ({
  postId,
  name: "Lakeside Bakery",
  category: "Food & Drink",
  tagline: "Sourdough in Como.",
  websiteUrl: null,
  imageUrl: null,
  logoUrl: null,
  upvoted: false,
  commented: false,
  ...extra,
});

beforeEach(() => {
  claimAction.submit.mockClear();
  claimAction.enter.mockClear();
  discover.state = { businesses: [], progress: { upvotes: 0, comments: 0 }, claimed: false };
  rewarded.state = null;
});

describe("the Earn Credits page", () => {
  it("shows this account's own code, link and balance, and none of the design's demo values", async () => {
    const html = await render({});
    expect(html).toContain("OWN1CODE");
    expect(html).toContain("/r/OWN1CODE");
    expect(html).toContain("41 available");
    expect(html).not.toContain("MUH7XWWT");
    expect(html).not.toContain(">263");
  });

  it("puts the account's link in the share kit's first template, with its disclosure", async () => {
    const html = await render({});
    expect(html).toContain('id="share-kit"');
    const area = /<textarea[^>]*>([^<]*)<\/textarea>/.exec(html)?.[1] ?? "";
    expect(area).toContain("/r/OWN1CODE");
    expect(area).toContain("I may receive RepGet credits");
  });

  it("reads the reward figures from their canonical values", async () => {
    const html = await render({});
    expect(html).toContain("+20 credits");
    expect(html).toContain("+100 credits");
  });

  it("sets the artwork's words as HTML, with the reward from its canonical value", async () => {
    const html = await render({});
    expect(html).toContain("/images/earn/referral-invite.webp");
    expect(html).toContain("+100");
    expect(html).toContain("Friend joined");
    expect(html).toContain("Four people connected to RepGet, and a reward of 100 credits");
  });

  it("rendering sends no claim and enters no code", async () => {
    await render({});
    expect(claimAction.submit).not.toHaveBeenCalled();
    expect(claimAction.enter).not.toHaveBeenCalled();
  });

  it("keeps the honest-feedback and incentive disclosure on the post claim", async () => {
    const html = await render({});
    expect(html).toContain("Share an honest post");
  });

  describe("Discover & earn", () => {
    it("sits between the hero row and the share kit, with the stories from the server and none of the design's samples", async () => {
      discover.state = {
        businesses: [
          story("p1", { websiteUrl: "https://lakeside.example/", imageUrl: "https://cdn.example/bakery.jpg", upvoted: true }),
          story("p2", { name: "Harbour Bikes", category: null, tagline: "Bike repairs by the lake." }),
        ],
        progress: { upvotes: 3, comments: 1 },
        claimed: false,
      };
      const html = await render({});
      const at = html.indexOf('id="discover-earn"');
      expect(at).toBeGreaterThan(html.indexOf('id="daily"'));
      expect(at).toBeLessThan(html.indexOf('id="share-kit"'));
      expect(html).toContain("Support businesses. Earn credits.");
      expect(html).toContain("BUSINESS 1 OF 2");
      expect(html).toContain("Lakeside Bakery");
      expect(html).toContain("Harbour Bikes");
      expect(html).toContain("https://cdn.example/bakery.jpg");
      expect(html).toContain('href="https://lakeside.example/"');
      expect(html).toContain("Visit site");
      // The first story is upvoted already: its button says so and is off.
      expect(html).toContain("Upvoted");
      expect(html).toContain("20 upvotes + 10 comments =");
      expect(html).toContain("20 bonus credits");
      expect(html).toContain("3 / 20");
      expect(html).toContain("1 / 10");
      expect(html).toContain("Complete both goals to unlock 20 bonus credits.");
      expect(html).not.toContain("Claim 20 bonus credits");
      expect(html).not.toContain("Image Studio");
      expect(html).not.toContain("Simulate completed goals");
      expect(html).not.toContain("Interactive design preview");
    });

    it("offers the claim only once both goals are met, and says when it was claimed", async () => {
      discover.state = { businesses: [story("p1")], progress: { upvotes: 20, comments: 10 }, claimed: false };
      expect(await render({})).toContain("Claim 20 bonus credits");
      discover.state = { businesses: [story("p1")], progress: { upvotes: 25, comments: 12 }, claimed: true };
      const html = await render({});
      expect(html).not.toContain("Claim 20 bonus credits");
      expect(html).toContain("20 bonus credits claimed.");
      expect(html).toContain("20 / 20");
    });

    it("no Visit site without a website, and no card at all without customer stories", async () => {
      discover.state = { businesses: [story("p1")], progress: { upvotes: 0, comments: 0 }, claimed: false };
      const one = await render({});
      expect(one).toContain('id="discover-earn"');
      expect(one).not.toContain("Visit site");
      discover.state = { businesses: [], progress: { upvotes: 0, comments: 0 }, claimed: false };
      expect(await render({})).not.toContain('id="discover-earn"');
      discover.state = null;
      expect(await render({})).toContain('id="share-kit"');
    });

    it("rendering upvotes, comments, drafts and claims nothing", async () => {
      discover.state = { businesses: [story("p1")], progress: { upvotes: 20, comments: 10 }, claimed: false };
      await render({});
      expect(discover.upvote).not.toHaveBeenCalled();
      expect(discover.comment).not.toHaveBeenCalled();
      expect(discover.draft).not.toHaveBeenCalled();
      expect(discover.claim).not.toHaveBeenCalled();
    });
  });

  describe("the daily card", () => {
    it("open: offers the claim with the real amount, nothing collected yet", async () => {
      const html = await render({});
      expect(html).toContain("Claim 7 credits");
      expect(html).toContain("Not collected yet");
      expect(html).not.toContain("added automatically");
    });

    it("claimed: says what the ledger holds and when the next opens, in UTC", async () => {
      const html = await render({ today: 3, claimable: false, nextAt: new Date("2026-11-06T00:00:00Z") });
      expect(html).toContain("+3 added");
      expect(html).toContain("Next check-in: 6 Nov");
      expect(html).toContain("UTC");
      expect(html).toContain("View daily rewards");
      expect(html).not.toContain("Claim 7 credits");
    });

    it("trial: the trial's amount and days, not the paid plan's", async () => {
      const html = await render({ plan: "trial", perDay: 15, paidPerDay: 3, trialEndsAt: new Date("2026-11-07T23:00:00Z") });
      expect(html).toContain("Claim 15 credits");
      expect(html).toContain("your first 3 days, until 7 November");
    });

    it("trial over: says they ended, offers no claim", async () => {
      const html = await render({ plan: "trial_over", eligible: false, perDay: 3, paidPerDay: 3, claimable: false, trialEndsAt: new Date("2026-11-01T00:00:00Z") });
      expect(html).toContain("daily credits have ended");
      expect(html).not.toContain("Claim 3");
      expect(html).not.toContain("Check in once a day to collect your daily credits");
    });

    it("no plan: says so honestly, offers plans rather than a claim", async () => {
      const html = await render({ plan: "none", eligible: false, perDay: 3, paidPerDay: 3, claimable: false });
      expect(html).toContain("no daily credits");
      expect(html).toContain("With a paid plan you can collect 3 credits");
      expect(html).toContain('href="/billing#plan"');
      expect(html).not.toContain("Claim 3");
    });

    it("switched off: no claim and no promise of credits", async () => {
      const html = await render({ perDay: 0, paidPerDay: 0, claimable: false });
      expect(html).toContain("no daily credits");
      expect(html).not.toContain("Claim 0");
      expect(html).not.toContain("With a paid plan you can collect");
    });
  });
});

describe("Watch an ad to earn credits (ticket 2026-11-13)", () => {
  const ready = {
    rewardCredits: 2,
    dailyLimit: 10,
    watchedToday: 3,
    cooldownUntil: null,
    noAdsUntil: null,
    capReached: false,
    attemptsExhausted: false,
    adUnitPath: "/1234567/repget_rewarded",
    testMode: false,
  };

  it("says ads are unavailable while the feature is off, instead of leaving a silent gap (ticket 2026-11-19)", async () => {
    const html = await render({});
    expect(html).toContain("Watch an ad to earn credits");
    expect(html).toContain("Ads to earn credits are not available right now.");
    expect(html).not.toContain("Watch an ad</button>");
    expect(html).not.toContain("googlesyndication");
  });

  it("discloses the action, the reward and the daily limit before anything loads, and loads no ad script with the page", async () => {
    rewarded.state = ready;
    const html = await render({});
    expect(html).toContain("Watch an ad to earn credits");
    expect(html).toContain("Watch a short ad to the end and earn 2 credits, up to 10 ads a day.");
    expect(html).toContain("3 of 10 today");
    expect(html).toContain("Watch an ad</button>");
    expect(html).toContain("cannot be transferred, withdrawn or exchanged for money");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("Test ads");
  });

  it("shows the countdown during the cooldown, and says so at the daily limit", async () => {
    rewarded.state = { ...ready, cooldownUntil: new Date(Date.now() + 125_000).toISOString() };
    expect(await render({})).toMatch(/Next ad in 2:0[45]/);
    rewarded.state = { ...ready, watchedToday: 10 };
    const html = await render({});
    expect(html).toContain("You have watched today&#x27;s 10 ads. Come back tomorrow.");
    expect(html).not.toContain("Watch an ad</button>");
  });

  it("says there are no ads right now, why, and when to come back, with nothing to press meanwhile (client, 2026-12-19)", async () => {
    rewarded.state = { ...ready, noAdsUntil: new Date(Date.now() + 1_505_000).toISOString() };
    const html = await render({});
    expect(html).toContain("No ads right now");
    expect(html).toContain("Google, has no ad for you at the moment");
    expect(html).toMatch(/Try again in 25:0[45]/);
    expect(html).not.toContain("Watch an ad</button>");
    expect(html).not.toContain("Watch a short ad to the end");
    // Over: offered again.
    rewarded.state = { ...ready, noAdsUntil: new Date(Date.now() - 1000).toISOString() };
    expect(await render({})).toContain("Watch an ad</button>");
  });

  it("marks test ads", async () => {
    rewarded.state = { ...ready, testMode: true };
    expect(await render({})).toContain("Test ads");
  });
});
