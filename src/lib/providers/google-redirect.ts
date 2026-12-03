/**
 * Google's redirect links (google.com/goto?url=..., rolled out from August
 * 2026): since November 2026 nearly every organic result came back as one,
 * with "google.com" as its domain, unless the request asked DataForSEO to
 * resolve them. Research then saw one website ("google.com") and read at most
 * two pages, and no discussion was recognised as a Reddit or Quora thread.
 */
export function isGoogleRedirect(url: string): boolean {
  try {
    const { hostname, pathname } = new URL(url);
    return /^(?:www\.)?google\.[a-z.]+$/i.test(hostname) && /^\/(?:goto|url)\/?$/i.test(pathname);
  } catch {
    return false;
  }
}

/**
 * The website a result belongs to, without "www.": its address's own host,
 * or for a redirect link left unresolved the host Google still shows in its
 * breadcrumb ("https://masterchefknives.com › pages › ..."). Null when unknown.
 */
export function resultHost(item: { url: string; breadcrumb?: string | null }): string | null {
  const hostOf = (address: string) => {
    try {
      return new URL(address).hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      return null;
    }
  };
  if (!isGoogleRedirect(item.url)) return hostOf(item.url);
  const shown = item.breadcrumb?.split(/\s*›\s*/)[0]?.trim();
  return shown ? hostOf(/^https?:\/\//i.test(shown) ? shown : `https://${shown}`) : null;
}
