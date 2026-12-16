import { describe, expect, it } from "vitest";

import {
  appendEndBlocks,
  applyTldr,
  BLOCK_IDS,
  citedSources,
  endBlockLinks,
  insertMidArticle,
  recommendedBlock,
  sourceLink,
  sourcesBlock,
  tldrLabel,
} from "@/lib/articles/article-blocks";
import type { ResearchBrief } from "@/lib/articles/research-types";
import { applyTableOfContents } from "@/lib/articles/toc";

/**
 * The parts of Daniel's benchmark article (2026-11-30) that are not body
 * sections: the TL;DR after the intro, the contents list after it, and the
 * end blocks after the FAQ.
 */

const intro = "<p>This guide gives you a plan for executive trips in Toronto, from the profile to the backup plan.</p>";
const tldr = "<h2>TL;DR</h2><ul><li>One</li><li>Two</li><li>Three</li><li>Four</li><li>Five</li><li>Six</li></ul>";
const body = "<h2>Start with a plan</h2><p>Plan first.</p><h2>Build the profile</h2><p>Profile.</p><h2>Plan for delays</h2><p>Delays.</p>";
const faq = "<h2>Frequently asked questions</h2><h3>How far ahead?</h3><p>Two days.</p>";

const order = (html: string, ...parts: string[]) => {
  const at = parts.map((part) => html.indexOf(part));
  expect(at.every((i) => i >= 0)).toBe(true);
  expect([...at].sort((a, b) => a - b)).toEqual(at);
};

describe("the TL;DR", () => {
  it("is marked, capped at five points, and the contents list goes after it without listing it", () => {
    const html = applyTableOfContents(applyTldr(intro + tldr + body + faq, { enabled: true, language: "English" }), { enabled: true, language: "English" });
    expect(html).toContain(`<h2 id="${BLOCK_IDS.tldr}">TL;DR</h2>`);
    expect(html).not.toContain("<li>Six</li>");
    order(html, intro, `id="${BLOCK_IDS.tldr}"`, "<strong>Contents</strong>", 'id="start-with-a-plan"');
    expect(html).not.toContain(`href="#${BLOCK_IDS.tldr}"`);
    expect(html).toContain('href="#start-with-a-plan"');
  });

  it("is moved to right after the intro when the writer put it later, with its localized label", () => {
    const html = applyTldr(intro + body.replace("<h2>Build", `${tldr.replace("TL;DR", "In breve")}<h2>Build`) + faq, { enabled: true, language: "Italian" });
    order(html, intro, `<h2 id="${BLOCK_IDS.tldr}">In breve</h2>`, "Start with a plan", "Build the profile");
    expect(tldrLabel("it")).toBe("In breve");
  });

  it("is removed when the setting is off, and never invented when the writer wrote none", () => {
    expect(applyTldr(intro + tldr + body, { enabled: false })).not.toMatch(/TL;DR|<li>One/);
    const without = intro + body;
    expect(applyTldr(without, { enabled: true })).toBe(without);
  });

  it("is not listed in the contents even when it was never marked", () => {
    const html = applyTableOfContents(intro + tldr + body, { enabled: true });
    expect(html).not.toMatch(/href="#tl-?dr"/);
    order(html, "TL;DR", "<strong>Contents</strong>", "Start with a plan");
  });

  it("is stable: running the tidy-up twice changes nothing", () => {
    const once = applyTldr(intro + tldr + body, { enabled: true });
    expect(applyTldr(once, { enabled: true })).toBe(once);
  });
});

const research = (sources: { id: string; url: string; title: string; quote: string }[]): ResearchBrief => ({
  version: 1,
  status: "ready",
  mode: "on",
  question: "q",
  intent: "informational",
  businessAngle: "",
  subquestions: [],
  sources: sources.map((s) => ({ id: s.id, url: s.url, title: s.title, excerpt: `Intro. ${s.quote} More.`, retrievedAt: "2026-11-01T00:00:00Z" })),
  claims: sources.map((s) => ({ sourceId: s.id, text: s.quote, quote: s.quote })),
  warnings: [],
  checkedAt: "2026-11-01",
});

const cards = research([
  { id: "S1", url: "https://www.reedmackay.com/insights/ea-travel", title: "12 practical corporate travel strategies for EAs and PAs | Reed & Mackay", quote: "Build a traveller profile with every preference before booking anything." },
  { id: "S2", url: "https://navan.com/blog/itinerary-checklist", title: "Executive travel itinerary checklist", quote: "Keep one itinerary with confirmation numbers for every booking made." },
  { id: "S3", url: "https://www.canada.ca/en/revenue-agency/travel.html", title: "Directive on Travel - Canada Revenue Agency", quote: "Travel must be authorized in advance by the delegated manager." },
]);

