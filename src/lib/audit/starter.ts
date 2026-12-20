import { calendarMonth } from "@/lib/billing/entitlement-period";
import type { QuotaRule } from "@/lib/billing/spend-quota";
import { STARTER_PLAN } from "@/lib/plans/starter";

/** Starter's site audits: STARTER_PLAN.auditsPerMonth in the UTC calendar month. startAudit reserves under it; the page counts it. */
export function starterAuditRule(websiteId: string, now: Date = new Date()): QuotaRule {
  return { key: `starter:audit:${websiteId}`, limit: STARTER_PLAN.auditsPerMonth, window: { since: calendarMonth(now).start } };
}
