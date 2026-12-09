import { describe, expect, it } from "vitest";

import { isNetworkPath, newUserPath, NETWORK_WEBSITE_STEP, signedInPath, withNetworkSource } from "./new-user";

/**
 * Where a new account lands (client, 2026-12-08: a Google sign-up from the
 * Network's feed landed in the feed with no website).
 */
describe("a new account from the Network", () => {
  it("starts at the website step when the sign-up came from the Network", () => {
    expect(newUserPath(null, true)).toBe(NETWORK_WEBSITE_STEP);
    expect(newUserPath("/network/explore", true)).toBe(NETWORK_WEBSITE_STEP);
  });

  it("starts at the website step when ?next= is a Network page, even without the marker", () => {
    for (const next of ["/network", "/network?compose=1", "/it/network/trending", "/network/u/acme", "/@acme"]) {
      expect(newUserPath(next, false)).toBe(NETWORK_WEBSITE_STEP);
    }
  });

  it("keeps every other ?next= (invitations, growth plan, website projects)", () => {
    expect(newUserPath("/invite/abc", false)).toBe("/invite/abc");
    expect(newUserPath("/website-projects?type=new", false)).toBe("/website-projects?type=new");
    expect(newUserPath("/onboarding/website?domain=acme.com", false)).toBe("/onboarding/website?domain=acme.com");
    expect(newUserPath(null, false)).toBe("/dashboard");
  });

  it("never follows a crafted redirect", () => {
    expect(newUserPath("//evil.example", false)).toBe("/dashboard");
    expect(newUserPath("//evil.example", true)).toBe(NETWORK_WEBSITE_STEP);
  });
});

describe("signing in from the Network", () => {
  it("returns to the Network without ?next=, and to ?next= with one", () => {
    expect(signedInPath(null, true)).toBe("/network");
    expect(signedInPath("/network/explore", true)).toBe("/network/explore");
    expect(signedInPath(null, false)).toBe("/dashboard");
  });
});

describe("the helpers", () => {
  it("tells Network pages from the rest", () => {
    expect(isNetworkPath("/networking-tips")).toBe(false);
    expect(isNetworkPath("/blog/network")).toBe(false);
    expect(isNetworkPath("/dashboard")).toBe(false);
    expect(isNetworkPath("/de/network")).toBe(true);
  });

  it("adds the marker to a link with or without a query", () => {
    expect(withNetworkSource("/sign-in")).toBe("/sign-in?source=network");
    expect(withNetworkSource("/sign-in?next=%2Fnetwork")).toBe("/sign-in?next=%2Fnetwork&source=network");
  });
});
