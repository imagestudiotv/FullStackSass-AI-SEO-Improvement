import "server-only";

import { and, eq, gte, inArray, sql } from "drizzle-orm";

import { db } from "@/lib/db";
import { lifecycleEmails, websiteOpportunities, websites } from "@/lib/db/schema";
import { MAX_ATTEMPTS, sendLifecycleEmail } from "@/lib/email/lifecycle";
import type { LifecycleEmail } from "@/lib/email/lifecycle-copy";
import { siteUrl } from "@/lib/site-url";

import { nextEmail, SERIES_DAYS, type EmailRecord, type EmailRow } from "./eligibility";
import { isScannableWebsite, ownWebsiteSql } from "./own-website";
import { proofOf } from "./proof";
import { optOutKey } from "./settings";
import { outerColumn, planSql, readOpportunitySettings } from "./service";
import { isOpportunityKind, proofPictureOf } from "./shared";
import { imageToken } from "./tokens";

/**
 * The weekly emails (Daniel, 15 Dec): one scan finds several problems; their
 * owner hears about them one by one, the biggest first, one email a week, at
 * most three, and none after an answer (eligibility.ts nextEmail decides).
 * The scan sends the first; the daily job the next ones, each only after the
 * website was looked at again: a problem repaired meanwhile is not emailed.
 */

const DAY = 86_400_000;
const KIND = "website_opportunity";

type Row = typeof websiteOpportunities.$inferSelect;

const dedupeKey = (row: Pick<Row, "id" | "websiteId">) => `website:${row.websiteId}:opportunity:${row.id}`;

const weightOf = (evidence: unknown): number => {
  const weight = (evidence as { weight?: unknown } | null)?.weight;
  return typeof weight === "number" ? weight : 0;
};

const asEmailRow = (row: Row): EmailRow => ({
  id: row.id,
  status: row.status,
  weight: weightOf(row.evidence),
  suppressed: row.suppressed,
  detectedAt: row.detectedAt,
  requestedAt: row.requestedAt,
  dismissedAt: row.dismissedAt,
  snoozedUntil: row.snoozedUntil,
  updatedAt: row.updatedAt,
});

/** The customer's email about one problem, as it is sent (and as Admin shows it). */
export function opportunityEmail(row: Row, domain: string): Extract<LifecycleEmail, { kind: "website_opportunity" }> {
  const picture = proofPictureOf(row);
  const token = picture ? imageToken(row.id, "proof") : null;
  return {
    kind: KIND,
    websiteId: row.websiteId,
    opportunityId: row.id,
    domain,
    headline: row.headline ?? "",
    problem: row.problem ?? "",
    solution: row.solution ?? "",
    proof: isOpportunityKind(row.kind) ? proofOf(row.kind, row.evidence) : null,
    pictureUrl: token ? `${siteUrl()}/api/opportunities/image?id=${encodeURIComponent(row.id)}&role=proof&token=${encodeURIComponent(token)}` : null,
    pictureDevice: picture?.device ?? "desktop",
  };
}

async function emailsFor(websiteIds: string[], now: Date): Promise<Map<string, EmailRecord[]>> {
  const records = new Map<string, EmailRecord[]>();
  if (websiteIds.length === 0) return records;
  const rows = await db
    .select({ key: lifecycleEmails.dedupeKey, status: lifecycleEmails.status, attempts: lifecycleEmails.attempts, at: lifecycleEmails.createdAt })
    .from(lifecycleEmails)
    .where(and(eq(lifecycleEmails.kind, KIND), gte(lifecycleEmails.createdAt, new Date(now.getTime() - SERIES_DAYS * DAY))));
  const wanted = new Set(websiteIds);
  for (const row of rows) {
    const [, websiteId, , opportunityId] = row.key.split(":");
    if (!websiteId || !opportunityId || !wanted.has(websiteId)) continue;
    records.set(websiteId, [...(records.get(websiteId) ?? []), { opportunityId, status: row.status === "failed" && row.attempts >= MAX_ATTEMPTS ? "given_up" : row.status, at: row.at }]);
  }
  return records;
}

