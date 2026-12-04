import "server-only";

import { loadPublishingQueue } from "./publishing-queue";

/**
 * The number beside "Planned Articles" in the menu (client design,
 * 2026-12-04): articles ready to publish plus ready to review on one website.
 *
 * Read by the app layout on every page, so a failure must cost nothing but
 * the badge: null, logged, never thrown.
 *
 * The caller passes a website this person may open (the layout's selected
 * site comes from listAccessibleWebsites); loadPublishingQueue takes the id
 * as given.
 */
export async function plannedArticlesCount(websiteId: string | null): Promise<number | null> {
  if (!websiteId) return null;
  try {
    return (await loadPublishingQueue(websiteId)).ready;
  } catch (error) {
    console.error("[publishing-queue] menu count failed", { websiteId, error });
    return null;
  }
}
