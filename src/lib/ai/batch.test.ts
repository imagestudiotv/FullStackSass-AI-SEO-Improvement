import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * "Half-price daily articles": a batched call inside the job's steps, with the
 * Anthropic SDK replaced by a fake that keeps its batches on a test clock.
 * Nothing leaves the process.
 */

const fake = vi.hoisted(() => {
  type Batch = { id: string; customId: string; params: unknown; readyAt: number; result: "succeeded" | "errored" | "expired" | "canceled"; canceled: boolean };
  const state = { now: 0, batches: [] as Batch[], next: "succeeded" as Batch["result"], takes: 30 * 60 * 1000, refuseSubmit: null as Error | null };
  const message = (text: string, usage = { input_tokens: 1000, output_tokens: 500 }) => ({
    id: `msg_${text}`, type: "message", role: "assistant", model: "claude-opus-5-5", content: [{ type: "text", text }],
    stop_reason: "end_turn", stop_sequence: null, usage: { ...usage, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  });
  const messagesCreate = vi.fn(async (params: { messages: { content: string }[] }) => message(`normal:${params.messages[0].content}`));
  const batches = {
    create: vi.fn(async ({ requests }: { requests: { custom_id: string; params: { messages: { content: string }[] } }[] }) => {
      if (state.refuseSubmit) throw state.refuseSubmit;
      const batch = { id: `batch_${state.batches.length + 1}`, customId: requests[0].custom_id, params: requests[0].params, readyAt: state.now + state.takes, result: state.next, canceled: false };
      state.batches.push(batch);
      return { id: batch.id, processing_status: "in_progress" };
    }),
    retrieve: vi.fn(async (id: string) => {
      const batch = state.batches.find((one) => one.id === id)!;
      return { id, processing_status: batch.canceled || state.now >= batch.readyAt ? "ended" : "in_progress" };
    }),
    results: vi.fn(async (id: string) => {
      const batch = state.batches.find((one) => one.id === id)!;
      const result = batch.canceled ? { type: "canceled" } : batch.result === "succeeded"
        ? { type: "succeeded", message: message(`batch:${(batch.params as { messages: { content: string }[] }).messages[0].content}`) }
        : batch.result === "errored" ? { type: "errored", error: { type: "error", error: { type: "api_error", message: "overloaded" } } } : { type: batch.result };
      return (async function* () { yield { custom_id: batch.customId, result }; })();
    }),
    cancel: vi.fn(async (id: string) => {
      state.batches.find((one) => one.id === id)!.canceled = true;
      return { id };
    }),
  };
  return { state, messagesCreate, batches, message };
});

vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create: fake.messagesCreate, batches: fake.batches };
  },
}));
vi.mock("@/lib/spending/anthropic-fetch", () => ({ anthropicFetch: vi.fn() }));

import { measuredRequest, estimatedAiCost, type AiMeasurement } from "./article-tasks";
import { batchCustomId, batchSteps, type BatchRunOptions } from "./batch";
import { BATCH_CALL_MAX_WAIT_MS, BATCH_FIRST_CHECK_MS, BATCH_LONGEST_CHECK_MS, BATCH_RUN_MAX_WAIT_MS, batchCheckDelayMs } from "./batch-rules";
import { anthropic } from "./client";
import { ServicePausedError } from "@/lib/spending/services";
import { PRICING } from "@/lib/usage";

type Memo = Map<string, unknown>;

/** Inngest's step tools as far as the job uses them: each id runs once, later invocations replay it. */
function tools(memo: Memo, log: string[]) {
  return {
    run: async (id: string, work: () => Promise<unknown>) => {
      log.push(id);
      if (memo.has(id)) return memo.get(id);
      const value = await work();
      memo.set(id, value);
      return value;
    },
    sleep: async (id: string, ms: number) => {
      log.push(`${id}=${ms}`);
      if (memo.has(id)) return;
      memo.set(id, ms);
      fake.state.now += ms;
    },
  };
}

const ask = (text: string, task: "outline" | "body" | "format_check" = "outline", measure?: (m: AiMeasurement) => Promise<void>) =>
  measuredRequest(task, () => anthropic.messages.create({ model: "claude-opus-5-5", max_tokens: 16000, messages: [{ role: "user", content: text }] }, { maxRetries: 0 }), measure);

