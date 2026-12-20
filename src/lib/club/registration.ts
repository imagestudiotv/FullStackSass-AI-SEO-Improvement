import "server-only";

import { and, eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { member } from "@/lib/db/auth-tables";
import { networkRegistrations, websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * Joining the Network with its own choice, Free or Business Pro (19 December
 * 2026 ticket; docs/network.md "Registration"). It writes that the website
 * joined and nothing else: no plan, no allowance, no payment. From then on
 * the website without a plan keeps its dashboard, with the tools locked
 * (lib/plans/locked-dashboard.ts).
 */
export type NetworkChoice = "free" | "pro";

export async function registerNetworkWebsite(input: { userId: string; websiteId: string; choice: NetworkChoice; now?: Date }, executor: Executor = db): Promise<boolean> {
  const [site] = await executor
    .select({ organizationId: websites.organizationId })
    .from(websites)
    .innerJoin(member, and(eq(member.organizationId, websites.organizationId), eq(member.userId, input.userId)))
    .where(eq(websites.id, input.websiteId))
    .limit(1);
  if (!site) return false;
  const now = input.now ?? new Date();
  await executor
    .insert(networkRegistrations)
    .values({ websiteId: input.websiteId, organizationId: site.organizationId, userId: input.userId, choice: input.choice, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: networkRegistrations.websiteId, set: { choice: input.choice, updatedAt: now } });
  return true;
}
