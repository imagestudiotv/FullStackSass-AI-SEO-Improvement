import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db", () => ({ db: {} }));

import { customerLinkStatus, linkTimeline } from "./customer-status";
import { parseRecheck, shouldMarkRemoved } from "./recheck";

/** Backlink matching v2: reading a re-check, and the status customers see. */

describe("parseRecheck", () => {
  it("reads a found link, with or without nofollow", () => {
    expect(parseRecheck({ alive: true, rel: "", httpStatus: 200, error: null })).toBe("present");
    expect(parseRecheck({ alive: true, rel: "noopener", httpStatus: 200, error: null })).toBe("present");
    expect(parseRecheck({ alive: true, rel: "nofollow noopener", httpStatus: 200, error: null })).toBe("present_nofollow");
    expect(parseRecheck({ alive: true, rel: "sponsored", httpStatus: 200, error: null })).toBe("present_nofollow");
  });

  it("missing only when the page answered without it (or is gone)", () => {
    expect(parseRecheck({ alive: false, httpStatus: 200, error: null })).toBe("missing");
    expect(parseRecheck({ alive: false, httpStatus: 404, error: null })).toBe("missing");
    expect(parseRecheck({ alive: false, httpStatus: 410, error: null })).toBe("missing");
  });

  it("an unreachable page is no verdict", () => {
    expect(parseRecheck({ alive: false, httpStatus: null, error: "timeout" })).toBe("unreachable");
    expect(parseRecheck({ alive: false, httpStatus: 503, error: null })).toBe("unreachable");
    expect(parseRecheck({ alive: false, httpStatus: 200, error: "too large" })).toBe("unreachable");
  });

  it("marks removed only on a second missing verdict in a row", () => {
    expect(shouldMarkRemoved("missing", "missing")).toBe(true);
    expect(shouldMarkRemoved("missing", "alive")).toBe(false);
    expect(shouldMarkRemoved("missing", null)).toBe(false);
    expect(shouldMarkRemoved("unreachable", "missing")).toBe(false);
    expect(shouldMarkRemoved("present", "missing")).toBe(false);
  });
});

describe("customer status", () => {
  const facts = (status: string, patch: { removedDetectedAt?: Date | null; replacedByPlacementId?: string | null } = {}) => ({
    status,
    removedDetectedAt: null,
    replacedByPlacementId: null,
    ...patch,
  });

  it("maps the placement lifecycle to pending / placed / verified / removed / replaced", () => {
    expect(customerLinkStatus(facts("pending"))).toBe("pending");
    expect(customerLinkStatus(facts("drafted"))).toBe("pending");
    expect(customerLinkStatus(facts("published"))).toBe("placed");
    expect(customerLinkStatus(facts("unverified"))).toBe("placed");
    expect(customerLinkStatus(facts("live"))).toBe("verified");
    expect(customerLinkStatus(facts("removed"))).toBe("removed");
    expect(customerLinkStatus(facts("live", { removedDetectedAt: new Date() }))).toBe("removed");
    expect(customerLinkStatus(facts("live", { removedDetectedAt: new Date(), replacedByPlacementId: "x" }))).toBe("replaced");
    expect(customerLinkStatus(facts("cancelled"))).toBeNull();
  });

  it("dates each step reached", () => {
    const at = (d: string) => new Date(`2026-12-0${d}T10:00:00Z`);
    const timeline = linkTimeline({
      ...facts("live", { removedDetectedAt: at("9"), replacedByPlacementId: "p2" }),
      createdAt: at("1"),
      publishedAt: at("2"),
      liveAt: at("3"),
      removedAt: null,
      lastVerifiedAt: at("9"),
      replacementPlacedAt: at("9"),
    });
    expect(timeline).toEqual({
      status: "replaced",
      pendingAt: "2026-12-01T10:00:00.000Z",
      placedAt: "2026-12-02T10:00:00.000Z",
      verifiedAt: "2026-12-03T10:00:00.000Z",
      removedAt: "2026-12-09T10:00:00.000Z",
      replacedAt: "2026-12-09T10:00:00.000Z",
      checkedAt: "2026-12-09T10:00:00.000Z",
    });
    const pending = linkTimeline({ ...facts("drafted"), createdAt: at("1"), publishedAt: null, liveAt: null, removedAt: null, lastVerifiedAt: null, replacementPlacedAt: null });
    expect(pending).toMatchObject({ status: "pending", placedAt: null, verifiedAt: null, removedAt: null, checkedAt: null });
  });
});
