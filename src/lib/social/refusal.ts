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
 * not switch a customer's account off. Three of them in a row do pause it, and
 * ask the customer to check it (countsAsRefusal below, streak.ts).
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
  /** The sentence bundle.social gives for people beside the network's own words (errorsVerbose.userFacingMessage). */
  userFacing?: string | null;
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

/** Who can be suspended: never "landing page", "web page", a tagged user, or something of theirs ("the user's music"). */
const WHO = String.raw`(?<!\b(?:landing|web|tagged) )\b(?:accounts?|users?|members?|creators?|profiles?|channels?|pages?|konto)\b(?!['’]s)`;
const STOPPED = "(?:suspended|banned|blocked|deactivated|disabled|locked|restricted|terminated|takedown|taken down|eingeschränkt|gesperrt|deaktiviert)";
const HOW = String.raw`(?:(?:temporarily|permanently|currently|now|also|already)\s+){0,2}`;

const ACCOUNT_WORDS = [
  /\breconnect/i,
  // Its standing: "User is suspended", "AccountTakedown", "spam_risk_user_banned_from_posting", "You have been temporarily blocked", "restricted account".
  new RegExp(String.raw`${WHO}\s+${STOPPED}\b`, "i"),
  new RegExp(String.raw`${WHO}(?:\s+\S+)?\s+(?:is|are|was|were|be|been|has been|have been|wurde|ist)\s+${HOW}${STOPPED}\b`, "i"),
  new RegExp(String.raw`\byou(?:['’]re| are| were| have been)\s+${HOW}${STOPPED}\b`, "i"),
  /\b(?:suspended|banned|blocked|deactivated|disabled|locked|restricted)\s+(?:(?:the|your|this)\s+)?(?:account|user|member|creator)\b/i,
  /\bwe restrict certain activity\b|\bwir schränken bestimmte\b/i,
  // Its login.
  /\btokens?\b[^.]{0,60}\b(?:expired|invalid|revoked|incorrect|belongs to a page)/i,
  /\b(?:expired|invalid|revoked)\b[^.]{0,30}\b(?:token|session|credentials|authentication|authori[sz]ation)\b/i,
  /\bvalidating access token\b/i,
  /\b(?:authori[sz]ation|authentication) (?:has |was |has been )?(?:expired|failed|revoked)\b/i,
  /\baccess\b(?:\s+\w+){0,3}\s+revoked\b/i,
  /\b(?:not authori[sz]ed|unauthori[sz]ed)\b(?!\s+to use\b)/i,
  // Its permissions, not those of a file or a song: ungranted or missing ones, and the ones to post at all.
  /\bpermissions?(?:\(s\))?\s[^.]{0,30}\b(?:be|been|not) granted\b/i,
  /\bmissing (?:\w+ )?permissions?:/i,
  /\bvalidate permissions?\b/i,
  /\bpermissions? to (?:post|publish|perform|act|manage|access (?:this|the|your) (?:account|page|profile|channel|organi[sz]ation))\b/i,
  /\b(?:accounts?|members?|users?|app|application)\b(?!['’]s)[^.]{0,40}\b(?:missing|lacks?|without|insufficient|needs?)\b[^.]{0,20}\bpermissions?\b/i,
  /\bnot permitted to perform\b/i,
  // Not there any more. A page only when it is plainly the account's own.
  /(?<!\b(?:landing|web|tagged) )\b(?:accounts?|profiles?|channels?|(?:facebook|linkedin|instagram|company|business|selected|connected|your) pages?)\b(?!['’]s)(?:\s+\S+){0,3}?\s+(?:not connected|disconnected|not found|no longer (?:connected|available)|limited access|not accessible)\b/i,
  /\b(?:not connected|disconnected)\b[^.]{0,50}\b(?:account|page|profile|channel)\b/i,
  /\bno (?:connected )?(?:social )?account\b/i,
  /\blimited access to the site\b/i,
  /\bconfirm your identity\b|\bnot a confirmed user\b|\blog in to \S+ (?:to unlock|and follow)/i,
  /\bdoes not allow this account\b/i,
  /\btwo.?factor\b|\bmust be an administrator\b/i,
  // Taken for spam, or for posting too much. ("Post contains spam links" is the post's own text.)
  /\bspam[ _]risk|\b(?:minimi[sz]e|protect\b[^.]{0,40}\bfrom) spam\b|\b(?:flagged|marked|reported|detected|identified) as spam\b/i,
  /\b(?:account|user|creator)\b[^.]{0,40}\bfor spam(?:ming)?\b/i,
  /\blimit how often you can post\b/i,
];

/**
 * A refusal of what was posted, recognised by its words: its format, size,
 * length or shape, a duplicate, its music, links or tags. The account has
 * nothing to do with it, however often it happens.
 */
const CONTENT_WORDS = [
  /\bduplicat/i,
  /\baspect\b/i,
  /\b(?:format|resolution|dimensions?|bitrate|duration|frame rate|codec|size|length|width|height)\b/i,
  /\btoo (?:large|big|small|long|short|wide|tall|many (?:tags|hashtags|mentions|characters|images|pictures|files))\b/i,
  /\b(?:longer|shorter|larger|bigger|smaller) than\b/i,
  /\bcharacters\b|\bhashtags?\b|\bmentions?\b|\btagged\b|\bthumbnail\b/i,
  /\bmusic\b|\bcopyright/i,
  /\bspam links?\b|\blanding page\b|\bfile permissions?\b|\bcrypto\b/i,
  /\b(?:invalid|empty|missing|required)\b[^.]{0,30}\b(?:title|caption|text|link|url|media|image|video)\b/i,
  /\bcontent policy\b/i,
];

/** A passing fault on the way, the network's or bundle.social's: nobody refused anything. */
const PASSING_WORDS = [
  /\btimed? ?out\b|\baborted\b|\bE(?:CONN\w+|AI_AGAIN|TIMEDOUT|PIPE)\b|\bsocket\b|\bnetwork error\b|\bINTERNAL_ERROR\b/i,
  /\bunexpected error\b|\bsomething went wrong\b|\btry again later\b|\bretry your request\b|\btemporarily unavailable\b|\btoo many requests\b/i,
  /\b(?:code|status code:?|http) ?5\d\d\b/i,
  /\bfetch(?:ed)?\b|\bunable to reach\b|\bpull failed\b|\bdid not return/i,
  /\bprocessing\b|\bdid not process\b|\bno (?:final|terminal) st/i,
];

/** The text as written, and with "AccountTakedown" and "spam_risk_user" read as words. */
const readings = (text: string) => [text, text.replace(/_/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2")];
const says = (patterns: RegExp[], text: string) => readings(text).some((reading) => patterns.some((pattern) => pattern.test(reading)));
const aboutContent = (text: string) => says(CONTENT_WORDS, text) || says(PASSING_WORDS, text);

/** RepGet's own key or team was refused ("invalid API key, or no access to that team"), or too many requests: nothing about the customer's account. */
const isOurs = (text: string, { status }: RefusalDetail) => status === 401 || status === 429 || (status === 403 && /\bapi key\b|\bteam\b/i.test(text));

export function refusalKind(reason: string | null | undefined, detail: RefusalDetail = {}): RefusalKind {
  const text = reason ?? "";
  if (pauseKind(text) === "quota") return "quota";
  if (detail.type && /RECONNECT_REQUIRED$/.test(detail.type)) return "account";
  if (isOurs(text, detail)) return "post";
  if (detail.code && ACCOUNT_CODES.some((pattern) => pattern.test(detail.code!))) return "account";
  if (says(ACCOUNT_WORDS, text)) return "account";
  // The sentence for people says it where the network's own words do not; not where those already say it is the content.
  return detail.userFacing && !aboutContent(text) && says(ACCOUNT_WORDS, detail.userFacing) ? "account" : "post";
}

/**
 * A refusal nobody can read: not the account's, nor plainly the post's
 * content, nor a passing fault, nor RepGet's own. One fails its post only;
 * several in a row are the account's after all (streak.ts).
 */
export function countsAsRefusal(reason: string | null | undefined, detail: RefusalDetail = {}): boolean {
  const text = reason ?? "";
  if (refusalKind(text, detail) !== "post" || isOurs(text, detail)) return false;
  return !aboutContent(text) && !(detail.userFacing && aboutContent(detail.userFacing));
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
