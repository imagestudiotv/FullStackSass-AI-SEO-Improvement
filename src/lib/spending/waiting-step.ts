import { watchPauses, type PauseNote } from "@/lib/spending/pause-scope";
import type { ServiceId } from "@/lib/spending/services";

/**
 * A background job that waits for a paused service (lib/spending/limits.ts)
 * instead of failing or going on without it.
 *
 * Every step of the job runs through `waitingStep(step).run`. A step in which
 * a service refused ends SUCCESSFULLY with a marker - so none of the job's
 * retries is used, and onFailure, which would hand the customer's slot back
 * and show the article as failed, never runs. The job then sleeps until an
 * administrator changes a limit (LIMITS_CHANGED) or the wait is over, and
 * runs the same work again under a new step id. Steps already done stay done
 * and are not paid for again.
 *
 * With nothing paused the step ids and results are exactly the step's own, so
 * jobs running while this is deployed are not disturbed.
 */

/** Sent by lib/admin/spending.ts after a limit was changed: every waiting job looks again. */
export const LIMITS_CHANGED = "spending/limits.changed";

const HOUR_MS = 60 * 60 * 1000;
/**
 * The service may work again before the day is over (credit added in its own
 * account), so a wait is never the whole day. Under the six hours after which
 * a silent article counts as dead (scheduled-articles.ts DEAD_JOB_MS).
 */
const WAITS_MS = [HOUR_MS, 2 * HOUR_MS, 4 * HOUR_MS];
const RESET_MARGIN_MS = 60 * 1000;
/** A month of four-hour waits, and some. After that the step fails like any other. */
const MAX_WAITS = 220;

const MARK = "__servicePaused";
type Marker = { [MARK]: { service: ServiceId; waitMs: number; carried: unknown } };

function isMarker(value: unknown): value is Marker {
  return typeof value === "object" && value !== null && MARK in value;
}

export function waitMs(attempt: number, resetsAt: Date | null, now: Date): number {
  const longest = WAITS_MS[Math.min(attempt, WAITS_MS.length - 1)]!;
  if (!resetsAt) return longest;
  return Math.min(longest, Math.max(RESET_MARGIN_MS, resetsAt.getTime() - now.getTime() + RESET_MARGIN_MS));
}

type StepTools = {
  // The job library's own signatures are generic over every event of the app; only these two calls are used.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  run: (...args: any[]) => Promise<any>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  waitForEvent: (...args: any[]) => Promise<any>;
};

export type WaitingOptions = {
  /** Whether this job waits for that refusal at all; by default it does. */
  waitsFor?: (pause: PauseNote) => boolean;
  /** Runs inside the paused step, before every wait. What it returns is given to onResume. Its own failure is only logged. */
  onPause?: (pause: PauseNote) => Promise<unknown>;
  /** Runs inside the next attempt, before the work. */
  onResume?: (carried: unknown) => Promise<void>;
};

const quietly = async (work: () => Promise<unknown> | undefined): Promise<unknown> => {
  try {
    return await work();
  } catch (error) {
    console.error("[spending] a waiting job could not be marked", error instanceof Error ? error.message : error);
    return null;
  }
};

export function waitingStep<S extends object>(step: S, options: WaitingOptions = {}): S {
  const tools = step as unknown as StepTools;
  const run = async (id: string, work: () => Promise<unknown>): Promise<unknown> => {
    let carried: unknown = null;
    for (let attempt = 0; ; attempt += 1) {
      const before = carried;
      const result: unknown = await tools.run(attempt === 0 ? id : `${id}:after-wait-${attempt}`, async () => {
        if (attempt > 0) await quietly(() => options.onResume?.(before));
        const { pauses, outcome } = await watchPauses(work);
        const pause = attempt < MAX_WAITS ? pauses.find((one) => options.waitsFor?.(one) ?? true) : undefined;
        if (!pause) {
          if (!outcome.ok) throw outcome.error;
          return outcome.value;
        }
        const next = await quietly(() => options.onPause?.(pause));
        return { [MARK]: { service: pause.service, waitMs: waitMs(attempt, pause.resetsAt, new Date()), carried: next ?? null } } satisfies Marker;
      });
      if (!isMarker(result)) return result;
      carried = result[MARK].carried;
      await tools.waitForEvent(`${id}:wait-${attempt + 1}`, { event: LIMITS_CHANGED, timeout: result[MARK].waitMs });
    }
  };
  return new Proxy(step, { get: (target, property) => (property === "run" ? run : Reflect.get(target, property)) });
}
