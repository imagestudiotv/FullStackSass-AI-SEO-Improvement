import { describe, expect, it, vi } from "vitest";

import { notePause } from "./pause-scope";
import { ServicePausedError } from "./services";
import { LIMITS_CHANGED, waitingStep, waitMs } from "./waiting-step";

/** A background job that waits for a paused service instead of failing (waiting-step.ts). */

const HOUR = 60 * 60 * 1000;

function tools() {
  const ids: string[] = [];
  const waits: { id: string; options: { event: string; timeout: number } }[] = [];
  return {
    ids,
    waits,
    step: {
      run: async (id: string, work: () => Promise<unknown>) => {
        ids.push(id);
        return work();
      },
      waitForEvent: async (id: string, options: { event: string; timeout: number }) => void waits.push({ id, options }),
      sleep: vi.fn(),
    },
  };
}
const refuse = () => {
  notePause({ service: "anthropic", reason: "limit", resetsAt: null });
  return new ServicePausedError("anthropic", "limit", null);
};

describe("waitingStep", () => {
  it("changes nothing while no service is paused: the same id, result and error", async () => {
    const { step, ids, waits } = tools();
    expect(await waitingStep(step).run("write", async () => "text")).toBe("text");
    await expect(waitingStep(step).run("check", async () => Promise.reject(new Error("overloaded")))).rejects.toThrow("overloaded");
    expect(ids).toEqual(["write", "check"]);
    expect(waits).toEqual([]);
  });

  it("waits and runs the same work again, without an error the job's retries would count", async () => {
    const { step, ids, waits } = tools();
    const work = vi.fn(async () => "text").mockImplementationOnce(async () => { throw refuse(); });
    const onPause = vi.fn(async () => "writing");
    const onResume = vi.fn(async () => undefined);
    expect(await waitingStep(step, { onPause, onResume }).run("write", work)).toBe("text");
    expect(ids).toEqual(["write", "write:after-wait-1"]);
    expect(waits).toEqual([{ id: "write:wait-1", options: { event: LIMITS_CHANGED, timeout: HOUR } }]);
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(onResume).toHaveBeenCalledWith("writing");
  });

  it("waits too when the work caught the refusal and went on without it", async () => {
    const { step, ids } = tools();
    const work = vi.fn(async () => "thin").mockImplementationOnce(async () => { refuse(); return "thin"; }).mockImplementationOnce(async () => "full");
    expect(await waitingStep(step).run("research", work)).toBe("full");
    expect(ids).toHaveLength(2);
  });

  it("does not wait for a refusal the job can go on without", async () => {
    const { step, waits } = tools();
    expect(await waitingStep(step, { waitsFor: () => false }).run("picture", async () => { refuse(); return null; })).toBeNull();
    expect(waits).toEqual([]);
  });
});

describe("waitMs", () => {
  const now = new Date("2026-12-18T22:00:00Z");
  it("is one, two, then four hours, and never past the reset", () => {
    expect([0, 1, 2, 9].map((attempt) => waitMs(attempt, null, now) / HOUR)).toEqual([1, 2, 4, 4]);
    expect(waitMs(2, new Date("2026-12-19T00:00:00Z"), now)).toBe(2 * HOUR + 60_000);
    expect(waitMs(2, new Date("2026-12-18T21:00:00Z"), now)).toBe(60_000);
  });
});
