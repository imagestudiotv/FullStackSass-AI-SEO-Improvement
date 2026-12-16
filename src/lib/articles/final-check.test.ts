import { describe, expect, it } from "vitest";

import { assessArticle, draftFindings, reassessArticle, type AssessmentInput } from "./final-check";
import { assessmentFormat } from "./format-record";
import { articleAssessmentSchema, assessmentVerdict, MANDATORY_COMPONENTS, type ArticleAssessment, type AssessmentBasis } from "./guard-types";
import type { ResearchBrief } from "./research-types";
import { reviewHash, type ReviewFields } from "./review";

const basis: AssessmentBasis = {
  topic: { title: "Platouri reci pentru petreceri", targetKeyword: "platouri reci", intent: "commercial" },
  language: "Romanian",
  seller: {
    ownNames: ["Platouri Demo"], ownHosts: ["shop.example", "www.shop.example"], industry: "Catering", services: ["Platouri reci"], country: "Romania", language: "Romanian",
    area: null, places: [], servesWidely: false, competitors: [{ name: "Gustosul Rival", host: "rival.example" }], allowedCompetitors: [],
  },
  excludedSellers: [{ host: "altrival.example", name: "Bufetul Zorilor" }],
  offers: [{
    id: "O1", name: "Platou pentru 6 persoane", quote: "Platou pentru 6 persoane, de la 180 lei", price: "de la 180 lei", url: "https://shop.example/platou-6",
    pageTitle: "Platou", origin: "page", observedAt: "2026-12-16T00:00:00Z",
  }],
  ownStatements: ["Livrare gratuită în Cluj la comenzi peste 300 lei.", "Pregătim platouri reci din 2015."],
  voice: { person: "we", basis: "setting" },
  links: { allowedUrls: ["https://partner.example/ghid"], internalLinkTarget: 3, sources: false },
};
const quote = "Ghidul recomandă 250 de grame de gustări pentru fiecare invitat.";
const research: ResearchBrief = {
  version: 1, status: "ready", mode: "on", question: "q", intent: "commercial", businessAngle: "", subquestions: [], warnings: [], checkedAt: "2026-12-16",
  sources: [{ id: "S1", url: "https://ghid.example/gustari", title: "Ghid", retrievedAt: "2026-12-16", excerpt: quote }],
  claims: [{ text: quote, sourceId: "S1", quote }], quality: { checked: true, issues: [], findings: [] },
};
const body = `
<p>Pentru o petrecere acasă, alegeți platoul după numărul de invitați și după ora la care îl serviți.</p>
<h2>Ce platou alegeți</h2>
<p>Pentru o masă mică recomandăm <a href="https://shop.example/platou-6">platoul pentru 6 persoane</a>, care costă de la 180 lei.</p>
<table><thead><tr><th>Platou</th><th>Preț de la</th></tr></thead><tbody><tr><td>Pentru șase persoane</td><td>180 lei</td></tr></tbody></table>
<h2>Întrebări frecvente</h2>
<h3>Livrați gratuit?</h3>
<p>Da, livrarea este gratuită în Cluj la comenzi peste 300 lei.</p>
<h3>Pot să schimb gustările?</h3>
<p>Întrebați-ne înainte de comandă. Verificați dacă livrarea este gratuită și în zona dumneavoastră.</p>`;
const article: ReviewFields = {
  title: "Platouri reci pentru petreceri: cum alegeți", slug: "platouri-reci-pentru-petreceri",
  metaDescription: "Cum alegeți platouri reci pentru o petrecere acasă, după numărul de invitați și după ora la care se servesc.",
  bodyHtml: body, imageUrl: "https://shop.example/cover.webp", imageAlt: "Platou rece cu brânzeturi pe o masă",
};
const format = { held: false, problems: [], checked: true };
const assess = (changes: Partial<ReviewFields> = {}, input: Partial<AssessmentInput> = {}) => assessArticle({ article: { ...article, ...changes }, basis, research, researchMode: "on", format, ...input });
const codes = (assessment: ArticleAssessment) => assessment.checks.filter((check) => !["pass", "not_applicable"].includes(check.status)).map((check) => `${check.status} ${check.code} ${check.field}`);
const banner = (words: string) => `<aside data-repget-block="banner-footer" aria-label="Platouri Demo"><p>${words}</p><a href="https://shop.example/">Vezi platourile</a></aside>`;

