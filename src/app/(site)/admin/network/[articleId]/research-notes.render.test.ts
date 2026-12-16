import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { ArticleAssessment, VerifiedOffer } from "@/lib/articles/guard-types";
import type { ResearchBrief } from "@/lib/articles/research-types";

import { ResearchNotes } from "./research-notes";

/** The facts behind the checks on the review page: the research's outcome, the sellers kept out, the own offers used. */

const offer = (over: Partial<VerifiedOffer>): VerifiedOffer => ({
  id: "O1", name: "Platter for 6", quote: "Platter for 6 people, from 180 lei", price: "from 180 lei", url: "https://shop.example/platter-6",
  pageTitle: null, origin: "page", observedAt: "2026-12-16T10:00:00.000Z", ...over,
});
const research: ResearchBrief = {
  version: 1, status: "incomplete", mode: "on", question: "Q", intent: "commercial", businessAngle: "", subquestions: [], sources: [], claims: [], warnings: [],
  checkedAt: "2026-12-16T10:00:00.000Z",
  diagnostics: { outcome: "only_sellers", counts: {}, searches: 3, candidates: 0, read: 0, sellersExcluded: 2 },
  excludedSellers: [{ host: "rival.example", name: "Rival Platters" }, { host: "other-rival.example", name: null }],
};
const assessment: ArticleAssessment = {
  version: 1, policy: "test", revision: "r", assessedAt: "2026-12-16T10:00:00.000Z", checks: [],
  basis: {
    topic: { title: "Party platters", targetKeyword: null, intent: null }, language: "en",
    seller: {
      ownNames: [], ownHosts: ["shop.example"], industry: null, services: [], country: null, language: "en", area: null, places: [],
      servesWidely: false, competitors: [], allowedCompetitors: [],
    },
    excludedSellers: [], ownStatements: [], voice: { person: "we", basis: "default" }, links: { allowedUrls: [], internalLinkTarget: 0, sources: false },
    offers: [offer({}), offer({ id: "O2", name: "Platter for 12", price: null, url: "https://shop.example/platter-12" }), offer({ id: "O3", name: "Delivery", url: "javascript:alert(1)", origin: "customer" })],
  },
};
const render = (article: Parameters<typeof ResearchNotes>[0]["article"]) => renderToStaticMarkup(createElement(ResearchNotes, { article }));

describe("the research notes on the review page", () => {
  it("say why the research fell short, who was kept out, and which own offers the text links to", () => {
    const html = render({ research, assessment, bodyHtml: '<p><a href="https://shop.example/platter-6">Platter for 6</a></p>' });
    expect(html).toContain("The pages found were other sellers&#x27; pages.");
    expect(html).toContain("Searches: 3. Usable results: 0. Pages read: 0.");
    expect(html).toContain("Rival Platters, other-rival.example");
    expect(html).toMatch(/Platter for 6, from 180 lei<span[^>]*> \(linked in the text\)/);
    expect(html).toMatch(/Platter for 12, no price<span[^>]*> \(not linked in the text\)/);
    expect(html).not.toContain("javascript:");
  });

  it("say nothing for an article written without the safer rules", () => {
    expect(render({ research: { ...research, diagnostics: undefined, excludedSellers: undefined }, assessment: null, bodyHtml: null })).toBe("");
  });
});
