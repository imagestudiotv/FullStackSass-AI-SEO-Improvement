import { createHash } from "node:crypto";

/**
 * What makes a finding "the same one again": its kind, the page (without
 * www, the scheme, a trailing slash, the query or the hash) and a hash of its
 * stable evidence (detect/rules.ts evidenceKey). Unique per website in the
 * database (website_opportunities_signature_uidx), so a finding offered,
 * snoozed or dismissed is never offered a second time; a new post on a stale
 * blog, or a different set of broken pages, is a new finding.
 */

export function normalizePageUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    const path = parsed.pathname.replace(/\/+$/, "") || "/";
    return `${host}${path.toLowerCase()}`;
  } catch {
    return url.trim().toLowerCase();
  }
}

export function opportunitySignature(kind: string, pageUrl: string, evidenceKey: string): string {
  const evidenceHash = createHash("sha256").update(evidenceKey).digest("hex").slice(0, 16);
  return createHash("sha256").update(`${kind}|${normalizePageUrl(pageUrl)}|${evidenceHash}`).digest("hex").slice(0, 40);
}
