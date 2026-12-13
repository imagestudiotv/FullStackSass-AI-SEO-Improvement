/**
 * Which websites RepGet looks at today (12 Dec ticket). Pure, so the pacing
 * is tested without a database; jobs.ts reads the facts and applies it.
 *
 *  - the global switch is on and the screenshot keys and the AI key are set
 *    (checked once per run, in jobs.ts);
 *  - the website's crawl has completed, and it was added at least 2 days ago
 *    (its first days belong to onboarding);
 *  - Free plan: one run, ever. Trial and paid: one run every 14 days. No
 *    plan at all: none;
 *  - the owner did not ask for no more suggestions.
 *  Then at most the administrators' number per day, oldest look first.
 */

export const MIN_WEBSITE_AGE_DAYS = 2;
export const RUN_EVERY_DAYS = 14;

export type Candidate = {
  websiteId: string;
  organizationId: string;
  plan: "free" | "trial" | "paid" | "none";
  createdAt: Date;
  crawlCompleted: boolean;
  /** The last run that looked (done or failed), or null. */
  lastRunAt: Date | null;
  /** The newest opportunity found, or null. */
  lastOpportunityAt: Date | null;
  optedOut: boolean;
};

export type Verdict = { eligible: true } | { eligible: false; reason: "plan" | "too_new" | "no_crawl" | "free_done" | "recent" | "opted_out" };

const DAY = 86_400_000;

export function eligibility(candidate: Candidate, now: Date): Verdict {
  if (candidate.optedOut) return { eligible: false, reason: "opted_out" };
  if (candidate.plan === "none") return { eligible: false, reason: "plan" };
  if (!candidate.crawlCompleted) return { eligible: false, reason: "no_crawl" };
  if (now.getTime() - candidate.createdAt.getTime() < MIN_WEBSITE_AGE_DAYS * DAY) return { eligible: false, reason: "too_new" };
  if (candidate.plan === "free" && (candidate.lastRunAt || candidate.lastOpportunityAt)) return { eligible: false, reason: "free_done" };
  const last = Math.max(candidate.lastRunAt?.getTime() ?? 0, candidate.lastOpportunityAt?.getTime() ?? 0);
  if (last > 0 && now.getTime() - last < RUN_EVERY_DAYS * DAY) return { eligible: false, reason: "recent" };
  return { eligible: true };
}

/** Today's picks: eligible ones, the longest unseen first, up to what is left of the daily limit. */
export function pickToday(candidates: Candidate[], now: Date, remaining: number): Candidate[] {
  if (remaining <= 0) return [];
  const last = (candidate: Candidate) => Math.max(candidate.lastRunAt?.getTime() ?? 0, candidate.lastOpportunityAt?.getTime() ?? 0);
  return candidates
    .filter((candidate) => eligibility(candidate, now).eligible)
    .sort((a, b) => last(a) - last(b) || a.createdAt.getTime() - b.createdAt.getTime())
    .slice(0, remaining);
}

/** Whether another email may go for this website: at most one every 7 days. */
export const EMAIL_EVERY_DAYS = 7;

export function mayEmail(lastEmailAt: Date | null, now: Date): boolean {
  return !lastEmailAt || now.getTime() - lastEmailAt.getTime() >= EMAIL_EVERY_DAYS * DAY;
}