const text = (message: { content: { type: string; text?: string }[] }) => message.content[0].text;

let measured: AiMeasurement[];
let recorded: Set<string>;
const measure = async (m: AiMeasurement) => {
  measured.push(m);
  if (m.batchId) recorded.add(m.batchId);
};
const options = (more: Partial<BatchRunOptions> = {}): BatchRunOptions => ({
  runKey: "article-generate:run-1",
  now: () => fake.state.now,
  onWaiting: vi.fn(async () => {}),
  recorded: async (id) => recorded.has(id),
  ...more,
});

/** One article's job: the steps given, through batchSteps, on one memo. */
async function job(memo: Memo, plan: BatchRunOptions | null, steps: (step: ReturnType<typeof tools>) => Promise<unknown>, log: string[] = []) {
  const step = batchSteps(tools(memo, log), () => plan);
  return { value: await steps(step), log };
}

beforeEach(() => {
  vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  fake.state.now = Date.UTC(2026, 11, 19, 6, 0);
  fake.state.batches = [];
  fake.state.next = "succeeded";
  fake.state.takes = 30 * 60 * 1000;
  fake.state.refuseSubmit = null;
  fake.messagesCreate.mockClear();
  for (const one of Object.values(fake.batches)) one.mockClear();
  measured = [];
  recorded = new Set();
});
afterEach(() => vi.unstubAllEnvs());

describe("outside a batched run", () => {
  it("makes the call as it is, under the step's own id", async () => {
    const { value, log } = await job(new Map(), null, (step) => step.run("write-outline", () => ask("plan", "outline", measure)));
    expect(text(value as never)).toBe("normal:plan");
    expect(log).toEqual(["write-outline"]);
    expect(fake.batches.create).not.toHaveBeenCalled();
    expect(measured).toHaveLength(1);
    expect(measured[0]).not.toHaveProperty("batch");
    expect(measured[0]).not.toHaveProperty("batchId");
  });
  it("without any step scope, measuredRequest is unchanged", async () => {
    expect(text(await ask("plan", "outline", measure))).toBe("normal:plan");
    expect(fake.messagesCreate).toHaveBeenCalledWith({ model: "claude-opus-5-5", max_tokens: 16000, messages: [{ role: "user", content: "plan" }] }, { maxRetries: 0 });
  });
});

