import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { GUARD_CHOSEN_KEY, GUARD_SITE_PREFIX } from "@/lib/articles/article-guard";
import { calendarItems, clusters, keywords, notifications, pipelineEvents, platformControls, sitePosts, spendReservations, usageEvents, websites } from "@/lib/db/schema";
import { TOPIC_NOTICES } from "@/lib/i18n/dec17-articles-topics";
import { researchSiteKey } from "@/lib/keywords/research-job";
import { notify } from "@/lib/notifications/create";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/*
  Quality v2, Step 2 (review-reports/2026-11-29/quality-plan/REPORT.md): the
  research job with the switch off and on, on the live test's problems - an
  Italian studio's keywords about US cities, a game and the VMAs, "for" / "in"
  near-duplicates, provider labels all "commercial", a New York topic. The
  provider, the seed model, the intent model, the clustering and the planner
  are mocked; the topic check runs for real against a fake model client.

  Off, the run must be today's run exactly: the same steps, the same terms
  sent to the intent model, the same rows stored, the same topics planned.
*/
const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/inngest/client", () => ({ inngest: { createFunction: (config: unknown, handler: unknown) => ({ config, handler }) } }));
vi.mock("@/inngest/send", () => ({ queueJob: vi.fn(async () => true) }));
vi.mock("@/lib/notifications/create", () => ({ notify: vi.fn() }));
vi.mock("@/lib/sites/inventory", () => ({ inventoryDue: () => false, refreshSiteInventory: vi.fn() }));

const fit = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@/lib/ai/client", async (original) => ({
  ...(await original<object>()),
  anthropic: { messages: { create: fit.create } },
  isAiConfigured: () => true,
}));
const facts = vi.hoisted(() => ({ sheet: null as unknown }));
vi.mock("@/lib/quality/facts", async (original) => {
  const real = await original<typeof import("@/lib/quality/facts")>();
  return { ...real, businessFactsFor: vi.fn(async () => facts.sheet ?? real.EMPTY_SHEET) };
});

const provider = vi.hoisted(() => ({ ideas: vi.fn(), site: vi.fn() }));
vi.mock("@/lib/providers/dataforseo", () => ({
  isDataForSeoConfigured: () => true,
  keywordIdeas: provider.ideas,
  keywordsForSite: provider.site,
}));
const seeds = vi.hoisted(() => ({ generate: vi.fn() }));
vi.mock("@/lib/keywords/seeds", () => ({ generateSeedKeywords: seeds.generate }));
const classify = vi.hoisted(() => vi.fn());
vi.mock("@/lib/keywords/intent", async (original) => ({ ...(await original<object>()), classifyKeywordIntents: classify }));
// One topic per keyword, named after it: every keyword is a possible topic.
vi.mock("@/lib/keywords/cluster", () => ({
  clusterKeywords: vi.fn(async (rows: { term: string }[]) => rows.map((row) => ({ name: row.term, pillarKeyword: row.term, terms: [row.term] }))),
}));
const calendar = vi.hoisted(() => ({ planCalendar: vi.fn() }));
vi.mock("@/lib/keywords/calendar", async (original) => ({ ...(await original<object>()), planCalendar: calendar.planCalendar }));

import { clusterKeywords } from "@/lib/keywords/cluster";
import { researchKeywords } from "./research-keywords";

let test: TestDb;
beforeAll(async () => { test = await createTestDb(); state.db = test.db; });

type Intent = "informational" | "commercial" | "transactional";
const idea = (term: string, volume: number, intent: Intent, source = "dataforseo_ideas") => ({ term, volume, difficulty: 20, cpc: null, intent, source });

/** Off-topic for the fake model: anything about the game or the awards show. */
const OFF = /dandy|vma/;

