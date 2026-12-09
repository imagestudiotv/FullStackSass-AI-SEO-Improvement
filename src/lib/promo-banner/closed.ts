/**
 * The offer bar's ×, remembered (client, 2026-12-08: once closed it stays
 * closed). The browser keeps which offer was closed (LiveBanner.id, from
 * bannerSignature in banner.ts) in localStorage; a new offer has a new id and
 * shows again.
 *
 * Remembering it in the bar's own state alone would draw the bar on every
 * page load and then take it away once React has read the storage - the page
 * jumping up by the bar's height under a visitor who closed it. So
 * PROMO_CLOSED_SCRIPT runs inline in <head> before the first paint (like the
 * night mode one, lib/theme.ts), copies the closed offer's id onto <html>
 * (data-promo-closed), and the bar's own <style> hides itself when the id
 * there is its own (components/promo-banner.tsx). Allowed on the nonce pages
 * by its hash (PROMO_CLOSED_SCRIPT_HASH in lib/security-headers.ts, checked
 * against this string by security-headers.test.ts).
 *
 * NO IMPORTS: read by the browser bundle and the security headers.
 */

export const PROMO_CLOSED_KEY = "repget-promo-closed";

/** The attribute on <html> carrying the closed offer's id. */
export const PROMO_CLOSED_ATTRIBUTE = "data-promo-closed";

/** Before the first paint. Never throws - private modes can refuse storage. Ids are short base-36 words (bannerSignature). */
export const PROMO_CLOSED_SCRIPT = `try{var p=localStorage.getItem("${PROMO_CLOSED_KEY}");if(p&&/^[a-z0-9]{1,16}$/.test(p))document.documentElement.setAttribute("${PROMO_CLOSED_ATTRIBUTE}",p)}catch(e){}`;

/** Whether this offer was closed in this browser. Browser only; false when storage is refused. */
export function promoClosed(id: string): boolean {
  try {
    return window.localStorage.getItem(PROMO_CLOSED_KEY) === id;
  } catch {
    return false;
  }
}

/** Remembers the ×, and marks <html> so the bar stays hidden on the pages that follow without a reload. */
export function closePromo(id: string): void {
  try {
    window.localStorage.setItem(PROMO_CLOSED_KEY, id);
  } catch {
    // Storage refused: closed for this page only.
  }
  document.documentElement.setAttribute(PROMO_CLOSED_ATTRIBUTE, id);
}

/** The CSS that hides the bar of offer `id` once closed: ids are checked, so nothing else reaches the stylesheet. */
export function promoClosedCss(id: string, selector: string): string {
  if (!/^[a-z0-9]{1,16}$/.test(id)) return "";
  return `html[${PROMO_CLOSED_ATTRIBUTE}="${id}"] ${selector}{display:none}`;
}
