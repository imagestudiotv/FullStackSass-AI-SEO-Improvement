import { describe, expect, it } from "vitest";

import { cleanCollabReview, cleanCollabTitle, collabComplete, collabEventKey, collabSide } from "./collab-rules";
import { awardWeek } from "./engage-config";

describe("collaborations", () => {
  it("takes a 3-160 character title on one line", () => {
    expect(cleanCollabTitle("  Joint   webinar\non SEO ")).toBe("Joint webinar on SEO");
    expect(cleanCollabTitle("ab")).toBeNull();
    expect(cleanCollabTitle("x".repeat(161))).toBeNull();
    expect(cleanCollabTitle(undefined)).toBeNull();
  });

  it("takes a 20-600 character review, keeping paragraphs", () => {
    expect(cleanCollabReview("Great partner,\r\n\r\n\r\n\r\nfast and   clear.")).toBe("Great partner,\n\nfast and clear.");
    expect(cleanCollabReview("Too short")).toBeNull();
    expect(cleanCollabReview("y".repeat(601))).toBeNull();
  });

  it("knows which side a member speaks for", () => {
    const row = { requesterProfileId: "a", partnerProfileId: "b" };
    expect(collabSide(row, ["a", "z"])).toBe("requester");
    expect(collabSide(row, ["b"])).toBe("partner");
    expect(collabSide(row, ["z"])).toBeNull();
  });

  it("is complete only when confirmed and reviewed by both", () => {
    const base = { status: "confirmed", requesterReview: "Good work together.", partnerReview: "Very helpful partner." };
    expect(collabComplete(base)).toBe(true);
    expect(collabComplete({ ...base, partnerReview: null })).toBe(false);
    expect(collabComplete({ ...base, requesterReview: "  " })).toBe(false);
    expect(collabComplete({ ...base, status: "pending" })).toBe(false);
  });

  it("rewards each pair of profiles once", () => {
    expect(collabEventKey("b")).toBe("collaboration:b");
  });
});

describe("the weekly editorial award's week", () => {
  it("is the UTC Monday of the week", () => {
    expect(awardWeek(new Date("2026-12-05T10:00:00Z"))).toBe("2026-11-30");
    expect(awardWeek(new Date("2026-11-30T00:00:00Z"))).toBe("2026-11-30");
    expect(awardWeek(new Date("2026-12-06T23:59:59Z"))).toBe("2026-11-30");
    expect(awardWeek(new Date("2026-12-07T00:00:00Z"))).toBe("2026-12-07");
  });
});

describe("Pro reward days left", () => {
  it("rounds up and never goes below 0", async () => {
    const { daysLeft } = await import("./pro-rules");
    const now = new Date("2026-12-05T12:00:00Z");
    expect(daysLeft(new Date("2026-12-12T11:00:00Z"), now)).toBe(7);
    expect(daysLeft(new Date("2026-12-01T00:00:00Z"), now)).toBe(0);
    expect(daysLeft(null, now)).toBe(0);
  });
});
