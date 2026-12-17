import Anthropic from "@anthropic-ai/sdk";
import { eq, sql } from "drizzle-orm";
import { NonRetriableError } from "inngest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { afterDeliveryOperation } from "@/lib/articles/after-delivery";
import { autoRetryKey } from "@/lib/articles/pace";
import type { ResearchBrief } from "@/lib/articles/research-types";
import type { Reservation } from "@/lib/billing/spend-quota";
import { notePause } from "@/lib/spending/pause-scope";
import { ServicePausedError } from "@/lib/spending/services";
import { member, organization, user } from "@/lib/db/auth-tables";
import { articles, integrations, subscriptions, websiteMembers, websites } from "@/lib/db/schema";
import { checkLimit } from "@/lib/usage";
import { claimDispatch, settleDispatch } from "@/lib/publishing/dispatch";
import { createTestDb, type TestDb } from "@/test/db";
import { seedCalendarItem, seedWebsite } from "@/test/fixtures";

/**
 * What a failed or finished article costs its website's allowance.
 *
 * THE RULE (owner, 5 Dec 2026; docs/specs/article-allowance/issues/
 * 02-article-slot-used-on-delivery.md): the customer's monthly article slot
 * is used up only when the article is delivered - saved, complete, there to
 * open. Research, an outline or any other paid step on the way does not use
 * it; a run that fails for good before delivering gives it back. RepGet's own
 * cost limits (free articles per day, rewrites and automatic retries per
 * website per day) are used up by spending, as before.
 *
 * HISTORY: this file began as the characterisation of the rule before that
 * decision (01-article-spending-in-one-place.md, commits 9b88ae4d and
 * ded59004 on refactor/article-quota-boundary), where the first paid call
 * used the slot up. The cases are the same; where the decision changed an
 * outcome, the case says what it was.
 *
 * The job as Inngest runs it: admitted through queueArticleForCalendarItem,
 * requeueArticle or retryFailedArticle, its handler run with a memoising step,
 * and its onFailure after the last attempt. Assertions are on the
 * spend_reservations rows, the article's status, the failure notice's
 * recipient and the step ids each attempt ran - never on which helper paid.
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
// notify() (the job's steps, best-effort) is faked; recordNotification, which the recovery after delivery
// writes through its own transaction, is real: its notices are rows in the notifications table.
vi.mock("@/lib/notifications/create", async (original) => ({ ...(await original<object>()), notify: calls.notify }));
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
const upTo = (id: string) => WHOLE_RUN.slice(0, WHOLE_RUN.indexOf(id) + 1);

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
  // notify() writes and answers true; a case makes it answer false, its real failure (lib/notifications/create.ts).
  calls.notify.mockResolvedValue(true);
}

/** Every paid call up to and including the outline is refused (the format's aside: it answers). */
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
async function website(options: { status?: string; articleLimit?: number } = {}) {
  const seeded = await seedWebsite(test, { status: options.status, articleLimit: options.articleLimit });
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
  const generation = queue.send.mock.calls.filter(([event]) => event?.name === "article/generate.requested");
  return generation.at(-1)![0].data as EventData;
}

async function admitNew(websiteId: string) {
  const outcome = await queueArticleForCalendarItem(websiteId, await seedCalendarItem(test, websiteId));
  if (!outcome.ok) throw new Error(outcome.error);
  return lastEvent();
}

/** An article written before the ledger knew it: the allowance trigger counts it (legacy, used). */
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
  // The event's id and time, as Inngest sends them; the time comes before anything the run saves.
  const event = { data, id: `run-${data.articleId}`, ts: Date.now() };
  return {
    attempts,
    /** One attempt; `diesAt` stops it as a process dying inside that step would, before the step finishes. */
    async attempt(options: { diesAt?: string; duringWait?: () => Promise<void> } = {}): Promise<unknown> {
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
        /** A paused service: the wait is over at once; `duringWait` looks at the article meanwhile. */
        waitForEvent: async (id: string) => {
          if (done.has(id)) return null;
          steps.push(id);
          await options.duringWait?.();
          done.set(id, null);
          return null;
        },
      };
      try {
        await job.handler({ event, step, logger });
        return null;
      } catch (error) {
        return error;
      }
    },
    /** Inngest's onFailure, after the last attempt. */
    async fail(error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      await job.config.onFailure({ event: { data: { event } }, error: new Error(message), logger });
    },
  };
}

/** The reservations as they stand, in the given order. */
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

/** Every monthly-slot row that names this article, oldest first. */
async function articleSlots(websiteId: string, articleId: string) {
  const { rows } = await test.client.query<{ operation: string; state: string; spend_outcome: string | null }>(
    `select operation, state, spend_outcome from spend_reservations
     where key = $1 and (subject_id = $2 or metadata ->> 'articleId' = $2) order by created_at`,
    [`articles:${websiteId}`, articleId],
  );
  return rows.map((r) => ({ operation: r.operation, state: r.state, outcome: r.spend_outcome }));
}

async function statusOf(articleId: string) {
  const [row] = await test.db.select({ status: articles.status }).from(articles).where(eq(articles.id, articleId));
  return row?.status;
}

/** The customer cancels (as in generate-article.test.ts): the plan is no longer entitled to spend. */
async function cancel(websiteId: string) {
  await test.client.query("update subscriptions set status = 'canceled' where website_id = $1", [websiteId]);
}

type Ending = { state: string; outcome: string | null; reason: string | null };
/** The customer's article slot, given back: the article was not delivered. */
const returned: Ending = { state: "released", outcome: null, reason: "article_not_delivered" };
/** The customer's article slot, used up by the delivered article. */
const delivered: Ending = { state: "consumed", outcome: "delivered", reason: null };
/** Still held while the run is going or retrying. */
const held: Ending = { state: "reserved", outcome: null, reason: null };
/** RepGet's cost limits, used up by spending as before: nothing spent, paid, or may have been. */
const limitReleased: Ending = { state: "released", outcome: null, reason: "job_failed_before_spend" };
const limitPaid: Ending = { state: "consumed", outcome: "paid", reason: null };
const limitAmbiguous: Ending = { state: "consumed", outcome: "ambiguous", reason: null };

