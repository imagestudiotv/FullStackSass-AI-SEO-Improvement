import {
  ACHIEVEMENTS,
  FOUNDING_PERIOD_ENDS,
  PROFILE_ABOUT_MIN,
  REWARD_MILESTONES,
  RP_LEVELS,
  VERIFY_META_NAME,
  type AchievementStat,
  type MilestoneId,
} from "./engage-config";

/**
 * The engagement wave's rules, pure (docs/network.md): levels, streaks
 * across UTC days, the validated-referral rule, achievements, milestone
 * states, poll results and the ownership-proof checks. The server modules
 * and the pages call these; engage.test.ts tests them.
 */

/* ------------------------------------------------------------------------- */
/* Levels                                                                     */
/* ------------------------------------------------------------------------- */

export type RpLevelState = {
  index: number;
  level: (typeof RP_LEVELS)[number];
  next: (typeof RP_LEVELS)[number] | null;
  total: number;
  /** 0-100 towards the next level; 100 at the highest. */
  progress: number;
  /** Reputation still needed for the next level; 0 at the highest. */
  toNext: number;
};

/** The level a total reaches (design rpLevel); negative totals count as 0. */
export function rpLevel(total: number): RpLevelState {
  const clean = Math.max(0, Math.floor(Number(total) || 0));
  let index = 0;
  RP_LEVELS.forEach((level, i) => {
    if (clean >= level.min) index = i;
  });
  const level = RP_LEVELS[index];
  const next = RP_LEVELS[index + 1] ?? null;
  const progress = next ? Math.max(0, Math.min(100, ((clean - level.min) / (next.min - level.min)) * 100)) : 100;
  return { index, level, next, total: clean, progress, toNext: next ? next.min - clean : 0 };
}

/* ------------------------------------------------------------------------- */
/* Streaks (UTC days)                                                         */
/* ------------------------------------------------------------------------- */

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** A UTC day ("2026-12-04") of an instant. */
export function dayOf(at: Date): string {
  return at.toISOString().slice(0, 10);
}

/** The UTC day `offset` days from `day`. */
export function shiftDay(day: string, offset: number): string {
  return dayOf(new Date(Date.parse(`${day}T00:00:00Z`) + offset * DAY_MS));
}

export type StreakStats = {
  /** Consecutive qualifying days ending today, or yesterday when today has none yet. */
  current: number;
  /** The longest run ever. */
  best: number;
  today: string;
  /** Today already counts. */
  active: boolean;
};

/**
 * The streak from the UTC days that had a qualifying activity (design
 * streakStats): a run of consecutive days; the current run survives until
 * the end of the day after its last day ("Missing a day resets the current
 * streak").
 */
export function streakStats(days: Iterable<string>, now: Date): StreakStats {
  const today = dayOf(now);
  const sorted = [...new Set([...days].filter((day) => DAY_RE.test(day) && day <= today))].sort();
  let best = 0;
  let run = 0;
  let last = "";
  for (const day of sorted) {
    run = last && shiftDay(last, 1) === day ? run + 1 : 1;
    best = Math.max(best, run);
    last = day;
  }
  const alive = last === today || last === shiftDay(today, -1);
  return { current: alive ? run : 0, best, today, active: last === today };
}

/* ------------------------------------------------------------------------- */
/* Referrals                                                                  */
/* ------------------------------------------------------------------------- */

export type ReferralOutcome = "valid" | "pending" | "self";

/**
 * A referral is validated when the referred account verified its email AND
 * added a website (decisions 2026-12-04). Someone in the referrer's own
 * workspace never counts.
 */
export function referralOutcome(facts: { emailVerified: boolean; hasWebsite: boolean; sameWorkspace: boolean }): ReferralOutcome {
  if (facts.sameWorkspace) return "self";
  return facts.emailVerified && facts.hasWebsite ? "valid" : "pending";
}

/** The referral cookie's value: "<profile id>.<unix seconds>". */
export function parseNetworkRefCookie(value: string | null | undefined): { profileId: string; clickedAt: Date } | null {
  const match = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.(\d{1,12})$/i.exec(String(value ?? "").trim());
  if (!match) return null;
  return { profileId: match[1].toLowerCase(), clickedAt: new Date(Number(match[2]) * 1000) };
}

/* ------------------------------------------------------------------------- */
/* Profile completion and achievements                                        */
/* ------------------------------------------------------------------------- */

/** Design rpComplete: name, category, country, tagline and an About of 20+ characters. */
export function profileComplete(profile: { businessName?: string | null; category?: string | null; country?: string | null; description?: string | null; about?: string | null }): boolean {
  return Boolean(
    profile.businessName?.trim() &&
      profile.category?.trim() &&
      profile.country?.trim() &&
      profile.description?.trim() &&
      (profile.about ?? "").trim().length >= PROFILE_ABOUT_MIN,
  );
}

export type ProfileStats = {
  createdAt: Date;
  verified: boolean;
  complete: boolean;
  firstPost: boolean;
  rp: number;
  followers: number;
  following: number;
  helpful: number;
  replies: number;
  comments: number;
  postUpvotes: number;
  posts: number;
  referrals: number;
  /** All-time profile views and website clicks (club_profile_stats): the Visibility achievements. */
  views: number;
  clicks: number;
  /** Completed collaborations and weekly editorial awards (club_rp_events kinds). */
  collaborations: number;
  weekly: number;
  /** Feedback received on the profile from other members (lib/club/feedback.ts countFeedbackReceived). */
  feedback: number;
};

