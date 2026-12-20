import { POINTS_CHANGED_EVENT } from "@/lib/points/config";

/**
 * Says that something which may earn points has happened (a follow, an
 * upvote, a post, a comment, or one of them taken back): the points on the
 * page, if any, read their numbers again. Nothing is earned by this; the
 * server has already decided. Browser code, kept apart from the store so a
 * page without points loads nothing for them.
 */
export function announcePoints(): void {
  window.dispatchEvent(new Event(POINTS_CHANGED_EVENT));
}
