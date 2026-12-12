import "server-only";

import { randomBytes } from "node:crypto";

import { and, eq, gte } from "drizzle-orm";

import { db } from "@/lib/db";
import { providerCache } from "@/lib/db/schema";

import type { InteractiveReport } from "./types";

/**
 * Where interactive audit reports live: provider_cache, like the classic free
 * audit's results (lib/audit/public-audit.ts) - no new table, no migration.
 *
 * Two kinds of row, both unique on params_hash:
 *
 *  - the report itself, `audit-report:v1:<id>`, kept REPORT_DAYS so a shared
 *    link keeps working for months;
 *  - the domain's latest report, `audit-report:latest:v1:<domain>`, kept
 *    CACHE_HOURS, so checking the same site again within a day reuses the
 *    crawl (and the share link) instead of crawling again - the classic
 *    audit's 24-hour cache, by another key.
 *
 * The id is 128 random bits, base64url: the link is the only key, so it
 * must not be guessable or enumerable.
 */

export const REPORT_DAYS = 180;
export const CACHE_HOURS = 24;

const REPORT_ID = /^[A-Za-z0-9_-]{22}$/;

export function newReportId(): string {
  return randomBytes(16).toString("base64url");
}

export function isReportId(value: unknown): value is string {
  return typeof value === "string" && REPORT_ID.test(value);
}

const reportKey = (id: string) => `audit-report:v1:${id}`;
const latestKey = (domain: string) => `audit-report:latest:v1:${domain.toLowerCase()}`;

export async function saveReport(report: InteractiveReport, now: Date = new Date()): Promise<void> {
  const expiresAt = new Date(now.getTime() + REPORT_DAYS * 86_400_000);
  const latestUntil = new Date(now.getTime() + CACHE_HOURS * 3_600_000);
  await db.transaction(async (tx) => {
    await tx.insert(providerCache).values({
      provider: "interactive-audit",
      endpoint: "report",
      paramsHash: reportKey(report.id),
      response: report,
      expiresAt,
    });
    await tx
      .insert(providerCache)
      .values({ provider: "interactive-audit", endpoint: "latest", paramsHash: latestKey(report.domain), response: { id: report.id }, expiresAt: latestUntil })
      .onConflictDoUpdate({
        target: providerCache.paramsHash,
        set: { response: { id: report.id }, expiresAt: latestUntil, createdAt: now },
      });
  });
}

/** A stored report, or null for an unknown, malformed or expired id. */
export async function loadReport(id: string, now: Date = new Date()): Promise<InteractiveReport | null> {
  if (!isReportId(id)) return null;
  const [row] = await db
    .select({ response: providerCache.response })
    .from(providerCache)
    .where(and(eq(providerCache.paramsHash, reportKey(id)), gte(providerCache.expiresAt, now)))
    .limit(1);
  const report = row?.response as InteractiveReport | undefined;
  return report && report.version === 1 && report.id === id ? report : null;
}

/** The id of the domain's report from the last CACHE_HOURS, if there is one. */
export async function recentReportId(domain: string, now: Date = new Date()): Promise<string | null> {
  const [row] = await db
    .select({ response: providerCache.response })
    .from(providerCache)
    .where(and(eq(providerCache.paramsHash, latestKey(domain)), gte(providerCache.expiresAt, now)))
    .limit(1);
  const id = (row?.response as { id?: unknown } | undefined)?.id;
  return isReportId(id) ? id : null;
}

/** How long a failed scan tells requests waiting on the same site to stop. */
export const FAILED_MARKER_SECONDS = 120;
const failedKey = (domain: string) => `audit-report:failed:v1:${domain.toLowerCase()}`;

/** Records that the scan of a domain just failed, so requests waiting behind it stop at once. */
export async function markScanFailed(domain: string, kind: "unreachable" | "failed", now: Date = new Date()): Promise<void> {
  const expiresAt = new Date(now.getTime() + FAILED_MARKER_SECONDS * 1000);
  await db
    .insert(providerCache)
    .values({ provider: "interactive-audit", endpoint: "failed", paramsHash: failedKey(domain), response: { kind, at: now.toISOString() }, expiresAt })
    .onConflictDoUpdate({ target: providerCache.paramsHash, set: { response: { kind, at: now.toISOString() }, expiresAt, createdAt: now } });
}

/** A failure recorded since `since` (when the caller began waiting) and in the last FAILED_MARKER_SECONDS, if any. */
export async function recentScanFailure(domain: string, since: Date, now: Date = new Date()): Promise<"unreachable" | "failed" | null> {
  const [row] = await db
    .select({ response: providerCache.response })
    .from(providerCache)
    .where(and(eq(providerCache.paramsHash, failedKey(domain)), gte(providerCache.expiresAt, now)))
    .limit(1);
  const marker = row?.response as { kind?: unknown; at?: unknown } | undefined;
  // An older failure (a scan before the one being waited on) is not this one.
  if (!marker || typeof marker.at !== "string" || new Date(marker.at) < since) return null;
  const kind = marker.kind;
  return kind === "unreachable" || kind === "failed" ? kind : null;
}
