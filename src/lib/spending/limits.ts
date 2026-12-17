import { gte, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { platformUsageEvents, serviceSpendLimits, usageEvents } from "@/lib/db/schema";
import { notePause } from "@/lib/spending/pause-scope";
import {
  isProviderLimit, isServiceId, limitStates, periodKey, periodStart, providerResetsAt, serviceOf, ServicePausedError,
  type LimitValues, type ServiceId, type SpentValues,
} from "@/lib/spending/services";

/**
 * The limits per service (Admin > Spending), asked before every paid call by
 * the shared clients: lib/ai/client.ts, the image, DataForSEO, SpeedyIndex,
 * ScreenshotOne, voice, Gemini and X ones.
 *
 * NO LIMIT SET = NOTHING CHANGES. The limits are read at most every
 * CACHE_MS per server; what was spent is added up only when one is set.
 *
 * SOFT BY DESIGN: calls already running finish, and another server may be up
 * to CACHE_MS behind, so a limit can be passed by a few calls.
 *
 * NEVER IN THE WAY: when the limits or the totals cannot be read (the
 * database, or the migration not applied yet), the call goes ahead and the
 * failure is logged.
 */

const CACHE_MS = 30_000;
/** A pool without a free connection must not hold a paid call up. */
const READ_TIMEOUT_MS = 4_000;

type Snapshot = {
  at: number;
  day: string;
  limits: Map<ServiceId, LimitValues>;
  /** Only the services with a limit are kept up to date (noteSpend). */
  spent: Map<ServiceId, SpentValues>;
};

let snapshot: Snapshot | null = null;
let reading: Promise<Snapshot> | null = null;

/** Forgets what was read: after a limit was changed here, and between tests. */
export function forgetSpendingCache(): void {
  snapshot = null;
  reading = null;
}

const amount = (value: string | null): number | null => (value === null ? null : Number(value));

export async function readLimits(): Promise<Map<ServiceId, LimitValues>> {
  const rows = await db
    .select({ service: serviceSpendLimits.service, dailyUsd: serviceSpendLimits.dailyUsd, monthlyUsd: serviceSpendLimits.monthlyUsd })
    .from(serviceSpendLimits);
  return new Map(
    rows.flatMap((row) => {
      const values = { dailyUsd: amount(row.dailyUsd), monthlyUsd: amount(row.monthlyUsd) };
      return isServiceId(row.service) && (values.dailyUsd !== null || values.monthlyUsd !== null) ? [[row.service, values] as const] : [];
    }),
  );
}

/** Recorded costs of this UTC day and month by service. */
export async function readSpent(now: Date): Promise<Map<ServiceId, SpentValues>> {
  const from = periodStart("month", now);
  const day = periodStart("day", now).toISOString();
  const [customers, platform] = await Promise.all([
    db
      .select({
        provider: usageEvents.provider, kind: usageEvents.kind, month: sql<string>`coalesce(sum(${usageEvents.costUsd}), 0)`,
        day: sql<string>`coalesce(sum(${usageEvents.costUsd}) filter (where ${usageEvents.createdAt} >= ${day}::timestamp), 0)`,
      })
      .from(usageEvents)
      .where(gte(usageEvents.createdAt, from))
      .groupBy(usageEvents.provider, usageEvents.kind),
    db
      .select({
        provider: platformUsageEvents.provider, kind: platformUsageEvents.kind, month: sql<string>`coalesce(sum(${platformUsageEvents.costUsd}), 0)`,
        day: sql<string>`coalesce(sum(${platformUsageEvents.costUsd}) filter (where ${platformUsageEvents.createdAt} >= ${day}::timestamp), 0)`,
      })
      .from(platformUsageEvents)
      .where(gte(platformUsageEvents.createdAt, from))
      .groupBy(platformUsageEvents.provider, platformUsageEvents.kind),
  ]);
  const spent = new Map<ServiceId, SpentValues>();
  for (const row of [...customers, ...platform]) {
    const service = serviceOf(row.provider, row.kind);
    if (!service) continue;
    const so = spent.get(service) ?? { dayUsd: 0, monthUsd: 0 };
    spent.set(service, { dayUsd: so.dayUsd + Number(row.day), monthUsd: so.monthUsd + Number(row.month) });
  }
  return spent;
}

async function load(now: Date): Promise<Snapshot> {
  const limits = await readLimits();
  const spent = limits.size > 0 ? await readSpent(now) : new Map<ServiceId, SpentValues>();
  return { at: now.getTime(), day: periodKey("day", now), limits, spent };
}

async function current(now: Date): Promise<Snapshot> {
  if (snapshot && now.getTime() - snapshot.at < CACHE_MS && snapshot.day === periodKey("day", now)) return snapshot;
  reading ??= (async () => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const late = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("reading the limits took too long")), READ_TIMEOUT_MS);
      });
      snapshot = await Promise.race([load(now), late]);
    } catch (error) {
      // Allowed, and not asked again for a while: a database in trouble is not asked before every call.
      console.error("[spending] the limits could not be read; calls go ahead", error instanceof Error ? error.message : error);
      snapshot = { at: now.getTime(), day: periodKey("day", now), limits: new Map(), spent: new Map() };
    } finally {
      clearTimeout(timer);
      reading = null;
    }
    return snapshot;
  })();
  return reading;
}