beforeEach(() => {
  facts.sheet = null;
  classify.mockReset();
  classify.mockImplementation(async (_profile: unknown, terms: string[]) => ({
    siteType: "business",
    intents: new Map(terms.map((term) => [term, "informational"])),
    offTopic: new Set(),
    usage: { inputTokens: 500, outputTokens: 100 },
  }));
  fit.create.mockReset();
  fit.create.mockImplementation(async (request: { messages: { content: string }[] }) => {
    const lines = [...request.messages[0].content.matchAll(/^(\d+)\. (.+?)(?: \(topic: .*\))?$/gm)];
    return {
      stop_reason: "end_turn",
      usage: { input_tokens: 700, output_tokens: 90 },
      content: [{ type: "text", text: JSON.stringify({ keywords: lines.map(([, n, term]) => ({ n: Number(n), fit: !OFF.test(term), why: OFF.test(term) ? "other_meaning" : "fits" })) }) }],
    };
  });
  calendar.planCalendar.mockReset();
  calendar.planCalendar.mockImplementation(async (clusters: { pillarKeyword: string }[]) =>
    clusters.map((cluster, index) => ({
      title: cluster.pillarKeyword === "fotografo matrimonio milano" ? "Fotografo di matrimonio a New York: i costi" : `Title ${index}`,
      targetKeyword: cluster.pillarKeyword,
      intent: null,
      clusterName: cluster.pillarKeyword,
      scheduledFor: new Date(Date.now() + index * 86_400_000),
    })),
  );
  seeds.generate.mockResolvedValue([{ term: "studio fotografico milano", intent: "commercial" }]);
  provider.ideas.mockResolvedValue({
    cached: false,
    metrics: [
      // Healthy-looking labels (not nine in ten the same), so today's run trusts them.
      ...Array.from({ length: 12 }, (_, i) => idea(`servizio fotografico tipo ${i}`, 100 + i, "commercial")),
      ...Array.from({ length: 6 }, (_, i) => idea(`fotografia evento ${i}`, 50 + i, "transactional")),
      idea("come scegliere il fotografo di matrimonio", 400, "commercial"),
      idea("prezzi servizio fotografico", 300, "informational"),
      idea("fotografo matrimonio milano", 900, "commercial"),
      idea("consultants for marketing", 18100, "commercial"),
      idea("consultants in marketing", 18100, "commercial"),
      idea("noleggio studio fotografico new york", 700, "commercial"),
    ],
  });
  provider.site.mockResolvedValue({
    cached: false,
    metrics: [idea("dandy's world characters", 5000, "informational", "dataforseo_ranked"), idea("photo studio los angeles", 800, "commercial", "dataforseo_ranked")],
  });
});

afterEach(() => {
  delete process.env.QUALITY_V2;
  delete process.env.QUALITY_V2_WEBSITE_IDS;
});

function switchOn(websiteId: string) {
  process.env.QUALITY_V2 = "on";
  process.env.QUALITY_V2_WEBSITE_IDS = websiteId;
}

async function run(websiteId: string, organizationId: string) {
  const job = researchKeywords as unknown as { handler: (ctx: unknown) => Promise<unknown> };
  const steps: string[] = [];
  const step = { run: async (id: string, fn: () => unknown) => { steps.push(id); return fn(); } };
  const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  const result = await job.handler({ event: { data: { websiteId, organizationId } }, step, logger, runId: `run-${websiteId}` });
  return { steps, logger, result };
}

