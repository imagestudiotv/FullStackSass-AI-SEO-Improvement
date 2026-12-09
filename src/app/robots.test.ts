import { describe, expect, it } from "vitest";

import robots from "./robots";

/**
 * robots.txt rules are prefixes (RFC 9309): a path is blocked when it starts
 * with a Disallow value. Checked here the way a crawler reads them.
 */
const rules = robots().rules as { disallow: string[]; allow: string };
const blocked = (path: string) => rules.disallow.some((rule) => path.startsWith(rule));

describe("robots.txt", () => {
  it("keeps crawlers off /sign-in and /sign-up with a query, not off the pages themselves (Ahrefs, 2026-12-08)", () => {
    expect(blocked("/sign-in?next=%2Fnetwork")).toBe(true);
    expect(blocked("/sign-up?next=%2Fpricing&plan=grow")).toBe(true);
    expect(blocked("/sign-in")).toBe(false);
    expect(blocked("/sign-up")).toBe(false);
    expect(blocked("/")).toBe(false);
    expect(blocked("/network")).toBe(false);
    expect(blocked("/blog/sign-in-tips")).toBe(false);
  });
});