export type Achievement = (typeof ACHIEVEMENTS)[number] & { progress: number; earned: boolean };

function statValue(stats: ProfileStats, stat: AchievementStat): number {
  switch (stat) {
    case "early":
      return stats.createdAt.getTime() < FOUNDING_PERIOD_ENDS.getTime() ? 1 : 0;
    case "verified":
      return stats.verified ? 1 : 0;
    case "complete":
      return stats.complete ? 1 : 0;
    case "firstPost":
      return stats.firstPost ? 1 : 0;
    default:
      return Math.max(0, Number(stats[stat]) || 0);
  }
}

/** Every achievement with its progress (design rpBadges), from real counts. */
export function achievementsFor(stats: ProfileStats): Achievement[] {
  return ACHIEVEMENTS.map((achievement) => {
    const progress = statValue(stats, achievement.stat);
    return { ...achievement, progress, earned: progress >= achievement.target };
  });
}

/* ------------------------------------------------------------------------- */
/* Milestones                                                                 */
/* ------------------------------------------------------------------------- */

export type MilestoneState = { id: MilestoneId; current: number; target: number; claimed: boolean; ready: boolean; blocked: boolean };

/**
 * Each milestone's progress: best streak or validated referrals, claimed
 * once. The Network Pro reward (7 days of Pro for 5 referrals) is blocked
 * while the profile already has Pro (design milestoneStatus: "Available
 * when on Free"); it stays claimable for later.
 */
export function milestoneStates(facts: { bestStreak: number; referrals: number; claimed: Iterable<string>; pro?: boolean }): MilestoneState[] {
  const claimed = new Set(facts.claimed);
  return REWARD_MILESTONES.map((milestone) => {
    const current = milestone.basis === "referrals" ? facts.referrals : facts.bestStreak;
    const isClaimed = claimed.has(milestone.id);
    const blocked = milestone.grant.kind === "pro_trial_days" && Boolean(facts.pro) && !isClaimed;
    return { id: milestone.id, current, target: milestone.target, claimed: isClaimed, ready: !isClaimed && current >= milestone.target, blocked };
  });
}

/* ------------------------------------------------------------------------- */
/* Polls                                                                      */
/* ------------------------------------------------------------------------- */

/** Clean poll options: trimmed, non-empty, unique (case-insensitive); null when fewer than `min` or more than `max`. */
export function cleanPollOptions(raw: unknown, limits: { min: number; max: number; length: number }): string[] | null {
  if (!Array.isArray(raw)) return null;
  const seen = new Set<string>();
  const options: string[] = [];
  for (const value of raw) {
    const text = String(value ?? "").replace(/\s+/g, " ").trim();
    if (!text) continue;
    if (text.length > limits.length) return null;
    if (seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    options.push(text);
  }
  return options.length >= limits.min && options.length <= limits.max ? options : null;
}

/** Each option's share, rounded (design pollCard). */
export function pollPercentages(counts: number[]): number[] {
  const total = counts.reduce((sum, n) => sum + n, 0);
  return counts.map((n) => (total ? Math.round((n * 100) / total) : 0));
}

/* ------------------------------------------------------------------------- */
/* Domain ownership                                                           */
/* ------------------------------------------------------------------------- */

/** The domain a website is verified for: its host, lowercase, without "www.". */
export function verificationDomain(url: string | null | undefined): string | null {
  try {
    const host = new URL(String(url ?? "")).hostname.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
    return host.includes(".") ? host : null;
  } catch {
    return null;
  }
}

/** A DNS TXT answer (each record is its chunks) holds the token. */
export function txtHasToken(records: string[][], token: string): boolean {
  return records.some((chunks) => chunks.join("").trim() === token);
}

/** The homepage has <meta name="repget-verification" content="token"> (either attribute order). */
export function metaHasToken(html: string, token: string): boolean {
  const head = String(html ?? "").slice(0, 500_000);
  for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
    const name = /\bname\s*=\s*["']?([^"'\s>]+)/i.exec(tag)?.[1];
    const content = /\bcontent\s*=\s*["']([^"']*)["']/i.exec(tag)?.[1] ?? /\bcontent\s*=\s*([^\s>]+)/i.exec(tag)?.[1];
    if (name?.toLowerCase() === VERIFY_META_NAME && content?.trim() === token) return true;
  }
  return false;
}

/** The verification file's text is the token (whitespace around it ignored). */
export function fileHasToken(text: string, token: string): boolean {
  return String(text ?? "").trim() === token;
}

/**
 * A thread without the comments deleted on this page (15 Dec 2026: Delete left the comment on
 * screen until a reload). Their replies stay and become roots, as the server lists them.
 */
export function withoutDeleted<T extends { id: string }>(comments: T[], deleted: ReadonlySet<string>): T[] {
  return deleted.size === 0 ? comments : comments.filter((comment) => !deleted.has(comment.id));
}
