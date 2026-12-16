import { describe, expect, it } from "vitest";

import { appendEndBlocks, sourcesBlock } from "@/lib/articles/article-blocks";
import { contactCardHtml, mapCardHtml } from "@/lib/articles/blocks/cards";
import { poweredByHtml } from "@/lib/articles/delivery";
import type { AssessmentBasis } from "@/lib/articles/guard-types";
import { articleLinkChecks } from "@/lib/articles/link-check";
import type { ResearchBrief } from "@/lib/articles/research-types";
import { siteUrl } from "@/lib/site-url";

const PARTNER = "https://partner.example/guide/?a=1&b=2";
const basis: AssessmentBasis = {
  topic: { title: "Platouri pentru petreceri", targetKeyword: "platouri", intent: null },
  language: "Romanian",
  seller: {
    ownNames: ["Platouri Demo"], ownHosts: ["shop.example", "www.shop.example"], industry: "catering", services: ["platouri"], country: "Romania",
    language: "Romanian", area: null, places: [], servesWidely: false,
    competitors: [{ name: "Rival Platters", host: "rival.example" }], allowedCompetitors: [],
  },
  excludedSellers: [{ host: "found-rival.example", name: null }],
  offers: [],
  ownStatements: ["Comenzi la 021 555 01 02"],
  voice: { person: "neutral", basis: "default" },
  links: { allowedUrls: [PARTNER, "https://social.example/platouridemo"], internalLinkTarget: 3, sources: true },
};
const research = {
  version: 1, status: "ready", mode: "on", question: "q", intent: "i", businessAngle: "", subquestions: [], claims: [], warnings: [], checkedAt: "2026-12-01",
  sources: [{ id: "S1", url: "https://institute.example/food?year=2026&part=1", title: "Food rules", retrievedAt: "2026-12-01", excerpt: "x" }],
} satisfies ResearchBrief;

const link = (href: string) => `<h2 id="pret">Preț</h2><p>Vezi <a href="${href.replace(/&/g, "&amp;")}">detalii</a>.</p>`;
const codes = (html: string, over: Partial<AssessmentBasis> = {}) => articleLinkChecks(html, { ...basis, ...over }, research).map((check) => `${check.status}:${check.code}`);

describe("every link of the finished article, by what it is for", () => {
  it.each([
    ["an own page", "https://www.shop.example/produse/platouri", "pass:links_ok"],
    ["a relative own page", "/produse/platouri", "pass:links_ok"],
    ["an own page with a filter", "https://shop.example/produse?tip[]=rece", "pass:links_ok"],
    ["a section", "#pret", "pass:links_ok"],
    ["a section that is gone", "#livrare", "block:broken_section_link"],
    ["the review page in RepGet's admin", `${siteUrl()}/admin/network/7#pret`, "block:admin_link"],
    ["the website's own draft preview", "https://shop.example/?p=12&preview=true", "block:admin_link"],
    ["a partner link, its & encoded in the HTML", PARTNER, "pass:links_ok"],
    ["a social profile", "https://social.example/platouridemo/", "pass:links_ok"],
    ["a known competitor", "https://blog.rival.example/oferta", "block:competitor_link"],
    ["a seller research refused", "https://www.found-rival.example/", "block:competitor_link"],
    ["a source, outside the Sources list", "https://institute.example/food?year=2026&part=1", "block:outside_link"],
    ["the business's own number", "tel:+40215550102", "pass:links_ok"],
    ["a number nobody stated", "tel:+40215559999", "block:outside_link"],
    ["an unfilled address", "[URL]", "block:placeholder_link"],
    ["a script", "javascript:alert(1)", "block:bad_scheme"],
  ])("%s", (_name, href, expected) => {
    expect(codes(link(href))).toEqual([expected]);
  });

  it("passes the designed parts and the Sources list, and only sources research read", () => {
    const brand = { name: "Platouri Demo", color: null };
    const parts = [
      mapCardHtml({ brand, language: "ro", heading: null, line: null, address: "Strada Demo 5 [corp B], București" }),
      '<aside data-repget-block="banner-footer"><a href="https://booking.example/demo">Rezervă</a></aside>',
      poweredByHtml("ro"),
    ].join("");
    const contact = contactCardHtml({ brand, language: "ro", heading: null, line: null, email: "salut@mail.example", phone: "+40 700 000 000" })!;
    const sources = sourcesBlock([{ url: research.sources[0].url, title: "Food rules", publisher: "Institute" }], "ro");
    const html = appendEndBlocks(`<p>Intro.</p>${parts}`, [{ kind: "contactCard", html: contact }, sources]);
    expect(codes(html)).toEqual(["pass:links_ok"]);
    expect(codes(html, { links: { ...basis.links, sources: false } })).toEqual(["block:outside_link"]);
    expect(codes(html.replace("year=2026", "year=1999"))).toEqual(["block:outside_link"]);
  });

  it("reports, and never refuses, a partner that is also a competitor; and a page linked too often", () => {
    const seller = { ...basis.seller, competitors: [{ name: null, host: "partner.example" }] };
    expect(codes(link(PARTNER), { seller })).toEqual(["warning:partner_conflict"]);
    expect(codes(link("/a").repeat(3))).toEqual(["pass:links_ok"]);
    expect(codes(link("/a").repeat(4))).toEqual(["warning:repeated_link"]);
  });
});
