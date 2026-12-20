import { describe, expect, it } from "vitest";

import { RP_LEVELS } from "./engage-config";
import {
  achievementsFor,
  cleanPollOptions,
  fileHasToken,
  metaHasToken,
  parseNetworkRefCookie,
  pollPercentages,
  profileComplete,
  referralOutcome,
  rpLevel,
  shiftDay,
  txtHasToken,
  verificationDomain,
  type ProfileStats,
} from "./engage-rules";

/**
 * The engagement wave's pure rules (docs/network.md, "Wave 2"): levels from
 * the design's thresholds, streaks across UTC days, the validated-referral
 * rule, achievements and milestones, polls, and the ownership-proof checks.
 */

describe("reputation levels (design RP_LEVELS)", () => {
  it("places totals at the design's thresholds", () => {
    expect(RP_LEVELS.map((level) => level.min)).toEqual([0, 500, 2000, 5000, 15000]);
    expect(rpLevel(0).level.key).toBe("newcomer");
    expect(rpLevel(499).level.key).toBe("newcomer");
    expect(rpLevel(500).level.key).toBe("contributor");
    expect(rpLevel(1999).level.key).toBe("contributor");
    expect(rpLevel(2000).level.key).toBe("established");
    expect(rpLevel(5000).level.key).toBe("advanced");
    expect(rpLevel(15000).level.key).toBe("elite");
    expect(rpLevel(999999).level.key).toBe("elite");
    expect(rpLevel(-40).total).toBe(0);
  });

  it("measures the progress to the next level", () => {
    const state = rpLevel(1250);
    expect(state.index).toBe(1);
    expect(state.next?.key).toBe("established");
    expect(state.progress).toBe(50);
    expect(state.toNext).toBe(750);
    expect(rpLevel(20000)).toMatchObject({ next: null, progress: 100, toNext: 0 });
  });
});

describe("days", () => {
  it("are UTC days, across months and leap years", () => {
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDay("2028-03-01", -1)).toBe("2028-02-29");
  });
});

describe("the validated-referral rule (verified email AND a website)", () => {
  it.each([
    [{ emailVerified: true, hasWebsite: true, sameWorkspace: false }, "valid"],
    [{ emailVerified: false, hasWebsite: true, sameWorkspace: false }, "pending"],
    [{ emailVerified: true, hasWebsite: false, sameWorkspace: false }, "pending"],
    [{ emailVerified: true, hasWebsite: true, sameWorkspace: true }, "self"],
  ] as const)("%o is %s", (facts, outcome) => {
    expect(referralOutcome(facts)).toBe(outcome);
  });

  it("reads only well-formed invitation cookies", () => {
    expect(parseNetworkRefCookie("11111111-1111-4111-8111-111111111111.1764800000")).toEqual({
      profileId: "11111111-1111-4111-8111-111111111111",
      clickedAt: new Date(1764800000 * 1000),
    });
    expect(parseNetworkRefCookie("not-a-profile.123")).toBeNull();
    expect(parseNetworkRefCookie("11111111-1111-4111-8111-111111111111")).toBeNull();
    expect(parseNetworkRefCookie(null)).toBeNull();
  });
});

