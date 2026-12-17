import { AsyncLocalStorage } from "node:async_hooks";

import type { PauseReason, ServiceId } from "@/lib/spending/services";

/**
 * What a paused service means to the job around the call.
 *
 * The article job forgives many failures: a search that fails leaves research
 * thinner, a picture that fails leaves it out, a check that fails holds the
 * article. A service that is paused is not such a failure - going on would
 * write a poorer article and use the customer's slot for it - and the error
 * may never reach the job, because the caller around it catches it. So the
 * refusal is also noted here, for whoever opened the scope
 * (lib/spending/waiting-step.ts).
 */
export type PauseNote = { service: ServiceId; reason: PauseReason; resetsAt: Date | null };

type Scope = { pauses: PauseNote[] };

const scopes = new AsyncLocalStorage<Scope>();

/** Called by the shared clients when they refuse a call. Outside a scope: nothing to tell. */
export function notePause(note: PauseNote): void {
  scopes.getStore()?.pauses.push(note);
}

/** Runs `work` and tells which services refused during it, whatever `work` made of it. */
export async function watchPauses<T>(work: () => Promise<T>): Promise<{ pauses: PauseNote[]; outcome: { ok: true; value: T } | { ok: false; error: unknown } }> {
  const scope: Scope = { pauses: [] };
  return scopes.run(scope, async () => {
    try {
      const value = await work();
      return { pauses: scope.pauses, outcome: { ok: true as const, value } };
    } catch (error) {
      return { pauses: scope.pauses, outcome: { ok: false as const, error } };
    }
  });
}

/** Whether a service already refused in this scope: what fails next fails because of it. */
export function pausedHere(): boolean {
  return (scopes.getStore()?.pauses.length ?? 0) > 0;
}
