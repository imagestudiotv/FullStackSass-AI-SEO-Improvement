/**
 * Which search a profile was opened from (16 Dec 2026 design: "Back to
 * search" above the profile). Kept in the page's memory for that one
 * profile: after a reload, or opened from anywhere else, the profile leads
 * back to the directory. Browser code.
 */

let last: { search: string; profile: string } | null = null;

/** Without the encoding of "@", and the language's prefix kept. */
function pathOf(href: string): string {
  const path = href.split(/[?#]/)[0];
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

/** A link in the results was followed; only a profile's is kept. */
export function leaveSearch(search: string, href: string): void {
  const path = pathOf(href);
  last = path.includes("/@") ? { search, profile: path } : null;
}

/** The search this profile was opened from, asked once. */
export function takeSearchReturn(path: string): string | null {
  const from = last;
  last = null;
  return from && from.profile === pathOf(path) ? from.search : null;
}
