import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The email's picture of a monthly banner, for a reader without a session (a mail client fetches it, maybe days
 * later): a token for one banner, no expiry. It shows the business's own name, colours and public words, nothing
 * more; downloading and the earlier months stay behind sign-in (the banner page). Signed with the app's auth secret,
 * with its own purpose; without a secret nothing is signed and the email has no picture.
 */

function secret(): string | null {
  return process.env.BETTER_AUTH_SECRET?.trim() || null;
}

export function bannerImageToken(bannerId: string, key: string | null = secret()): string | null {
  return key ? createHmac("sha256", key).update(`repget:monthly-banner:image:${bannerId}`).digest("base64url") : null;
}

export function checkBannerImageToken(bannerId: string, token: string | null | undefined, key: string | null = secret()): boolean {
  const expected = bannerImageToken(bannerId, key);
  if (!expected || !token || token.length > 200) return false;
  const [a, b] = [Buffer.from(expected), Buffer.from(token)];
  return a.length === b.length && timingSafeEqual(a, b);
}
