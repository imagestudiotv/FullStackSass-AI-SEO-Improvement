/**
 * The on/off switch for the 2026-12 quality work: reading the whole site,
 * the business facts sheet, Google's view of the business, the topic and
 * keyword checks and the stronger article writer
 * (review-reports/2026-11-29/quality-plan/REPORT.md, Steps 1-3).
 *
 * Off unless set, so merging the code changes nothing a customer sees.
 *
 *   QUALITY_V2=off            (or unset) nobody
 *   QUALITY_V2=on             the websites below
 *   QUALITY_V2_WEBSITE_IDS    comma-separated website ids, or "*" for every website
 *   QUALITY_V2_SINCE          optional ISO date: with "*", only websites created on
 *                             or after it (new sign-ups first, REPORT.md Step 4)
 *
 * An empty list never means "everyone", the same rule as researchRollout()
 * in lib/articles/research-types.ts.
 */
export type QualityRollout = { on: boolean; websiteIds: string[]; allWebsites: boolean; since: Date | null };

export function qualityRollout(env: Record<string, string | undefined> = process.env): QualityRollout {
  const ids = [...new Set((env.QUALITY_V2_WEBSITE_IDS ?? "").split(",").map((x) => x.trim()).filter(Boolean))];
  const since = env.QUALITY_V2_SINCE?.trim() ? new Date(env.QUALITY_V2_SINCE.trim()) : null;
  return {
    on: env.QUALITY_V2?.trim() === "on" && ids.length > 0,
    websiteIds: ids.filter((id) => id !== "*"),
    allWebsites: ids.includes("*"),
    since: since && !Number.isNaN(since.getTime()) ? since : null,
  };
}

/** Whether this website gets the new quality pipeline. */
export function isQualityV2(website: { id: string; createdAt?: Date | null }, env: Record<string, string | undefined> = process.env): boolean {
  const rollout = qualityRollout(env);
  if (!rollout.on) return false;
  if (rollout.websiteIds.includes(website.id)) return true;
  if (!rollout.allWebsites) return false;
  if (!rollout.since) return true;
  return Boolean(website.createdAt && website.createdAt.getTime() >= rollout.since.getTime());
}
