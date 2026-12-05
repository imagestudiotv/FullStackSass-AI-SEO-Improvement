import { COLLAB_REVIEW_MAX, COLLAB_REVIEW_MIN, COLLAB_TITLE_MAX, COLLAB_TITLE_MIN } from "./engage-config";

/**
 * The collaboration flow's rules, pure (lib/club/collaborations.ts reads
 * them; collab-rules.test.ts tests them): the request's title, a review's
 * text, which side a member speaks for, and when a collaboration is
 * complete - confirmed by the partner and reviewed by both - which is when
 * both profiles earn "Complete a collaboration" (+150 Reputation).
 */

export type CollabStatus = "pending" | "confirmed" | "declined" | "cancelled";

/** A clean single-line title, or null when it is too short or too long. */
export function cleanCollabTitle(raw: unknown): string | null {
  const text = String(raw ?? "").replace(/\s+/g, " ").trim();
  return text.length >= COLLAB_TITLE_MIN && text.length <= COLLAB_TITLE_MAX ? text : null;
}

/** A clean review (line breaks kept, at most two in a row), or null when it is too short or too long. */
export function cleanCollabReview(raw: unknown): string | null {
  const text = String(raw ?? "")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text.length >= COLLAB_REVIEW_MIN && text.length <= COLLAB_REVIEW_MAX ? text : null;
}

export type CollabSide = "requester" | "partner";

/** Which side of a collaboration a member's profiles are on (null when neither; the requester side wins a tie, which a request never allows). */
export function collabSide(row: { requesterProfileId: string; partnerProfileId: string }, own: Iterable<string>): CollabSide | null {
  const mine = new Set(own);
  if (mine.has(row.requesterProfileId)) return "requester";
  if (mine.has(row.partnerProfileId)) return "partner";
  return null;
}

/** Confirmed and reviewed by both sides. */
export function collabComplete(row: { status: string; requesterReview: string | null; partnerReview: string | null }): boolean {
  return row.status === "confirmed" && Boolean(row.requesterReview?.trim()) && Boolean(row.partnerReview?.trim());
}

/** The Reputation event key of one side's award: once per pair of profiles, whatever the number of projects. */
export function collabEventKey(otherProfileId: string): string {
  return `collaboration:${otherProfileId}`;
}