/*
  The three failures a-c, set up for a run already admitted, with or without
  research. Each makes the run fail, so onFailure follows. The customer's slot
  goes back in all three; RepGet's cost limits end as their spending says.

  Before 5 Dec 2026 (01): a ended released, b consumed "ambiguous", c
  consumed "paid" - the slot followed the spending.
*/
type Outcome = { arrange: (research: boolean) => void; steps: string[][]; limits: Ending };
const OUTCOMES: Record<"refused" | "timedOut" | "bodyFailed", Outcome> = {
  /** a. The first paid call is refused, and every one after it up to the outline. */
  refused: { arrange: () => allowancePayersRefuse(), steps: [TO_OUTLINE], limits: limitReleased },
  /** b. The first paid call times out; the rest up to the outline are refused. */
  timedOut: {
    arrange: (research: boolean) => {
      allowancePayersRefuse();
      (research ? calls.plan : calls.outline).mockReset().mockRejectedValue(timedOut());
    },
    steps: [TO_OUTLINE],
    limits: limitAmbiguous,
  },
  /** c. The outline is written and paid; the body is refused. */
  bodyFailed: {
    arrange: () => {
      calls.body.mockReset().mockRejectedValue(refused());
    },
    steps: [TO_BODY],
    limits: limitPaid,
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

  it.each(Object.entries(OUTCOMES))("a-c. a new article, %s, then onFailure: the slot goes back", async (_name, outcome) => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    outcome.arrange(research);

    const run = runOf(data);
    const error = await run.attempt();
    expect(error).toBeInstanceOf(Error);
    await run.fail(error);

    expectResearch();
    expect(run.attempts).toEqual(outcome.steps);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...returned }]);
    expect(await statusOf(data.articleId)).toBe("failed");
    expect(calls.notify).toHaveBeenCalledWith(expect.objectContaining({ organizationId: orgId, type: "article.failed" }));
  });

  it.runIf(research)("d. research succeeds, the outline is refused: the slot goes back (before 5 Dec: it stayed used)", async () => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    calls.outline.mockReset().mockRejectedValue(refused());

    const run = runOf(data);
    await run.fail(await run.attempt());

    expect(calls.synthesize).toHaveBeenCalledTimes(1);
    expect(run.attempts).toEqual([TO_OUTLINE]);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...returned }]);
    expect(await statusOf(data.articleId)).toBe("failed");
  });

  it("e. only the article format was paid for, then the outline is refused: the slot goes back", async () => {
    // The format's search is made only with DataForSEO configured; its result is faked. It
    // searches the article's keyword: the calendar item's title from seedCalendarItem (src/test/fixtures.ts).
    vi.stubEnv("DATAFORSEO_LOGIN", "test");
    vi.stubEnv("DATAFORSEO_PASSWORD", "test");
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    allowancePayersRefuse();
    calls.search.mockReset().mockImplementation(async (keyword: string) => {
      // Research's searches are refused like every other paid call; the format's search answers.
      if (keyword === "reader question") throw refused();
      return { items: [{ title: "A result", url: "https://example.org/", snippet: "" }] };
    });

    const run = runOf(data);
    await run.fail(await run.attempt());

    expect(calls.search).toHaveBeenCalledWith("How to test spend controls", expect.any(String), expect.any(String), expect.any(Function), { resolveGoto: false });
    expect(calls.classify).toHaveBeenCalledTimes(1);
    expect(run.attempts).toEqual([TO_OUTLINE]);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...returned }]);
  });

  it("f. entitlement lost between attempts: the retry refuses before paying, fails for good, and the slot goes back", async () => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    allowancePayersRefuse();

    const run = runOf(data);
    expect(await run.attempt()).toBeInstanceOf(Anthropic.APIError);
    // Still held between the attempts.
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...held }]);
    // build-brief's cached "yes" is all a retry would have, had the paid steps not asked again.
    await cancel(websiteId);
    const error = await run.attempt();
    expect(error).toBeInstanceOf(NonRetriableError);
    expect((error as Error).message).toMatch(/subscription is not active/);
    await run.fail(error);

    expect(calls.outline).toHaveBeenCalledTimes(1);
    expect(run.attempts).toEqual([TO_OUTLINE, TO_OUTLINE]);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...returned }]);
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

    Before 5 Dec 2026 the slot stayed used here (something had been paid);
    now it goes back: nothing was delivered.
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
  it.each(lostDuringRun)("f2. entitlement lost during the run: $check refuses, nothing further is paid, the slot goes back", async ({ arrange, unpaid, steps }) => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    arrange(websiteId);

    const run = runOf(data);
    const error = await run.attempt();
    expect(error).toBeInstanceOf(NonRetriableError);
    await run.fail(error);

    unpaid();
    expect(run.attempts).toEqual([steps]);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...returned }]);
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
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...returned }]);
  });

  it("g. a retry after a refusal pays for no cached step again, and delivers: one slot, used once, as a single run does", async () => {
    const single = await website();
    const singleData = await admitNew(single.websiteId);
    const singleRun = runOf(singleData);
    expect(await singleRun.attempt()).toBeNull();
    expect(singleRun.attempts).toEqual([WHOLE_RUN]);
    expect(await rowsOf(singleData.reservations)).toEqual([{ key: `articles:${single.websiteId}`, org: single.orgId, ...delivered }]);

    vi.clearAllMocks();
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    calls.outline.mockRejectedValueOnce(refused());

    const run = runOf(data);
    expect(await run.attempt()).toBeInstanceOf(Anthropic.APIError);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...held }]);
    expect(await run.attempt()).toBeNull();

    expect(run.attempts).toEqual([TO_OUTLINE, WHOLE_RUN]);
    // Paid once each: the steps before the outline replayed from the first attempt.
    for (const fn of research ? [calls.plan, calls.rank, calls.synthesize, calls.classify] : [calls.classify]) {
      expect(fn).toHaveBeenCalledTimes(1);
    }
    expect(calls.outline).toHaveBeenCalledTimes(2);
    expect(calls.body).toHaveBeenCalledTimes(1);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...delivered }]);
    expect(await articleSlots(websiteId, data.articleId)).toEqual([{ operation: "article.generate", state: "consumed", outcome: "delivered" }]);
    expect(await statusOf(data.articleId)).toBe("draft");
    expect((await checkLimit(websiteId, "articles")).used).toBe(1);
  });

  it("g. retries used up: held through every attempt, given back once, by however many onFailures", async () => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    calls.outline.mockReset().mockRejectedValue(refused());

    const run = runOf(data);
    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect(await run.attempt()).toBeInstanceOf(Anthropic.APIError);
      expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...held }]);
    }
    await run.fail(refused());
    await run.fail(refused());

    expect(run.attempts).toEqual([TO_OUTLINE, TO_OUTLINE, TO_OUTLINE]);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...returned }]);
    expect(await articleSlots(websiteId, data.articleId)).toHaveLength(1);
    expect((await checkLimit(websiteId, "articles")).used).toBe(0);
  });

  it.each(Object.entries(OUTCOMES))("h. a free article, %s: the slot goes back; the day's free articles end as their spending says", async (_name, outcome) => {
    const { orgId, websiteId } = await onFreeArticles();
    const data = await admitNew(websiteId);
    outcome.arrange(research);

    const run = runOf(data);
    await run.fail(await run.attempt());

    expect(run.attempts).toEqual(outcome.steps);
    expect(await rowsOf(data.reservations)).toEqual([
      { key: `articles:${websiteId}`, org: orgId, ...returned },
      { key: "free-articles:global", org: orgId, ...outcome.limits },
    ]);
  });

  it("h. a free article delivered: its slot used as delivered, the day's free article as paid", async () => {
    const { orgId, websiteId } = await onFreeArticles();
    const data = await admitNew(websiteId);

    const run = runOf(data);
    expect(await run.attempt()).toBeNull();

    expect(await rowsOf(data.reservations)).toEqual([
      { key: `articles:${websiteId}`, org: orgId, ...delivered },
      { key: "free-articles:global", org: orgId, ...limitPaid },
    ]);
  });

  it.each(Object.entries(OUTCOMES))("i. an automatic retry of an article the ledger counted before it existed, %s: no monthly slot; the rewrite and auto-retry limits end alike", async (_name, outcome) => {
    const { orgId, websiteId } = await website();
    const articleId = await failedArticle(websiteId);
    expect(await retryFailedArticle(websiteId, articleId)).toEqual({ ok: true, articleId });
    const data = lastEvent();
    outcome.arrange(research);

    const run = runOf(data);
    await run.fail(await run.attempt());

    expect(run.attempts).toEqual(outcome.steps);
    expect(await rowsOf(data.reservations)).toEqual([
      { key: `article-rewrite:${websiteId}`, org: orgId, ...outcome.limits },
      { key: autoRetryKey(websiteId), org: orgId, ...outcome.limits },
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
    expect(once).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...returned }]);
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

    // A new article; then, its slot given back, a retry of it, which takes a monthly slot again.
    const created = await admitNew(owner.websiteId);
    calls.body.mockReset().mockRejectedValue(refused());
    const first = runOf(created);
    await first.fail(await first.attempt());
    expect(await requeueArticle({ websiteId: owner.websiteId, articleId: created.articleId, status: "queued" })).toEqual({
      ok: true,
      articleId: created.articleId,
    });
    const rewrite = lastEvent();
    expect(rewrite.reservations.map((r) => r.key)).toEqual([`article-rewrite:${owner.websiteId}`, `articles:${owner.websiteId}`]);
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

  /*
    Delivered is delivered (owner, 5 Dec 2026; docs/specs/article-delivery/
    issues/01-saved-article-not-marked-failed.md). Once save-article has
    committed, a later step that fails on every attempt - asking for
    publication, or the customer's ready notice - does not fail the article: it
    stays a draft, there to open, its slot stays used, and the customer hears
    what actually did not happen. Until then onFailure marked the saved article
    "failed" and told the customer it "could not be written".

    notify() is best-effort: it never throws, it answers false when the notice
    was not written (lib/notifications/create.ts). The job's steps use it, and
    these cases fake it with that contract. The recovery writes its notice
    through its own transaction (recordNotification, real here): its notices
    are rows in the notifications table, and one that cannot be written is a
    real failed insert. Run again after it failed, the recovery does what is
    left; run again after it finished, nothing. Overlapping recoveries and
    publication: after-delivery-recovery.concurrency.test.ts (real Postgres).
  */
  const titles = () => calls.notify.mock.calls.map(([notice]) => (notice as { title: string }).title);
  /** The notices the recovery wrote. */
  const noticesOf = async (orgId: string) =>
    (await test.client.query<{ type: string; title: string; body: string | null; href: string | null }>(
      "select type, title, body, href from notifications where organization_id = $1 order by created_at",
      [orgId],
    )).rows;
  /** No notice can be written for this workspace until noticesUp(). */
  const noticesDown = (orgId: string) =>
    test.client.exec(`alter table notifications add constraint test_down check (organization_id <> '${orgId}') not valid`);
  const noticesUp = () => test.client.exec("alter table notifications drop constraint test_down");
  /** notify() as it really fails: false for the notices `fails` picks, true for the rest. */
  const notifyAnswers = (fails: (notice: { type: string }) => boolean) =>
    calls.notify.mockImplementation(async (notice: { type: string }) => !fails(notice));
  const publishLogsOf = async (articleId: string) =>
    (await test.client.query<{ status: string; error: string | null }>(
      "select status, error from publish_logs where article_id = $1 order by created_at",
      [articleId],
    )).rows;
  const versionsOf = async (articleId: string) =>
    (await test.client.query("select id from article_versions where article_id = $1", [articleId])).rows.length;
  const storedErrorOf = async (articleId: string) =>
    (await test.client.query<{ error: string | null }>("select error from articles where id = $1", [articleId])).rows[0].error;

  /** A connected CMS, so the website's first article is published at once (lib/publishing/policy.ts). */
  async function connectedWebsite() {
    const seeded = await website();
    await test.db.insert(integrations).values({ websiteId: seeded.websiteId, kind: "wordpress", status: "connected" });
    return seeded;
  }

  /** Three attempts, each failing at `later`, after the article was saved: a draft with its slot used all along. */
  async function failsAfterSaving(data: EventData, websiteId: string, orgId: string, later: string, reason: RegExp) {
    const run = runOf(data);
    let error: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      error = await run.attempt();
      expect((error as Error).message).toMatch(reason);
      expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...delivered }]);
      expect(await statusOf(data.articleId)).toBe("draft");
    }
    // The retries ran only what was left: written once, saved once.
    expect(run.attempts).toEqual([upTo(later), upTo(later), upTo(later)]);
    expect(calls.outline).toHaveBeenCalledTimes(1);
    expect(calls.body).toHaveBeenCalledTimes(1);
    expect(await versionsOf(data.articleId)).toBe(1);
    return { run, error };
  }

  /** Publication could not be requested on any attempt. */
  async function publishingNotRequested() {
    const { orgId, websiteId } = await connectedWebsite();
    const data = await admitNew(websiteId);
    queue.send.mockImplementation(async (event: { name: string }) => {
      if (event.name === "article/publish.requested") throw new Error("the queue is down");
      return { ids: ["evt"] };
    });
    const { run, error } = await failsAfterSaving(data, websiteId, orgId, "auto-publish", /^Publishing could not be requested: the queue is down/);
    return { orgId, websiteId, data, run, error };
  }

  /** What every finished publishing recovery leaves: a draft, its slot, one history entry, the failure still shown. */
  async function expectPublishingRecovered(data: EventData, websiteId: string, orgId: string) {
    expect(await statusOf(data.articleId)).toBe("draft");
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...delivered }]);
    expect((await checkLimit(websiteId, "articles")).used).toBe(1);
    const stored = await storedErrorOf(data.articleId);
    expect(stored).toMatch(/^Publishing could not be requested: .*the queue is down.* \(customer told\)$/);
    expect(afterDeliveryOperation(stored)).toBe("publish_request");
    expect(await publishLogsOf(data.articleId)).toEqual([
      { status: "failed", error: expect.stringMatching(/^Publishing could not be requested: .*the queue is down$/) },
    ]);
  }

  it("before saving: failing for good marks the article failed, gives its slot back, and says it could not be written", async () => {
    const { orgId, websiteId } = await connectedWebsite();
    const data = await admitNew(websiteId);
    calls.body.mockReset().mockRejectedValue(refused());

    const run = runOf(data);
    let error: unknown;
    for (let attempt = 0; attempt < 3; attempt += 1) error = await run.attempt();
    await run.fail(error);

    expect(await statusOf(data.articleId)).toBe("failed");
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...returned }]);
    expect(titles()).toEqual(["An article could not be written"]);
    expect(afterDeliveryOperation(await storedErrorOf(data.articleId))).toBeNull();
    expect(await publishLogsOf(data.articleId)).toEqual([]);
    expect(await versionsOf(data.articleId)).toBe(0);
  });

  it("saved, then publication could not be requested: still a draft with its slot; one history entry and one notice, however often it is recovered", async () => {
    const { orgId, websiteId, data, run, error } = await publishingNotRequested();
    // Every attempt asked with the same event id: one request, however many retries (Inngest drops the repeats).
    const requests = queue.send.mock.calls
      .map(([event]) => event as { name: string; id?: string })
      .filter((event) => event.name === "article/publish.requested")
      .map((event) => event.id);
    expect(requests).toHaveLength(3);
    expect(new Set(requests).size).toBe(1);
    expect(requests[0]).toMatch(/^article-publish:/);

    await run.fail(error);
    await run.fail(error);
    await run.fail(error);

    await expectPublishingRecovered(data, websiteId, orgId);
    expect(await noticesOf(orgId)).toEqual([{
      type: "article.failed",
      title: "An article could not be published",
      body: "It is written and saved. Open it to publish it.",
      href: `/websites/${websiteId}/articles/${data.articleId}`,
    }]);
    expect(titles()).not.toContain("An article could not be written");
  });

  it("the history entry could not be written: nothing is left half-done, and the next recovery records, adds it and tells, once", async () => {
    const { orgId, websiteId, data, run, error } = await publishingNotRequested();
    // The history entry cannot be written for this article, the first time.
    await test.client.exec(`alter table publish_logs add constraint test_blocked check (article_id <> '${data.articleId}')`);
    try {
      await expect(run.fail(error)).rejects.toThrow();
    } finally {
      await test.client.exec("alter table publish_logs drop constraint test_blocked");
    }
    // One transaction: nothing of it stayed.
    expect(await storedErrorOf(data.articleId)).toBeNull();
    expect(await publishLogsOf(data.articleId)).toEqual([]);
    expect(await noticesOf(orgId)).toEqual([]);

    await run.fail(error);
    await run.fail(error);

    await expectPublishingRecovered(data, websiteId, orgId);
    expect((await noticesOf(orgId)).map((n) => n.title)).toEqual(["An article could not be published"]);
  });

  it("the notice could not be written: recorded and in the history, never marked told; once it can be, it goes once, without a second entry", async () => {
    const { orgId, websiteId, data, run, error } = await publishingNotRequested();
    await noticesDown(orgId);
    try {
      // Inngest's two attempts (onFailure: retries { attempts: 1 }), both without a notice.
      await expect(run.fail(error)).rejects.toThrow(/could not be told/);
      await expect(run.fail(error)).rejects.toThrow(/could not be told/);
    } finally {
      await noticesUp();
    }
    expect(await publishLogsOf(data.articleId)).toHaveLength(1);
    expect(await storedErrorOf(data.articleId)).toMatch(/^Publishing could not be requested: .*the queue is down$/);
    expect(afterDeliveryOperation(await storedErrorOf(data.articleId))).toBe("publish_request");
    expect(await noticesOf(orgId)).toEqual([]);

    // A person re-runs it once the notifications are back (the ticket says how), twice for good measure.
    await run.fail(error);
    await run.fail(error);

    await expectPublishingRecovered(data, websiteId, orgId);
    expect((await noticesOf(orgId)).map((n) => n.title)).toEqual(["An article could not be published"]);
  });

  it("the notice and its handled mark commit together: when the mark cannot be written, neither stays; the next recovery writes both, once", async () => {
    const { orgId, websiteId, data, run, error } = await publishingNotRequested();
    await test.client.exec(`create function test_no_mark() returns trigger language plpgsql as $$
      begin raise exception 'the mark cannot be written'; end $$`);
    await test.client.exec(`create trigger test_no_mark before update on articles for each row
      when (new.error like '% (customer told)') execute function test_no_mark()`);
    try {
      await expect(run.fail(error)).rejects.toThrow(/could not be told/);
    } finally {
      await test.client.exec("drop trigger test_no_mark on articles; drop function test_no_mark()");
    }
    expect(await noticesOf(orgId)).toEqual([]);
    expect(await storedErrorOf(data.articleId)).not.toMatch(/customer told/);

    await run.fail(error);
    await run.fail(error);

    await expectPublishingRecovered(data, websiteId, orgId);
    expect((await noticesOf(orgId)).map((n) => n.title)).toEqual(["An article could not be published"]);
  });

  it("saved, then the ready notice was not written (notify false), then it is: still a draft with its slot; the notice goes once", async () => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    notifyAnswers((notice) => notice.type === "article.ready");

    const { run, error } = await failsAfterSaving(data, websiteId, orgId, "notify-ready", /^The article-ready notice could not be sent: the notification could not be written/);
    calls.notify.mockClear();
    await run.fail(error);
    await run.fail(error);

    expect(await statusOf(data.articleId)).toBe("draft");
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...delivered }]);
    expect(await noticesOf(orgId)).toEqual([{
      type: "article.ready",
      title: '"How to test spend controls" is ready to review',
      body: "Read it before publishing.",
      href: `/websites/${websiteId}/articles/${data.articleId}`,
    }]);
    expect(calls.notify).not.toHaveBeenCalled();
    // It went: recorded as sent again, which the article page does not show.
    expect(await storedErrorOf(data.articleId)).toMatch(/^Sent again after: The article-ready notice could not be sent: /);
    expect(afterDeliveryOperation(await storedErrorOf(data.articleId))).toBeNull();
    expect(await publishLogsOf(data.articleId)).toEqual([]);
  });

  it("saved, and the ready notice keeps not being written: never recorded as sent; still a draft; nothing says it was not written; it goes once when it can", async () => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    notifyAnswers((notice) => notice.type === "article.ready");

    const { run, error } = await failsAfterSaving(data, websiteId, orgId, "notify-ready", /could not be written/);
    await noticesDown(orgId);
    try {
      await expect(run.fail(error)).rejects.toThrow(/could not be sent again/);
      await expect(run.fail(error)).rejects.toThrow(/could not be sent again/);
    } finally {
      await noticesUp();
    }

    expect(await statusOf(data.articleId)).toBe("draft");
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...delivered }]);
    const stored = await storedErrorOf(data.articleId);
    expect(stored).toMatch(/^The article-ready notice could not be sent: /);
    expect(stored).not.toMatch(/Sent again/);
    expect(afterDeliveryOperation(stored)).toBe("ready_notice");
    expect(await noticesOf(orgId)).toEqual([]);
    expect(titles()).not.toContain("An article could not be written");
    expect(calls.notify.mock.calls.every(([notice]) => (notice as { type: string }).type === "article.ready")).toBe(true);

    await run.fail(error);
    await run.fail(error);
    expect((await noticesOf(orgId)).map((n) => n.title)).toEqual(['"How to test spend controls" is ready to review']);
    expect(await storedErrorOf(data.articleId)).toMatch(/^Sent again after: /);
  });

  /*
    Which run a recovery belongs to (review of d30eede7). A rewrite of a
    delivered article is admitted by requeueArticle with its rewrite allowance
    only: the article's monthly slot was used by the run that first delivered
    it. Each run's save is marked on the version it writes, so its recovery
    knows its own save, its own publication and its own history entry:
      - text sent while the rewrite was being written (with a snapshot of it
        kept before the save) is not the rewrite going out;
      - a run failing with exactly the same words as an earlier run of the
        same article is its own failure;
      - an earlier run's recovery, run late, leaves a newer run's article
        alone.
    The database clock is UTC here, as in production: the earlier rule
    compared it with the app's clock.
  */
  describe("each run's own recovery", () => {
    beforeEach(() => test.client.exec("set timezone = 'UTC'"));
    afterEach(() => test.client.exec("reset timezone"));

    const REWRITTEN = `${BODY.bodyHtml}<p>Rewritten.</p>`;
    const publishRequestsFail = () =>
      queue.send.mockImplementation(async (event: { name: string }) => {
        if (event.name === "article/publish.requested") throw new Error("the queue is down");
        return { ids: ["evt"] };
      });
    /** All three attempts of a run, failing after its save; then the error onFailure gets. */
    async function failsEveryAttempt(run: ReturnType<typeof runOf>, reason: RegExp) {
      let error: unknown;
      for (let attempt = 0; attempt < 3; attempt += 1) error = await run.attempt();
      expect((error as Error).message).toMatch(reason);
      return error;
    }
    /** The customer rewrites the article: requeueArticle as the Regenerate press calls it. Its run writes new text. */
    async function rewrite(websiteId: string, articleId: string) {
      expect(await requeueArticle({ websiteId, articleId, status: "queued" })).toEqual({ ok: true, articleId });
      const data = lastEvent();
      // Its rewrite allowance only: the monthly slot was used by the run that first delivered the article.
      expect(data.reservations.map((r) => r.key)).toEqual([`article-rewrite:${websiteId}`]);
      expect(await articleSlots(websiteId, articleId)).toEqual([{ operation: "article.generate", state: "consumed", outcome: "delivered" }]);
      calls.body.mockResolvedValue({ ...BODY, bodyHtml: REWRITTEN });
      calls.correct.mockResolvedValue({ bodyHtml: REWRITTEN, wordCount: 10 });
      return data;
    }
    /** A dispatch through the real claim (every publishing gate), settled as sent, and the publish job's success write. */
    async function sent(articleId: string, websiteId: string, { live = true } = {}) {
      const claim = await claimDispatch({ articleId, websiteId, channel: "direct", trigger: "manual", requestedStatus: "publish" });
      if (!claim.ok) throw new Error(`claim refused: ${claim.reason}`);
      await settleDispatch(claim.dispatchId, { status: "sent", remoteStatus: live ? "publish" : "draft", remoteUrl: "https://example.test/a" });
      await test.client.query(
        `update articles set ${live ? "status = 'published', " : ""}published_url = 'https://example.test/a', error = null where id = $1`,
        [articleId],
      );
    }
    /**
     * While the rewrite is being written (the article "queued"), a Publish press: nothing on that path
     * looks at the status. The publish job repairs a link in the OLD text first (prepareStoredArticle
     * keeps the text it replaces as a version, lib/articles/internal-links.ts), then claims and sends it.
     */
    async function oldTextSentDuringTheRewrite(articleId: string, websiteId: string) {
      expect(await statusOf(articleId)).toBe("queued");
      await test.db.transaction(async (tx) => {
        await tx.execute(sql`insert into article_versions (article_id, body_html) select id, body_html from articles where id = ${articleId}`);
        await tx.execute(sql`update articles set body_html = body_html || '<!-- a link repaired -->' where id = ${articleId}`);
      });
      await sent(articleId, websiteId);
    }

    it("a rewrite whose publication could not be requested, while only the OLD text went out during its writing: recorded, in the history, told", async () => {
      const { orgId, websiteId } = await connectedWebsite();
      await test.db.update(websites).set({ autoPublish: true }).where(eq(websites.id, websiteId));
      const first = await admitNew(websiteId);
      expect(await runOf(first).attempt()).toBeNull();
      await sent(first.articleId, websiteId); // the first text went out
      const run = runOf(await rewrite(websiteId, first.articleId));
      await oldTextSentDuringTheRewrite(first.articleId, websiteId);

      publishRequestsFail();
      const error = await failsEveryAttempt(run, /^Publishing could not be requested: .*the queue is down/);
      expect(await statusOf(first.articleId)).toBe("draft"); // the rewrite, saved: never sent
      await run.fail(error);

      expect(await storedErrorOf(first.articleId)).toMatch(/^Publishing could not be requested: .*the queue is down.* \(customer told\)$/);
      expect((await publishLogsOf(first.articleId)).filter((entry) => entry.status === "failed")).toHaveLength(1);
      expect((await noticesOf(orgId)).map((n) => n.title)).toEqual(["An article could not be published"]);
    });

    it("a rewrite whose ready notice was not written, while only the OLD text went out during its writing: the notice is sent", async () => {
      const { orgId, websiteId } = await connectedWebsite();
      const first = await admitNew(websiteId);
      expect(await runOf(first).attempt()).toBeNull();
      await sent(first.articleId, websiteId);
      const run = runOf(await rewrite(websiteId, first.articleId));
      await oldTextSentDuringTheRewrite(first.articleId, websiteId);

      notifyAnswers((notice) => notice.type === "article.ready");
      const error = await failsEveryAttempt(run, /^The article-ready notice could not be sent: /);
      await run.fail(error);

      expect((await noticesOf(orgId)).map((n) => n.title)).toEqual(['"How to test spend controls" is ready to review']);
      expect(await storedErrorOf(first.articleId)).toMatch(/^Sent again after: /);
    });

    it("a rewrite whose OWN text was sent after its save (as a WordPress draft): nothing told, nothing recorded", async () => {
      const { orgId, websiteId } = await connectedWebsite();
      await test.db.update(websites).set({ autoPublish: true }).where(eq(websites.id, websiteId));
      const first = await admitNew(websiteId);
      expect(await runOf(first).attempt()).toBeNull();
      await sent(first.articleId, websiteId);
      const run = runOf(await rewrite(websiteId, first.articleId));

      publishRequestsFail();
      const error = await failsEveryAttempt(run, /^Publishing could not be requested/);
      await sent(first.articleId, websiteId, { live: false }); // the rewrite went out; still a draft here
      await run.fail(error);

      expect(await statusOf(first.articleId)).toBe("draft");
      expect(await storedErrorOf(first.articleId)).toBeNull();
      expect((await publishLogsOf(first.articleId)).filter((entry) => entry.status === "failed")).toEqual([]);
      expect(await noticesOf(orgId)).toEqual([]);
    });

    it("a retry of an article never written (by hand: its monthly slot taken again): a failure after its save is its own; recorded and told once", async () => {
      const { orgId, websiteId } = await connectedWebsite();
      const first = await admitNew(websiteId);
      calls.outline.mockRejectedValueOnce(refused());
      const failed = runOf(first);
      await failed.fail(await failed.attempt()); // not delivered: failed, its slot returned

      expect(await requeueArticle({ websiteId, articleId: first.articleId, status: "queued" })).toEqual({ ok: true, articleId: first.articleId });
      const retry = lastEvent();
      expect(retry.reservations.map((r) => r.key)).toEqual([`article-rewrite:${websiteId}`, `articles:${websiteId}`]);
      publishRequestsFail();
      const run = runOf(retry);
      const error = await failsEveryAttempt(run, /^Publishing could not be requested: .*the queue is down/);
      await run.fail(error);
      await run.fail(error);

      expect(await statusOf(first.articleId)).toBe("draft");
      expect(await storedErrorOf(first.articleId)).toMatch(/\(customer told\)$/);
      expect((await publishLogsOf(first.articleId)).filter((entry) => entry.status === "failed")).toHaveLength(1);
      expect((await noticesOf(orgId)).map((n) => n.title)).toEqual(["An article could not be published"]);
    });

    it("two runs of one article failing with exactly the same words: each is recorded, has its own history entry, and is told", async () => {
      const { orgId, websiteId } = await connectedWebsite();
      const first = await admitNew(websiteId);
      publishRequestsFail();
      const a = runOf(first);
      await a.fail(await failsEveryAttempt(a, /^Publishing could not be requested: .*the queue is down/));
      expect((await noticesOf(orgId)).map((n) => n.title)).toEqual(["An article could not be published"]);

      const b = runOf(await rewrite(websiteId, first.articleId));
      const error = await failsEveryAttempt(b, /^Publishing could not be requested: .*the queue is down/);
      await b.fail(error);
      await b.fail(error); // and B's own recovery, run again, adds nothing

      expect(await storedErrorOf(first.articleId)).toMatch(/\(customer told\)$/);
      expect(await publishLogsOf(first.articleId)).toEqual([
        { status: "failed", error: expect.stringMatching(/^Publishing could not be requested: .*the queue is down$/) },
        { status: "failed", error: expect.stringMatching(/^Publishing could not be requested: .*the queue is down$/) },
      ]);
      expect((await noticesOf(orgId)).map((n) => n.title)).toEqual(["An article could not be published", "An article could not be published"]);
    });

    it("an earlier run's recovery, re-run after a newer run saved the article: it leaves the newer run's article alone", async () => {
      const { orgId, websiteId } = await website();
      const first = await admitNew(websiteId);
      notifyAnswers((notice) => notice.type === "article.ready");
      const a = runOf(first);
      const error = await failsEveryAttempt(a, /^The article-ready notice could not be sent: /);
      await noticesDown(orgId);
      try {
        await expect(a.fail(error)).rejects.toThrow(/could not be sent again/); // exhausted: still pending
      } finally {
        await noticesUp();
      }

      // The customer rewrites it, and the rewrite is delivered, its ready notice sent.
      const b = runOf(await rewrite(websiteId, first.articleId));
      calls.notify.mockReset().mockResolvedValue(true);
      expect(await b.attempt()).toBeNull();
      expect(await storedErrorOf(first.articleId)).toBeNull();

      await a.fail(error); // someone re-runs A's failed recovery from Inngest

      expect(await storedErrorOf(first.articleId)).toBeNull();
      expect(await noticesOf(orgId)).toEqual([]);
      expect(await statusOf(first.articleId)).toBe("draft");
    });
  });

  it("the same event run twice at once: one slot, used once", async () => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);

    // Two deliveries of one event, each with its own memory of steps: both write, one slot is used.
    const [one, two] = [runOf(data), runOf(data)];
    expect(await Promise.all([one.attempt(), two.attempt()])).toEqual([null, null]);

    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...delivered }]);
    expect(await articleSlots(websiteId, data.articleId)).toHaveLength(1);
    expect((await checkLimit(websiteId, "articles")).used).toBe(1);
  });

  it("an article deleted while it was being written is never delivered: the save fails and the slot goes back", async () => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    calls.outline.mockImplementation(async () => {
      await test.db.delete(articles).where(eq(articles.id, data.articleId));
      return OUTLINE;
    });

    const run = runOf(data);
    const error = await run.attempt();
    expect(error).toBeInstanceOf(Error);
    await run.fail(error);

    expect(run.attempts).toEqual([upTo("save-article")]);
    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...returned }]);
  });

  it("a slot given back can be used by the next article, and the allowance holds", async () => {
    const { websiteId } = await website({ articleLimit: 1 });
    const failed = await admitNew(websiteId);
    // While it runs, the month's only slot is held: a second article is refused.
    expect(await queueArticleForCalendarItem(websiteId, await seedCalendarItem(test, websiteId))).toEqual({
      ok: false,
      error: expect.stringMatching(/all been used/),
    });
    calls.outline.mockReset().mockRejectedValue(refused());
    const run = runOf(failed);
    await run.fail(await run.attempt());
    expect((await checkLimit(websiteId, "articles")).used).toBe(0);

    providersAnswer();
    const next = await admitNew(websiteId);
    expect(await runOf(next).attempt()).toBeNull();

    expect((await checkLimit(websiteId, "articles")).used).toBe(1);
    expect(await queueArticleForCalendarItem(websiteId, await seedCalendarItem(test, websiteId))).toEqual({
      ok: false,
      error: expect.stringMatching(/all been used/),
    });
  });

  it("what research and writing cost stays recorded when the slot goes back; the credit wallet is untouched", async () => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    const measured = (task: string) => async (...args: unknown[]) => {
      const measure = args.find((arg) => typeof arg === "function") as (m: object) => Promise<void>;
      await measure({ task, model: "test-model", promptVersion: "test", durationMs: 1, inputTokens: 100, outputTokens: 50,
        cacheReadTokens: 0, cacheWriteTokens: 0, cacheWrite1hTokens: 0, outcome: "ok" });
    };
    calls.plan.mockImplementation(async (...args: unknown[]) => {
      await measured("research_plan")(...args);
      return { primaryQuery: "reader question" };
    });
    calls.outline.mockImplementation(async (...args: unknown[]) => {
      await measured("outline")(...args);
      return OUTLINE;
    });
    calls.body.mockReset().mockRejectedValue(refused());
    const credits = async () =>
      (await test.client.query("select id from credit_ledger where organization_id = $1", [orgId])).rows.length;
    const creditsBefore = await credits();

    const run = runOf(data);
    await run.fail(await run.attempt());

    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...returned }]);
    const { rows } = await test.client.query<{ purpose: string }>(
      `select metadata ->> 'purpose' as purpose from usage_events
       where organization_id = $1 and metadata ->> 'articleId' = $2 order by created_at`,
      [orgId, data.articleId],
    );
    expect(rows.map((r) => r.purpose)).toEqual(research ? ["article_research_plan", "article_outline"] : ["article_outline"]);
    expect(await credits()).toBe(creditsBefore);
  });
});

