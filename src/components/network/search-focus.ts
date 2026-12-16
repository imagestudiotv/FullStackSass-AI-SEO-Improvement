/**
 * The "/" shortcut (16 Dec 2026 design): on Search Network it goes to the
 * field, from any other Network page it opens Search Network, whose field
 * then takes the focus as it appears. Browser code.
 */

export const SEARCH_INPUT_ID = "ns-query";

let wanted = false;

/** The field, when the page has one and it took the focus. */
export function focusSearch(): boolean {
  const input = document.getElementById(SEARCH_INPUT_ID);
  if (!input) return false;
  input.focus();
  window.scrollTo(0, 0);
  return true;
}

export function wantSearchFocus(): void {
  wanted = true;
}

/** Asked once, by the field as it appears. */
export function takeSearchFocus(): boolean {
  const was = wanted;
  wanted = false;
  return was;
}

/** Whether this key press is the shortcut: a plain "/", not while typing or with a window open. */
export function isSearchShortcut(event: KeyboardEvent): boolean {
  if (event.key !== "/" || event.ctrlKey || event.altKey || event.metaKey || event.defaultPrevented || event.repeat) return false;
  const target = event.target as HTMLElement | null;
  if (target?.closest?.("input,textarea,select,[contenteditable]:not([contenteditable='false'])")) return false;
  return !document.querySelector("dialog[open],[aria-modal='true'],[role='menu']");
}
