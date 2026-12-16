import { pauseKind } from "./pause";

/**
 * What a refusal is about (2026-12-16). Only a problem with the ACCOUNT
 * pauses its automatic posting:
 *
 *  - "account": the login, its permissions, or the account's own standing -
 *    an expired or revoked connection, a missing permission, a page it lost, a
 *    suspended, locked or limited account, spam. Every next post would be
 *    refused too, and trying daily is how accounts get banned (client,
 *    2026-10-29). It waits for the customer.
 *  - "quota": our own provider ran out (pause.ts); it starts again by itself.
 *  - "post": this one post - its picture's format or size, its length, a text
 *    said before - or a passing fault. The next post may be fine, so the
 *    account keeps posting; only this post is marked as failed.
 *
 * A reason nobody has written down here is the post's: one odd answer must
 * not switch a customer's account off.
 *
 * The codes and sentences are bundle.social's own list
 * (https://info.bundle.social/api-reference/errors.md). Pure: no database.
 */
export type RefusalKind = "account" | "quota" | "post";

export type RefusalDetail = {
  /** The HTTP status when bundle.social itself refused the request. */
  status?: number;
  /** Its machine-readable type ("RECONNECT_REQUIRED"). */
  type?: string | null;
  /** The network's normalized code on a post (errorsVerbose: "META:190", "HTTP:401"). */
  code?: string | null;
};

const ACCOUNT_CODES = [
  /^HTTP:401$/i,
  // Meta: the token (190), permissions (10, 200), a restricted account (25), blocked actions and limits (368, but 368:1404132 is the post's own text).
  /^META:(?:10|190|200|25)(?::|$)/i,
  /^META:368(?::(?!1404132)|$)/i,
  /^YT:(?:authError|authenticatedUserAccountSuspended|forbidden|unsupportedSupervisedAccount|youtubeSignupRequired)$/i,
  /^TW:(?:401|user-suspended)$/i,
  /^PIN:2$/i,
];

const ACCOUNT_WORDS = [
  /\breconnect/i,
  /\b(?:access |refresh |auth(?:entication|orization)? )?tokens?\b[^.]{0,60}\b(?:expired|invalid|revoked|belongs to a page)/i,
  /\b(?:expired|invalid|revoked)\b[^.]{0,30}\b(?:token|session|credentials|authori[sz]ation)\b/i,
  /\bvalidating access token\b/i,
  /\bauthori[sz]ation (?:has )?(?:expired|failed)\b/i,
  /\b(?:not authori[sz]ed|unauthori[sz]ed|has not authori[sz]ed)\b/i,
  /\bpermissions?\b/i,
  /\bnot permitted to perform\b/i,
  /\b(?:account|page|profile|channel)s?\b[^.]{0,50}\b(?:not connected|disconnected|not found|no longer (?:connected|available)|suspended|disabled|locked|banned|restricted|limited access|not accessible)\b/i,
  /\b(?:not connected|disconnected|suspended|banned|locked)\b[^.]{0,50}\b(?:account|page|profile|channel)\b/i,
  /\bno (?:connected )?(?:social )?account\b/i,
  /\blimited access to the site\b/i,
  /\bconfirm your identity\b|\bnot a confirmed user\b|\blog in to \S+ (?:to unlock|and follow)/i,
  /\bdoes not allow this account\b/i,
  /\btwo.?factor\b|\bmust be an administrator\b/i,
  /\bspam\b|\blimit how often you can post\b/i,
];

export function refusalKind(reason: string | null | undefined, detail: RefusalDetail = {}): RefusalKind {
  const text = reason ?? "";
  if (pauseKind(text) === "quota") return "quota";
  if (detail.type && /RECONNECT_REQUIRED$/.test(detail.type)) return "account";
  // RepGet's own key or team was refused ("invalid API key, or no access to that team or resource"): nothing about the customer's account.
  if (detail.status === 401 || (detail.status === 403 && /\b(?:team|organi[sz]ation|resource|api key)\b/i.test(text))) return "post";
  if (detail.code && ACCOUNT_CODES.some((pattern) => pattern.test(detail.code!))) return "account";
  return ACCOUNT_WORDS.some((pattern) => pattern.test(text)) ? "account" : "post";
}

/** Whether a refusal stops the account's automatic posting. */
export const pausesAccount = (kind: RefusalKind) => kind !== "post";

/**
 * A publish cut off before the network answered: "It may already be live, so
 * check the account before retrying" (errors.md, "Interrupted Publishes"). One
 * cut off while the files were still uploading published nothing.
 */
export function mayBeLive(code: string | null | undefined, reason: string | null | undefined): boolean {
  const text = reason ?? "";
  if (/nothing was published/i.test(text)) return false;
  return code === "PUBLISH:INTERRUPTED" || /\bmay already be live\b/i.test(text);
}