/** Why this service takes no new paid call now, or null when it does. Tells the team at 80% and at 100%. Never throws. */
export async function servicePause(service: ServiceId, now: Date = new Date()): Promise<ServicePausedError | null> {
  try {
    const { limits, spent } = await current(now);
    const limit = limits.get(service);
    if (!limit) return null;
    const states = limitStates(limit, spent.get(service) ?? { dayUsd: 0, monthUsd: 0 }, now);
    for (const state of states) {
      if (state.state === "below") continue;
      const { announce } = await import("@/lib/spending/notices");
      await announce({ service, kind: state.state, window: state.window, spentUsd: state.spentUsd, limitUsd: state.limitUsd, now });
    }
    const reached = states.find((state) => state.state === "reached");
    if (!reached) return null;
    notePause({ service, reason: "limit", resetsAt: reached.resetsAt });
    return new ServicePausedError(service, "limit", reached.resetsAt);
  } catch (error) {
    console.error(`[spending] the limit of ${service} could not be checked; the call goes ahead`, error instanceof Error ? error.message : error);
    return null;
  }
}

/** Throws ServicePausedError instead of letting a paid call start. */
export async function requireService(service: ServiceId): Promise<void> {
  const pause = await servicePause(service);
  if (pause) throw pause;
}

/**
 * A service's own refusal, read by the client that received it. When it says
 * that RepGet's limit or credit there is used up, the team is told (once a
 * day), the page shows it, and the job around the call waits. Null: any
 * other refusal. Never throws.
 */
export async function noteRefusal(service: ServiceId, status: number | null, text: string, now: Date = new Date()): Promise<ServicePausedError | null> {
  if (!isProviderLimit(status, text)) return null;
  const resetsAt = providerResetsAt(text);
  notePause({ service, reason: "provider_limit", resetsAt });
  try {
    const { announce } = await import("@/lib/spending/notices");
    await announce({ service, kind: "provider_limit", window: "day", detail: text.slice(0, 300), now });
  } catch (error) {
    console.error(`[spending] the refusal of ${service} could not be recorded`, error instanceof Error ? error.message : error);
  }
  return new ServicePausedError(service, "provider_limit", resetsAt);
}

/** A cost just recorded, added to what this server knows, so it does not wait for the next read. */
export function noteSpend(provider: string | null | undefined, kind: string, costUsd: number | null | undefined): void {
  if (!snapshot || !costUsd) return;
  const service = serviceOf(provider ?? null, kind);
  const so = service && snapshot.limits.has(service) ? (snapshot.spent.get(service) ?? { dayUsd: 0, monthUsd: 0 }) : null;
  if (service && so) snapshot.spent.set(service, { dayUsd: so.dayUsd + costUsd, monthUsd: so.monthUsd + costUsd });
}
