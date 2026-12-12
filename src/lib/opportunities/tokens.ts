import { createHmac, timingSafeEqual } from "node:crypto";

import type { ImageRole } from "./shared";

/**
 * Signed links for the two readers without a session:
 *  - the email's picture (a mail client fetches it, maybe days later): a
 *    token for one opportunity and one picture, no expiry - it shows a
 *    picture of the customer's own public homepage, nothing more;
 *  - the screenshot provider rendering the "after" section on its own page
 *    (the fallback): a token for one opportunity that expires in minutes.
 * Signed with the app's auth secret; without one nothing is signed.
 */

function secret(): string | null {
  return process.env.BETTER_AUTH_SECRET?.trim() || null;
}

function sign(payload: string): string | null {
  const key = secret();
  return key ? createHmac("sha256", key).update(`opportunities:${payload}`).digest("base64url") : null;
}

function same(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function imageToken(opportunityId: string, role: ImageRole): string | null {
  return sign(`image:${opportunityId}:${role}`);
}

export function checkImageToken(opportunityId: string, role: ImageRole, token: string): boolean {
  const expected = imageToken(opportunityId, role);
  return Boolean(expected && token && same(expected, token));
}

/** The render link's lifetime: long enough for one capture. */
export const RENDER_TTL_SECONDS = 600;

export function renderToken(opportunityId: string, expiresAt: number): string | null {
  return sign(`render:${opportunityId}:${expiresAt}`);
}

export function checkRenderToken(opportunityId: string, expiresAt: number, token: string, now = Date.now()): boolean {
  if (!Number.isFinite(expiresAt) || expiresAt * 1000 < now || expiresAt * 1000 > now + RENDER_TTL_SECONDS * 1000 + 60_000) return false;
  const expected = renderToken(opportunityId, expiresAt);
  return Boolean(expected && token && same(expected, token));
}
