import { createHmac, timingSafeEqual } from "node:crypto";

import type { ImageRole } from "./shared";

/**
 * The email's picture, for a reader without a session (a mail client fetches
 * it, maybe days later): a token for one opportunity and one picture, no
 * expiry - it shows a picture of the customer's own public website, nothing
 * more.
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
