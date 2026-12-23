/**
 * Feedback for RepGet itself (client, 2026-10-19): what the forms may send,
 * and the states an administrator gives it. No server code here - the forms
 * import it.
 */

export const FEEDBACK_KINDS = ["idea", "problem", "other"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

/** Where a message was sent from: the dashboard (a signed-in customer), the public site, or a public Impact report's "Send feedback". */
export type FeedbackSource = "dashboard" | "website" | "impact";

/**
 * new -> read | planned | done | wont_do, set by an administrator. "read"
 * (owner, 2026-11-27): looked at, nothing decided - it leaves New and the
 * sidebar's count without being planned or closed. The column is plain text,
 * so a new value needs no migration.
 */
export const FEEDBACK_STATUSES = ["new", "read", "planned", "done", "wont_do"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export const FEEDBACK_LIMITS = {
  messageMin: 10,
  message: 5000,
  name: 100,
  email: 254,
  /** More links than this reads as spam. */
  links: 5,
  /** The most pictures one message can carry. */
  screenshots: 5,
  /**
   * All of a message's pictures together, as they reach the server. Server
   * actions take 1 MB in all (Next.js's default), so the form shrinks the
   * pictures in the browser to share this (shrinkScreenshot): one picture
   * may use all of it, five a fifth each. The server re-encodes them anyway.
   */
  screenshotBytes: 900 * 1024,
  /** The widest a screenshot is kept. */
  screenshotWidth: 1600,
} as const;

/** What an administrator can delete: a message that is dealt with (Done) or will not be (Won't do). */
export const FEEDBACK_DELETABLE: readonly FeedbackStatus[] = ["done", "wont_do"];

/** Messages per page in Admin -> Feedback. Here, not in the "use server" admin module: that may export async actions only. */
export const FEEDBACK_ADMIN_PAGE_SIZE = 25;

export const SCREENSHOT_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

/** Why a message was not sent. Each form says it in the reader's language. */
export type FeedbackErrorCode =
  | "kind"
  | "message_short"
  | "message_long"
  | "email"
  | "name"
  | "links"
  | "screenshot_type"
  | "screenshot_count"
  | "screenshot_size"
  | "screenshot_unreadable"
  | "too_many"
  | "busy";

export type FeedbackResult = { ok: true } | { ok: false; code: FeedbackErrorCode };

/** A plausible address: something@something.tld, no spaces. The reply is what proves it. */
export function isEmailAddress(value: string): boolean {
  return value.length <= FEEDBACK_LIMITS.email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

/** Links in a message: "https://", "http://" and "www." each count once. */
export function linkCount(message: string): number {
  return (message.match(/https?:\/\/|\bwww\./gi) ?? []).length;
}