/*
  Trying a failed article again. Its slot went back when it failed, so a
  retry that may deliver it takes one again: the article is never delivered
  without a slot, and never uses two.
*/
describe("retrying a failed article", () => {
  /** A new article whose run failed for good: its slot is back with the customer. */
  async function failedRun(websiteId: string) {
    const data = await admitNew(websiteId);
    calls.outline.mockRejectedValueOnce(refused());
    const run = runOf(data);
    await run.fail(await run.attempt());
    expect(await articleSlots(websiteId, data.articleId)).toEqual([{ operation: "article.generate", state: "released", outcome: null }]);
    return data;
  }

  it("by hand: takes a monthly slot again, and delivering uses that one only", async () => {
    const { orgId, websiteId } = await website();
    const failed = await failedRun(websiteId);

    expect(await requeueArticle({ websiteId, articleId: failed.articleId, status: "queued" })).toEqual({ ok: true, articleId: failed.articleId });
    const retry = lastEvent();
    expect((await rowsOf(retry.reservations)).map(({ key, state }) => ({ key, state }))).toEqual([
      { key: `article-rewrite:${websiteId}`, state: "reserved" },
      { key: `articles:${websiteId}`, state: "reserved" },
    ]);
    expect(await runOf(retry).attempt()).toBeNull();

    expect(await rowsOf(retry.reservations)).toEqual([
      { key: `article-rewrite:${websiteId}`, org: orgId, ...limitPaid },
      { key: `articles:${websiteId}`, org: orgId, ...delivered },
    ]);
    expect(await articleSlots(websiteId, failed.articleId)).toEqual([
      { operation: "article.generate", state: "released", outcome: null },
      { operation: "article.generate", state: "consumed", outcome: "delivered" },
    ]);
    expect((await checkLimit(websiteId, "articles")).used).toBe(1);
    // The retry's job keeps its identity: derived from its first reservation, the rewrite slot.
    const sent = queue.send.mock.calls.find(([event]) => event?.data === retry)![0];
    expect(sent.id).toBe(`article-generate:${retry.reservations[0].id}`);
  });

  it("is refused when the month's articles are all used, and keeps nothing", async () => {
    const { websiteId } = await website({ articleLimit: 1 });
    const failed = await failedRun(websiteId);
    expect(await runOf(await admitNew(websiteId)).attempt()).toBeNull();

    expect(await requeueArticle({ websiteId, articleId: failed.articleId, status: "queued" })).toEqual({
      ok: false,
      error: expect.stringMatching(/all been used/),
    });
    // The rewrite slot it took first is given back; the claim was rolled back.
    const { rows } = await test.client.query<{ state: string; release_reason: string }>(
      "select state, release_reason from spend_reservations where key = $1",
      [`article-rewrite:${websiteId}`],
    );
    expect(rows).toEqual([{ state: "released", release_reason: "article_allowance_used" }]);
    expect(await statusOf(failed.articleId)).toBe("failed");
    expect((await checkLimit(websiteId, "articles")).used).toBe(1);
  });

  it("automatically: the rewrite and auto-retry limits, and a monthly slot again", async () => {
    const { orgId, websiteId } = await website();
    const failed = await failedRun(websiteId);

    expect(await retryFailedArticle(websiteId, failed.articleId)).toEqual({ ok: true, articleId: failed.articleId });
    const retry = lastEvent();
    expect(await runOf(retry).attempt()).toBeNull();

    expect(await rowsOf(retry.reservations)).toEqual([
      { key: `article-rewrite:${websiteId}`, org: orgId, ...limitPaid },
      { key: autoRetryKey(websiteId), org: orgId, ...limitPaid },
      { key: `articles:${websiteId}`, org: orgId, ...delivered },
    ]);
    expect((await checkLimit(websiteId, "articles")).used).toBe(1);
  });

  it("a rewrite of a delivered article takes no monthly slot", async () => {
    const { websiteId } = await website();
    const data = await admitNew(websiteId);
    expect(await runOf(data).attempt()).toBeNull();

    expect(await requeueArticle({ websiteId, articleId: data.articleId, status: "queued" })).toEqual({ ok: true, articleId: data.articleId });
    const rewrite = lastEvent();
    expect(rewrite.reservations.map((r) => r.key)).toEqual([`article-rewrite:${websiteId}`]);
    expect(await runOf(rewrite).attempt()).toBeNull();

    expect(await articleSlots(websiteId, data.articleId)).toEqual([{ operation: "article.generate", state: "consumed", outcome: "delivered" }]);
    expect((await checkLimit(websiteId, "articles")).used).toBe(1);
  });

  it("after a run that died without onFailure: carries its held slot, and delivering uses it", async () => {
    const { orgId, websiteId } = await website();
    const data = await admitNew(websiteId);
    // The process dies mid-run and never comes back: no onFailure, the slot stays held, the article "generating".
    expect(await runOf(data).attempt({ diesAt: "write-outline" })).toBeInstanceOf(Error);
    // From the app's clock, as the claim compares it (PGlite's now() is in the host's zone).
    await test.client.query("update articles set updated_at = $2 where id = $1", [data.articleId, new Date(Date.now() - 60 * 60 * 1000).toISOString()]);

    expect(await requeueArticle({ websiteId, articleId: data.articleId, status: "queued" })).toEqual({ ok: true, articleId: data.articleId });
    const retry = lastEvent();
    expect(retry.reservations).toEqual([expect.objectContaining({ key: `article-rewrite:${websiteId}` }), data.reservations[0]]);
    expect(await runOf(retry).attempt()).toBeNull();

    expect(await rowsOf(data.reservations)).toEqual([{ key: `articles:${websiteId}`, org: orgId, ...delivered }]);
    expect(await articleSlots(websiteId, data.articleId)).toHaveLength(1);
  });

  it("a press that loses the claim gives back only what it took, never the running article's slot", async () => {
    const { websiteId } = await website();
    const data = await admitNew(websiteId);
    // Running now: "generating", recently.
    expect(await runOf(data).attempt({ diesAt: "write-outline" })).toBeInstanceOf(Error);

    expect(await requeueArticle({ websiteId, articleId: data.articleId, status: "queued" })).toEqual({
      ok: false,
      error: "This article is already being written",
    });

    const { rows } = await test.client.query<{ state: string; release_reason: string | null }>(
      "select state, release_reason from spend_reservations where key = $1",
      [`article-rewrite:${websiteId}`],
    );
    expect(rows).toEqual([{ state: "released", release_reason: "already_running" }]);
    expect((await rowsOf(data.reservations))[0]).toMatchObject(held);
  });
});

