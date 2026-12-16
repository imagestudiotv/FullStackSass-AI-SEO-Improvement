import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { articles, calendarItems, keywords, spendReservations, usageEvents, websites } from "@/lib/db/schema";
import { articleAllowanceKey } from "@/lib/usage";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";
import { CATERER } from "@/lib/keywords/first-topics.fixtures";

/*
  A trial customer's first article was about a dish it does not sell, with an
  English title (December 2026). The research job end to end on a made-up
  caterer: the provider and the model are mocked, scoring, the choice of the
  first topics, the title check and the rows are real.
*/
const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/inngest/client", () => ({ inngest: { createFunction: (config: unknown, handler: unknown) => ({ config, handler }) } }));
vi.mock("@/inngest/send", () => ({ queueJob: vi.fn(async () => true) }));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));
vi.mock("@/lib/sites/inventory", () => ({ inventoryDue: () => false, refreshSiteInventory: vi.fn() }));
const provider = vi.hoisted(() => ({ ideas: vi.fn() }));
vi.mock("@/lib/providers/dataforseo", () => ({
  isDataForSeoConfigured: () => true,
  keywordIdeas: provider.ideas,
  keywordsForSite: vi.fn(async () => ({ cached: true, metrics: [] })),
}));
vi.mock("@/lib/keywords/seeds", () => ({ generateSeedKeywords: vi.fn(async () => [{ term: "catering cluj", intent: "commercial" }]) }));
const classify = vi.hoisted(() => ({ siteType: "business" }));
vi.mock("@/lib/keywords/intent", async (original) => ({
  ...(await original<object>()),
  classifyKeywordIntents: vi.fn(async () => ({ siteType: classify.siteType, intents: new Map([["catering cluj", "commercial"]]), offTopic: new Set(), usage: { inputTokens: 1, outputTokens: 1 } })),
}));
const ai = vi.hoisted(() => ({ stream: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({ ...(await original<object>()), anthropic: { messages: { stream: ai.stream } }, isAiConfigured: () => true }));

import { researchKeywords } from "./research-keywords";

let test: TestDb;
beforeAll(async () => { test = await createTestDb(); state.db = test.db; });

type Request = { system: string; messages: { content: string }[] };
const reply = (body: unknown) => ({ finalMessage: async () => ({ stop_reason: "end_turn", usage: { input_tokens: 300, output_tokens: 40 }, content: [{ type: "text", text: JSON.stringify(body) }] }) });
let requests: Request[] = [];

beforeEach(() => {
  classify.siteType = "business";
  requests = [];
  provider.ideas.mockResolvedValue({ cached: false, metrics: CATERER.rows.map((row) => ({ ...row, source: "dataforseo_ideas" })) });
  ai.stream.mockReset();
  // One topic per keyword in the order shown; the first title in English; the correction in Romanian.
  ai.stream.mockImplementation((request: Request) => {
    requests.push(request);
    const content = request.messages[0].content;
    if (request.system.startsWith("You group")) {
      const terms = [...content.matchAll(/^(.+) \(volume /gm)].map((match) => match[1]);
      return reply({ clusters: terms.map((term) => ({ name: term, pillarKeyword: term, terms: [term] })), offers: [] });
    }
    if (request.system.startsWith("You check the language")) return reply({ titles: [{ n: 1, title: "Cum alegi meniul potrivit pentru eveniment" }] });
    const terms = [...content.matchAll(/^(.+) \(topic: /gm)].map((match) => match[1]);
    return reply({ articles: terms.map((term, index) => ({ targetKeyword: term, title: index === 0 ? `${term}: How to Choose the Right Menu` : `${term}: cum alegi ce este potrivit` })) });
  });
});

async function run(websiteId: string, organizationId: string) {
  const job = researchKeywords as unknown as { handler: (ctx: unknown) => Promise<unknown> };
  await job.handler({ event: { data: { websiteId, organizationId } }, step: { run: async (_id: string, fn: () => unknown) => fn() }, logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() } });
}

async function caterer() {
  const f = await seedWebsite(test, { articleLimit: 6 });
  const { brandName, industry, description, services } = CATERER.scope;
  await test.db.update(websites).set({ brandName, industry, description, services, country: "Romania", language: "Romanian" }).where(eq(websites.id, f.websiteId));
  return f;
}
const plan = async (websiteId: string) =>
  (await test.db.select().from(calendarItems).where(eq(calendarItems.websiteId, websiteId)))
    .filter((item) => item.status === "planned")
    .sort((a, b) => a.scheduledFor!.getTime() - b.scheduledFor!.getTime());

describe("a new business website's first plan", () => {
  it("begins with what it sells, in its city, under titles in its language", async () => {
    const { websiteId, orgId } = await caterer();
    await run(websiteId, orgId);
    const items = await plan(websiteId);
    expect(items).toHaveLength(6);
    expect(items.slice(0, 3).map((item) => item.targetKeyword)).toEqual(["catering cluj", "catering firme cluj", "catering nuntă cluj"]);
    expect(items[0].title).toBe("Cum alegi meniul potrivit pentru eveniment");
    expect(items.map((item) => item.title).join(" ")).not.toContain("How to Choose");

    // The one extra call is on the cost record.
    const spend = await test.db.select().from(usageEvents).where(eq(usageEvents.websiteId, websiteId));
    expect(spend.find((event) => (event.metadata as { purpose?: string }).purpose === "title_language_retry")?.metadata).toMatchObject({ language: "Romanian", retried: 1, replaced: 0 });
    // The clustering was told the business.
    expect(requests[0].messages[0].content).toContain("Platouri festive");
  });

  it("goes on after a deleted first article: it counts as one, and is not proposed first again", async () => {
    const { websiteId, orgId } = await caterer();
    await test.db.insert(calendarItems).values({ websiteId, title: "Catering", targetKeyword: "catering cluj", status: "generated" });
    await test.db.insert(spendReservations).values({ key: articleAllowanceKey(websiteId), operation: "article.generate", organizationId: orgId, websiteId, state: "consumed", limitValue: 6, subjectId: randomUUID() });
    await run(websiteId, orgId);
    const lead = (await plan(websiteId)).map((item) => item.targetKeyword);
    expect(lead.slice(0, 2)).toEqual(["catering firme cluj", "catering nuntă cluj"]);
  });
});

describe("plans that stay as they were dealt", () => {
  const inScoreOrder = async (websiteId: string) => {
    const rows = await test.db.select().from(keywords).where(eq(keywords.websiteId, websiteId));
    return rows.sort((a, b) => b.priorityScore! - a.priorityScore!).map((row) => row.term);
  };

  it("a website with three articles: the topics' own order, and the clustering call it always made", async () => {
    const { websiteId, orgId } = await caterer();
    const written = await test.db.insert(articles).values([1, 2, 3].map((n) => ({ websiteId, title: `Articol ${n}`, bodyHtml: "<p>Text</p>", status: "draft" }))).returning({ id: articles.id });
    expect(written).toHaveLength(3);
    await run(websiteId, orgId);
    expect(requests[0].messages[0].content.startsWith("Keywords:\n")).toBe(true);
    const order = await inScoreOrder(websiteId);
    expect((await plan(websiteId)).map((item) => item.targetKeyword)).toEqual(order.slice(0, 3));
  });

  it("a publisher", async () => {
    classify.siteType = "publisher";
    const { websiteId, orgId } = await caterer();
    await run(websiteId, orgId);
    const order = await inScoreOrder(websiteId);
    expect((await plan(websiteId)).map((item) => item.targetKeyword)).toEqual(order.slice(0, 6));
  });
});
