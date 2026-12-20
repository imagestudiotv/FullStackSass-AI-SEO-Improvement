/**
 * Which websites RepGet looks at today (12 Dec ticket). Pure, so the pacing
 * is tested without a database; jobs.ts reads the facts and applies it.
 *
 *  - the global switch is on and the screenshot keys and the AI key are set
 *    (checked once per run, in jobs.ts);
 *  - it was added at least the administrators' number of days ago (2 unless
 *    changed: its first days belong to onboarding).
 *    A finished Website Health check is NOT needed (15 Dec: only 13 of 52
 *    websites had one); without one the scan reads a few pages itself
 *    (snapshot.ts);
 *  - Free plan: one run, ever; the same for a website that joined the Network
 *    without a plan (19 Dec 2026). Trial, paid and a free Grow period
 *    (lib/plans/grants.ts): one run every 14 days. No
 *    plan at all: none;
 *  - its address is a website of its own, not a page on a social network or a
 *    share link (own-website.ts; client, 19 Dec: a vm.tiktok.com link was
 *    scanned and emailed);
 *  - the owner did not ask for no more suggestions.
 *  Then at most the administrators' number per day, oldest look first.
 */

import { isScannableWebsite } from "./own-website";

/** The default; administrators can change it (settings.ts minAgeDays). */
export const MIN_WEBSITE_AGE_DAYS = 2;
export const RUN_EVERY_DAYS = 14;

export type Candidate = {
  websiteId: string;
  /** Its address: a social page or share link is never looked at. */
  domain: string;
  organizationId: string;
  plan: "free" | "trial" | "paid" | "none";
  createdAt: Date;
  /** The last run that looked (done or failed), or null. */
  lastRunAt: Date | null;
  /** The newest opportunity found, or null. */
  lastOpportunityAt: Date | null;
  optedOut: boolean;
};

export type Verdict = { eligible: true } | { eligible: false; reason: "not_a_website" | "plan" | "too_new" | "free_done" | "recent" | "opted_out" };

const DAY = 86_400_000;

export function eligibility(candidate: Candidate, now: Date, minAgeDays = MIN_WEBSITE_AGE_DAYS): Verdict {
  if (!isScannableWebsite(candidate.domain)) return { eligible: false, reason: "not_a_website" };
  if (candidate.optedOut) return { eligible: false, reason: "opted_out" };
  if (candidate.plan === "none") return { eligible: false, reason: "plan" };
  if (now.getTime() - candidate.createdAt.getTime() < minAgeDays * DAY) return { eligible: false, reason: "too_new" };
  if (candidate.plan === "free" && (candidate.lastRunAt || candidate.lastOpportunityAt)) return { eligible: false, reason: "free_done" };
  const last = Math.max(candidate.lastRunAt?.getTime() ?? 0, candidate.lastOpportunityAt?.getTime() ?? 0);
  if (last > 0 && now.getTime() - last < RUN_EVERY_DAYS * DAY) return { eligible: false, reason: "recent" };
  return { eligible: true };
}

/** Today's picks: eligible ones, the longest unseen first, up to what is left of the daily limit. */
export function pickToday(candidates: Candidate[], now: Date, remaining: number, minAgeDays = MIN_WEBSITE_AGE_DAYS): Candidate[] {
  if (remaining <= 0) return [];
  const last = (candidate: Candidate) => Math.max(candidate.lastRunAt?.getTime() ?? 0, candidate.lastOpportunityAt?.getTime() ?? 0);
  return candidates
    .filter((candidate) => eligibility(candidate, now, minAgeDays).eligible)
    .sort((a, b) => last(a) - last(b) || a.createdAt.getTime() - b.createdAt.getTime())
    .slice(0, remaining);
}

/** Why nobody is picked today; null when somebody is. */
export type NoneReason = "disabled" | "automatic_off" | "missing_keys" | "limit_reached" | "nobody_eligible";

/** Today's selection, and what decided it. Read-only to make: the daily job, the admin button and the admin page share it (run.ts selectToday). */
export type TodaysSelection = {
  /** The websites to scan, longest unseen first. */
  websiteIds: string[];
  reason: NoneReason | null;
  /** Every eligible website, also while nothing can be picked. */
  eligible: number;
  /** Environment variables the scan needs that are not set. */
  missingKeys: string[];
  dailyLimit: number;
  /** Days after it was added before a website's first scan. */
  minAgeDays: number;
  /** Websites looked at since midnight UTC, counted against the limit. */
  usedToday: number;
};

