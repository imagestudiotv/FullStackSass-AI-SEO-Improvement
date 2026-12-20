/**
 * The Network's points (Daniel, 19 December 2026; docs/points.md): every
 * amount in one place. Pure, so the box, the server and the tests read the
 * same numbers.
 *
 * Points buy one thing: Grow for a period (REWARDS). They are not credits,
 * cannot be bought, given away or turned back into anything.
 */

/** platform_controls key: the Network's plan choice at sign-up, the points and the locked dashboard. OFF by default. */
export const POINTS_CONTROL_KEY = "network_points";

export const POINT_KINDS = ["visit", "support", "contribute", "share", "invite", "redeem"] as const;
export type PointKind = (typeof POINT_KINDS)[number];

/** Coming back on consecutive UTC days: day 1 to day 7, then it starts again. A missed day starts again too. */
export const VISIT_POINTS = [1, 2, 3, 4, 5, 6, 15] as const;

/** Once a UTC day each. */
export const SUPPORT_POINTS = 2;
/** Different other businesses to upvote or follow for the day's task. */
export const SUPPORT_TARGET = 5;
export const CONTRIBUTE_POINTS = 3;
export const SHARE_POINTS = 2;

export const DAILY_TASKS = ["support", "contribute", "share"] as const;
export type DailyTask = (typeof DAILY_TASKS)[number];
export const TASK_POINTS: Record<DailyTask, number> = { support: SUPPORT_POINTS, contribute: CONTRIBUTE_POINTS, share: SHARE_POINTS };

/** A business that joined through the member's link with a real website. */
export const INVITE_POINTS = 30;
/** An invitation counts until this many days after its account was made: a website added much later is not looked for. */
export const INVITE_WINDOW_DAYS = 30;

export const REWARDS = [
  { id: "week", points: 250, days: 7 },
  { id: "month", points: 800, days: 30 },
] as const;
export type RewardId = (typeof REWARDS)[number]["id"];

/** A post or comment shorter than this says nothing yet. */
export const CONTRIBUTION_MIN_LENGTH = 20;

/** The browser event after a gesture that may have earned: the box reads its numbers again. */
export const POINTS_CHANGED_EVENT = "repget:points";

/** Opens the "What Pro gives" popup. */
export const BENEFITS_EVENT = "repget:pro-benefits";
