import { describe, expect, it } from "vitest";

import { networkAccess, type NetworkAccessFacts } from "./network-gate";

/** Client, 2026-12-08: the Network only for people with websites or businesses. */
const member: NetworkAccessFacts = { signedIn: true, admin: false, websites: 0, websiteProject: false, invitations: 0 };

describe("who may use the Network", () => {
  it("sends a signed-in member with no website to add one", () => {
    expect(networkAccess(member)).toBe("website");
  });

  it("lets in a member with a website, owned or shared", () => {
    expect(networkAccess({ ...member, websites: 1 })).toBe("open");
  });

  it("lets in a member whose website RepGet is building, or who was invited to one", () => {
    expect(networkAccess({ ...member, websiteProject: true })).toBe("open");
    expect(networkAccess({ ...member, invitations: 1 })).toBe("open");
  });

  it("never stops a visitor (the Network is public) or an administrator", () => {
    expect(networkAccess({ ...member, signedIn: false })).toBe("open");
    expect(networkAccess({ ...member, admin: true })).toBe("open");
  });
});
