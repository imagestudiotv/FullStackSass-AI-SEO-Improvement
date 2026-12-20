import "server-only";

import { and, eq, gt, isNull, lte, or, sql } from "drizzle-orm";

import { websites } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

/**
 * A free Grow period (Network points, or given by RepGet; table plan_grants,
 * migration 0132) counts as Grow for Impact too. Read by name, so this works
 * before that table exists: no table, no free period. The rule is the
 * table's own: started, not ended, not stopped, for a website that is still
 * in this workspace.
 */
export async function hasFreeGrow(organizationId: string, executor: Executor, now: Date): Promise<boolean> {
  const [table] = await executor.select({ name: sql<string | null>`to_regclass('public.plan_grants')::text` }).from(sql`(select 1) one`);
  if (!table?.name) return false;
  const grant = sql`plan_grants`;
  const at = now.toISOString();
  const [row] = await executor
    .select({ one: sql<number>`1` })
    .from(sql`${grant} g`)
    .where(
      and(
        sql`g.tier = 'grow'`,
        isNull(sql`g.stopped_at`),
        lte(sql`g.starts_at`, sql`${at}::timestamp`),
        gt(sql`g.ends_at`, sql`${at}::timestamp`),
        or(eq(sql`g.organization_id`, organizationId), sql`g.website_id in (select ${websites.id} from ${websites} where ${websites.organizationId} = ${organizationId})`),
      ),
    )
    .limit(1);
  return Boolean(row);
}
