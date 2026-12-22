/**
 * The Network's numbers and keys in one place (docs/network.md). Pure: the
 * pages, the jobs and the tests all read these, so changing a limit or a
 * grace period is a one-line change here.
 */

/** Messages one profile may send per UTC day (Daniel, 2026-12-04). */
export const MESSAGES_PER_DAY = { free: 10, paid: 30 } as const;

/** Subscription statuses that count as a paid plan for the Network (same as the app's entitlement). */
export const PAID_STATUSES = ["active", "trialing", "past_due"] as const;

/** A paid plan's dofollow lasts this long past the period end, so a renewal webhook arriving late does not flip the link. */
export const PLAN_GRACE_DAYS = 3;

/** A badge found by the weekly check counts this long; the next check renews it. */
export const BADGE_GRACE_DAYS = 10;

/** platform_controls key: ON forces every link to nofollow (Admin -> Growth Club). A missing row is OFF. */
export const FORCE_NOFOLLOW_CONTROL_KEY = "network_force_nofollow";

/** platform_controls key: ON lets a post carry up to 10 photos (Daniel, 12 Dec 2026; Admin -> Growth Club). A missing row is OFF: one photo. */
export const MULTI_PHOTO_CONTROL_KEY = "network_multi_photo";

/**
 * An author may edit a post (every kind, a poll too while nobody has voted)
 * only this long after publishing it (Daniel, 22 Dec 2026: "posts can be
 * edited within 30 minutes, after this period clients can't edit posts
 * anymore"). lib/club/edit-window.ts.
 */
export const NETWORK_POST_EDIT_MINUTES = 30;

/** Team upvotes: each of at most this many active blog profiles upvotes a new profile once, one per day. */
export const TEAM_UPVOTERS = 3;

/**
 * A new profile gets no automatic (team) upvote before it is this old
 * (Daniel, 2026-12-08: "Users receive too quick the first automatic upvote -
 * wait for about 1 hour"). The hourly club-first-upvote job gives the first
 * one once a profile reaches it; club-daily gives the next ones.
 */
export const FIRST_UPVOTE_MIN_AGE_MS = 60 * 60 * 1000;

/**
 * The team profiles also follow every member profile and upvote every post,
 * each once ever, one per profile or post per UTC day (Daniel, 2026-12-19;
 * lib/club/team-gestures.ts). New profiles and posts get the first an hour
 * after they appear (the hourly job), the next ones from club-daily. What
 * existed before is caught up with a limited number per daily run.
 */
export const TEAM_FOLLOW = { newDays: 7, newPerRun: 300, catchUpPerRun: 50 } as const;
export const TEAM_POST_UPVOTE = { windowDays: 30, newDays: 3, newPerRun: 300, catchUpPerRun: 100 } as const;

/** New profiles the daily job also creates when the analysis event was missed: websites added in the last N days. */
export const RECENT_WEBSITE_DAYS = 3;

/** Feed page size, and an ad after every AD_EVERY posts. */
export const FEED_PAGE_SIZE = 20;
export const FEED_MAX = 200;
export const AD_EVERY = 5;
/** The feed's first ad comes after this many posts (Daniel, 2026-12-11), then every AD_EVERY. */
export const AD_FIRST = 3;

/** The posts an administrator puts first (Admin -> Growth Club, "Top posts"; lib/club/top-posts.ts): at most this many. */
export const TOP_POSTS_MAX = 10;
/** Where they are shown: true = first on the Community Feed ("For you", recommended order); false = nowhere, the choice is kept. */
export const TOP_POSTS_ON_FEED: boolean = true;

/** Directory page size ("Load more profiles" adds as many again; the design shows 9). */
export const DIRECTORY_PAGE_SIZE = 9;
export const DIRECTORY_MAX = 600;

/** Text limits (the database checks the same). */
export const POST_MAX = 3000;
export const MESSAGE_MAX = 2000;
export const NAME_MAX = 80;
export const DESCRIPTION_MAX = 240;
export const ABOUT_MAX = 1500;

/** Posts one profile may publish per UTC day (spam guard). */
export const POSTS_PER_DAY = 10;

/**
 * Profiles listed first in the directory whatever the order (client,
 * 2026-11-19, about /discover: "imagestudio website will be always first").
 */
export const PINNED_HANDLES: readonly string[] = ["image-studio"];

/** Handles no website may take: app and site paths, and words that read as official. */
export const RESERVED_HANDLES: ReadonlySet<string> = new Set([
  "admin",
  "administrator",
  "api",
  "app",
  "blog",
  "dashboard",
  "explore",
  "help",
  "me",
  "messages",
  "network",
  "official",
  "pricing",
  "profile",
  "root",
  "settings",
  "support",
  "system",
  "www",
]);

/** Inngest events (src/inngest/functions/club.ts). */
export const CLUB_BACKFILL_EVENT = "club/backfill.requested";
export const CLUB_ENSURE_EVENT = "club/profile.ensure";
