import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The token in the "your business is on the RepGet Network" email's
 * one-click "hide my profile" link (Daniel, 2026-12-04): which workspace,
 * signed, so the owner hides their profile without signing in - the
 * unsubscribe link's reasoning (lib/email/unsubscribe-token.ts). HMAC-SHA256
 * under BETTER_AUTH_SECRET with its own purpose prefix, so it can never be
 * mistaken for an unsubscribe token or anything the auth library signs.
 *
 * What it can do is small and reversible: hide that workspace's profiles,
 * which the owner shows again from the dashboard. No expiry, like the
 * unsubscribe link: an email read months later must still work.
 */

const PURPOSE = "repget:club-hide:v1";

function secret(): string | null {
  return process.env.BETTER_AUTH_SECRET || null;
}

function signature(organizationId: string, key: string): Buffer {
  return createHmac("sha256", key).update(`${PURPOSE}:${organizationId}`).digest();
}

export function hideToken(organizationId: string, key: string | null = secret()): string | null {
  if (!key) return null;
  return `${Buffer.from(organizationId, "utf8").toString("base64url")}.${signature(organizationId, key).toString("base64url")}`;
}

/** The workspace a token was made for, or null for anything forged, altered or malformed. */
export function verifyHideToken(token: string | null | undefined, key: string | null = secret()): string | null {
  if (!key || !token || token.length > 512) return null;
  const [encodedId, encodedSignature, extra] = token.split(".");
  if (!encodedId || !encodedSignature || extra !== undefined) return null;
  const organizationId = Buffer.from(encodedId, "base64url").toString("utf8");
  if (!organizationId || Buffer.from(organizationId, "utf8").toString("base64url") !== encodedId) return null;
  const given = Buffer.from(encodedSignature, "base64url");
  const expected = signature(organizationId, key);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  return organizationId;
}

/** The hide page's path for a workspace; null when the server cannot sign. */
export function hidePath(organizationId: string): string | null {
  const token = hideToken(organizationId);
  return token ? `/network/hide/${encodeURIComponent(token)}` : null;
}
