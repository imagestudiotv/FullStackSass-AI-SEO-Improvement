import { NETWORK_POST_EDIT_MINUTES } from "./config";

/**
 * When an author may still edit a post (Daniel, 22 Dec 2026): for
 * NETWORK_POST_EDIT_MINUTES after it was published, counted from its
 * created_at; an edit does not move the window. Pure, browser-safe: the
 * server refuses with it (feed.ts updatePost, kind-posts.ts updateKindPost)
 * and the post's menu shows "Edit post" with it.
 */

const MINUTE_MS = 60 * 1000;

export function editWindowEnd(createdAt: Date | string): Date {
  return new Date(new Date(createdAt).getTime() + NETWORK_POST_EDIT_MINUTES * MINUTE_MS);
}

/** True while the window is open; at exactly NETWORK_POST_EDIT_MINUTES it has closed. An unreadable date is closed. */
export function canEditPost(createdAt: Date | string | null | undefined, now: Date = new Date()): boolean {
  if (!createdAt) return false;
  const end = editWindowEnd(createdAt).getTime();
  return Number.isFinite(end) && now.getTime() < end;
}

/** Whole minutes left to edit, rounded up (29 min 10 s -> 30, 5 s -> 1); 0 once closed. */
export function editMinutesLeft(createdAt: Date | string | null | undefined, now: Date = new Date()): number {
  if (!canEditPost(createdAt, now)) return 0;
  return Math.ceil((editWindowEnd(createdAt!).getTime() - now.getTime()) / MINUTE_MS);
}
