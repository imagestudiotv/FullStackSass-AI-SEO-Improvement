import type { LiveVerdict } from "./live-check";

/**
 * Why a pasted address was not accepted (live-link-actions.ts): a page
 * verdict (live-check.ts confirmLive) or a reason about the request itself.
 * Each has its sentence in every language (lib/i18n/live-link.ts).
 */
export type LiveLinkError =
  | Exclude<LiveVerdict["status"], "live">
  | "invalid"
  | "forbidden"
  | "not_found"
  | "already_live"
  | "not_ready";

export const LIVE_LINK_ERRORS: readonly LiveLinkError[] = [
  "other_site",
  "preview",
  "missing",
  "unavailable",
  "refused",
  "not_article",
  "noindex",
  "mismatch",
  "invalid",
  "forbidden",
  "not_found",
  "already_live",
  "not_ready",
];
