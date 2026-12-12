/**
 * Backlink matching v2: the status a customer sees for each of their partner
 * links, with dates (Daniel's ticket 2026-12-12), on Earned Backlinks and
 * Hosted links (components/reports/links-view.tsx), while the switch is on.
 *
 * From the placement's own lifecycle (lib/backlinks/placements.ts), plus what
 * the monthly re-check found (lib/backlinks/v2/recheck.ts):
 *
 *   pending   - pending, drafted: agreed, the article carrying it is not live yet
 *   placed    - published, unverified: the article is live, the link not seen yet
 *   verified  - live: seen on the live page
 *   removed   - removed (by an administrator, refunded), or live but found gone
 *               by the monthly re-check (removed_detected_at; a replacement is
 *               queued for the team - nothing is refunded by the check itself)
 *   replaced  - removed, and the team placed a replacement link
 *   cancelled placements are withdrawn before publication: no v2 status.
 *
 * Pure; the dates are read by lib/backlinks/v2/customer-timeline.ts.
 */

export type CustomerLinkStatus = "pending" | "placed" | "verified" | "removed" | "replaced";

export type StatusFacts = {
  status: string;
  removedDetectedAt: Date | null;
  replacedByPlacementId: string | null;
};

export function customerLinkStatus(facts: StatusFacts): CustomerLinkStatus | null {
  if (facts.status === "cancelled") return null;
  const gone = facts.status === "removed" || (facts.status === "live" && facts.removedDetectedAt !== null);
  if (gone) return facts.replacedByPlacementId ? "replaced" : "removed";
  if (facts.status === "live") return "verified";
  if (facts.status === "published" || facts.status === "unverified") return "placed";
  if (facts.status === "pending" || facts.status === "drafted") return "pending";
  return null;
}

/** One link's v2 status and the date of each step reached (ISO strings: they cross to the client). */
export type LinkTimeline = {
  status: CustomerLinkStatus;
  pendingAt: string | null;
  placedAt: string | null;
  verifiedAt: string | null;
  removedAt: string | null;
  replacedAt: string | null;
  checkedAt: string | null;
};

export type TimelineFacts = StatusFacts & {
  createdAt: Date;
  publishedAt: Date | null;
  liveAt: Date | null;
  removedAt: Date | null;
  lastVerifiedAt: Date | null;
  replacementPlacedAt: Date | null;
};

const iso = (date: Date | null | undefined) => (date ? new Date(date).toISOString() : null);

export function linkTimeline(facts: TimelineFacts): LinkTimeline | null {
  const status = customerLinkStatus(facts);
  if (!status) return null;
  return {
    status,
    pendingAt: iso(facts.createdAt),
    placedAt: iso(facts.publishedAt),
    verifiedAt: iso(facts.liveAt),
    removedAt: status === "removed" || status === "replaced" ? iso(facts.removedAt ?? facts.removedDetectedAt) : null,
    replacedAt: status === "replaced" ? iso(facts.replacementPlacedAt) : null,
    checkedAt: iso(facts.lastVerifiedAt),
  };
}
