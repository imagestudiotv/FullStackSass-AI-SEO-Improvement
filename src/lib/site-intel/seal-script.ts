/**
 * Proof that what a script puts into a page really is in the picture. A
 * website's security settings can refuse the script, a page that draws itself
 * again can throw the new section away, and a loading screen or a pop-up can
 * cover it: each gave a "new section" picture without any new section (15 Dec
 * 2026). So the new section carries a small square of a colour no page uses,
 * at its own left edge. Whatever hides the section hides the square: a
 * picture without it is not used, and in one with it the square is painted
 * over (seal.ts).
 */

/** In CSS pixels: narrower than the section's own margin (templates.ts), so it never covers a word. */
export const SEAL_SIZE = 16;
export const SEAL = { r: 255, g: 0, b: 255 };

/** The browser side: adds the square to `el`, which must be positioned (relative, fixed). */
export const SEAL_SCRIPT = `
function rgpSeal(el){
  var seal=document.createElement('span');
  seal.style.cssText='all:initial;position:absolute;left:0;top:min(50%,30vh);width:${SEAL_SIZE}px;height:${SEAL_SIZE}px;background:rgb(${SEAL.r},${SEAL.g},${SEAL.b})';
  el.appendChild(seal);
}`;