/** Why nobody is picked, in words for the admin page and the log. Null when somebody is. */
export function whyNone(selection: Omit<TodaysSelection, "websiteIds">): string | null {
  switch (selection.reason) {
    case null:
      return null;
    case "disabled":
      return "Website opportunities is switched off.";
    case "automatic_off":
      return "Automatic scans for customers is switched off: only websites you pick are looked at.";
    case "missing_keys":
      return `Missing keys: ${selection.missingKeys.join(", ")}.`;
    case "limit_reached":
      return `Today's limit is reached: ${selection.usedToday} of ${selection.dailyLimit} websites looked at since midnight UTC.`;
    case "nobody_eligible":
      return `No website is due: each was looked at already (Free: once, trial and paid: every ${RUN_EVERY_DAYS} days), ${selection.minAgeDays > 0 ? `was added less than ${selection.minAgeDays} ${selection.minAgeDays === 1 ? "day" : "days"} ago, ` : ""}has no plan, opted out or is not a website (a social page or share link).`;
  }
}

/* ------------------------------------------------------- the weekly emails */

/** At most one email per website every 7 days. */
export const EMAIL_EVERY_DAYS = 7;
/** The daily job starts at the same minute, an email leaves minutes after it: without some slack, "weekly" would be every eight days. */
const EMAIL_SLACK = 6 * 3_600_000;
/** ... and this many in a row: one scan finds several problems, the owner hears about the biggest three. */
export const EMAILS_PER_SERIES = 3;
/** The window the series is counted in. */
export const SERIES_DAYS = 90;

/** What the email decision reads of one saved problem. */
export type EmailRow = {
  id: string;
  status: string;
  weight: number;
  suppressed: boolean;
  detectedAt: Date;
  requestedAt: Date | null;
  dismissedAt: Date | null;
  snoozedUntil: Date | null;
  updatedAt: Date;
};

/** An email already recorded for one of them (lifecycle_emails). "failed" may be tried again. */
export type EmailRecord = { opportunityId: string; status: string; at: Date };

export type NextEmail = { id: string } | { none: "paced" | "series_done" | "answered" | "remind_later" | "nothing_new" };

/**
 * The next problem to email one website's owner about (Daniel, 15 Dec: one
 * email a week, up to three, and stop when the customer answers or says no):
 * the biggest one nobody has opened and no email has shown. An answer - "I
 * want this", a question, "Not interested" - given since that problem was
 * found ends the series; "Remind me later" pauses it.
 */
export function nextEmail(rows: EmailRow[], records: EmailRecord[], now: Date): NextEmail {
  const age = (date: Date) => now.getTime() - date.getTime();
  // A skipped one (the owner turned tips off) keeps the pace too: it is not tried daily.
  const settled = records.filter((record) => record.status !== "failed");
  if (settled.some((record) => age(record.at) < EMAIL_EVERY_DAYS * DAY - EMAIL_SLACK)) return { none: "paced" };
  if (settled.filter((record) => age(record.at) < SERIES_DAYS * DAY).length >= EMAILS_PER_SERIES) return { none: "series_done" };
  const shown = new Set(settled.map((record) => record.opportunityId));
  const waiting = rows
    .filter((row) => !row.suppressed && (row.status === "ready" || row.status === "notified") && !shown.has(row.id))
    .sort((a, b) => b.weight - a.weight || a.detectedAt.getTime() - b.detectedAt.getTime());
  const next = waiting[0];
  if (!next) return { none: "nothing_new" };
  if (rows.some((row) => row.status === "snoozed" && row.snoozedUntil && row.snoozedUntil > now)) return { none: "remind_later" };
  const since = next.detectedAt.getTime();
  const answered = rows.some((row) =>
    [row.requestedAt, row.dismissedAt, row.status === "interested" ? row.updatedAt : null].some((date) => date !== null && date.getTime() >= since),
  );
  return answered ? { none: "answered" } : { id: next.id };
}
