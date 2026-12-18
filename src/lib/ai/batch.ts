import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";

import type Anthropic from "@anthropic-ai/sdk";

import { isServicePause } from "@/lib/spending/services";

import { withCreateOverride, type CreateOverride } from "./batch-override";
import { BATCH_CALL_MAX_WAIT_MS, BATCH_MAX_CHECKS_PER_STEP, BATCH_RUN_MAX_WAIT_MS, batchCheckDelayMs } from "./batch-rules";

/**
 * "Half-price daily articles": an expensive article call (BATCH_TASKS in
 * lib/ai/article-tasks.ts) sent through Claude's Message Batches API, inside a
 * job that cannot wait hours in one step.
 *
 * HOW. The job's steps run through `batchSteps`. Inside a step of a batched
 * run, a batched call is known by the run, the step and its place among the
 * step's calls (identity), and:
 *  - has no batch yet: sends a batch of ONE request, with exactly the params
 *    the normal call would send, and the step stops ("pending");
 *  - has one that finished: its answer is the call's answer;
 *  - has one still running: the step stops again.
 * A stopped step ends with a marker naming its new batches. The job sleeps
 * (batchCheckDelayMs) and runs the same work again as `<step>:batch-<n>`; the
 * markers are memoized step results, so a replay knows every batch without a
 * table. The new run reaches the same calls in the same order and finds them.
 *
 * NEVER STUCK. A batch that ended without an answer (errored, expired,
 * canceled), one still running after BATCH_CALL_MAX_WAIT_MS (cancelled
 * first), a call whose request is no longer the one sent, and every call once
 * the run's first batch is BATCH_RUN_MAX_WAIT_MS old: made normally, at full
 * price, recorded as today.
 *
 * A STOPPED STEP DOES NOTHING MORE. The call that stops it never settles, so
 * the step's own code after it (a fallback, a note, a database write) never
 * runs; the step ends from outside, once the batch calls under way are done.
 *
 * Outside a batched run nothing here is used: the steps, their ids and every
 * request are the job's own.
 */

export type KnownBatch = { id: string; submittedAt: number; hash: string };

export type BatchRunOptions = {
  /** The job's run (generationRunOf): part of every call's identity. */
  runKey: string;
  /** Inside a step that stops to wait, every time: keeps the article alive for the sweeps. Its failure is only logged. */
  onWaiting?: () => Promise<void>;
  /** Whether this batch's answer was recorded already: a retried step reads the same answer again, and it is paid once. */
  recorded?: (batchId: string) => Promise<boolean>;
  now?: () => number;
};

type StepScope = {
  options: BatchRunOptions;
  stepId: string;
  known: Record<string, KnownBatch>;
  added: Record<string, KnownBatch>;
  runStartedAt: number | null;
  checks: number;
  index: number;
  inflight: number;
  pending: { waitedMs: number } | null;
  closed: boolean;
  signal: () => void;
};

const scopes = new AsyncLocalStorage<StepScope>();

const MARK = "__articleBatch";
type Marker = { [MARK]: { batches: Record<string, KnownBatch>; waitedMs: number } };

function isMarker(value: unknown): value is Marker {
  return typeof value === "object" && value !== null && MARK in value;
}

const never = <T>() => new Promise<T>(() => {});
const digest = (text: string) => createHash("sha256").update(text).digest("hex");

/** Allowed by the API: letters, digits, "-" and "_", at most 64. */
export const batchCustomId = (runKey: string, stepId: string, index: number) => `rg-${digest(`${runKey}|${stepId}|${index}`).slice(0, 40)}`;

/** The request a batch was sent for: a call whose params differ is not that call any more. */
export const requestHash = (params: unknown) => digest(JSON.stringify(params)).slice(0, 32);

async function quietly(what: string, work: (() => Promise<unknown>) | undefined) {
  try {
    await work?.();
  } catch (error) {
    console.error(`[batch] ${what} failed`, error instanceof Error ? error.message : error);
  }
}

async function clients() {
  return (await import("./client")).batchClients();
}