/*
  A service at its limit (Admin > Spending; client, 2026-12-18): the article
  waits. The wait is not a failure, so it uses none of the job's retries and
  none of the customer's slot, and what was already paid is not paid again.
*/
describe("while the writing service takes no paid call", () => {
  const paused = async () => {
    notePause({ service: "anthropic", reason: "limit", resetsAt: null });
    throw new ServicePausedError("anthropic", "limit", null);
  };

  it("waits with its slot held, then goes on from the same step and delivers once", async () => {
    const { websiteId } = await website();
    const data = await admitNew(websiteId);
    calls.outline.mockReset();
    calls.outline.mockImplementationOnce(paused).mockImplementationOnce(paused).mockResolvedValue(OUTLINE);
    const run = runOf(data);
    const during: unknown[] = [];
    const error = await run.attempt({
      duringWait: async () => {
        const [row] = await test.db.select({ status: articles.status, step: articles.generationStep }).from(articles).where(eq(articles.id, data.articleId));
        during.push({ ...row, slots: (await rowsOf(data.reservations)).map((slot) => slot.state) });
      },
    });
    expect(error).toBeNull();
    // One attempt of the job, whatever the number of waits.
    expect(run.attempts).toHaveLength(1);
    const waiting = { status: "generating", step: "waiting", slots: data.reservations.map(() => "reserved") };
    expect(during).toEqual([waiting, waiting]);
    expect(run.attempts[0]!.filter((id) => id.startsWith("write-outline"))).toEqual([
      "write-outline", "write-outline:wait-1", "write-outline:after-wait-1", "write-outline:wait-2", "write-outline:after-wait-2",
    ]);
    // Nothing before the wait was paid twice.
    expect(calls.classify).toHaveBeenCalledTimes(1);
    expect(calls.body).toHaveBeenCalledTimes(1);
    expect(calls.notify).not.toHaveBeenCalledWith(expect.objectContaining({ type: "article_failed" }));
    expect((await rowsOf(data.reservations))[0]).toMatchObject({ state: "consumed", outcome: "delivered" });
  });

  it("is not started a second time while it waits", async () => {
    const { websiteId } = await website();
    const data = await admitNew(websiteId);
    // Its job is alive and silent for longer than a job that writes ever is.
    await test.db.update(articles).set({ status: "generating", generationStep: "waiting", updatedAt: new Date(Date.now() - 4 * 60 * 60 * 1000) }).where(eq(articles.id, data.articleId));
    queue.send.mockClear();
    expect(await requeueArticle({ websiteId, articleId: data.articleId, status: "queued" })).toMatchObject({ ok: false });
    expect(queue.send).not.toHaveBeenCalled();
  });
});
