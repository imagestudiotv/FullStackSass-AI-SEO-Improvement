import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { clubProfiles, plans, subscriptions } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { PAID_STATUSES } from "./config";
import { proState } from "./pro";

/**
 * The plan a profile's messages quota names (design messageQuotaMarkup:
 * "{plan} plan"): Network Pro when the profile has a Pro membership or is
 * RepGet's own; else its website's paid RepGet plan by name ("Grow",
 * "Scale"); else Free.
 */
export type PlanLabel = { kind: "free" } | { kind: "pro" } | { kind: "plan"; name: string };

export async function planLabel(profileId: string, executor: Executor = db): Promise<PlanLabel> {
  const state = await proState(profileId, executor);
  if (state.source === "membership" || state.source === "team") return { kind: "pro" };
  const [row] = await executor
    .select({ name: plans.name })
    .from(clubProfiles)
    .innerJoin(subscriptions, eq(subscriptions.websiteId, clubProfiles.websiteId))
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(and(eq(clubProfiles.id, profileId), inArray(subscriptions.status, [...PAID_STATUSES]), sql`${subscriptions.planId} is not null`))
    .limit(1);
  if (row?.name) return { kind: "plan", name: row.name };
  return state.pro ? { kind: "pro" } : { kind: "free" };
}
