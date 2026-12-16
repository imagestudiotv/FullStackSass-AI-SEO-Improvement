/**
 * IS THIS ARTICLE ON THE WEBSITE? The one rule, for rows already read. Its
 * twin for queries is liveOnSiteSql (lib/articles/review.ts); live-state.test.ts
 * keeps the two in step.
 *
 * articles.status alone does not say it. The status is what the CMS stored for
 * RepGet's own last delivery: an article delivered as a WordPress draft and
 * published there by hand, or copied onto a site that is not connected, stays
 * "draft" for ever. What says it is live is an address together with a
 * first-live date, which are only set once the page itself was seen
 * (lib/indexing/live-check.ts) or the CMS reported it public.
 *
 * Except when RepGet's own later delivery took the post offline ("Save as
 * draft" pressed on a live post): `takenOffline`, from takenOfflineSql.
 *
 * NOT for deciding how a post is sent or updated: that is the claim's
 * (lib/publishing/dispatch.ts), which also asks who put the post there.
 *
 * Pure, safe in client components.
 */
export type LiveFacts = {
  status: string;
  publishedUrl: string | null;
  firstLiveAt: Date | string | null;
  /** RepGet's last delivery, later than the first-live date, was stored as something other than public. */
  takenOffline?: boolean | null;
};

export function isLiveOnSite(row: LiveFacts): boolean {
  return row.status === "published" || Boolean(row.publishedUrl && row.firstLiveAt && !row.takenOffline);
}

/** Being written, or its writing failed: said as it is, also while an older version is on the website. */
const OWN_WORDS = ["queued", "generating", "failed"];

/**
 * The status to show for an article: "published" for one that is on the
 * website however it got there, its stored status for anything else.
 */
export function shownStatus(row: LiveFacts): string {
  return !OWN_WORDS.includes(row.status) && isLiveOnSite(row) ? "published" : row.status;
}
