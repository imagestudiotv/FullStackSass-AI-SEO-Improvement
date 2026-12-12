import "server-only";

import { safeFetch } from "@/lib/net/safe-fetch";

/**
 * Whether a site publishes /llms.txt (the AI search category of the
 * interactive audit). One small request, like robots.txt (lib/audit/robots.ts):
 * short timeout, capped body, and any failure means "not found" - never an
 * error for the audit.
 *
 * A soft 404 (an HTML page answering every address with 200) is not an
 * llms.txt, so an HTML body does not count.
 */
export async function hasLlmsTxt(siteUrl: string): Promise<boolean> {
  try {
    const response = await safeFetch(`${new URL(siteUrl).origin}/llms.txt`, {
      maxBytes: 100_000,
      overflow: "truncate",
      timeoutMs: 6000,
      headers: { accept: "text/plain, text/markdown", "user-agent": "RepGetBot/1.0 (+https://repget.com)" },
    });
    if (!response.ok) return false;
    const type = response.headers.get("content-type") ?? "";
    const body = (await response.text()).trim();
    return looksLikeLlmsTxt(type, body);
  } catch {
    return false;
  }
}

/** Plain text or markdown with some content, not an HTML page. */
export function looksLikeLlmsTxt(contentType: string, body: string): boolean {
  if (/html/i.test(contentType)) return false;
  if (/^<(!doctype|html|head|body)/i.test(body)) return false;
  return body.length >= 10;
}