describe("a batched call", () => {
  it("is sent once with the very same params, waits, and uses the answer; recorded once at half price", async () => {
    const plan = options();
    const { value, log } = await job(new Map(), plan, (step) => step.run("write-outline", () => ask("plan", "outline", measure)));
    expect(text(value as never)).toBe("batch:plan");
    expect(fake.batches.create).toHaveBeenCalledTimes(1);
    const [request, requestOptions] = fake.batches.create.mock.calls[0] as unknown as [{ requests: { custom_id: string; params: unknown }[] }, unknown];
    expect(request.requests).toEqual([{ custom_id: batchCustomId(plan.runKey, "write-outline", 0), params: { model: "claude-opus-5-5", max_tokens: 16000, messages: [{ role: "user", content: "plan" }] } }]);
    expect(requestOptions).toEqual({ maxRetries: 0 });
    expect(request.requests[0].custom_id).toMatch(/^[a-zA-Z0-9_-]{1,64}$/);
    expect(fake.messagesCreate).not.toHaveBeenCalled();
    // 2, 2, 2, 3, 4.5, 6.75, 10 minutes: the batch took 30.
    expect(log.filter((id) => id.includes("batch-wait")).map((id) => Number(id.split("=")[1]) / 60000)).toEqual([2, 2, 2, 3, 4.5, 6.75, 10.125]);
    expect(log[0]).toBe("write-outline");
    expect(log.at(-1)).toBe("write-outline:batch-7");
    expect(plan.onWaiting).toHaveBeenCalledTimes(7);

    expect(measured).toHaveLength(1);
    expect(measured[0]).toMatchObject({ task: "outline", batch: true, batchId: "batch_1", inputTokens: 1000, outputTokens: 500, outcome: "end_turn" });
    const full = estimatedAiCost({ ...measured[0], batch: undefined }, PRICING.llm)!;
    expect(estimatedAiCost(measured[0], PRICING.llm)).toBeCloseTo(full / 2, 10);
  });

  it("replays to the same answer without asking anything again, and identically", async () => {
    const memo: Memo = new Map();
    const plan = options();
    const first = await job(memo, plan, (step) => step.run("write-outline", () => ask("plan", "outline", measure)));
    const calls = fake.batches.create.mock.calls.length + fake.batches.retrieve.mock.calls.length;
    const again = await job(memo, plan, (step) => step.run("write-outline", () => ask("plan", "outline", measure)));
    expect(again.value).toEqual(first.value);
    expect(again.log).toEqual(first.log);
    expect(fake.batches.create.mock.calls.length + fake.batches.retrieve.mock.calls.length).toBe(calls);
    expect(measured).toHaveLength(1);
  });

  it("a step tried again reads the same answer and does not record it twice", async () => {
    const memo: Memo = new Map();
    let fail = true;
    const steps = (step: ReturnType<typeof tools>) => step.run("write-outline", async () => {
      const answer = await ask("plan", "outline", measure);
      if (fail) { fail = false; throw new Error("a later fault in the step"); }
      return answer;
    });
    await expect(job(memo, options(), steps)).rejects.toThrow("a later fault");
    const { value } = await job(memo, options(), steps);
    expect(text(value as never)).toBe("batch:plan");
    expect(fake.batches.create).toHaveBeenCalledTimes(1);
    expect(measured).toHaveLength(1);
  });

  it("waits for several calls of one step one after the other", async () => {
    const { value, log } = await job(new Map(), options(), (step) => step.run("correct-evidence", async () => {
      const edits = await ask("edits", "body", measure);
      const full = await ask(`full after ${text(edits)}`, "body", measure);
      return [text(edits), text(full)];
    }));
    expect(value).toEqual(["batch:edits", "batch:full after batch:edits"]);
    expect(fake.batches.create).toHaveBeenCalledTimes(2);
    expect(fake.state.batches.map((one) => one.customId)).toEqual([batchCustomId("article-generate:run-1", "correct-evidence", 0), batchCustomId("article-generate:run-1", "correct-evidence", 1)]);
    expect(measured.map((m) => m.batchId)).toEqual(["batch_1", "batch_2"]);
    expect(log.filter((id) => !id.includes("=")).at(-1)).toMatch(/^correct-evidence:batch-\d+$/);
  });

  it("knows its batches in a waiting step's later attempt (lib/spending/waiting-step.ts)", async () => {
    const memo: Memo = new Map();
    const stopping = batchSteps({ ...tools(memo, []), sleep: async () => { throw new Error("stop the invocation"); } }, () => options());
    await expect(stopping.run("write-body", () => ask("text", "body", measure))).rejects.toThrow("stop the invocation");
    // Its first check met a paused service: the waiting step's own marker is that step's value, and it waits.
    memo.set("write-body:batch-wait-1", 0);
    memo.set("write-body:batch-1", { paused: true });
    fake.state.now += 60 * 60 * 1000;
    const { value } = await job(memo, options(), async (step) => {
      expect(await step.run("write-body", () => ask("text", "body", measure))).toEqual({ paused: true });
      return step.run("write-body:after-wait-1", () => ask("text", "body", measure));
    });
    expect(text(value as never)).toBe("batch:text");
    expect(fake.batches.create).toHaveBeenCalledTimes(1);
  });

  it("leaves the short steps alone inside a batched run", async () => {
    const { value, log } = await job(new Map(), options(), (step) => step.run("check-format", () => ask("format", "format_check", measure)));
    expect(text(value as never)).toBe("normal:format");
    expect(log).toEqual(["check-format"]);
    expect(fake.batches.create).not.toHaveBeenCalled();
  });

  it("runs nothing after the call that stops the step", async () => {
    const after = vi.fn();
    const { value } = await job(new Map(), options(), (step) => step.run("write-outline", async () => {
      try {
        const answer = await ask("plan", "outline", measure);
        after(text(answer));
        return answer;
      } catch {
        after("fallback");
        return null;
      }
    }));
    expect(text(value as never)).toBe("batch:plan");
    // Once, with the answer: the stopped executions did nothing more.
    expect(after.mock.calls).toEqual([["batch:plan"]]);
  });
});