async function studio() {
  const f = await seedWebsite(test, { articleLimit: 60 });
  await test.db.update(websites).set({
    industry: "Photo and video production",
    description: "Photo and video studio for weddings, events and companies",
    country: "Italy",
    language: "Italian",
    services: ["Wedding photography", "Corporate video", "Photo studio rental"],
  }).where(eq(websites.id, f.websiteId));
  // What earlier runs left: a ranking keyword about the VMAs and one about Las Vegas; the customer's own; one a topic targets.
  await test.db.insert(keywords).values([
    { websiteId: f.websiteId, term: "mtv vma winners", volume: 9000, source: "dataforseo_ranked", intent: "commercial" },
    { websiteId: f.websiteId, term: "las vegas wedding chapel", volume: 3000, source: "dataforseo_ranked", intent: "commercial" },
    { websiteId: f.websiteId, term: "fotografo a new york", volume: null, source: "manual" },
    { websiteId: f.websiteId, term: "vma red carpet photos", volume: 400, source: "dataforseo_ranked", intent: "commercial" },
    // Stored by an earlier run and found again now.
    { websiteId: f.websiteId, term: "photo studio los angeles", volume: 800, source: "dataforseo_ranked", intent: "commercial" },
  ]);
  await test.db.insert(calendarItems).values({ websiteId: f.websiteId, title: "Red carpet", targetKeyword: "vma red carpet photos", status: "queued" });
  return f;
}

const storedTerms = async (websiteId: string) =>
  (await test.db.select({ term: keywords.term }).from(keywords).where(eq(keywords.websiteId, websiteId))).map((row) => row.term).sort();
const intentOf = async (websiteId: string, term: string) =>
  (await test.db.select({ term: keywords.term, intent: keywords.intent }).from(keywords).where(eq(keywords.websiteId, websiteId))).find((row) => row.term === term)?.intent;
const purposes = async (websiteId: string) =>
  (await test.db.select().from(usageEvents).where(eq(usageEvents.websiteId, websiteId))).map((event) => (event.metadata as { purpose?: string } | null)?.purpose);
// The topic plan's model: the clustering's 3rd argument and the calendar's options.
const plannerModels = () => [vi.mocked(clusterKeywords).mock.lastCall?.[2], (calendar.planCalendar.mock.lastCall?.[3] as { model?: string } | undefined)?.model];
const plannedPillars = () => (calendar.planCalendar.mock.calls[0][0] as { pillarKeyword: string }[]).map((cluster) => cluster.pillarKeyword).sort();

describe("keyword research with the quality switch OFF: today's run", () => {
  it("runs the same steps, sends the same terms, stores and plans what it did before", async () => {
    const { websiteId, orgId } = await studio();
    const { steps } = await run(websiteId, orgId);

    expect(steps).toEqual([
      "load-profile", "generate-seeds", "reload-profile", "fetch-metrics", "classify-intent",
      "score-and-store", "cluster", "save-clusters", "site-inventory", "plan-calendar",
      "save-calendar", "notify-ready", "start-writing",
    ]);
    // Trusted provider labels are not sent: only the seed, and the provider ideas for their topic.
    const sent: string[] = classify.mock.calls[0][1];
    expect(sent).toContain("studio fotografico milano");
    expect(sent).not.toContain("dandy's world characters");
    expect(fit.create).not.toHaveBeenCalled();

    const terms = await storedTerms(websiteId);
    // Ranking keywords and earlier runs' keywords stay; "for" / "in" stay two keywords.
    expect(terms).toEqual(expect.arrayContaining([
      "dandy's world characters", "photo studio los angeles", "mtv vma winners", "las vegas wedding chapel",
      "consultants for marketing", "consultants in marketing", "noleggio studio fotografico new york",
    ]));
    // The provider's healthy-looking but wrong label is kept.
    expect(await intentOf(websiteId, "come scegliere il fotografo di matrimonio")).toBe("commercial");
    // Every keyword may become a topic, the New York one included, with the planner's title.
    expect(plannedPillars()).toEqual(expect.arrayContaining(["noleggio studio fotografico new york", "dandy's world characters", "mtv vma winners"]));
    const items = await test.db.select().from(calendarItems).where(eq(calendarItems.websiteId, websiteId));
    expect(items.find((item) => item.targetKeyword === "fotografo matrimonio milano")?.title).toBe("Fotografo di matrimonio a New York: i costi");
    expect(await purposes(websiteId)).not.toEqual(expect.arrayContaining(["keyword_fit"]));
    expect(await purposes(websiteId)).not.toEqual(expect.arrayContaining(["topic_fit"]));
    // Every Claude call on Opus 5.5 since 2026-12-01, the switch off too.
    expect(plannerModels()).toEqual(["claude-opus-5-5", "claude-opus-5-5"]);
  });

  it("is off for every website not named, even with QUALITY_V2=on", async () => {
    const { websiteId, orgId } = await studio();
    process.env.QUALITY_V2 = "on";
    process.env.QUALITY_V2_WEBSITE_IDS = "some-other-website";
    const { steps } = await run(websiteId, orgId);
    expect(steps).not.toContain("check-fit");
    expect(steps).not.toContain("check-topics");
    expect(await storedTerms(websiteId)).toContain("consultants in marketing");
  });
});

