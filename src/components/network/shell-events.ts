import type { NetworkModal } from "@/lib/club/shell-rules";

/**
 * How any Network button opens one of the shell's modals (the Pro offer,
 * the invitation, the join prompt, the search, the community policy): a
 * window event the shell's overlays (shell-modals.tsx) listen to, so a
 * button anywhere needs no import of the modal. Call from event handlers
 * only (browser code).
 */

export const OPEN_MODAL_EVENT = "rgn-open-modal";

export function openNetworkModal(modal: NetworkModal): void {
  window.dispatchEvent(new CustomEvent<NetworkModal>(OPEN_MODAL_EVENT, { detail: modal }));
}
