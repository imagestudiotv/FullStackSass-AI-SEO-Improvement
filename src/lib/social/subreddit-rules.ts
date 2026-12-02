/**
 * A subreddit's own rules, read before RepGet suggests a reply there
 * (Previous ticket leftovers, 2026-12-02: "Reddit subreddit rules").
 *
 * Until now a community was judged by its name only (lib/social/mention.ts
 * NO_PROMOTION_SUBREDDITS): the discussions come from Google, not from
 * Reddit. Each subreddit publishes its rules at the public, read-only
 * address /r/<name>/about/rules.json (the same list its sidebar shows); it
 * is read once per subreddit per suggestion run, with a descriptive
 * User-Agent as Reddit's API rules ask, a short timeout and a small size cap.
 *
 * What the rules decide (suggest.ts):
 *  - a subreddit whose rules forbid self-promotion or advertising, links, or
 *    AI-written posts and comments gets no suggested reply at all - a reply
 *    from a business's account, written with RepGet, is what those rules
 *    remove, and the ban falls on the customer;
 *  - otherwise its rules' titles go to the writer with the discussion, so a
 *    reply also respects the rest ("no medical advice", "English only").
 * When the rules cannot be read (Reddit refuses, times out, the subreddit is
 * private), nothing is assumed: the name-based judgement stays as before.
 *
 * No secrets, no account: nothing is posted or changed on Reddit here.
 */

export type SubredditRules = {
  /** The subreddit's name as given, without "r/". */
  name: string;
  /** The rules' short titles, in order (at most MAX_RULES). */
  rules: string[];
  forbidsPromotion: boolean;
  forbidsLinks: boolean;
  forbidsAi: boolean;
};

export type RulesFetch = (url: string, init: RequestInit) => Promise<Response>;

const MAX_RULES = 15;
const TIMEOUT_MS = 6_000;
const MAX_BYTES = 200_000;
/** A descriptive User-Agent, as Reddit's API rules ask of every client. */
export const REDDIT_USER_AGENT = "web:repget-social:1.0 (subreddit rules check)";

const PROMOTION = /self[\s-]?promo|promot(?:e|ion|ing|ional)|advertis|solicit|no\s+(?:business|commercial|company|vendor|brand)|shill|affiliate|referral\s+links?|sell(?:ing)?\s+(?:your|services|products)/i;
const LINKS = /\bno\s+(?:external\s+)?links?\b|links?\s+(?:are\s+)?(?:not\s+allowed|prohibited|forbidden|banned|removed)|do\s*n[o']t\s+(?:post|share|include)\s+(?:external\s+)?links?|no\s+urls?\b/i;
const AI = /\bai[\s-]?(?:generated|written|content|art|posts?|comments?|answers?)\b|\bno\s+ai\b|chat\s?gpt|\bllms?\b|written\s+by\s+(?:an?\s+)?ai\b|\bbots?\b/i;

const VALID_NAME = /^[A-Za-z0-9_]{2,21}$/;

/** Reads what a set of rules forbids. Pure. */
export function classifyRules(name: string, rules: { short_name?: unknown; description?: unknown }[]): SubredditRules {
  const texts = rules.map((rule) => `${typeof rule.short_name === "string" ? rule.short_name : ""}\n${typeof rule.description === "string" ? rule.description : ""}`);
  const any = (pattern: RegExp) => texts.some((text) => pattern.test(text));
  return {
    name,
    rules: rules
      .map((rule) => (typeof rule.short_name === "string" ? rule.short_name.replace(/\s+/g, " ").trim().slice(0, 120) : ""))
      .filter(Boolean)
      .slice(0, MAX_RULES),
    forbidsPromotion: any(PROMOTION),
    forbidsLinks: any(LINKS),
    forbidsAi: any(AI),
  };
}

/** Whether RepGet should suggest no reply in this subreddit at all. */
export function skipsReplies(rules: SubredditRules | null): boolean {
  return Boolean(rules && (rules.forbidsPromotion || rules.forbidsLinks || rules.forbidsAi));
}

/** One subreddit's rules from its public rules address; null when they cannot be read. Never throws. */
export async function fetchSubredditRules(name: string, http: RulesFetch = fetch): Promise<SubredditRules | null> {
  if (!VALID_NAME.test(name)) return null;
  try {
    const response = await http(`https://www.reddit.com/r/${name}/about/rules.json`, {
      headers: { "User-Agent": REDDIT_USER_AGENT, Accept: "application/json" },
      redirect: "error",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok || !/json/i.test(response.headers.get("content-type") ?? "")) return null;
    const text = await response.text();
    if (text.length > MAX_BYTES) return null;
    const body = JSON.parse(text) as { rules?: unknown };
    if (!Array.isArray(body?.rules)) return null;
    return classifyRules(name, body.rules as { short_name?: unknown; description?: unknown }[]);
  } catch {
    return null;
  }
}

/**
 * The rules of each subreddit named, read at most once each and a few at a
 * time, by lower-case name. A subreddit whose rules could not be read maps
 * to null.
 */
export async function rulesForSubreddits(
  names: readonly string[],
  read: (name: string) => Promise<SubredditRules | null> = (name) => fetchSubredditRules(name),
  limit = 10,
): Promise<Map<string, SubredditRules | null>> {
  const distinct = [...new Map(names.filter((name) => VALID_NAME.test(name)).map((name) => [name.toLowerCase(), name])).values()].slice(0, limit);
  const out = new Map<string, SubredditRules | null>();
  let next = 0;
  const worker = async () => {
    while (next < distinct.length) {
      const name = distinct[next++];
      out.set(name.toLowerCase(), await read(name).catch(() => null));
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return out;
}
