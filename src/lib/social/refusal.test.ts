import { describe, expect, it } from "vitest";

import { countsAsRefusal, mayBeLive, refusalKind } from "./refusal";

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
    ["User is suspended", {}],
    ["User has been suspended", {}],
    ["The user is banned from posting", {}],
    ["This account has been blocked", {}],
    ["Your account is temporarily blocked from performing this action", {}],
    ["You have been temporarily blocked from performing this action.", {}],
    ["You're temporarily blocked from using this feature because you shared something that isn't allowed", {}],
    ["Account has been deactivated", {}],
    ["AccountTakedown", {}],
    ["AccountDeactivated", {}],
    ["ExpiredToken", {}],
    ["InvalidToken", {}],
    ["Invalid or expired token", {}],
    ["Authentication failed.", {}],
    ["Media upload failed with reason: spam_risk", {}],
    ["Media upload failed with reason: spam_risk_user_banned_from_posting", {}],
    ["This TikTok creator has made too many posts via OpenAPI in the last 24 hours, so this publishing attempt is blocked to minimize spam.", {}],
    ["We restrict certain activity to protect our community. Tell us if you think we made a mistake.", {}],
    ["Wir schränken bestimmte Handlungen ein, um unsere Community zu schützen.", {}],
    ["Das Instagram- oder Threads-Konto wurde eingeschränkt.", {}],
    ["The Instagram account is restricted.", {}],
    ["Member is restricted", {}],
    ["The YouTube account of the authenticated user is suspended.", {}],
    ["Request failed with code 403 - Your account is suspended and is not permitted to access this feature.", {}],
    ["LinkedIn organization access was revoked", {}],
    ["LinkedIn organization access was revoked", { status: 403 }],
    ["Any of the pages_read_engagement, pages_manage_metadata or pages_messaging permission(s) must be granted before impersonating a user's page.", {}],
    ["OAuthException: Validate permission failed.", {}],
    ["This Page access token belongs to a Page that is not accessible.", {}],
    ["Your page was not found", {}],
    // The network's own sentence may say it where the raw answer does not.
    ["OAuthException", { userFacing: "Your Instagram token expired. Please reconnect." }],
    ["Something odd", { userFacing: "This account has been blocked" }],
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
    ["You do not have permission to use this music", {}],
    ["You are not authorized to use this music", {}],
    ["Please check the file permissions", {}],
    ["Post contains spam links", {}],
    ["Landing page not found", {}],
    ["The landing page was blocked", {}],
    ["Page not found", {}],
    ["The user's music has been blocked", {}],
    ["The link you shared was blocked", {}],
    ["This user is not allowed to post a video longer than 2 minutes.", {}],
    ["Duplicate content", { userFacing: "Reconnect the account and retry with a simpler post" }],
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

describe("a refusal nobody has read yet", () => {
  it.each(["Something odd", "Unknown error", "The platform did not publish this post", "bundle.social POST /post/ failed (400): Nope"])("counts towards a pause: %s", (reason) => {
    expect(countsAsRefusal(reason)).toBe(true);
  });

  it.each([
    "Duplicate content",
    "The aspect ratio is not supported",
    "This file is too large. It is SIZE but the maximum size is SIZE.",
    "Media upload failed with reason: picture_size_check_failed",
    "Media upload failed with reason: file_format_check_failed",
    "The text is longer than 300 characters",
    "This user is not allowed to post a video longer than 2 minutes.",
    "You do not have permission to use this music",
    "Post contains spam links",
    // Passing faults, and RepGet's own side.
    "An unexpected error has occurred. Please retry your request later.",
    "getaddrinfo EAI_AGAIN graph.facebook.com",
    "Video publish timed out",
    "Request failed with code 503",
    "Unable to fetch media from URL, got status code: 403 Restricted by TBS blocklist",
    // These pause at once.
    "User is suspended",
    "Monthly post limit reached. Limit for this month is 20 posts.",
  ])("does not: %s", (reason) => {
    expect(countsAsRefusal(reason)).toBe(false);
  });

  it("does not when the network's sentence for people says it is the content, or the request was RepGet's own fault", () => {
    expect(countsAsRefusal("Error 4711", { userFacing: "The video is too long" })).toBe(false);
    expect(countsAsRefusal("Unauthorized", { status: 401 })).toBe(false);
    expect(countsAsRefusal("You do not have access to this team", { status: 403 })).toBe(false);
    expect(countsAsRefusal("Slow down", { status: 429 })).toBe(false);
  });
});
