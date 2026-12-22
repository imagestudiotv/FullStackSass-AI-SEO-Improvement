/** The event that makes one website's banner for one month (inngest/functions/monthly-banner.ts). */
export const MONTHLY_BANNER_EVENT = "monthly-banner/website.make";

/** One event per website; the id is the website and the month, so the cron and the admin button never make two. */
export function monthlyBannerEvents(websiteIds: string[], month: string) {
  return websiteIds.map((websiteId) => ({ id: `monthly-banner:${websiteId}:${month}`, name: MONTHLY_BANNER_EVENT, data: { websiteId, month } }));
}

/** The same job for a banner made already whose email is still owed: another id, so it is not dropped as a repeat of the first. */
export function owedEmailEvents(websiteIds: string[], month: string, now = new Date()) {
  return websiteIds.map((websiteId) => ({ id: `monthly-banner:${websiteId}:${month}:email:${now.toISOString().slice(0, 13)}`, name: MONTHLY_BANNER_EVENT, data: { websiteId, month } }));
}