export type SeriesOutcome = "sent" | "skipped" | "duplicate" | "failed" | "paced" | "series_done" | "answered" | "remind_later" | "nothing_new";

/**
 * Sends one website's next email, if one may go now, about one of `among`:
 * the problems just seen on the website (found by this scan, or looked at
 * again today). The owner's preference ("tips") and the lifecycle kill switch
 * are sendLifecycleEmail's.
 */
export async function sendNextEmail(websiteId: string, among: string[], now = new Date()): Promise<SeriesOutcome> {
  const [settings, rows, records] = await Promise.all([
    readOpportunitySettings(),
    db
      .select({ row: websiteOpportunities, domain: websites.domain })
      .from(websiteOpportunities)
      .innerJoin(websites, eq(websites.id, websiteOpportunities.websiteId))
      .where(eq(websiteOpportunities.websiteId, websiteId)),
    emailsFor([websiteId], now),
  ]);
  if (!settings.enabled) return "nothing_new";
  // Found on a social page or share link before those were left out: nobody is written to about it.
  if (rows.some(({ domain }) => !isScannableWebsite(domain))) return "nothing_new";
  const mine = (row: Row) => among.includes(row.id) && (!isOpportunityKind(row.kind) || settings.kinds[row.kind]);
  const next = nextEmail(rows.map(({ row }) => ({ ...asEmailRow(row), suppressed: row.suppressed || !mine(row) })), records.get(websiteId) ?? [], now);
  if ("none" in next) return next.none;
  const chosen = rows.find((item) => item.row.id === next.id)!;
  const outcome = await sendLifecycleEmail({
    kind: KIND,
    organizationId: chosen.row.organizationId,
    dedupeKey: dedupeKey(chosen.row),
    build: () => opportunityEmail(chosen.row, chosen.domain),
  });
  return outcome.status;
}

/** The most emails started per daily run. */
export const MAX_EMAILS_PER_DAY = 100;

/**
 * The websites whose next weekly email is due today, with the problem it is
 * about. Nothing while the feature or its automatic part is switched off; a
 * website without a plan, whose owner stopped the suggestions, or whose
 * address is a social page or share link (own-website.ts), gets none.
 */
export async function emailsDue(now = new Date()): Promise<{ websiteId: string; opportunityId: string; fresh: boolean }[]> {
  const settings = await readOpportunitySettings();
  if (!settings.enabled || !settings.automatic) return [];
  const id = outerColumn(websites.id);
  const open = await db
    .selectDistinct({ websiteId: websiteOpportunities.websiteId })
    .from(websiteOpportunities)
    .innerJoin(websites, eq(websites.id, websiteOpportunities.websiteId))
    .where(
      and(
        inArray(websiteOpportunities.status, ["ready", "notified"]),
        eq(websiteOpportunities.suppressed, false),
        ownWebsiteSql(websites.domain),
        sql`${planSql(websites.id)} <> 'none'`,
        sql`not exists (select 1 from credit_settings cs where cs.key = ${optOutKey("")} || ${id}::text and cs.value > 0)`,
      ),
    );
  const websiteIds = open.map((row) => row.websiteId);
  if (websiteIds.length === 0) return [];
  const [rows, records] = await Promise.all([
    db.select().from(websiteOpportunities).where(inArray(websiteOpportunities.websiteId, websiteIds)),
    emailsFor(websiteIds, now),
  ]);
  const due: { websiteId: string; opportunityId: string; fresh: boolean }[] = [];
  for (const websiteId of websiteIds) {
    const own = rows.filter((row) => row.websiteId === websiteId && (!isOpportunityKind(row.kind) || settings.kinds[row.kind]));
    const next = nextEmail(own.map(asEmailRow), records.get(websiteId) ?? [], now);
    if ("none" in next) continue;
    const row = own.find((item) => item.id === next.id)!;
    due.push({ websiteId, opportunityId: row.id, fresh: now.getTime() - row.detectedAt.getTime() < DAY });
  }
  return due.slice(0, MAX_EMAILS_PER_DAY);
}