type BatchState =
  | { kind: "done"; message: Anthropic.Message }
  | { kind: "failed"; reason: string }
  | { kind: "running" };

/** A batch's state. One that cannot be read now is still running: it is asked again, and the call's own wait still ends. */
async function readBatch(read: Anthropic["messages"]["batches"], id: string, customId: string): Promise<BatchState> {
  try {
    const batch = await read.retrieve(id, { maxRetries: 0 });
    if (batch.processing_status !== "ended") return { kind: "running" };
    for await (const line of await read.results(id, { maxRetries: 0 })) {
      if (line.custom_id !== customId) continue;
      return line.result.type === "succeeded" ? { kind: "done", message: line.result.message } : { kind: "failed", reason: line.result.type };
    }
    return { kind: "failed", reason: "missing" };
  } catch (error) {
    console.warn("[batch] a batch could not be read; asked again at the next check", id, error instanceof Error ? error.message : error);
    return { kind: "running" };
  }
}

async function cancelQuietly(read: Anthropic["messages"]["batches"], id: string) {
  await quietly(`cancelling ${id}`, () => read.cancel(id, { maxRetries: 0 }));
}

/** What one call routed through a batched step did. `used`: its answer came from this batch. */
export type BatchRoute = {
  used: { id: string; submittedAt: number } | null;
  request: (call: () => Promise<Anthropic.Message>) => Promise<Anthropic.Message>;
  /** For `used`: its answer was recorded already. */
  recorded: () => Promise<boolean>;
};

/** Inside a step of a batched run: the route for one batched call. Null everywhere else. */
export function batchRoute(): BatchRoute | null {
  const scope = scopes.getStore();
  if (!scope) return null;
  const route: BatchRoute = {
    used: null,
    request: (call) => withCreateOverride(batchedCreate(scope, route), call),
    recorded: async () => (route.used && scope.options.recorded ? scope.options.recorded(route.used.id) : false),
  };
  return route;
}

function pend(scope: StepScope, waitedMs: number): Promise<never> {
  scope.pending = { waitedMs: Math.max(scope.pending?.waitedMs ?? 0, waitedMs) };
  if (scope.inflight === 0) scope.signal();
  return never();
}

type Decision = { waitedMs: number } | { answer: Anthropic.Message | Promise<Anthropic.Message> };

/**
 * One batched call. Counted as under way from the moment it is made until it
 * knows what to do, so a step never ends while a batch it sent is not named
 * yet; once the step is stopping, a call starts nothing.
 */
function batchedCreate(scope: StepScope, route: BatchRoute): CreateOverride {
  return async (params, options) => {
    const index = scope.index++;
    if (scope.closed) return never();
    scope.inflight += 1;
    let decision: Decision;
    try {
      decision = await decide(scope, route, index, params, options);
    } finally {
      scope.inflight -= 1;
    }
    if ("waitedMs" in decision) return pend(scope, decision.waitedMs);
    if (scope.pending && scope.inflight === 0) scope.signal();
    return decision.answer;
  };
}

