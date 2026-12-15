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
 *  - Free plan: one run, ever. Trial and paid: one run every 14 days. No
 *    plan at all: none;
 *  - the owner did not ask for no more suggestions.
 *  Then at most the administrators' number per day, oldest look first.
 */

/** The default; administrators can change it (settings.ts minAgeDays). */
export const MIN_WEBSITE_AGE_DAYS = 2;
export const RUN_EVERY_DAYS = 14;

export type Candidate = {
  websiteId: string;
  organizationId: string;
  plan: "free" | "trial" | "paid" | "none";
  createdAt: Date;
  /** The last run that looked (done or failed), or null. */
  lastRunAt: Date | null;
  /** The newest opportunity found, or null. */
  lastOpportunityAt: Date | null;
  optedOut: boolean;
};

export type Verdict = { eligible: true } | { eligible: false; reason: "plan" | "too_new" | "free_done" | "recent" | "opted_out" };

const DAY = 86_400_000;

export function eligibility(candidate: Candidate, now: Date, minAgeDays = MIN_WEBSITE_AGE_DAYS): Verdict {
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
export type NoneReason = "disabled" | "missing_keys" | "limit_reached" | "nobody_eligible";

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
    case "missing_keys":
      return `Missing keys: ${selection.missingKeys.join(", ")}.`;
    case "limit_reached":
      return `Today's limit is reached: ${selection.usedToday} of ${selection.dailyLimit} websites looked at since midnight UTC.`;
    case "nobody_eligible":
      return `No website is due: each was looked at already (Free: once, trial and paid: every ${RUN_EVERY_DAYS} days), ${selection.minAgeDays > 0 ? `was added less than ${selection.minAgeDays} ${selection.minAgeDays === 1 ? "day" : "days"} ago, ` : ""}has no plan or opted out.`;
  }
}

/** Whether another email may go for this website: at most one every 7 days. */
export const EMAIL_EVERY_DAYS = 7;

export function mayEmail(lastEmailAt: Date | null, now: Date): boolean {
  return !lastEmailAt || now.getTime() - lastEmailAt.getTime() >= EMAIL_EVERY_DAYS * DAY;
}
