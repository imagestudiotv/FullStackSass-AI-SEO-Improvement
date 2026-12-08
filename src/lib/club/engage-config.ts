/**
 * The Network's engagement numbers in one place (docs/network.md, "Wave 2:
 * engagement"), from the design repget-network-rewards-edition.html
 * (RP_LEVELS, rpTaskList, REWARD_TASKS, REWARD_MILESTONES, rpBadges,
 * networkChallenges). Pure: the pages, the actions, the jobs and the tests
 * read these, so changing an amount or a cap is a one-line change here.
 *
 * Reputation (RP) is a non-spendable contribution ledger, separate from the
 * promo-credit wallet; it is never bought, never spent, and never guarantees
 * a followed backlink.
 */

/** The five levels (design RP_LEVELS): threshold and colours. Names and descriptions are copy (lib/i18n/network-engage.ts). */
export const RP_LEVELS = [
  { key: "newcomer", min: 0, color: "#758394", light: "#e5edf5", dark: "#435367", mark: "sprout" },
  { key: "contributor", min: 500, color: "#15956d", light: "#c3f5dc", dark: "#07654a", mark: "bolt" },
  { key: "established", min: 2000, color: "#4276de", light: "#d7e8ff", dark: "#244b9e", mark: "star" },
  { key: "advanced", min: 5000, color: "#8b5bd3", light: "#eadbff", dark: "#51309a", mark: "diamond" },
  { key: "elite", min: 15000, color: "#d49b31", light: "#fff1ba", dark: "#96601b", mark: "crown" },
] as const;

export type RpLevelKey = (typeof RP_LEVELS)[number]["key"];

/**
 * What earns reputation (design rpTaskList) and how much. `daily` caps how
 * many such awards one profile receives per UTC day (0 = no cap; the
 * one-time ones are capped by their event key instead).
 */
export const RP_AWARDS = {
  /** One-time: name, category, country, tagline and an About of 20+ characters. */
  profile_complete: { amount: 50, daily: 0 },
  /** One-time: a successful ownership check (DNS TXT, meta tag or file). */
  domain_verified: { amount: 100, daily: 0 },
  /** One-time: the first live post. */
  first_post: { amount: 20, daily: 0 },
  /** An upvote on one of the profile's posts from another member: at most 5 rewarded a day. */
  post_upvote: { amount: 5, daily: 5 },
  /** A comment endorsed as helpful (upvoted) by another member: at most 3 rewarded a day. */
  helpful: { amount: 10, daily: 3 },
  /** A validated referral (decisions: verified email AND a website added). */
  referral: { amount: 100, daily: 0 },
  /** A collaboration both profiles confirmed and reviewed (lib/club/collaborations.ts): once per pair of profiles (its event key). */
  collaboration: { amount: 150, daily: 0 },
  /** "Contributor of the week": an administrator's editorial award (Admin -> Growth Club), once per week. */
  weekly: { amount: 250, daily: 0 },
} as const;

export type RpReason = keyof typeof RP_AWARDS;

/** The ledger's kinds (club_rp_events.kind): what a row counts towards. */
export type RpKind = "milestone" | "vote" | "helpful" | "referral" | "collaboration" | "weekly";

export const RP_KIND: Record<RpReason, RpKind> = {
  profile_complete: "milestone",
  domain_verified: "milestone",
  first_post: "milestone",
  post_upvote: "vote",
  helpful: "helpful",
  referral: "referral",
  collaboration: "collaboration",
  weekly: "weekly",
};

/** A profile's "About" must be at least this long to count as complete (design rpComplete). */
export const PROFILE_ABOUT_MIN = 20;

/** Daily qualifying activities (design REWARD_TASKS): one of them makes the UTC day count for the streak. */
export const REWARD_TASKS = [
  { id: "contribution", icon: "file" },
  { id: "upvote", icon: "up" },
  { id: "helpful", icon: "heart" },
] as const;

export type RewardTask = (typeof REWARD_TASKS)[number]["id"];

/**
 * One-time milestone rewards (design REWARD_MILESTONES). Streak milestones
 * count the best streak; the referral one counts validated referrals. The
 * grants go through lib/club/promo-credits.ts and lib/club/pro-grants.ts.
 */
