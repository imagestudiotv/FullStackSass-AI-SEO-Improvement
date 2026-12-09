import { and, eq, sql } from "drizzle-orm";

import { websiteProjects } from "@/lib/db/schema";

/**
 * The admin inbox's counts as SQL, for the sidebar badges (lib/admin/badges.ts)
 * and the inbox itself, without importing the workspace's server code.
 */

/** Requests nobody has quoted yet: the first stage, not declined. */
export const newRequestSql = and(eq(websiteProjects.stage, 0), eq(websiteProjects.status, "quote_requested"));

/** Projects with something from the customer the team has not opened yet. */
export const unreadForTeamSql = sql`${websiteProjects.lastClientMessageAt} > coalesce(${websiteProjects.teamReadAt}, '-infinity'::timestamp)`;
