import "server-only";

import { and, asc, eq, gt, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { impactProjects, impactSnapshots } from "@/lib/db/schema";
import type { Executor } from "@/lib/db/types";

import { articlesOf, socialOf, total } from "./calc";
import { publicRows } from "./report";

/**
 * The daily totals behind "Social views over time" (docs/impact.md,
 * "Snapshots"): one row per project and UTC day, the numbers of its public
 * report at that moment. Written again on the same day it replaces that
 * day's row, so a repeated run changes nothing but freshens it. Days that
 * have passed are never written: there is no way to know them. A private
 * project is measured too, so its chart has its history when it goes
 * public. A sample is never measured, and neither is a project with nothing
 * in its report yet: its chart starts on the first day there is something.
 */

/** Writes one project's totals for `day`. False when there is nothing to measure. */
export async function snapshotProject(project: typeof impactProjects.$inferSelect, day: string, executor: Executor = db, now: Date = new Date()): Promise<boolean> {
  if (project.isSample) return false;
  const rows = await publicRows(project, executor, now);
  if (rows.length === 0) return false;
  const social = socialOf(rows);
  const [views, likes, comments, shares, saves] = [0, 1, 2, 3, 4].map((metric) => total(social, metric));
  const values = { views, likes, comments, shares, saves, posts: social.length, articles: articlesOf(rows).length };
  await executor
    .insert(impactSnapshots)
    .values({ projectId: project.id, day, ...values })
    .onConflictDoUpdate({ target: [impactSnapshots.projectId, impactSnapshots.day], set: { ...values, updatedAt: sql`now()` } });
  return true;
}

export type SnapshotBatch = { written: number; failed: string[]; next: string | null };

/** One batch of projects after `after` (an id). A project that cannot be read does not stop the others. `next` null: that was the last batch. */
export async function snapshotBatch(input: { day: string; after?: string | null; limit?: number }, executor: Executor = db, now: Date = new Date()): Promise<SnapshotBatch> {
  const limit = input.limit ?? 50;
  const projects = await executor
    .select()
    .from(impactProjects)
    .where(and(eq(impactProjects.isSample, false), input.after ? gt(impactProjects.id, input.after) : undefined))
    .orderBy(asc(impactProjects.id))
    .limit(limit);
  const result: SnapshotBatch = { written: 0, failed: [], next: projects.length === limit ? projects[projects.length - 1].id : null };
  for (const project of projects) {
    try {
      if (await snapshotProject(project, input.day, executor, now)) result.written += 1;
    } catch (error) {
      console.error("[impact] a project's daily totals could not be written", { projectId: project.id, day: input.day }, error);
      result.failed.push(project.id);
    }
  }
  return result;
}
