import Anthropic from "@anthropic-ai/sdk";
import { eq } from "drizzle-orm";
import { NonRetriableError } from "inngest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { autoRetryKey } from "@/lib/articles/pace";
import type { ResearchBrief } from "@/lib/articles/research-types";
import type { Reservation } from "@/lib/billing/spend-quota";
import { member, organization, user } from "@/lib/db/auth-tables";
import { articles, subscriptions, websiteMembers, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedCalendarItem, seedWebsite } from "@/test/fixtures";

/**
 * What a failed or finished article costs its website's allowance
 * (docs/specs/article-allowance/issues/01-article-spending-in-one-place.md).
 *
 * The job as Inngest runs it: admitted through queueArticleForCalendarItem,
 * requeueArticle or retryFailedArticle, its handler run with a memoising step,
 * and its onFailure after the last attempt. Assertions are on the
 * spend_reservations rows the admission made, the article's status, the
 * failure notice's recipient and the step ids each attempt ran - never on
 * which helper paid.
 *
 * Recorded as the code behaves on main at 95a0b467. Case d (research spent,
 * outline refused, the slot stays consumed) is today's behaviour, recorded
 * here, not a decision about it.
 *
 * Every paid provider, the queue, notifications and email are faked; nothing
 * leaves the process.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
const calls = vi.hoisted(() => ({
  outline: vi.fn(),
  body: vi.fn(),
  classify: vi.fn(),
  search: vi.fn(),
  plan: vi.fn(),
  rank: vi.fn(),
  collect: vi.fn(),
  synthesize: vi.fn(),
  check: vi.fn(),
  correct: vi.fn(),
  notify: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const queue = vi.hoisted(() => ({
  send: vi.fn(),
  createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })),
}));
vi.mock("@/inngest/client", () => ({ inngest: queue }));
vi.mock("@/lib/articles/generate", () => ({
  generateOutline: calls.outline,
  generateBody: calls.body,
  sanitizeHtml: (html: string) => html,
  countWords: () => 10,
}));
vi.mock("@/lib/articles/format", async (original) => ({
  ...(await original<object>()),
  classifyArticleFormat: calls.classify,
}));
vi.mock("@/lib/providers/dataforseo", async (original) => ({
  ...(await original<object>()),
  articleSearch: calls.search,
}));
vi.mock("@/lib/articles/research", () => ({
  planResearchSearch: calls.plan,
  rankResearchSources: calls.rank,
  collectResearchSources: calls.collect,
  synthesizeResearch: calls.synthesize,
  checkResearchEvidence: calls.check,
}));
vi.mock("@/lib/articles/evidence-correction", async (original) => ({
  ...(await original<object>()),
  correctResearchDraft: calls.correct,
}));
// The banners' words: never the model in a test; the banners use their fallbacks.
vi.mock("@/lib/articles/blocks/banner-text", async (original) => ({
  ...(await original<object>()),
  writeBannerWords: vi.fn(async () => null),
}));
vi.mock("@/lib/images/generate", () => ({ isImageGenerationConfigured: () => false, generateArticleImage: vi.fn() }));
// No network: the seeded sites do not resolve (see generate-article.images.test.ts).
vi.mock("@/lib/websites/fetch-page", () => ({
  fetchPage: vi.fn(async () => {
    throw new Error("ETIMEDOUT");
  }),
}));
vi.mock("@/lib/notifications/create", () => ({ notify: calls.notify }));
vi.mock("@/lib/email/lifecycle-triggers", () => ({ emailFirstArticleReady: vi.fn(async () => undefined) }));
vi.mock("@/lib/articles/team-notify", () => ({ emailTeamArticleHeld: vi.fn(async () => undefined) }));
vi.mock("@/lib/billing/end-free-trial", () => ({ endFreeTrialIfUsed: vi.fn(async () => "not_yet") }));

import {
  generateArticle,
  queueArticleForCalendarItem,
  requeueArticle,
  retryFailedArticle,
} from "./generate-article";

type Job = {
  config: { onFailure: (ctx: unknown) => Promise<void> };
  handler: (ctx: unknown) => Promise<unknown>;
};
const job = generateArticle as unknown as Job;
const logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

/** A provider that answered with an error status: provably not billed. */
const refused = () => new Anthropic.APIError(529, { type: "overloaded_error" }, "overloaded", new Headers());
/** A provider that never answered: it may have billed. */
const timedOut = () => new Anthropic.APIConnectionTimeoutError();

