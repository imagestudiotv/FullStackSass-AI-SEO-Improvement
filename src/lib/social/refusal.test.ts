import { describe, expect, it } from "vitest";

import { mayBeLive, refusalKind } from "./refusal";

/** What a refusal is about: the account (it pauses), our own provider (it pauses for a while), or only this post. */
describe("what a refusal is about", () => {
  it.each([
    ["Error validating access token: the session has expired", {}],
    ["The access token has been revoked", {}],
    ["Please reconnect your account", {}],
    ["Social account not connected", { status: 400 }],
    ["The user has not authorized the application", {}],
    ["Missing permission: pages_manage_posts", {}],
    ["Account suspended for spam", {}],
    ["Spam risk", {}],
    ["We limit how often you can post", {}],
    ["Your account has been temporarily locked", {}],
    ["Something odd", { type: "RECONNECT_REQUIRED" }],
    ["This account has been suspended for spam", { status: 403 }],
    ["Something odd", { status: 403, type: "RECONNECT_REQUIRED" }],
    ["Something odd", { code: "HTTP:401" }],
    ["Something odd", { code: "META:190:463" }],
    ["Something odd", { code: "Meta:368" }],
    ["Something odd", { code: "TW:user-suspended" }],
    ["Something odd", { code: "PIN:2" }],
  ])("the account: %s %j", (reason, detail) => {
    expect(refusalKind(reason, detail)).toBe("account");
  });

  it.each([
    ["Duplicate content", {}],
    ["You are not allowed to create a Tweet with duplicate content", { code: "TW:403" }],
    ["This file is too large. 1 Mb max", { code: "BSKY:400" }],
    ["The aspect ratio is not supported", { code: "META:36003" }],
    ["Image format PNG is not supported", { status: 400 }],
    ["The text is longer than 300 characters", { status: 400 }],
    ["Media fetch failed: 403 Restricted by TBS blocklist", {}],
    ["Too many requests", { status: 429 }],
    ["Content policy", { code: "META:368:1404132" }],
    // RepGet's own key: nothing about the customer's account.
    ["Unauthorized", { status: 401 }],
    ["You do not have permission to access this team", { status: 403 }],
    ["A reason nobody has read yet", {}],
    ["", {}],
  ])("only this post: %s %j", (reason, detail) => {
    expect(refusalKind(reason, detail)).toBe("post");
  });

  it("our own provider's limits, which end by themselves", () => {
    expect(refusalKind("bundle.social POST /post/ failed (403): Monthly post limit reached. Limit for this month is 20 posts.", { status: 403 })).toBe("quota");
    expect(refusalKind("Not enough credits to publish this X post. Add funds to your balance and try again.")).toBe("quota");
  });
});

describe("a publish cut off", () => {
  it("may be live, unless nothing was published", () => {
    expect(mayBeLive("PUBLISH:INTERRUPTED", "Publishing was interrupted")).toBe(true);
    expect(mayBeLive("PUBLISH:INTERRUPTED", "Interrupted while uploading. Nothing was published")).toBe(false);
    expect(mayBeLive(null, "It may already be live, so check the account before retrying")).toBe(true);
    expect(mayBeLive(null, "Duplicate content")).toBe(false);
  });
});