export const REWARD_MILESTONES = [
  { id: "streak-7", target: 7, basis: "streak", icon: "gift", tone: "green", grant: { kind: "promo_credits", amount: 5 } },
  { id: "streak-14", target: 14, basis: "streak", icon: "wallet", tone: "purple", grant: { kind: "promo_credits", amount: 10 } },
  { id: "streak-30", target: 30, basis: "streak", icon: "rocket", tone: "orange", grant: { kind: "profile_boost_hours", amount: 24 } },
  { id: "referral-5", target: 5, basis: "referrals", icon: "crown", tone: "purple", grant: { kind: "pro_trial_days", amount: 7 } },
] as const;

export type MilestoneId = (typeof REWARD_MILESTONES)[number]["id"];
export type GrantKind = "promo_credits" | "pro_trial_days" | "profile_boost_hours";

/** Promo credits for each validated referral (design: "5 credits + 100 Reputation for each validated referral"). */
export const REFERRAL_PROMO_CREDITS = 5;

/** The referral cookie set by /network/join/<handle>: "<profile id>.<unix seconds>", 30 days. */
export const NETWORK_REF_COOKIE = "repget_network_ref";
export const NETWORK_REF_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

/** The share link's path for a profile's invitations. */
export function invitePath(handle: string): string {
  return `/network/join/${handle}`;
}

/**
 * "Early Adopter" (design: "Join during the founding period"): a profile
 * created before this instant. A decision of this wave - change it here.
 */
export const FOUNDING_PERIOD_ENDS = new Date("2027-03-01T00:00:00Z");

/** Achievements (design rpBadges: all 30, in the design's order). Words: lib/i18n/network-engage.ts. */
export const ACHIEVEMENT_CATEGORIES = ["getting_started", "participation", "connections", "visibility", "reputation"] as const;
export type AchievementCategory = (typeof ACHIEVEMENT_CATEGORIES)[number];

export type AchievementStat =
  | "early"
  | "verified"
  | "complete"
  | "firstPost"
  | "rp"
  | "followers"
  | "following"
  | "helpful"
  | "replies"
  | "comments"
  | "postUpvotes"
  | "posts"
  | "referrals"
  | "views"
  | "clicks"
  | "collaborations"
  | "weekly"
  | "feedback";

export const ACHIEVEMENTS: readonly { id: string; icon: string; color: string; category: AchievementCategory; stat: AchievementStat; target: number }[] = [
  { id: "early-adopter", icon: "rocket", color: "#7664db", category: "getting_started", stat: "early", target: 1 },
  { id: "verified", icon: "shield", color: "#4076d6", category: "getting_started", stat: "verified", target: 1 },
  { id: "profile-complete", icon: "checkcircle", color: "#14966f", category: "getting_started", stat: "complete", target: 1 },
  { id: "first-publication", icon: "message", color: "#15956d", category: "participation", stat: "firstPost", target: 1 },
  { id: "rising-star", icon: "sparkle", color: "#c48b37", category: "reputation", stat: "rp", target: 500 },
  { id: "collaborator", icon: "handshake", color: "#397e9c", category: "connections", stat: "collaborations", target: 1 },
  { id: "connector", icon: "users", color: "#208a92", category: "connections", stat: "followers", target: 100 },
  { id: "community-voice", icon: "heart", color: "#c35a83", category: "participation", stat: "helpful", target: 3 },
  { id: "influential", icon: "gem", color: "#8b5bd3", category: "reputation", stat: "rp", target: 5000 },
  { id: "top-contributor", icon: "trophy", color: "#b98927", category: "participation", stat: "weekly", target: 1 },
  { id: "network-legend", icon: "crown", color: "#d47c30", category: "reputation", stat: "rp", target: 50000 },
  { id: "first-reply", icon: "messages", color: "#457abd", category: "participation", stat: "replies", target: 1 },
  { id: "conversation-starter", icon: "message", color: "#15956d", category: "participation", stat: "comments", target: 5 },
  { id: "discussion-builder", icon: "messages", color: "#7654d9", category: "participation", stat: "comments", target: 25 },
  { id: "first-applause", icon: "up", color: "#db8440", category: "participation", stat: "postUpvotes", target: 1 },
  { id: "getting-noticed", icon: "heart", color: "#da6c85", category: "participation", stat: "postUpvotes", target: 25 },
  { id: "community-favorite", icon: "award", color: "#bb7438", category: "participation", stat: "postUpvotes", target: 100 },
  { id: "audience-impact", icon: "trophy", color: "#b68d31", category: "participation", stat: "postUpvotes", target: 500 },
  { id: "first-follower", icon: "user", color: "#4f84bf", category: "connections", stat: "followers", target: 1 },
  { id: "growing-circle", icon: "users", color: "#2a8f80", category: "connections", stat: "followers", target: 50 },
  { id: "network-magnet", icon: "users", color: "#885dd0", category: "connections", stat: "followers", target: 500 },
  { id: "profile-discovery", icon: "eye", color: "#3f81d7", category: "visibility", stat: "views", target: 1000 },
  { id: "in-the-spotlight", icon: "eye", color: "#b68137", category: "visibility", stat: "views", target: 5000 },
  { id: "website-explorer", icon: "globe", color: "#169b82", category: "visibility", stat: "clicks", target: 50 },
  { id: "traffic-builder", icon: "chart", color: "#4774bb", category: "visibility", stat: "clicks", target: 100 },
  { id: "regular-publisher", icon: "file", color: "#6b69cf", category: "participation", stat: "posts", target: 5 },
  { id: "creative-momentum", icon: "bolt", color: "#df8641", category: "participation", stat: "posts", target: 15 },
  { id: "trusted-feedback", icon: "checkcircle", color: "#169b82", category: "connections", stat: "feedback", target: 3 },
  { id: "open-to-connect", icon: "handshake", color: "#4088a8", category: "connections", stat: "following", target: 5 },
  { id: "network-ambassador", icon: "gift", color: "#ba8637", category: "connections", stat: "referrals", target: 1 },
];