async function decide(
  scope: StepScope, route: BatchRoute, index: number, params: Anthropic.MessageCreateParamsNonStreaming, options: Anthropic.RequestOptions | undefined,
): Promise<Decision> {
  const key = String(index);
  const hash = requestHash(params);
  const now = scope.options.now?.() ?? Date.now();
  const { messages, read } = await clients();
  const normal = (reason: string): Decision => {
    console.warn("[batch] made normally", { step: scope.stepId, call: index, reason });
    return { answer: messages.create(params, options) };
  };
  const runOver = (scope.runStartedAt !== null && now - scope.runStartedAt >= BATCH_RUN_MAX_WAIT_MS) || scope.checks >= BATCH_MAX_CHECKS_PER_STEP;
  const customId = batchCustomId(scope.options.runKey, scope.stepId, index);

  const known = scope.known[key];
  if (known && known.hash !== hash) {
    await cancelQuietly(read, known.id);
    return normal("request_changed");
  }
  if (known) {
    const state = await readBatch(read, known.id, customId);
    if (state.kind === "done") {
      route.used = { id: known.id, submittedAt: known.submittedAt };
      return { answer: state.message };
    }
    if (state.kind === "failed") return normal(state.reason);
    if (runOver || now - known.submittedAt >= BATCH_CALL_MAX_WAIT_MS) {
      await cancelQuietly(read, known.id);
      return normal(runOver ? "run_waited_too_long" : "waited_too_long");
    }
    return { waitedMs: now - known.submittedAt };
  }
  if (runOver) return normal("run_waited_too_long");

  let batch: { id: string };
  try {
    // The paid call: through the shared client, so a limit refuses it here, with nothing sent.
    batch = await messages.batches.create({ requests: [{ custom_id: customId, params }] }, options);
  } catch (error) {
    if (isServicePause(error)) throw error;
    console.warn("[batch] could not be sent", error instanceof Error ? error.message : error);
    return normal("send_failed");
  }
  // Before the step can end: its marker names every batch sent.
  scope.added[key] = { id: batch.id, submittedAt: now, hash };
  return { waitedMs: 0 };
}

async function inScope(
  options: BatchRunOptions, stepId: string, known: Record<string, KnownBatch>, runStartedAt: number | null, checks: number, work: () => Promise<unknown>,
): Promise<unknown> {
  let resolve!: () => void;
  const stopped = new Promise<void>((done) => { resolve = done; });
  const scope: StepScope = {
    options, stepId, known, added: {}, runStartedAt, checks, index: 0, inflight: 0, pending: null, closed: false,
    // From here no call of this step starts anything: each one waits for ever, and the step ends.
    signal: () => { scope.closed = true; resolve(); },
  };
  const outcome = await Promise.race([
    scopes.run(scope, work).then((value) => ({ value }), (error: unknown) => ({ error })),
    stopped.then(() => ({ stopped: true as const })),
  ]);
  if ("stopped" in outcome) {
    await quietly("keeping the article alive", options.onWaiting);
    return { [MARK]: { batches: scope.added, waitedMs: scope.pending?.waitedMs ?? 0 } } satisfies Marker;
  }
  if ("error" in outcome) throw outcome.error;
  return outcome.value;
}

type StepTools = {
  // The job library's own signatures are generic over every event of the app; only these two calls are used.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  run: (...args: any[]) => Promise<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  sleep: (...args: any[]) => Promise<any>;
};

/** A waiting step's later attempts (lib/spending/waiting-step.ts) are the same step: they find its batches. */
const baseStep = (id: string) => id.replace(/:after-wait-\d+$/, "");

/**
 * The job's step tools, with batched calls inside a batched run. `plan` is
 * asked at every step: null (not batched, or not decided yet) runs the step
 * exactly as before, under its own id.
 */
export function batchSteps<S extends object>(step: S, plan: () => BatchRunOptions | null): S {
  const tools = step as unknown as StepTools;
  // Rebuilt on every replay from the memoized markers, in the same order: the same on every invocation.
  const known = new Map<string, Record<string, KnownBatch>>();
  let runStartedAt: number | null = null;
  const run = async (id: string, work: () => Promise<unknown>): Promise<unknown> => {
    const options = plan();
    if (!options) return tools.run(id, work);
    const base = baseStep(id);
    for (let check = 0; ; check += 1) {
      const result: unknown = await tools.run(check === 0 ? id : `${id}:batch-${check}`, () =>
        inScope(options, base, { ...known.get(base) }, runStartedAt, check, work));
      if (!isMarker(result)) return result;
      const { batches, waitedMs } = result[MARK];
      known.set(base, { ...known.get(base), ...batches });
      for (const batch of Object.values(batches)) runStartedAt = runStartedAt === null ? batch.submittedAt : Math.min(runStartedAt, batch.submittedAt);
      await tools.sleep(`${id}:batch-wait-${check + 1}`, batchCheckDelayMs(waitedMs));
    }
  };
  return new Proxy(step, { get: (target, property) => (property === "run" ? run : Reflect.get(target, property)) });
}