const OUTLINE = { sections: [{ heading: "A", subheadings: [], points: ["B"] }], metaDescription: "Meta", faq: [] };
const BODY = { bodyHtml: "<h2>A</h2><p>Answer.</p>", metaDescription: "Meta", slug: "a", wordCount: 10 };
const RESEARCH: ResearchBrief = {
  version: 1, status: "ready", mode: "on", question: "Reader question", intent: "commercial",
  businessAngle: "Relevant services", subquestions: ["What matters?"], claims: [], warnings: [],
  sources: [], checkedAt: "2026-12-05",
};

/*
  The step ids an attempt runs, in order. Every step.run is reached on a run
  that gets that far (a step with nothing to do returns early inside it), so
  research on and off run the same ids. No pictures are configured, so no
  body-image-N; no graphic is planned, so no make-article-graphic.
*/
const TO_OUTLINE = [
  "build-brief", "research-policy", "research-search-plan", "research-sources", "research-brief",
  "article-format", "site-voice", "site-pages", "write-outline",
];
const TO_BODY = [...TO_OUTLINE, "write-body"];
const WHOLE_RUN = [
  ...TO_BODY,
  "check-format", "correct-format", "recheck-format",
  "check-evidence", "correct-evidence", "recheck-evidence", "correct-remaining-evidence", "check-final-evidence",
  "choose-library-pictures", "generate-image", "describe-body-images",
  "recommended-articles", "add-internal-links", "plan-visual-blocks", "write-banners",
  "save-article", "first-article-release", "auto-publish", "notify-team", "notify-ready",
  "email-first-article", "end-free-trial",
];

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

/** Every provider answers. A case makes some of them fail. */
function providersAnswer() {
  calls.outline.mockResolvedValue(OUTLINE);
  calls.body.mockResolvedValue(BODY);
  calls.classify.mockResolvedValue({ format: "guide", minItems: null, basis: "keyword", results: 0 });
  calls.search.mockResolvedValue({ items: [] });
  calls.plan.mockResolvedValue({ primaryQuery: "reader question" });
  calls.rank.mockResolvedValue([]);
  // Research's own paid calls are made through the callbacks the job passes in.
  calls.collect.mockImplementation(async (_brief, _cost, _diagnostic, options) => {
    await options.search("reader question", "United Kingdom", "English", async () => undefined);
    await options.rank([{ url: "https://example.org/guide" }]);
    return [];
  });
  calls.synthesize.mockResolvedValue(RESEARCH);
  calls.check.mockResolvedValue({ checked: true, issues: [] });
  calls.correct.mockResolvedValue({ bodyHtml: BODY.bodyHtml, wordCount: 10 });
}

/** Every call that would use up the run's allowance, up to and including the outline, is refused. */
function allowancePayersRefuse() {
  for (const fn of [calls.plan, calls.rank, calls.search, calls.synthesize, calls.outline]) {
    fn.mockReset();
    fn.mockRejectedValue(refused());
  }
  // collect itself is not paid: it fails because its paid callbacks did.
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const fn of Object.values(calls)) fn.mockReset();
  queue.send.mockReset();
  queue.send.mockResolvedValue({ ids: ["evt"] });
  providersAnswer();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

/** A website that writes quickly in a test: no pictures inside, no internal links to check. */
async function website(options: { status?: string; owner?: string } = {}) {
  const seeded = await seedWebsite(test, { status: options.status });
  await test.db
    .update(websites)
    .set({ bodyImages: 0, internalLinkTarget: 0, country: "United Kingdom", language: "English" })
    .where(eq(websites.id, seeded.websiteId));
  return seeded;
}