/** Challenges (design networkChallenges). Self-reported completion grants no reputation. */
export const CHALLENGES = [
  { id: "seven-day-sprint", icon: "target", days: 7 },
  { id: "landing-feedback", icon: "message", days: 3 },
  { id: "visibility-week", icon: "trending", days: 7 },
] as const;

export type ChallengeId = (typeof CHALLENGES)[number]["id"];

/** Comments: length, and how many one profile may write per UTC day (spam guard). */
export const COMMENT_MAX = 1200;
export const COMMENTS_PER_DAY = 50;
/** Comments shown per post on a list page. */
export const COMMENTS_SHOWN = 30;
/** A post's whole discussion: the /post/<id> page and a feed card's comments opened in place. */
export const DISCUSSION_COMMENTS = 500;

/** Polls (design composer): 2-6 options of up to 100 characters, a question of up to 300. */
export const POLL_MIN_OPTIONS = 2;
export const POLL_MAX_OPTIONS = 6;
export const POLL_OPTION_MAX = 100;
export const POLL_QUESTION_MAX = 300;

/** Notifications page size. */
export const NOTIFICATIONS_SHOWN = 60;

/** Domain verification: the meta tag's name and the file's path (design verifyModal). */
export const VERIFY_META_NAME = "repget-verification";
export const VERIFY_FILE_PATH = "/repget-verify.txt";
export const VERIFY_TOKEN_PREFIX = "repget-verify-";
/** A member may run the ownership or badge check at most once per this many seconds. */
export const VERIFY_COOLDOWN_SECONDS = 30;

/** The engagement wave's signed-in pages (dashboard shell, like /network/messages). */
export const ENGAGE_PATHS = {
  reputation: "/network/reputation",
  challenges: "/network/challenges",
  verify: "/network/verify",
  notifications: "/network/notifications",
  saved: "/network/saved",
} as const;

/** Collaborations (/network/collaborations): what the request and each review may hold, and how many requests one profile may send per UTC day. */
export const COLLAB_TITLE_MIN = 3;
export const COLLAB_TITLE_MAX = 160;
export const COLLAB_REVIEW_MIN = 20;
export const COLLAB_REVIEW_MAX = 600;
export const COLLAB_REQUESTS_PER_DAY = 10;
export const COLLAB_PATH = "/network/collaborations";

/** "Contributor of the week": the UTC Monday that starts the week of `at` ("2026-11-30"). */
export function awardWeek(at: Date): string {
  const day = Date.UTC(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate());
  const weekday = (new Date(day).getUTCDay() + 6) % 7;
  return new Date(day - weekday * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
