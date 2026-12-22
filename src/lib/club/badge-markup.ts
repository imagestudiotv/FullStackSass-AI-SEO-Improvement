/**
 * The "FIND US ON RepGet Network" badge members paste on their website: a
 * link to their /@handle on RepGet, light or dark. The weekly badge check
 * (badge-rules.ts) accepts both versions: any link to repget.com. Pure.
 *
 * Two versions (Daniel, 22 Dec 2026: "this current already shared don't
 * remove - we need to make the 'R' our favicon, to match our color and
 * graphic design"):
 * - `badgeMarkup` (offered since 22 Dec 2026): the R is RepGet's mark (the
 *   favicon, brand/repget-mark-source.png) drawn inline as SVG in the brand
 *   orange, so the snippet loads nothing from RepGet and works on any site.
 * - `classicBadgeMarkup`: the snippet offered before, kept byte for byte.
 *   What is already on websites is their own copy of it: nothing here can
 *   change it, and the address it links to (/@handle) stays.
 */

/** RepGet's mark traced from the logo, in a 575 x 645 box: the R's band, bowl, leg and base; then its stem and middle arm. */
export const BRAND_MARK_VIEWBOX = "0 0 575 645";
export const BRAND_MARK_PATHS = [
  "M0 0H345A232 232 0 0 1 484 414L545 475Q575 505 575 545V645H101V543H471L389 462H170V361H345A130 130 0 0 0 345 101H100A100 100 0 0 1 0 0Z",
  "M0 274A100 100 0 0 1 100 174H341A50 50 0 0 1 341 274H101V645A100 100 0 0 1 0 545Z",
] as const;
/** The mark's orange, light to deep (brand/README.md: #fd9202). */
export const BRAND_MARK_COLORS = { from: "#fd9202", to: "#f06c00" } as const;

const origin = (value: string) => value.replace(/\/+$/, "");

/** The mark as an inline SVG string, `height` px tall, for the snippet. */
export function brandMarkSvg(height: number, gradientId: string): string {
  const width = Math.round((height * 575) / 645);
  return `<svg width="${width}" height="${height}" viewBox="${BRAND_MARK_VIEWBOX}" aria-hidden="true" focusable="false" style="display:inline-block;vertical-align:baseline;margin-right:1px"><defs><linearGradient id="${gradientId}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${BRAND_MARK_COLORS.from}"/><stop offset="1" stop-color="${BRAND_MARK_COLORS.to}"/></linearGradient></defs>${BRAND_MARK_PATHS.map((d) => `<path fill="url(#${gradientId})" d="${d}"/>`).join("")}</svg>`;
}

/** The badge offered now: RepGet's mark as the R. */
export function badgeMarkup(site: string, handle: string, theme: "light" | "dark"): string {
  const dark = theme === "dark";
  const href = `${origin(site)}/@${encodeURIComponent(handle)}`;
  const ink = dark ? "#fff" : "#20212a";
  return `<a href="${href}" rel="nofollow" aria-label="Find us on RepGet Network" style="display:inline-flex;align-items:center;gap:14px;padding:12px 16px;border:1px solid ${dark ? "#4b4c53" : "#dddfe6"};border-radius:13px;background:${dark ? "#17191d" : "#fff"};color:${ink};font:700 14px system-ui,sans-serif;line-height:1.2;text-decoration:none"><span style="display:block"><span style="display:block;font:600 10px system-ui,sans-serif;letter-spacing:1px;color:${dark ? "#b8bcc5" : "#687281"}">FIND US ON</span><span style="font:800 21px/1.25 system-ui,sans-serif;color:${ink};white-space:nowrap">${brandMarkSvg(16, `rgn-badge-r-${theme}`)}epGet</span> <span style="font:600 12px system-ui,sans-serif">Network</span></span><span style="background:${dark ? "#30251f" : "#fff0e5"};color:#e15f23;padding:8px 11px;border-radius:10px;font-size:18px">&#8599;</span></a>`;
}

/** The badge offered until 22 Dec 2026 (an orange letter R). Not offered any more; kept unchanged for reference and tests. */
export function classicBadgeMarkup(origin: string, handle: string, theme: "light" | "dark"): string {
  const dark = theme === "dark";
  const href = `${origin.replace(/\/+$/, "")}/@${encodeURIComponent(handle)}`;
  return `<a href="${href}" rel="nofollow" style="display:inline-flex;align-items:center;gap:14px;padding:12px 16px;border:1px solid ${dark ? "#4b4c53" : "#dddfe6"};border-radius:13px;background:${dark ? "#17191d" : "#fff"};color:${dark ? "#fff" : "#20212a"};font:700 14px system-ui,sans-serif;text-decoration:none"><span style="display:block"><span style="display:block;font:600 10px system-ui,sans-serif;letter-spacing:1px;color:${dark ? "#b8bcc5" : "#687281"}">FIND US ON</span><span style="font:800 21px system-ui,sans-serif;color:${dark ? "#fff" : "#20212a"}"><span style="color:#ff783d">R</span>epGet</span> <span style="font:600 12px system-ui,sans-serif">Network</span></span><span style="background:${dark ? "#30251f" : "#fff0e5"};color:#e15f23;padding:8px 11px;border-radius:10px;font-size:18px">&#8599;</span></a>`;
}