describe("never stuck", () => {
  it.each(["errored", "expired", "canceled"] as const)("a batch that %s: the call is made normally and recorded as today", async (result) => {
    fake.state.next = result;
    const { value } = await job(new Map(), options(), (step) => step.run("write-outline", () => ask("plan", "outline", measure)));
    expect(text(value as never)).toBe("normal:plan");
    expect(fake.messagesCreate).toHaveBeenCalledTimes(1);
    expect(measured).toHaveLength(1);
    expect(measured[0]).not.toHaveProperty("batch");
  });

  it("a batch still running after BATCH_CALL_MAX_WAIT_MS is cancelled and the call made normally", async () => {
    fake.state.takes = 10 * 60 * 60 * 1000;
    const { value, log } = await job(new Map(), options(), (step) => step.run("write-outline", () => ask("plan", "outline", measure)));
    expect(text(value as never)).toBe("normal:plan");
    expect(fake.batches.cancel).toHaveBeenCalledWith("batch_1", { maxRetries: 0 });
    const waited = log.filter((id) => id.includes("batch-wait")).reduce((sum, id) => sum + Number(id.split("=")[1]), 0);
    expect(waited).toBeGreaterThanOrEqual(BATCH_CALL_MAX_WAIT_MS);
    expect(waited).toBeLessThan(BATCH_CALL_MAX_WAIT_MS + BATCH_LONGEST_CHECK_MS);
    expect(measured).toHaveLength(1);
    expect(measured[0]).not.toHaveProperty("batch");
  });

  it("after BATCH_RUN_MAX_WAIT_MS from the run's first batch, every call is made normally", async () => {
    const { value } = await job(new Map(), options(), async (step) => {
      await step.run("write-outline", () => ask("plan", "outline", measure));
      fake.state.now += BATCH_RUN_MAX_WAIT_MS;
      return step.run("write-body", () => ask("text", "body", measure));
    });
    expect(text(value as never)).toBe("normal:text");
    expect(fake.batches.create).toHaveBeenCalledTimes(1);
  });

  it("a call whose request is not the one sent is made normally, and the old batch cancelled", async () => {
    const memo: Memo = new Map();
    let content = "plan";
    const steps = (step: ReturnType<typeof tools>) => step.run("write-outline", () => ask(content, "outline", measure));
    fake.state.takes = 60 * 60 * 1000;
    // The first execution sends the batch and stops; then the request changes.
    const log: string[] = [];
    const first = batchSteps({ ...tools(memo, log), sleep: async () => { throw new Error("stop the invocation"); } }, () => options());
    await expect(steps(first as never)).rejects.toThrow("stop the invocation");
    content = "another plan";
    const { value } = await job(memo, options(), steps);
    expect(text(value as never)).toBe("normal:another plan");
    expect(fake.batches.cancel).toHaveBeenCalledWith("batch_1", { maxRetries: 0 });
  });

  it("a limit on sending: nothing is sent, nothing recorded, and the refusal reaches the waiting step", async () => {
    fake.state.refuseSubmit = new ServicePausedError("anthropic", "provider_limit", null);
    await expect(job(new Map(), options(), (step) => step.run("write-outline", () => ask("plan", "outline", measure)))).rejects.toBeInstanceOf(ServicePausedError);
    expect(fake.messagesCreate).not.toHaveBeenCalled();
    expect(measured).toEqual([]);
  });

  it("a batch that cannot be sent for another reason: the call is made normally", async () => {
    fake.state.refuseSubmit = new Error("socket hang up");
    const { value } = await job(new Map(), options(), (step) => step.run("write-outline", () => ask("plan", "outline", measure)));
    expect(text(value as never)).toBe("normal:plan");
  });
});

describe("the identity and the pace", () => {
  it("is the run, the step and the call's place: the same on every replay, different otherwise", () => {
    expect(batchCustomId("r", "write-body", 0)).toBe(batchCustomId("r", "write-body", 0));
    expect(new Set([batchCustomId("r", "write-body", 0), batchCustomId("r", "write-body", 1), batchCustomId("r", "write-outline", 0), batchCustomId("s", "write-body", 0)]).size).toBe(4);
  });
  it("checks after 2 minutes at first and at most every 15", () => {
    expect(batchCheckDelayMs(0)).toBe(BATCH_FIRST_CHECK_MS);
    expect(batchCheckDelayMs(10 * 60 * 1000)).toBe(5 * 60 * 1000);
    expect(batchCheckDelayMs(5 * 60 * 60 * 1000)).toBe(BATCH_LONGEST_CHECK_MS);
  });
});