/** The website on the safer article rules (lib/articles/article-guard.ts). */
async function guard(websiteId: string) {
  await test.db.insert(platformControls).values([{ key: GUARD_CHOSEN_KEY, enabled: true }, { key: `${GUARD_SITE_PREFIX}${websiteId}`, enabled: true }]).onConflictDoNothing();
}
const events = async (websiteId: string) =>
  (await test.db.select().from(pipelineEvents).where(eq(pipelineEvents.websiteId, websiteId))).map((event) => ({ code: event.code, ...(event.detail as Record<string, unknown>) }));

describe("keyword research on the safer article rules", () => {
  it("stores and plans only topics decided as fitting, names what it sells without an answer, and keeps the customer's own", async () => {
    const { websiteId, orgId } = await studio();
    await guard(websiteId);
    provider.ideas.mockResolvedValue({
      cached: false,
      metrics: [idea("fotografo matrimonio milano", 900, "commercial"), idea("parola senza risposta", 500, "commercial"), idea("wedding photography prices", 400, "commercial"), idea("photo studio rental chicago", 300, "commercial")],
    });
    // No answer, however often it is asked, for these two.
    const answerFor = fit.create.getMockImplementation()!;
    fit.create.mockImplementation(async (request: { messages: { content: string }[] }) => {
      const response = await answerFor(request);
      const open = [...request.messages[0].content.matchAll(/^(\d+)\. (?:parola senza|wedding photography)/gm)].map((match) => Number(match[1]));
      const { keywords: rows } = JSON.parse(response.content[0].text) as { keywords: { n: number }[] };
      return { ...response, content: [{ type: "text", text: JSON.stringify({ keywords: rows.filter((row) => !open.includes(row.n)) }) }] };
    });
    const { steps } = await run(websiteId, orgId);

    // Checked before the topics are saved, also without the quality switch.
    expect(steps.indexOf("check-topics")).toBe(steps.indexOf("save-clusters") - 1);
    const topics = (await test.db.select().from(clusters).where(eq(clusters.websiteId, websiteId))).map((row) => row.pillarKeyword);
    expect(topics.sort()).toEqual(["fotografo a new york", "fotografo matrimonio milano", "studio fotografico milano", "wedding photography prices"]);
    expect(plannedPillars()).toEqual(topics);
    expect(await storedTerms(websiteId)).not.toContain("parola senza risposta");
    expect(await events(websiteId)).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "fit_check_partial", phase: "keywords", matchedByService: 1 }),
      expect.objectContaining({ code: "topics_unchecked_dropped", phase: "keywords", dropped: 1 }),
      expect.objectContaining({ code: "typed_topics_risky", risky: 1 }),
    ]));
  });

  it("fails the run when nothing could be checked, leaving the plan as it was, and says so", async () => {
    const { websiteId, orgId } = await studio();
    await guard(websiteId);
    await test.db.delete(keywords).where(eq(keywords.source, "manual"));
    await test.db.insert(calendarItems).values({ websiteId, title: "Planned before", targetKeyword: "ritratti", status: "planned" });
    fit.create.mockRejectedValue(new Error("Model down"));
    await expect(run(websiteId, orgId)).rejects.toThrow("topics_not_checked");
    expect(calendar.planCalendar).not.toHaveBeenCalled();
    expect((await test.db.select().from(calendarItems).where(eq(calendarItems.websiteId, websiteId))).map((item) => item.title).sort()).toEqual(["Planned before", "Red carpet"]);
    expect(await events(websiteId)).toEqual(expect.arrayContaining([expect.objectContaining({ code: "fit_check_unavailable", reason: "failed", strict: true })]));

    const job = researchKeywords as unknown as { config: { onFailure: (ctx: unknown) => Promise<void> } };
    vi.mocked(notify).mockClear();
    const error = new Error("topics_not_checked: the topic check did not answer, and no keyword could be planned without it");
    await job.config.onFailure({ event: { data: { event: { data: { websiteId, organizationId: orgId } } } }, error, logger: { error: vi.fn() } });
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ type: "keywords.failed", ...TOPIC_NOTICES.en.notChecked }));
  });

  it("ends with the reason, not as ready, when no topic fits", async () => {
    const { websiteId, orgId } = await studio();
    await guard(websiteId);
    await test.db.delete(keywords).where(eq(keywords.source, "manual"));
    fit.create.mockImplementation(async (request: { messages: { content: string }[] }) => ({
      stop_reason: "end_turn",
      usage: { input_tokens: 1, output_tokens: 1 },
      content: [{ type: "text", text: JSON.stringify({ keywords: [...request.messages[0].content.matchAll(/^(\d+)\. /gm)].map((match) => ({ n: Number(match[1]), fit: false, why: "other_subject" })) }) }],
    }));
    vi.mocked(notify).mockClear();
    const { result, steps } = await run(websiteId, orgId);
    expect(result).toMatchObject({ articles: 0, reason: "none_fit" });
    expect(steps).not.toContain("save-calendar");
    expect(vi.mocked(notify).mock.calls.map(([input]) => [input.type, input.title])).toEqual([["keywords.failed", TOPIC_NOTICES.en.noneFit.title]]);
    expect(await events(websiteId)).toEqual(expect.arrayContaining([expect.objectContaining({ code: "no_topic_fits", reason: "none_fit" })]));
  });
});

