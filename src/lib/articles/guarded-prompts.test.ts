import { beforeEach, describe, expect, it, vi } from "vitest";

const ai = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { create: ai.create } },
  isAiConfigured: () => true,
}));

import { correctArticleFormat } from "./format";
import { briefContext, generateBody, generateOutline, type ArticleBrief } from "./generate";
import type { SellerContext, VerifiedOffer } from "./guard-types";
import { linkablePages } from "./guarded-prompts";
import type { ResearchBrief } from "./research-types";

const offer: VerifiedOffer = {
  id: "O1", name: "Platou Demo 6", quote: "Platou Demo pentru 6 persoane, 1,8 kg, de la 180 lei", price: "de la 180 lei",
  url: "https://shop.example/platou-6", pageTitle: "Platou 6 persoane", origin: "page", observedAt: "2026-12-16T00:00:00.000Z",
};
const seller: SellerContext = {
  ownNames: ["Platouri Demo"], ownHosts: ["shop.example"], industry: "Catering", services: ["Platouri"], country: "Romania", language: "Romanian",
  area: null, places: [], servesWidely: false, competitors: [{ name: "Rival Food", host: "rival.example" }], allowedCompetitors: [],
};
const brief: ArticleBrief = {
  guarded: true, offers: [offer], seller, voice: { person: "we", basis: "setting" },
  title: "Platouri pentru 6 persoane", targetKeyword: "platouri aperitive 6 persoane pret", intent: "commercial", relatedKeywords: [],
  brandName: "Platouri Demo", industry: "Catering", country: "Romania", language: "Romanian", description: null, targetAudience: null,
  services: ["Platouri"], customInstructions: null, articleInstructions: null, tone: null, avoid: null, vocabulary: null, usps: [], facts: [],
  socialLinks: [], backlink: null, articleStyle: "expert", targetWordCount: null, internalLinkTarget: 3, tableOfContents: true,
  authorPerspective: true, mentionSimilarProducts: true, comparisonTable: true, tableCount: 2, faqSection: true,
  imageStyle: null, imageBrief: null, imageInstructions: null,
};
const research: ResearchBrief = {
  version: 1, status: "ready", mode: "on", checkedAt: "2026-12-16", question: "q", intent: "commercial", businessAngle: "", subquestions: [],
  sources: [], claims: [], warnings: [], quality: { checked: true, issues: [] },
};
const outline = { sections: [{ heading: "Platouri", subheadings: [], points: ["Oferta [O1]"] }], metaDescription: "Descriere [O1]", faq: [] };
const html = `<h2>Platouri</h2><p>${"Alegeți platoul după numărul de persoane. ".repeat(30)}[O1]</p>`;
const reply = (text: string) => ({ model: "m", stop_reason: "end_turn", content: [{ type: "text", text }], usage: { input_tokens: 1, output_tokens: 1 } });
const sent = (index: number) => {
  const request = ai.create.mock.calls[index]![0] as { system: string; messages: { content: string }[] };
  return { system: request.system, user: request.messages[0]!.content, all: `${request.system}\n${request.messages[0]!.content}` };
};

beforeEach(() => ai.create.mockReset());

describe("the guarded writer's requests", () => {
  it.each([["without research", null], ["with research", research]])("%s: the offers as quoted, never the literal keyword rule, one voice", async (_name, found) => {
    const input = { ...brief, research: found };
    ai.create
      .mockResolvedValueOnce(reply(JSON.stringify(outline)))
      .mockResolvedValueOnce(reply(found ? JSON.stringify({ bodyHtml: html }) : html));
    const planned = await generateOutline(input);
    const written = await generateBody(input, planned);
    for (const request of [sent(0), sent(1)]) {
      expect(request.user).toContain(offer.quote);
      expect(request.all).not.toMatch(/target keyword|Search Console|Wix|Videography|well-known similar/i);
      expect(request.all).not.toContain("1,200-2,000 words");
      expect(request.user).toContain("first person plural");
      expect(request.user).not.toContain("first person singular");
    }
    expect(sent(1).user).toContain(offer.url);
    // Planning labels never reach the customer.
    expect(planned.metaDescription).toBe("Descriere");
    expect(written.bodyHtml).not.toContain("[O1]");
  });

  it("the format correction carries the offers and the voice", async () => {
    ai.create.mockResolvedValueOnce(reply(JSON.stringify({ bodyHtml: html })));
    await correctArticleFormat(html, brief, { format: "comparison", minItems: null, basis: "serp", results: 10 }, { delivers: false, items: null, problems: ["x"] });
    expect(sent(0).user).toContain(offer.quote);
    expect(sent(0).system).toContain("first person plural");
  });

  it("names a competitor only when the customer asked for it", () => {
    expect(briefContext(brief)).not.toContain("Rival Food");
    expect(briefContext({ ...brief, seller: { ...seller, allowedCompetitors: ["Rival Food"] } })).toContain("Rival Food");
  });
});

describe("linkablePages", () => {
  const contact = { url: "https://shop.example/contact", title: "Contact", description: null };
  it.each([
    ["the offer's page first, then the checked ones", { ...brief, sitePages: [contact] }, [offer.url, contact.url]],
    ["no offer page when the customer switched internal links off", { ...brief, internalLinkTarget: 0 }, []],
  ])("%s", (_name, input, urls) => {
    expect(linkablePages(input).map((page) => page.url)).toEqual(urls);
  });
});
