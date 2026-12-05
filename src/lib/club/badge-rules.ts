/**
 * Whether a page links to RepGet the way the badge does (pure, so it is
 * tested without fetching anything): an <a href> to repget.com (any page,
 * www or not, http or https). Its rel is not judged: the design's own badge
 * snippet (the prototype's badgeMarkup) carries rel="nofollow", and Daniel's
 * rule is "include a link to our website".
 */

const ANCHOR = /<a\b[^>]*>/gi;
const HREF = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;

export function badgeLinksToRepget(html: string): boolean {
  for (const match of String(html ?? "").matchAll(ANCHOR)) {
    const tag = match[0];
    const hrefMatch = tag.match(HREF);
    const href = (hrefMatch?.[1] ?? hrefMatch?.[2] ?? hrefMatch?.[3] ?? "").trim();
    let host: string;
    try {
      const url = new URL(href.startsWith("//") ? `https:${href}` : href);
      if (url.protocol !== "https:" && url.protocol !== "http:") continue;
      host = url.hostname.toLowerCase();
    } catch {
      continue;
    }
    if (host !== "repget.com" && host !== "www.repget.com") continue;
    return true;
  }
  return false;
}
