import type { NetworkModal } from "@/lib/club/shell-rules";

/**
 * How any Network button opens one of the shell's modals (the Pro offer,
 * the invitation, the join prompt, the search, the community policy): a
 * window event the shell's overlays (shell-modals.tsx) listen to, so a
 * button anywhere needs no import of the modal. Call from event handlers
 * only (browser code).
 */

export const OPEN_MODAL_EVENT = "rgn-open-modal";

/** Asks the shell to open the modal; false when no shell on the page took it (the overlays cancel the event). */
export function openNetworkModal(modal: NetworkModal): boolean {
  return !window.dispatchEvent(new CustomEvent<NetworkModal>(OPEN_MODAL_EVENT, { detail: modal, cancelable: true }));
}

/**
 * A visitor's gated action (upvote a post or a profile, follow, comment,
 * save, vote in a poll, leave feedback, message, hide or report): the
 * shell's join prompt (design showJoinPrompt), or - on a page without the
 * shell's overlays - the sign-in page that leads back (`fallbackHref`).
 */
export function askToJoin(fallbackHref: string): void {
  if (!openNetworkModal("join")) window.location.assign(fallbackHref);
}