/** On its free articles: trialing, with a trial longer than a week (lib/billing/free-articles.ts). */
async function onFreeArticles() {
  const seeded = await website({ status: "trialing" });
  const start = new Date(Date.now() - 24 * 60 * 60 * 1000);
  await test.db
    .update(subscriptions)
    .set({ currentPeriodStart: start, currentPeriodEnd: new Date(start.getTime() + 30 * 24 * 60 * 60 * 1000) })
    .where(eq(subscriptions.websiteId, seeded.websiteId));
  return seeded;
}

type EventData = { articleId: string; websiteId: string; organizationId: string; reservations: Reservation[] };

/** The event the admission queued, as Inngest would deliver it. */
function lastEvent(): EventData {
  return queue.send.mock.calls.at(-1)![0].data as EventData;
}

async function admitNew(websiteId: string) {
  const outcome = await queueArticleForCalendarItem(websiteId, await seedCalendarItem(test, websiteId));
  if (!outcome.ok) throw new Error(outcome.error);
  return lastEvent();
}

async function failedArticle(websiteId: string) {
  const [row] = await test.db
    .insert(articles)
    .values({ websiteId, calendarItemId: await seedCalendarItem(test, websiteId), title: "Failed", status: "failed" })
    .returning({ id: articles.id });
  return row.id;
}

/** One article's run: each attempt shares the memoised steps, as Inngest's retries do. */
function runOf(data: EventData) {
  const done = new Map<string, unknown>();
  const attempts: string[][] = [];
  return {
    attempts,
    /** One attempt; `diesAt` stops it as a process dying inside that step would, before the step finishes. */
    async attempt(options: { diesAt?: string } = {}): Promise<unknown> {
      const steps: string[] = [];
      attempts.push(steps);
      const step = {
        run: async (id: string, fn: () => unknown) => {
          steps.push(id);
          if (id === options.diesAt) throw new Error(`the process stopped during ${id}`);
          if (done.has(id)) return done.get(id);
          const value = await fn();
          done.set(id, value);
          return value;
        },
      };
      try {
        await job.handler({ event: { data, id: `run-${data.articleId}` }, step, logger });
        return null;
      } catch (error) {
        return error;
      }
    },
    /** Inngest's onFailure, after the last attempt. */
    async fail(error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      await job.config.onFailure({ event: { data: { event: { data } } }, error: new Error(message), logger });
    },
  };
}

/** The admission's reservations as they stand, in the event's order. */
async function rowsOf(reservations: Reservation[]) {
  const { rows } = await test.client.query<{
    id: string; key: string; state: string; spend_outcome: string | null; release_reason: string | null;
    organization_id: string | null;
  }>(
    `select id, key, state, spend_outcome, release_reason, organization_id
     from spend_reservations where id = any($1::uuid[])`,
    [reservations.map((r) => r.id)],
  );
  return reservations.map((r) => {
    const row = rows.find((x) => x.id === r.id)!;
    return { key: row.key, state: row.state, outcome: row.spend_outcome, reason: row.release_reason, org: row.organization_id };
  });
}

async function statusOf(articleId: string) {
  const [row] = await test.db.select({ status: articles.status }).from(articles).where(eq(articles.id, articleId));
  return row?.status;
}

/** The customer cancels (as in generate-article.test.ts): the plan is no longer entitled to spend. */
async function cancel(websiteId: string) {
  await test.client.query("update subscriptions set status = 'canceled' where website_id = $1", [websiteId]);
}

const released = { state: "released", outcome: null, reason: "job_failed_before_spend" };
const consumedPaid = { state: "consumed", outcome: "paid", reason: null };
const consumedAmbiguous = { state: "consumed", outcome: "ambiguous", reason: null };