describe("what the customer is told when there is no new plan", () => {
  const titles = () => vi.mocked(notify).mock.calls.map(([input]) => [input.type, input.title]);

  it("never calls an empty plan ready, on any website, and keeps the plan there is", async () => {
    const { websiteId, orgId } = await studio();
    await test.db.insert(calendarItems).values({ websiteId, title: "Planned before", targetKeyword: "ritratti", status: "planned" });
    calendar.planCalendar.mockResolvedValue([]);
    vi.mocked(notify).mockClear();
    await run(websiteId, orgId);
    expect(titles()).toEqual([["keywords.failed", TOPIC_NOTICES.en.nothingNew.title]]);
    const items = await test.db.select({ title: calendarItems.title }).from(calendarItems).where(eq(calendarItems.websiteId, websiteId));
    expect(items.map((item) => item.title)).toContain("Planned before");
  });

  it("on the safer rules does not bring back topics the website's own articles cover", async () => {
    const { websiteId, orgId } = await studio();
    await guard(websiteId);
    await test.db.delete(keywords).where(eq(keywords.websiteId, websiteId));
    provider.ideas.mockResolvedValue({ cached: false, metrics: [] });
    provider.site.mockResolvedValue({ cached: false, metrics: [idea("studio fotografico milano", 900, "commercial")] });
    await test.db.insert(sitePosts).values({ websiteId, postType: "posts", remoteId: 1, title: "Studio fotografico Milano", url: "https://studio.example/1" });
    vi.mocked(notify).mockClear();
    await run(websiteId, orgId);
    expect(calendar.planCalendar).not.toHaveBeenCalled();
    expect(await events(websiteId)).toEqual(expect.arrayContaining([expect.objectContaining({ code: "all_topics_covered" })]));
    expect(titles()).toEqual([["keywords.failed", TOPIC_NOTICES.en.nothingNew.title]]);
  });

  it("says a first plan failed after the last try RepGet makes by itself, once", async () => {
    const { websiteId, orgId } = await studio();
    const job = researchKeywords as unknown as { config: { onFailure: (ctx: unknown) => Promise<void> } };
    const fail = (message: string) =>
      job.config.onFailure({ event: { data: { event: { data: { websiteId, organizationId: orgId, trigger: "first" } } } }, error: new Error(message), logger: { error: vi.fn() } });
    const spent = () => test.db.insert(spendReservations).values({ key: researchSiteKey(websiteId), operation: "research", limitValue: 1, state: "consumed" });
    vi.mocked(notify).mockClear();
    await spent();
    await spent();
    await fail("Provider down");
    expect(notify).not.toHaveBeenCalled();
    await spent();
    await fail("Provider down");
    // Never the raw error.
    expect(notify).toHaveBeenCalledWith({ organizationId: orgId, type: "keywords.failed", ...TOPIC_NOTICES.en.failed, href: `/websites/${websiteId}/content` });
    await test.db.insert(notifications).values({ organizationId: orgId, type: "keywords.failed", title: "x", href: `/websites/${websiteId}/content` });
    await fail("Provider down");
    expect(notify).toHaveBeenCalledTimes(1);
  });
});

