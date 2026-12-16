import "server-only";

import { createHash } from "node:crypto";

import { and, count, eq, gt, gte, inArray, lt, sql } from "drizzle-orm";

import { recordAdminAction } from "@/lib/admin/audit";
import { adminEmails } from "@/lib/admin/guard";
import { db } from "@/lib/db";
import { adminAuditLog, pipelineEvents } from "@/lib/db/schema";
import { emailButton, emailLayout, emailNote, emailText, escapeHtml } from "@/lib/email/layout";
import { sendEmail } from "@/lib/email/send";
import { recordPipelineEvent } from "@/lib/pipeline-events";
import { siteUrl } from "@/lib/site-url";

/**
 * The two clock jobs of the pipeline's records (lib/pipeline-events.ts): the
 * team hears when the same step keeps failing, and old records are deleted.
 * Both read counts and fixed codes only; nothing here reaches a customer.
 */

export const REPEATED_FAILURE_ACTION = "pipeline.repeated_failure_alert";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How often one stage and code is recorded within 24 hours before the team is
 * told. A warning is work that went on without a result, and a few a day are
 * normal (a small town has few sources); "info" is never a failure.
 */
export const REPEATED_AFTER = { error: 5, warning: 10 } as const;

type Repeated = { stage: string; code: string; level: "warning" | "error"; times: number; websites: number };

const keyOf = (row: { stage: string; code: string }) => `${row.stage}:${row.code}`;

async function repeatedFailures(now: Date): Promise<Repeated[]> {
  const since = new Date(now.getTime() - DAY_MS);
  const rows = await db
    .select({
      stage: pipelineEvents.stage, code: pipelineEvents.code, times: count(),
      errors: sql<number>`count(*) filter (where ${pipelineEvents.level} = 'error')::int`,
      websites: sql<number>`count(distinct ${pipelineEvents.websiteId})::int`,
    })
    .from(pipelineEvents)
    .where(and(gt(pipelineEvents.createdAt, since), inArray(pipelineEvents.level, ["warning", "error"])))
    .groupBy(pipelineEvents.stage, pipelineEvents.code)
    .having(sql`count(*) >= ${REPEATED_AFTER.warning} or count(*) filter (where ${pipelineEvents.level} = 'error') >= ${REPEATED_AFTER.error}`)
    .orderBy(pipelineEvents.stage, pipelineEvents.code);
  if (rows.length === 0) return [];
  // Told within these 24 hours already: at most once a day for each stage and code.
  const told = await db
    .select({ key: adminAuditLog.targetId })
    .from(adminAuditLog)
    .where(and(eq(adminAuditLog.action, REPEATED_FAILURE_ACTION), gte(adminAuditLog.createdAt, since), inArray(adminAuditLog.targetId, rows.map(keyOf))));
  const known = new Set(told.map((row) => row.key));
  return rows
    .filter((row) => !known.has(keyOf(row)))
    .map(({ errors, ...row }) => ({ ...row, level: errors > 0 ? ("error" as const) : ("warning" as const) }));
}

/**
 * One email to ADMIN_EMAILS for every failure that keeps repeating, all of
 * them in the same email. Recorded (actor "RepGet") only after a send was
 * accepted, so a failed one is tried again by the next run. Returns what the
 * team was told about. Never throws: it runs beside other work.
 */
export async function alertRepeatedFailures(now: Date = new Date()): Promise<string[]> {
  const to = adminEmails();
  if (to.length === 0) return [];
  try {
    const repeated = await repeatedFailures(now);
    if (repeated.length === 0) return [];

    const day = now.toISOString().slice(0, 10);
    const line = (row: Repeated) => `${row.stage}: ${row.code.replaceAll("_", " ")} - ${row.times} times, ${row.websites} website${row.websites === 1 ? "" : "s"}`;
    const link = `${siteUrl()}/admin/content-performance?days=7#fallbacks`;
    const subject = repeated.length === 1 ? `Repeated problem: ${repeated[0]!.stage}, ${repeated[0]!.code.replaceAll("_", " ")}` : `${repeated.length} repeated problems in article writing`;
    const lead = "The same step failed, or was skipped, many times in the last 24 hours.";
    const next = "Check that step's provider, its credit and its settings. No article or website was changed by this message.";
    const html = emailLayout({
      heading: "A step keeps failing",
      preheader: subject,
      body: [
        emailText(lead),
        emailText(repeated.map((row) => escapeHtml(line(row))).join("<br>")),
        emailText(next),
        emailButton(link, "Open Content performance"),
        emailNote("Sent to ADMIN_EMAILS at most once a day for each problem."),
      ].join(""),
    });
    const text = [lead, repeated.map((row) => `- ${line(row)}`).join("\n"), next, `Admin: ${link}`].join("\n\n");

    // The same problems on the same day are the same email, also when the record below is lost.
    const same = createHash("sha256").update(repeated.map(keyOf).join("|")).digest("hex").slice(0, 16);
    let sent = 0;
    for (const address of to) {
      const result = await sendEmail({ to: address, subject, html, text, idempotencyKey: `pipeline-alert:${day}:${same}:${address}` });
      if (result.ok) sent += 1;
    }
    if (sent === 0) {
      await recordPipelineEvent({
        stage: "review", code: "repeated_failure_alert_failed", level: "error",
        detail: { problems: repeated.length }, dedupeKey: `${day}:review:repeated_failure_alert_failed`,
      });
      return [];
    }
    await db.transaction(async (tx) => {
      for (const row of repeated) {
        await recordAdminAction(
          {
            actorEmail: "RepGet", action: REPEATED_FAILURE_ACTION, targetType: "pipeline", targetId: keyOf(row),
            summary: `${line(row)} in 24 hours; the team was emailed`,
            detail: { stage: row.stage, code: row.code, level: row.level, times: row.times, websites: row.websites, sent, of: to.length },
          },
          tx,
        );
      }
    });
    return repeated.map(keyOf);
  } catch (error) {
    console.error("[pipeline] repeated failures could not be checked", error instanceof Error ? error.name : "unknown");
    return [];
  }
}

/** As long as the longest period Admin -> Content performance shows. */
export const KEEP_EVENTS_DAYS = 90;

const PRUNE_BATCH = 5000;
const PRUNE_BATCHES = 20;

/** Deletes records older than KEEP_EVENTS_DAYS, in small batches; what is left goes the next day. Returns how many. */
export async function prunePipelineEvents(now: Date = new Date(), batch = PRUNE_BATCH): Promise<number> {
  const before = new Date(now.getTime() - KEEP_EVENTS_DAYS * DAY_MS);
  let deleted = 0;
  for (let round = 0; round < PRUNE_BATCHES; round += 1) {
    const old = db.select({ id: pipelineEvents.id }).from(pipelineEvents).where(lt(pipelineEvents.createdAt, before)).limit(batch);
    const gone = await db.delete(pipelineEvents).where(inArray(pipelineEvents.id, old)).returning({ id: pipelineEvents.id });
    deleted += gone.length;
    if (gone.length < batch) break;
  }
  return deleted;
}