/*
  The three outcomes a-c, set up for a run already admitted, with or without
  research. Each makes the run fail, so onFailure follows; the slot's end
  state is what differs.
*/
type Ending = { state: string; outcome: string | null; reason: string | null };
type Outcome = { arrange: (research: boolean) => void; steps: string[][]; expected: Ending };
const OUTCOMES: Record<"refused" | "timedOut" | "bodyFailed", Outcome> = {
  /** a. The first allowance-paying call is refused, and every one after it up to the outline. */
  refused: { arrange: () => allowancePayersRefuse(), steps: [TO_OUTLINE], expected: released },
  /** b. The first allowance-paying call times out; the rest up to the outline are refused. */
  timedOut: {
    arrange: (research: boolean) => {
      allowancePayersRefuse();
      (research ? calls.plan : calls.outline).mockReset().mockRejectedValue(timedOut());
    },
    steps: [TO_OUTLINE],
    expected: consumedAmbiguous,
  },
  /** c. The outline is written and paid; the body is refused. */
  bodyFailed: {
    arrange: () => {
      calls.body.mockReset().mockRejectedValue(refused());
    },
    steps: [TO_BODY],
    expected: consumedPaid,
  },
};

describe.each([
  { mode: "off", research: false },
  { mode: "on", research: true },
])("research $mode", ({ research }) => {
  beforeEach(() => {
    if (research) {
      vi.stubEnv("ARTICLE_RESEARCH_MODE", "on");
      vi.stubEnv("ARTICLE_RESEARCH_WEBSITE_IDS", "*");
    }
  });

  /** Research ran, or did not, as this block says: the switch reached the job. */
  function expectResearch() {
    if (research) expect(calls.plan).toHaveBeenCalled();
    else expect(calls.plan).not.toHaveBeenCalled();
  }

  it.each(Object.entries(OUTCOMES))("a-c. a new article, %s, then onFailure", async (_name, outcome) => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    outcome.arrange(research);

    const run = runOf(data);
    const error = await run.attempt();
    expect(error).toBeInstanceOf(Error);
    await run.fail(error);

    expectResearch();
    expect(run.attempts).toEqual(outcome.steps);
    expect(await rowsOf(data.reservations)).toEqual([
      { key: `articles:${websiteId}`, org: orgId, ...outcome.expected },
    ]);
    expect(await statusOf(data.articleId)).toBe("failed");
    expect(calls.notify).toHaveBeenCalledWith(expect.objectContaining({ organizationId: orgId, type: "article.failed" }));
  });

  it.runIf(research)("d. research succeeds, the outline is refused: the slot stays consumed (recorded, not approved)", async () => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    calls.outline.mockReset().mockRejectedValue(refused());

    const run = runOf(data);
    await run.fail(await run.attempt());

    expect(calls.synthesize).toHaveBeenCalledTimes(1);
    expect(run.attempts).toEqual([TO_OUTLINE]);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...consumedPaid }]);
    expect(await statusOf(data.articleId)).toBe("failed");
  });

  it("e. only the article format was paid for, then the outline is refused: the slot is returned", async () => {
    // The format's search is made only with DataForSEO configured; its result is faked. It
    // searches the article's keyword: the calendar item's title from seedCalendarItem (src/test/fixtures.ts).
    vi.stubEnv("DATAFORSEO_LOGIN", "test");
    vi.stubEnv("DATAFORSEO_PASSWORD", "test");
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    allowancePayersRefuse();
    calls.search.mockReset().mockImplementation(async (keyword: string) => {
      // Research's searches are refused like every allowance payer; the format's search answers.
      if (keyword === "reader question") throw refused();
      return { items: [{ title: "A result", url: "https://example.org/", snippet: "" }] };
    });

    const run = runOf(data);
    await run.fail(await run.attempt());

    expect(calls.search).toHaveBeenCalledWith("How to test spend controls", expect.any(String), expect.any(String), expect.any(Function), { resolveGoto: false });
    expect(calls.classify).toHaveBeenCalledTimes(1);
    expect(run.attempts).toEqual([TO_OUTLINE]);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...released }]);
  });

  it("f. entitlement lost between attempts: the retry refuses before paying, fails for good, and the slot is returned", async () => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    allowancePayersRefuse();

    const run = runOf(data);
    expect(await run.attempt()).toBeInstanceOf(Anthropic.APIError);
    // build-brief's cached "yes" is all a retry would have, had the paid steps not asked again.
    await cancel(websiteId);
    const error = await run.attempt();
    expect(error).toBeInstanceOf(NonRetriableError);
    expect((error as Error).message).toMatch(/subscription is not active/);
    await run.fail(error);

    expect(calls.outline).toHaveBeenCalledTimes(1);
    expect(run.attempts).toEqual([TO_OUTLINE, TO_OUTLINE]);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...released }]);
    expect(await statusOf(data.articleId)).toBe("failed");
  });

  /*
    f2 (beyond the ticket's row f): the check each of the nine steps makes
    before its work. A plan cancelled while the run is under way stops the
    run at that step, for good, and nothing further is paid. Without the
    check, the step's own catch would swallow the refusal of its paid call
    and the run would go on. Research off, no such step comes before the
    body, whose paid call asks the same question.

    article-format's check cannot be told apart on its own: its paid calls
    ask the same question, and its catch rethrows the refusal, so the run
    stops at the same step with nothing paid either way.
  */
  const ISSUES = { checked: true, issues: ["An unsupported claim"] };
  const CORRECTED = { bodyHtml: "<h2>A</h2><p>Corrected.</p>", wordCount: 10 };
  const TO_EVIDENCE = [...TO_BODY, "check-format", "correct-format", "recheck-format", "check-evidence"];
  /** A provider that answers, and meanwhile the customer cancels. */
  const cancelling = (websiteId: string, value: unknown) => async () => {
    await cancel(websiteId);
    return value;
  };
  type LostDuringRun = { check: string; arrange: (websiteId: string) => void; unpaid: () => void; steps: string[] };
  const lostDuringRun: LostDuringRun[] = research
    ? [
        {
          check: "research-sources",
          arrange: (w) => calls.plan.mockImplementation(cancelling(w, { primaryQuery: "reader question" })),
          unpaid: () => expect(calls.collect).not.toHaveBeenCalled(),
          steps: TO_OUTLINE.slice(0, 4),
        },
        {
          check: "research-brief",
          arrange: (w) => calls.collect.mockImplementation(cancelling(w, [])),
          unpaid: () => expect(calls.synthesize).not.toHaveBeenCalled(),
          steps: TO_OUTLINE.slice(0, 5),
        },
        {
          check: "check-evidence",
          arrange: (w) => calls.body.mockImplementation(cancelling(w, BODY)),
          unpaid: () => expect(calls.check).not.toHaveBeenCalled(),
          steps: TO_EVIDENCE,
        },
        {
          check: "correct-evidence",
          arrange: (w) => calls.check.mockImplementationOnce(cancelling(w, ISSUES)),
          unpaid: () => expect(calls.correct).not.toHaveBeenCalled(),
          steps: [...TO_EVIDENCE, "correct-evidence"],
        },
        {
          check: "recheck-evidence",
          arrange: (w) => {
            calls.check.mockResolvedValueOnce(ISSUES);
            calls.correct.mockImplementationOnce(cancelling(w, CORRECTED));
          },
          unpaid: () => expect(calls.check).toHaveBeenCalledTimes(1),
          steps: [...TO_EVIDENCE, "correct-evidence", "recheck-evidence"],
        },
        {
          check: "correct-remaining-evidence",
          arrange: (w) => {
            calls.check.mockResolvedValueOnce(ISSUES).mockImplementationOnce(cancelling(w, ISSUES));
          },
          unpaid: () => expect(calls.correct).toHaveBeenCalledTimes(1),
          steps: [...TO_EVIDENCE, "correct-evidence", "recheck-evidence", "correct-remaining-evidence"],
        },
        {
          check: "check-final-evidence",
          arrange: (w) => {
            calls.check.mockResolvedValueOnce(ISSUES).mockResolvedValueOnce(ISSUES);
            calls.correct.mockResolvedValueOnce(CORRECTED).mockImplementationOnce(cancelling(w, CORRECTED));
          },
          unpaid: () => expect(calls.check).toHaveBeenCalledTimes(2),
          steps: [...TO_EVIDENCE, "correct-evidence", "recheck-evidence", "correct-remaining-evidence", "check-final-evidence"],
        },
      ]
    : [
        {
          check: "write-body's paid call",
          arrange: (w) => calls.outline.mockImplementation(cancelling(w, OUTLINE)),
          unpaid: () => expect(calls.body).not.toHaveBeenCalled(),
          steps: TO_BODY,
        },
      ];
  it.each(lostDuringRun)("f2. entitlement lost during the run: $check refuses, and nothing further is paid", async ({ arrange, unpaid, steps }) => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    arrange(websiteId);

    const run = runOf(data);
    const error = await run.attempt();
    expect(error).toBeInstanceOf(NonRetriableError);
    await run.fail(error);

    unpaid();
    expect(run.attempts).toEqual([steps]);
    // Something was paid before the plan went: the slot is used.
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...consumedPaid }]);
  });

  it.runIf(research)("f2. entitlement lost while research-search-plan was under way: its check refuses on the retry", async () => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);

    const run = runOf(data);
    // The first attempt dies inside the step, before it finishes; build-brief's "yes" is cached.
    expect(await run.attempt({ diesAt: "research-search-plan" })).toBeInstanceOf(Error);
    await cancel(websiteId);
    const error = await run.attempt();
    expect(error).toBeInstanceOf(NonRetriableError);
    await run.fail(error);

    expect(calls.plan).not.toHaveBeenCalled();
    const toPlan = TO_OUTLINE.slice(0, 3);
    expect(run.attempts).toEqual([toPlan, toPlan]);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...released }]);
  });

  it("g. a retry after a refusal pays for no cached step again, and ends as a single run does", async () => {
    const single = await website();
    const singleData = await admitNew(single.websiteId);
    const singleRun = runOf(singleData);
    expect(await singleRun.attempt()).toBeNull();
    expect(singleRun.attempts).toEqual([WHOLE_RUN]);

    vi.clearAllMocks();
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    calls.outline.mockRejectedValueOnce(refused());

    const run = runOf(data);
    expect(await run.attempt()).toBeInstanceOf(Anthropic.APIError);
    expect(await run.attempt()).toBeNull();

    expect(run.attempts).toEqual([TO_OUTLINE, WHOLE_RUN]);
    // Paid once each: the steps before the outline replayed from the first attempt.
    for (const fn of research ? [calls.plan, calls.rank, calls.synthesize, calls.classify] : [calls.classify]) {
      expect(fn).toHaveBeenCalledTimes(1);
    }
    expect(calls.outline).toHaveBeenCalledTimes(2);
    expect(calls.body).toHaveBeenCalledTimes(1);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...consumedPaid }]);
    // The single run's slot ended the same way (each website has its own key and owner).
    const ending = ({ state, outcome, reason }: Ending): Ending => ({ state, outcome, reason });
    expect((await rowsOf(singleData.reservations)).map(ending)).toEqual((await rowsOf(data.reservations)).map(ending));
    expect(await statusOf(data.articleId)).toBe("draft");
  });

  it.each(Object.entries(OUTCOMES))("h. a free article, %s: the allowance and the day's free article end alike", async (_name, outcome) => {
    const { orgId, websiteId } = await onFreeArticles();
    const data = await admitNew(websiteId);
    outcome.arrange(research);

    const run = runOf(data);
    await run.fail(await run.attempt());

    expect(run.attempts).toEqual(outcome.steps);
    expect(await rowsOf(data.reservations)).toEqual([
      { key: `articles:${websiteId}`, org: orgId, ...outcome.expected },
      { key: "free-articles:global", org: orgId, ...outcome.expected },
    ]);
  });

  it.each(Object.entries(OUTCOMES))("i. an automatic retry, %s: the rewrite and auto-retry slots end alike", async (_name, outcome) => {
    const { orgId, websiteId } = await website();
    const articleId = await failedArticle(websiteId);
    expect(await retryFailedArticle(websiteId, articleId)).toEqual({ ok: true, articleId });
    const data = lastEvent();
    outcome.arrange(research);

    const run = runOf(data);
    await run.fail(await run.attempt());

    expect(run.attempts).toEqual(outcome.steps);
    expect(await rowsOf(data.reservations)).toEqual([
      { key: `article-rewrite:${websiteId}`, org: orgId, ...outcome.expected },
      { key: autoRetryKey(websiteId), org: orgId, ...outcome.expected },
    ]);
    expect(await statusOf(articleId)).toBe("failed");
  });

  it.each(Object.entries(OUTCOMES))("j. onFailure run twice after %s changes nothing more", async (_name, outcome) => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    outcome.arrange(research);
    const run = runOf(data);
    const error = await run.attempt();
    await run.fail(error);
    const once = await rowsOf(data.reservations);
    const count = async () =>
      (await test.client.query("select id from spend_reservations where website_id = $1", [websiteId])).rows.length;
    const rowsAfterOnce = await count();

    await run.fail(error);

    expect(run.attempts).toEqual(outcome.steps);
    expect(await rowsOf(data.reservations)).toEqual(once);
    expect(once).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...outcome.expected }]);
    expect(await count()).toBe(rowsAfterOnce);
    expect(await statusOf(data.articleId)).toBe("failed");
  });

  it("k. an invited editor's article: every slot and the failure notice are the website owner's", async () => {
    const owner = await website();
    /*
      An editor of this one website, working from their own workspace. The
      admission takes no actor at all - it reads the payer from the website
      (articleAllowanceRule, ownerOf) - so the editor's workspace has no way
      in; this pins that the rows and the notice carry the owner.
    */
    const editorOrg = `org_${crypto.randomUUID()}`;
    const editor = `user_${crypto.randomUUID()}`;
    const now = new Date();
    await test.db.insert(organization).values({ id: editorOrg, name: "Editor's workspace", slug: editorOrg, createdAt: now });
    await test.db.insert(user).values({ id: editor, name: "Editor", email: `${editor}@example.com`, createdAt: now, updatedAt: now });
    await test.db.insert(member).values({ id: `m_${editor}`, organizationId: editorOrg, userId: editor, role: "owner", createdAt: now });
    await test.db.insert(websiteMembers).values({ websiteId: owner.websiteId, userId: editor, role: "editor" });

    // A new article, then a rewrite of it (requeueArticle reads the owner too).
    const created = await admitNew(owner.websiteId);
    calls.body.mockReset().mockRejectedValue(refused());
    const first = runOf(created);
    await first.fail(await first.attempt());
    expect(await requeueArticle({ websiteId: owner.websiteId, articleId: created.articleId, status: "queued" })).toEqual({
      ok: true,
      articleId: created.articleId,
    });
    const rewrite = lastEvent();
    allowancePayersRefuse();
    const second = runOf(rewrite);
    await second.fail(await second.attempt());

    expect(first.attempts).toEqual([TO_BODY]);
    expect(second.attempts).toEqual([TO_OUTLINE]);
    for (const data of [created, rewrite]) {
      expect(data.organizationId).toBe(owner.orgId);
      for (const row of await rowsOf(data.reservations)) expect(row.org).toBe(owner.orgId);
    }
    expect(calls.notify).toHaveBeenCalledTimes(2);
    for (const [notice] of calls.notify.mock.calls) {
      expect(notice).toMatchObject({ organizationId: owner.orgId, type: "article.failed" });
    }
    expect(JSON.stringify(calls.notify.mock.calls)).not.toContain(editorOrg);
  });
});
