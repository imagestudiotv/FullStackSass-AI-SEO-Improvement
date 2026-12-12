import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/lib/backlinks/v2/admin-actions", () => ({ recomputeProfiles: vi.fn(), saveMatchingV2Settings: vi.fn() }));

import type { RankedCandidate } from "@/lib/backlinks/v2/rank";
import type { ReviewMatching } from "@/lib/backlinks/v2/review";

import { RankedCandidates } from "./ranked-candidates";

/**
 * Backlink matching v2 on the review page: the ranked list with its score
 * breakdown chips, "why it fits", the suggestion and one-click Place link;
 * blocked candidates with their reasons; the host's eligibility warning.
 */

const parts = { topic: 0.82, editorial: 0.7, siteQuality: 0.6, language: 1, placementFit: 0.9, reliability: 0.92 };

const ready: RankedCandidate = {
  websiteId: "b",
  domain: "bright-smile.test",
  score: 78,
  parts,
  why: ["Topics: teeth whitening", "Same language (en)", "DA 34"],
  blocks: [],
  eligibilityReasons: [],
  suggestion: {
    targetUrl: "https://bright-smile.test/teeth-whitening/",
    anchor: "safe enamel treatment",
    anchorKind: "partial",
    paragraphIndex: 1,
    paragraphRelevance: 0.8,
    excerpt: "Many couples book professional teeth whitening before the day.",
  },
};

const blocked: RankedCandidate = {
  ...ready,
  websiteId: "c",
  domain: "crypto.test",
  score: 21,
  why: [],
  blocks: ["swap", "target_ineligible"],
  eligibilityReasons: ["no_live_articles"],
  suggestion: null,
};

const matching = (patch: Partial<ReviewMatching> = {}): ReviewMatching => ({
  host: { profiled: true, eligible: true, reasons: [], hostedThisMonth: 1, cap: 4 },
  partnerLinks: 0,
  maxPartnerLinks: 2,
  credits: 10,
  ranked: [ready, blocked],
  ...patch,
});

const render = (props: Partial<Parameters<typeof RankedCandidates>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(RankedCandidates, {
      matching: matching(),
      hostWebsiteId: "host",
      disabled: false,
      placingId: null,
      edited: false,
      onPlace: () => {},
      ...props,
    }),
  );

describe("RankedCandidates", () => {
  it("lists candidates best first with score, breakdown chips, why it fits and the suggestion", () => {
    const html = render();
    expect(html.indexOf("bright-smile.test")).toBeLessThan(html.indexOf("crypto.test"));
    expect(html).toContain(">78<");
    for (const chip of ["Topic", "Editorial", "Site quality", "Language", "Placement fit", "Reliability"]) expect(html).toContain(chip);
    expect(html).toContain("Topics: teeth whitening");
    expect(html).toContain("bright-smile.test/teeth-whitening/");
    expect(html).toContain("safe enamel treatment");
    expect(html).toContain("partial match");
    expect(html).toContain("paragraph 2");
    expect(html).toContain("1 ready");
    expect(html).toContain("1/4 this month");
  });

  it("offers one Place link per ready candidate, and Save and place link with an edit open", () => {
    expect(render().match(/>Place link</g)?.length).toBe(1);
    expect(render({ edited: true })).toContain("Save and place link");
  });

  it("shows why a candidate is blocked, with its eligibility reasons, and no button", () => {
    const html = render({ matching: matching({ ranked: [blocked] }) });
    expect(html).toContain("Already links the other way (link swap)");
    expect(html).toContain("no article has gone live yet");
    expect(html).not.toContain(">Place link<");
  });

  it("warns when the host website cannot host v2 links, with a recompute button", () => {
    const html = render({ matching: matching({ host: { profiled: true, eligible: false, reasons: ["too_few_pages"], hostedThisMonth: 0, cap: 4 } }) });
    expect(html).toContain("cannot host v2 links yet");
    expect(html).toContain("Fewer than 10 indexed pages");
    expect(html).toContain("Recompute profile");
    expect(render({ matching: matching({ host: { profiled: false, eligible: false, reasons: [], hostedThisMonth: 0, cap: 4 } }) })).toContain("no v2 profile yet");
  });

  it("says which removed link it replaces when opened from the replacement queue", () => {
    const html = render({
      replacing: { placementId: "00000000-0000-4000-8000-000000000009", beneficiaryWebsiteId: "w", beneficiaryDomain: "partner.test", targetUrl: "https://partner.test/page/" },
    });
    expect(html).toContain("Replacing the removed link to partner.test (https://partner.test/page/)");
    expect(render()).not.toContain("Replacing the removed link");
  });

  it("says so when no candidate exists", () => {
    expect(render({ matching: matching({ ranked: [] }) })).toContain("No partner website can receive a link from this article.");
  });
});
