/** The event that makes one website's banner for one month (inngest/functions/monthly-banner.ts). */
export const MONTHLY_BANNER_EVENT = "monthly-banner/website.make";

/** One event per website; the id is the website and the month, so the cron and the admin button never make two. */
export function monthlyBannerEvents(websiteIds: string[], month: string) {
  return websiteIds.map((websiteId) => ({ id: `monthly-banner:${websiteId}:${month}`, name: MONTHLY_BANNER_EVENT, data: { websiteId, month } }));
}