describe("the market the searches are read in", () => {
  it("is another country's only with a record of it, and never a guess, on the safer rules", async () => {
    for (const [on, language, location, code] of [[false, "English", "United States", null], [true, "English", "United States", "market_substitute"], [true, null, null, "market_without_data"], [false, null, "United States", null]] as const) {
      const { websiteId, orgId } = await studio();
      if (on) await guard(websiteId);
      await test.db.update(websites).set({ language }).where(eq(websites.id, websiteId));
      provider.ideas.mockClear();
      await run(websiteId, orgId);
      expect(provider.ideas.mock.lastCall?.[1] ?? null).toBe(location);
      const codes = (await events(websiteId)).map((event) => event.code).filter((name) => name.startsWith("market_"));
      expect(codes).toEqual(code ? [code] : []);
    }
  });
});

describe("keyword research with the quality switch ON", () => {
  it("checks every keyword, ranking and stored ones included, against the services and the market", async () => {
    const { websiteId, orgId } = await studio();
    switchOn(websiteId);
    const { steps, logger } = await run(websiteId, orgId);

    expect(steps).toEqual(expect.arrayContaining(["check-fit", "check-topics"]));
    expect(steps.indexOf("check-fit")).toBe(steps.indexOf("classify-intent") + 1);
    expect(steps.indexOf("check-topics")).toBe(steps.indexOf("plan-calendar") - 1);

    const terms = await storedTerms(websiteId);
    // Off topic: a game and the VMAs (the model), US places (free), found now or stored by an earlier run.
    for (const gone of ["dandy's world characters", "photo studio los angeles", "noleggio studio fotografico new york", "mtv vma winners", "las vegas wedding chapel"]) {
      expect(terms).not.toContain(gone);
    }
    // Never removed: the customer's own keyword, and one a topic targets.
    expect(terms).toEqual(expect.arrayContaining(["fotografo a new york", "vma red carpet photos", "fotografo matrimonio milano", "studio fotografico milano"]));

    // A short reason for each, on the usage record and in the log.
    const events = await test.db.select().from(usageEvents).where(eq(usageEvents.websiteId, websiteId));
    const keywordFit = events.find((event) => (event.metadata as { purpose?: string }).purpose === "keyword_fit")?.metadata as { rejected: { term: string; reason: string }[] };
    expect(keywordFit.rejected).toEqual(expect.arrayContaining([
      { term: "noleggio studio fotografico new york", reason: 'market: names "new york" (US), market Italy' },
      { term: "dandy's world characters", reason: "ai: same word, another meaning" },
      { term: "las vegas wedding chapel", reason: 'market: names "las vegas" (US), market Italy' },
    ]));
    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({ step: "check-fit", removedStored: 3 }), expect.any(String));
    // Owner decision 2026-11-30: the topic plan on Opus 5.5, as the writer.
    expect(plannerModels()).toEqual(["claude-opus-5-5", "claude-opus-5-5"]);
  });

  it("merges small-word near-duplicates into one keyword", async () => {
    const { websiteId, orgId } = await studio();
    switchOn(websiteId);
    await run(websiteId, orgId);
    const terms = await storedTerms(websiteId);
    expect(terms.filter((term) => term.startsWith("consultants"))).toEqual(["consultants in marketing"]);
  });

  it("labels intent from the words first, and sends every other provider label to the model", async () => {
    const { websiteId, orgId } = await studio();
    switchOn(websiteId);
    // A model that says "transactional" of everything: what it labels shows.
    classify.mockImplementation(async (_profile: unknown, terms: string[]) => ({
      siteType: "business",
      intents: new Map(terms.map((term) => [term, "transactional"])),
      offTopic: new Set(),
      usage: { inputTokens: 500, outputTokens: 100 },
    }));
    await run(websiteId, orgId);
    const sent: string[] = classify.mock.calls[0][1];
    // A trusted-looking provider label is asked about all the same.
    expect(sent).toContain("servizio fotografico tipo 3");
    expect(await intentOf(websiteId, "servizio fotografico tipo 3")).toBe("transactional");
    // Decided by their words: the provider's and the model's labels do not replace them.
    expect(await intentOf(websiteId, "come scegliere il fotografo di matrimonio")).toBe("informational");
    expect(await intentOf(websiteId, "prezzi servizio fotografico")).toBe("commercial");
  });

  it("plans no topic outside the services or the market, and keeps titles in the market", async () => {
    const { websiteId, orgId } = await studio();
    switchOn(websiteId);
    await run(websiteId, orgId);
    const pillars = plannedPillars();
    expect(pillars).not.toContain("noleggio studio fotografico new york");
    expect(pillars).not.toContain("dandy's world characters");
    // The customer's own keyword is theirs to plan; the targeted one was checked by the model and rejected as a topic.
    expect(pillars).toContain("fotografo a new york");
    expect(pillars).not.toContain("vma red carpet photos");
    expect(pillars).toContain("fotografo matrimonio milano");
    // The planner's title wandered to New York: the keyword is the title instead.
    const items = await test.db.select().from(calendarItems).where(eq(calendarItems.websiteId, websiteId));
    expect(items.find((item) => item.targetKeyword === "fotografo matrimonio milano")?.title).toBe("fotografo matrimonio milano");
    expect(await purposes(websiteId)).toEqual(expect.arrayContaining(["keyword_fit", "topic_fit"]));
  });

  it("uses the business facts sheet's market when it has one", async () => {
    const { websiteId, orgId } = await studio();
    switchOn(websiteId);
    // A business that travels for work: places are the model's to judge, not the free pass's.
    facts.sheet = { facts: [], market: { country: "Italy", area: null, language: "Italian", servesWidely: true }, competitors: [], updatedAt: null };
    await run(websiteId, orgId);
    const terms = await storedTerms(websiteId);
    expect(terms).toContain("noleggio studio fotografico new york");
    expect(terms).not.toContain("dandy's world characters");
  });

  it("keeps everything the free pass allows when the model fails", async () => {
    const { websiteId, orgId } = await studio();
    switchOn(websiteId);
    fit.create.mockRejectedValue(new Error("Model down"));
    await run(websiteId, orgId);
    const terms = await storedTerms(websiteId);
    expect(terms).toContain("dandy's world characters");
    expect(terms).not.toContain("noleggio studio fotografico new york");
    // Kept as before, but no longer without a trace.
    expect(await events(websiteId)).toEqual(expect.arrayContaining([expect.objectContaining({ code: "fit_check_unavailable", phase: "keywords", strict: false })]));
  });
});