describe("the last look at an article", () => {
  it("lets a correct article through, with a result for every mandatory component", () => {
    const assessment = assess();
    expect(codes(assessment)).toEqual([]);
    expect(MANDATORY_COMPONENTS.filter((component) => !assessment.checks.some((check) => check.component === component))).toEqual([]);
    expect(assessmentVerdict(assessment, reviewHash(article))).toBe("clear");
    expect(articleAssessmentSchema.safeParse(assessment).success).toBe(true);
  });

  it.each<[string, Partial<ReviewFields>, string]>([
    ["a rival in the text", { bodyHtml: `${body}<p>La Gustosul Rival găsiți platouri mai mari.</p>` }, "block competitor_named body"],
    ["a seller research refused, in a table cell", { bodyHtml: `${body}<table><tr><td>Bufetul Zorilor</td></tr></table>` }, "block competitor_named body"],
    ["a rival in the title", { title: "Platouri reci sau Gustosul Rival" }, "block competitor_named title"],
    ["a rival in the cover's description", { imageAlt: "Platou de la Gustosul Rival" }, "block image_names_competitor image"],
    ["a link to a rival", { bodyHtml: `${body}<p>Vedeți <a href="https://www.rival.example/comanda">aici</a>.</p>` }, "block competitor_link body"],
    ["a rival's price", { bodyHtml: `${body}<p>Un platou costă 149 lei.</p>` }, "block price_unsupported body"],
    ["a price in the meta description", { metaDescription: "Platouri reci pentru petreceri de la 149 lei, pentru acasă sau la birou." }, "block price_unsupported meta"],
    ["an own price without \"from\"", { bodyHtml: `${body}<h2>Preț</h2><p>Platoul pentru 6 persoane costă 180 lei.</p>` }, "block price_qualifier_lost body"],
    ["an own price without its quantity", { bodyHtml: `${body}<h2>Preț</h2><ul><li>Platou festiv, de la 180 lei</li></ul>` }, "block price_qualifier_lost body"],
    ["a delivery time nobody stated", { bodyHtml: `${body}<p>Noi livrăm platourile în 24 de ore, oriunde vă aflați.</p>` }, "block condition_unsupported body"],
    ["a promise with its limit lost", { bodyHtml: `${body}<h2>Livrare</h2><p>La noi livrarea este gratuită.</p>` }, "warning condition_unsupported body"],
    ["a late banner", { bodyHtml: body + banner("Comandați până pe 20 decembrie și aveți livrare în aceeași zi.") }, "block condition_unsupported banner"],
    ["\"I\" next to \"we\"", { bodyHtml: `${body}<p>Eu recomand platoul mic.</p>` }, "warning voice_mixed body"],
    ["an English title", { title: "How to choose the best platter for a party" }, "block wrong_language title"],
    ["a cover without a description", { imageAlt: null }, "warning cover_alt_missing image"],
  ])("finds %s", (_, changes, expected) => {
    expect(codes(assess(changes))).toContain(expected);
  });

  it("finds an article that leaves the business's own offer out", () => {
    const general = assess({ bodyHtml: "<p>Pentru o petrecere alegeți gustările după numărul de invitați și după ora la care le serviți.</p>" });
    expect(codes(general)).toEqual(["warning own_offer_missing body", "warning own_offer_not_linked body"]);
  });

  it.each<[string, Partial<AssessmentBasis>, string]>([
    ["a shop with no known offer", { offers: [] }, "warning"],
    ["an informational topic", { offers: [], topic: { ...basis.topic, intent: "informational" } }, "not_applicable"],
    ["a publisher", { offers: [], seller: { ...basis.seller, services: [] } }, "not_applicable"],
  ])("asks for an offer only where one belongs: %s", (_, changes, status) => {
    expect(assess({}, { basis: { ...basis, ...changes } }).checks.find((check) => check.component === "offer")?.status).toBe(status);
  });

  it("never takes a check that did not run for a pass", () => {
    const status = (input: Partial<AssessmentInput>, component: string) => assess({}, input).checks.find((check) => check.component === component)?.status;
    expect(status({ research: null, researchMode: "off" }, "evidence")).toBe("unavailable");
    expect(status({ research: { ...research, quality: { checked: false, issues: ["x"] } } }, "evidence")).toBe("unavailable");
    expect(status({ basis: { ...basis, language: "Klingon" } }, "language")).toBe("unavailable");
    expect(status({ format: assessmentFormat({ verdict: "not_checked", problems: [] }) }, "format")).toBe("warning");
    expect(status({ format: assessmentFormat({ verdict: "guide", problems: [] }) }, "format")).toBe("pass");
  });

  it("takes over the meaning check: a block for what a buyer relies on, a warning for the rest", () => {
    const findings = [
      { kind: "delivery" as const, text: "This business states no delivery time.", excerpt: null },
      { kind: "unsupported" as const, text: "This business does not say it won an award.", excerpt: null },
      { kind: "unsupported" as const, text: "No source gives this share of hosts.", excerpt: null },
      { kind: "language" as const, text: "The phrase is not inflected.", excerpt: null },
    ];
    const assessment = assess({}, { research: { ...research, quality: { checked: true, issues: findings.map((finding) => finding.text), findings } } });
    expect(assessment.checks.filter((check) => check.component === "evidence").map((check) => check.status)).toEqual(["block", "block", "warning", "warning"]);
  });

  it("checks an edited text again, and keeps the meaning check only for the same words", () => {
    const first = assess();
    const evidence = (changes: Partial<ReviewFields>) => reassessArticle(first, { ...article, ...changes }, research).checks.filter((check) => check.component === "evidence").map((check) => check.code);
    expect(evidence({})).toEqual(["evidence_ok"]);
    expect(evidence({ imageUrl: "https://shop.example/other.webp" })).toEqual(["evidence_ok"]);
    expect(evidence({ bodyHtml: `${body}<p>O propoziție nouă.</p>` })).toEqual(["edited_since_check"]);
    const edited = { ...article, bodyHtml: `${body}<p>Un platou costă 149 lei.</p>` };
    const second = reassessArticle(first, edited, research);
    expect(codes(second)).toContain("block price_unsupported body");
    expect(assessmentVerdict(second, reviewHash(edited))).toBe("blocked");
  });

  it("gives the correction what a plain draft got wrong, as sentences with the draft's words", () => {
    expect(draftFindings(body, basis, research)).toEqual([]);
    const found = draftFindings(`${body}<p>La Gustosul Rival un platou costă 149 lei, cu livrare gratuită de sărbători.</p>`, basis, research);
    expect(found.join("\n")).toMatch(/Gustosul Rival[\s\S]*149 lei/);
  });
});
