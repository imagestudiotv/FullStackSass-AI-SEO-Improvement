import { initialsOf } from "./handles";

/**
 * The business passport a visitor downloads from a profile (16 Dec 2026
 * design downloadPassport): an SVG card of 1080 x 570 with the logo, name,
 * category, handle, website and address. Built in the browser from what the
 * page already shows; everything written on it is escaped. Pure.
 */
export type PassportFacts = {
  name: string;
  category: string;
  handle: string;
  /** The website's host, or null. */
  host: string | null;
  /** The logo as a data: address, so the file stands alone; null draws the initials. */
  logo: string | null;
  words: { label: string; identity: string; foot: string };
};

/** Text as it may stand in an SVG file: no control characters, the five marks escaped. */
function esc(text: string): string {
  return Array.from(text)
    .filter((char) => char >= " " && char !== "\u{FFFE}" && char !== "\u{FFFF}")
    .join("")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** A line of text no wider than `width`: smaller first (to 60%), then cut with an ellipsis. */
function line(text: string, size: number, width: number): { text: string; size: number } {
  const chars = Array.from(text);
  const wide = (count: number, at: number) => count * at * 0.6;
  const fitted = Math.round(Math.max(size * 0.6, Math.min(size, width / Math.max(1, wide(chars.length, 1)))));
  const most = Math.max(2, Math.floor(width / wide(1, fitted)));
  return { text: chars.length > most ? `${chars.slice(0, most - 1).join("").trimEnd()}…` : text, size: fitted };
}

export function passportSvg(facts: PassportFacts): string {
  const name = line(facts.name, 37, 888);
  const category = line(facts.category, 21, 888);
  const handle = line(`@${facts.handle}`, 30, 980);
  const host = facts.host ? line(facts.host, 20, 980) : null;
  const address = line(`repget.com/@${facts.handle}`, 26, 980);
  const logo = facts.logo?.startsWith("data:image/")
    ? `<image href="${esc(facts.logo)}" x="50" y="108" width="72" height="72" preserveAspectRatio="xMidYMid meet"/>`
    : `<text x="86" y="156" text-anchor="middle" font-size="34" font-weight="bold" fill="#15181e">${esc(initialsOf(facts.name))}</text>`;
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="570" viewBox="0 0 1080 570">',
    '<rect width="1080" height="570" rx="25" fill="#15181e"/>',
    '<circle cx="1050" cy="-50" r="270" fill="none" stroke="#a3653a" opacity=".38"/><circle cx="1050" cy="-50" r="310" fill="none" stroke="#a3653a" opacity=".18"/>',
    '<g font-family="Arial,sans-serif">',
    `<text x="44" y="53" font-size="17" font-weight="bold" letter-spacing="3" fill="#ffa36b">${esc(facts.words.label.toUpperCase())}</text>`,
    '<rect x="44" y="102" width="84" height="84" rx="14" fill="#fff"/>',
    logo,
    `<text x="148" y="139" fill="#fff" font-size="${name.size}" font-weight="bold">${esc(name.text)}</text>`,
    `<text x="148" y="172" fill="#c9ced6" font-size="${category.size}">${esc(category.text)}</text>`,
    '<path d="M44 219H1036M44 390H1036" stroke="#43464e"/>',
    `<text x="44" y="268" font-size="16" letter-spacing="2" fill="#ffa36b">${esc(facts.words.identity.toUpperCase())}</text>`,
    `<text x="44" y="320" font-size="${handle.size}" font-weight="bold" fill="#fff">${esc(handle.text)}</text>`,
    host ? `<text x="44" y="355" font-size="${host.size}" fill="#c9ced6">${esc(host.text)}</text>` : "",
    `<text x="44" y="440" font-size="${address.size}" font-weight="bold" fill="#fff">${esc(address.text)}</text>`,
    `<text x="44" y="503" font-size="16" fill="#b3bbc8">${esc(facts.words.foot)}</text>`,
    "</g></svg>",
  ].join("");
}