describe("the Sources list", () => {
  it("lists only the evidence sources the text names, as 'Title, Publisher'", () => {
    const text = "<p>As Reed &amp; Mackay recommends, build the profile first.</p><p>The Navan checklist keeps one itinerary.</p>";
    const cited = citedSources(text, cards);
    expect(cited.map((s) => s.url)).toEqual(["https://www.reedmackay.com/insights/ea-travel", "https://navan.com/blog/itinerary-checklist"]);
    expect(cited[0]).toEqual({ url: "https://www.reedmackay.com/insights/ea-travel", title: "12 practical corporate travel strategies for EAs and PAs", publisher: "Reed & Mackay" });
    expect(sourceLink(cards.sources[2])).toMatchObject({ title: "Directive on Travel", publisher: "Canada Revenue Agency" });

    const block = sourcesBlock(cited, "English");
    expect(block?.kind).toBe("sources");
    expect(block?.html).toBe(
      `<h2 id="${BLOCK_IDS.sources}">Sources</h2><ul>` +
        '<li><a href="https://www.reedmackay.com/insights/ea-travel">12 practical corporate travel strategies for EAs and PAs, Reed &amp; Mackay</a></li>' +
        '<li><a href="https://navan.com/blog/itinerary-checklist">Executive travel itinerary checklist, navan.com</a></li></ul>',
    );
  });

  it("names a source by its publisher in any case, or not at all: a page never named is not listed", () => {
    expect(citedSources("<p>The CANADA REVENUE AGENCY directive asks for approval first.</p>", cards).map((s) => s.publisher)).toEqual(["Canada Revenue Agency"]);
    expect(citedSources("<p>Plan ahead and keep one itinerary.</p>", cards)).toEqual([]);
  });

  it("never lists a source the writer was not given as evidence, or research that was not ready", () => {
    const unchecked = { ...cards, claims: cards.claims.map((claim) => ({ ...claim, quote: "not in the excerpt at all, so never shown" })) };
    expect(citedSources("<p>As Reed & Mackay recommends.</p>", unchecked)).toEqual([]);
    expect(citedSources("<p>As Reed & Mackay recommends.</p>", { ...cards, status: "incomplete" })).toEqual([]);
    expect(citedSources("<p>As Reed & Mackay recommends.</p>", null)).toEqual([]);
  });

  it("never lists a competitor or a seller research refused, when told who they are", () => {
    const text = "<p>As Reed &amp; Mackay recommends. The Navan checklist helps. See the Canada Revenue Agency directive.</p>";
    const seller = {
      ownNames: ["Brightframe Studio"], ownHosts: ["shop.example"], industry: null, services: [], country: null, language: "English", area: null, places: [],
      servesWidely: false, competitors: [{ name: "Reed & Mackay", host: null }], allowedCompetitors: [],
    };
    const hosts = (options?: Parameters<typeof citedSources>[2]) => citedSources(text, cards, options).map((s) => new URL(s.url).hostname);
    expect(hosts()).toEqual(["www.reedmackay.com", "navan.com", "www.canada.ca"]);
    expect(hosts({ seller, excluded: [{ host: "navan.com", name: null }] })).toEqual(["www.canada.ca"]);
  });

  it("has no block when nothing is cited", () => {
    expect(sourcesBlock([], "English")).toBeNull();
    expect(sourcesBlock([{ url: "https://a.example/x", title: "T", publisher: "P" }], "German")?.html).toContain(">Quellen</h2>");
  });
});

describe("the end blocks", () => {
  const sources = sourcesBlock([{ url: "https://navan.com/a", title: "Checklist", publisher: "Navan" }], "English");
  const recommended = recommendedBlock([{ url: "https://example.com/blog/airport-transfers", title: "Corporate airport transfers" }], "English");
  const contact = { kind: "contactCard" as const, html: `<h3 id="${BLOCK_IDS.contactCard}">Example Limo</h3><p>info@example.com</p>` };

  it("come after the FAQ as contact card, Sources, Recommended, whatever order they are given in", () => {
    const html = appendEndBlocks(intro + body + faq, [recommended, null, sources, contact]);
    order(html, "Two days.", "info@example.com", ">Sources</h2>", "Checklist, Navan", ">Recommended</h2>", "Corporate airport transfers");
    expect(html).toContain('<a href="https://example.com/blog/airport-transfers"');
  });

  it("are replaced, not added again, on a second run, and removed when no longer wanted", () => {
    const once = appendEndBlocks(intro + body + faq, [sources, recommended]);
    expect(appendEndBlocks(once, [sources, recommended])).toBe(once);
    const without = appendEndBlocks(once, [recommended]);
    expect(without).not.toContain("Sources");
    expect(without).toContain("Recommended");
    expect(appendEndBlocks(intro + body, [])).toBe(intro + body);
  });

  it("name the Sources links a translation must keep, and only those", () => {
    const html = appendEndBlocks(`${intro}<p><a href="https://other.example/x">inline</a></p>${body}${faq}`, [sources, recommended]);
    expect(endBlockLinks(html, "sources")).toEqual(["https://navan.com/a"]);
    expect(endBlockLinks(intro + body, "sources")).toEqual([]);
  });

  it("are never listed in the contents", () => {
    const html = applyTableOfContents(appendEndBlocks(intro + body + faq, [sources, recommended]), { enabled: true });
    expect(html).not.toContain(`href="#${BLOCK_IDS.sources}"`);
    expect(html).not.toContain(`href="#${BLOCK_IDS.recommended}"`);
  });

  it("keep a block in the middle of the body for part E's map card, never in the TL;DR, the FAQ or the end", () => {
    const card = `<h3 id="map-card">Find us</h3><p>Address</p>`;
    const html = insertMidArticle(appendEndBlocks(intro + applyTldr(tldr, { enabled: true }) + body + faq, [sources]), card, { faq: true });
    order(html, "Plan first.", "Find us", "Build the profile", "Profile.", "Two days.", ">Sources</h2>");
  });
});
