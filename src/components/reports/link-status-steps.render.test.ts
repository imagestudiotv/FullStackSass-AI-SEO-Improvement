import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { LinkTimeline } from "@/lib/backlinks/v2/customer-status";
import { LINK_STATUS_COPY } from "@/lib/i18n/dec12-s8";
import { LOCALES } from "@/lib/i18n/config";

import { LinkStatusSteps } from "./link-status-steps";

/** Backlink matching v2: a customer's link status with dates, in every app language. */

const timeline = (patch: Partial<LinkTimeline> = {}): LinkTimeline => ({
  status: "verified",
  pendingAt: "2026-12-01T10:00:00.000Z",
  placedAt: "2026-12-02T10:00:00.000Z",
  verifiedAt: "2026-12-03T10:00:00.000Z",
  removedAt: null,
  replacedAt: null,
  checkedAt: "2026-12-10T10:00:00.000Z",
  ...patch,
});

const render = (t: LinkTimeline, direction: "received" | "given" = "received", locale: (typeof LOCALES)[number] = "en") =>
  renderToStaticMarkup(createElement(LinkStatusSteps, { timeline: t, direction, locale }));

describe("LinkStatusSteps", () => {
  it("shows each step reached with its date, and the last check", () => {
    const html = render(timeline());
    expect(html).toContain("Pending · 1 Dec 2026");
    expect(html).toContain("Placed · 2 Dec 2026");
    expect(html).toContain("Verified · 3 Dec 2026");
    expect(html).toContain("Last checked 10 Dec 2026");
    expect(html).toContain('aria-label="Link status"');
  });

  it("shows only the steps reached", () => {
    const html = render(timeline({ status: "pending", placedAt: null, verifiedAt: null, checkedAt: null }));
    expect(html).toContain("Pending · 1 Dec 2026");
    expect(html).not.toContain("Placed");
    expect(html).not.toContain("Last checked");
  });

  it("explains a removed link from each side, and a replacement", () => {
    const removed = timeline({ status: "removed", removedAt: "2026-12-09T10:00:00.000Z" });
    expect(render(removed)).toContain("Removed · 9 Dec 2026");
    expect(render(removed)).toContain("Our team is placing a replacement.");
    expect(render(removed, "given")).toContain("This link is no longer on your page.");
    const replaced = render(timeline({ status: "replaced", removedAt: "2026-12-09T10:00:00.000Z", replacedAt: "2026-12-11T10:00:00.000Z" }));
    expect(replaced).toContain("Replaced · 11 Dec 2026");
    expect(replaced).toContain("A replacement link was placed on 11 Dec 2026.");
  });

  it("is translated in all six languages (not English copies)", () => {
    for (const locale of LOCALES) {
      const copy = LINK_STATUS_COPY[locale];
      expect(Object.values(copy.status).every((label) => label.length > 0)).toBe(true);
      if (locale !== "en") expect(copy.removedReceived).not.toBe(LINK_STATUS_COPY.en.removedReceived);
      expect(render(timeline(), "received", locale)).toContain(copy.status.verified);
    }
  });
});