describe("profile completion and achievements", () => {
  it("needs name, category, country, tagline and an About of 20+ characters", () => {
    const full = { businessName: "Shop", category: "Retail", country: "Italy", description: "We sell.", about: "We sell handmade shoes in Milan." };
    expect(profileComplete(full)).toBe(true);
    expect(profileComplete({ ...full, about: "Too short" })).toBe(false);
    expect(profileComplete({ ...full, country: " " })).toBe(false);
  });

  it("earns achievements from real counts, with progress for the locked ones", () => {
    const stats: ProfileStats = {
      createdAt: new Date("2026-12-04T00:00:00Z"),
      verified: true,
      complete: false,
      firstPost: true,
      rp: 620,
      followers: 1,
      following: 2,
      helpful: 3,
      replies: 0,
      comments: 4,
      postUpvotes: 30,
      posts: 5,
      referrals: 0,
      views: 1200,
      clicks: 60,
      collaborations: 1,
      weekly: 0,
      feedback: 2,
    };
    const byId = Object.fromEntries(achievementsFor(stats).map((a) => [a.id, a]));
    expect(byId["early-adopter"].earned).toBe(true);
    expect(byId.verified.earned).toBe(true);
    expect(byId["profile-complete"].earned).toBe(false);
    expect(byId["rising-star"].earned).toBe(true);
    expect(byId.influential).toMatchObject({ earned: false, progress: 620, target: 5000 });
    expect(byId["community-voice"].earned).toBe(true);
    expect(byId["getting-noticed"].earned).toBe(true);
    expect(byId["community-favorite"]).toMatchObject({ earned: false, progress: 30 });
    expect(byId["regular-publisher"].earned).toBe(true);
    expect(byId["conversation-starter"]).toMatchObject({ earned: false, progress: 4 });
    expect(byId["network-ambassador"].earned).toBe(false);
    // The growth gap build: Visibility (views, clicks), Collaborator, Top Contributor, Trusted Feedback.
    expect(byId["profile-discovery"].earned).toBe(true);
    expect(byId["in-the-spotlight"]).toMatchObject({ earned: false, progress: 1200, target: 5000, category: "visibility" });
    expect(byId["website-explorer"].earned).toBe(true);
    expect(byId["traffic-builder"]).toMatchObject({ earned: false, progress: 60 });
    expect(byId.collaborator.earned).toBe(true);
    expect(byId["top-contributor"].earned).toBe(false);
    expect(byId["trusted-feedback"]).toMatchObject({ earned: false, progress: 2, target: 3 });
    expect(achievementsFor(stats)).toHaveLength(30);
    expect(achievementsFor({ ...stats, createdAt: new Date("2027-06-01T00:00:00Z") }).find((a) => a.id === "early-adopter")?.earned).toBe(false);
  });
});

describe("polls", () => {
  const limits = { min: 2, max: 6, length: 100 };
  it("keeps 2-6 distinct non-empty options", () => {
    expect(cleanPollOptions([" Yes ", "No", "", "yes"], limits)).toEqual(["Yes", "No"]);
    expect(cleanPollOptions(["Only one"], limits)).toBeNull();
    expect(cleanPollOptions(["a", "b", "c", "d", "e", "f", "g"], limits)).toBeNull();
    expect(cleanPollOptions(["x".repeat(101), "b"], limits)).toBeNull();
    expect(cleanPollOptions("nope", limits)).toBeNull();
  });
  it("rounds each option's share", () => {
    expect(pollPercentages([1, 2, 0])).toEqual([33, 67, 0]);
    expect(pollPercentages([0, 0])).toEqual([0, 0]);
  });
});

describe("ownership proofs", () => {
  const token = "repget-verify-abc123";
  it("finds the token in a TXT answer, chunks joined", () => {
    expect(txtHasToken([["v=spf1 -all"], ["repget-verify-", "abc123"]], token)).toBe(true);
    expect(txtHasToken([["repget-verify-other"]], token)).toBe(false);
    expect(txtHasToken([], token)).toBe(false);
  });
  it("finds the meta tag in either attribute order, and nothing else", () => {
    expect(metaHasToken(`<head><meta name="repget-verification" content="${token}"></head>`, token)).toBe(true);
    expect(metaHasToken(`<meta content='${token}' name='repget-verification' />`, token)).toBe(true);
    expect(metaHasToken(`<meta name="description" content="${token}">`, token)).toBe(false);
    expect(metaHasToken(`<p>repget-verification ${token}</p>`, token)).toBe(false);
  });
  it("matches the file's text exactly, whitespace aside", () => {
    expect(fileHasToken(`  ${token}\n`, token)).toBe(true);
    expect(fileHasToken(`<html>${token}</html>`, token)).toBe(false);
  });
  it("verifies the website's host without www", () => {
    expect(verificationDomain("https://www.Shop.com/path")).toBe("shop.com");
    expect(verificationDomain("not a url")).toBeNull();
    expect(verificationDomain("http://localhost:3000")).toBeNull();
  });
});
