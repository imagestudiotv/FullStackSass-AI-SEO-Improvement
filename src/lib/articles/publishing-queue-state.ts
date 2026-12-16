import { isLiveOnSite as live } from "./live-state";

/**
 * The publishing centre's one vocabulary (client, 2026-12-04, design
 * repget-publishing-experience-v2.html): "No one is posting articles because
 * they don't understand ... where to find it." Every surface that says how many
 * articles wait for the customer - the dashboard card, the reminder, the
 * Planned Articles banner, its filters and calendar tags, the menu count -
 * reads its states from here, so no two of them can disagree.
 *
 * Pure: no database, safe in client components. The read is
 * publishing-queue.ts.
 *
 *  - approved  "Ready to publish": finished and approved by the RepGet team (or
 *              ready under the two-step flow). Publish now sends it.
 *  - review    "Ready to review": written, the customer's to read and publish.
 *  - warning   "Needs attention": sources to check, or the writing failed.
 *  - scheduled "Scheduled": reserved; nothing produces it today (an approved
 *              article waiting for its day is still the customer's to publish
 *              now, so it is "approved", not this).
 *  - published "Published": live on the website.
 *  - writing   "Writing": being written, or with the RepGet team.
 *  - planned   "Planned": a topic on the plan, not written yet.
 */
export const QUEUE_STATES = ["approved", "review", "warning", "scheduled", "published", "planned", "writing"] as const;
export type QueueState = (typeof QUEUE_STATES)[number];

/** Actionable first, then by how finished. The order lists and day panels sort by. */
export const QUEUE_PRIORITY: Record<QueueState, number> = {
  approved: 0,
  review: 1,
  warning: 2,
  scheduled: 3,
  published: 4,
  writing: 5,
  planned: 6,
};

/** What the customer can act on now: the number the banner, reminder and menu show. */
export const READY_STATES: readonly QueueState[] = ["approved", "review"];

export type QueueCounts = Record<QueueState, number>;

export function emptyCounts(): QueueCounts {
  return { approved: 0, review: 0, warning: 0, scheduled: 0, published: 0, planned: 0, writing: 0 };
}

export function readyCount(counts: QueueCounts): number {
  return counts.approved + counts.review;
}

/** The facts one article row gives; see publishing-queue.ts for where each comes from. */
export type QueueFacts = {
  status: string;
  reviewStatus: string | null;
  publishedUrl: string | null;
  firstLiveAt: Date | null;
  /** RepGet's own later delivery took the post offline (takenOfflineSql). */
  takenOffline?: boolean;
  /** Sources the customer must check first (flow off only). */
  researchHeld: boolean;
  twoStep: boolean;
  /** Held from the customer under the two-step flow (heldFromCustomerSql). */
  held: boolean;
  /** Held, but with an approved revision the customer has. */
  hasStored: boolean;
};


/**
 * One article's state. Mirrors the dashboard's TodaysArticle rule
 * (lib/dashboard/overview.ts) and listArticles, folded into the design's seven
 * words.
 */
export function queueStateOf(row: QueueFacts): QueueState {
  // Held with an approved revision: the customer has that one, finished or live.
  if (row.held && row.hasStored) return live(row) ? "published" : "approved";
  if (live(row)) return "published";
  if (row.status === "generating" || row.status === "queued") return "writing";
  if (row.status === "failed") return "warning";
  // With the RepGet team: nothing for the customer to do yet.
  if (row.held) return "writing";
  if (row.twoStep && row.reviewStatus === "approved") return "approved";
  if (row.researchHeld && !row.twoStep) return "warning";
  if (row.reviewStatus === "pending") return "writing";
  if (row.reviewStatus === "approved") return "approved";
  return "review";
}

/** One article in the queue, as the cards and lists draw it. */
export type QueueArticle = {
  id: string;
  title: string;
  state: QueueState;
  /** YYYY-MM-DD (UTC) of the planned day, or null. */
  plannedDay: string | null;
  volume: number | null;
  /** ISO time it became the customer's to publish: approved by the team, else written. */
  readyAt?: string | null;
};

export type PublishingQueue = {
  counts: QueueCounts;
  /** approved + review. */
  ready: number;
  /** Written articles (everything but planned). */
  written: number;
  /** Actionable articles, ready to publish first, then by planned day. */
  next: QueueArticle[];
  /** Every article's state, by article id, for calendars and lists. */
  byArticle: Record<string, QueueState>;
};

export function sortQueue(a: QueueArticle, b: QueueArticle): number {
  return (
    QUEUE_PRIORITY[a.state] - QUEUE_PRIORITY[b.state] ||
    (a.plannedDay ?? "9999").localeCompare(b.plannedDay ?? "9999") ||
    a.id.localeCompare(b.id)
  );
}
