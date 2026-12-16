import { describe, expect, it } from "vitest";

import {
  emptyCounts,
  QUEUE_STATES,
  queueStateOf,
  READY_STATES,
  readyCount,
  sortQueue,
  type QueueArticle,
  type QueueFacts,
} from "@/lib/articles/publishing-queue-state";

/**
 * The publishing centre's one vocabulary (client, 2026-12-04): every surface
 * that counts what waits for the customer reads it from queueStateOf, so each
 * case below is a promise the dashboard card, reminder and banner all keep.
 */

/** A plain written draft, flow off, nothing held: the customer's to read and publish. */
const facts = (over: Partial<QueueFacts> = {}): QueueFacts => ({
  status: "draft",
  reviewStatus: null,
  publishedUrl: null,
  firstLiveAt: null,
  researchHeld: false,
  twoStep: false,
  held: false,
  hasStored: false,
  ...over,
});

const LIVE_URL = "https://site.test/post";
const WENT_LIVE = new Date("2026-11-30T10:00:00Z");

describe("queueStateOf", () => {
  it("a draft the RepGet team approved, waiting for its planned day with the flow off: ready to publish", () => {
    // The ticket's case: "CMS draft on the planned day", approved before that day. Publish now sends it.
    expect(queueStateOf(facts({ reviewStatus: "approved" }))).toBe("approved");
  });

  it("approved under the two-step flow: ready to publish", () => {
    expect(queueStateOf(facts({ twoStep: true, reviewStatus: "approved" }))).toBe("approved");
  });

  it("with the RepGet team: writing, flow on (held) or off (pending)", () => {
    expect(queueStateOf(facts({ twoStep: true, reviewStatus: "pending", held: true }))).toBe("writing");
    expect(queueStateOf(facts({ reviewStatus: "pending" }))).toBe("writing");
    // An approved row changed since the approval is held again: the team's, not the customer's.
    expect(queueStateOf(facts({ twoStep: true, reviewStatus: "approved", held: true }))).toBe("writing");
  });

  it("held with an approved revision the customer has: ready to publish until it is live, then published", () => {
    const held = { twoStep: true, reviewStatus: "pending", held: true, hasStored: true };
    expect(queueStateOf(facts(held))).toBe("approved");
    expect(queueStateOf(facts({ ...held, status: "published", publishedUrl: LIVE_URL, firstLiveAt: WENT_LIVE }))).toBe("published");
    // Sent to WordPress as a draft only: not live, so still the customer's to publish.
    expect(queueStateOf(facts({ ...held, publishedUrl: LIVE_URL }))).toBe("approved");
  });

  it("sources to check with the flow off: needs attention (the team's approval does not cover them there)", () => {
    expect(queueStateOf(facts({ researchHeld: true }))).toBe("warning");
    expect(queueStateOf(facts({ researchHeld: true, reviewStatus: "approved" }))).toBe("warning");
    // Under the flow the team's approval covers the sources: nothing for the customer to check.
    expect(queueStateOf(facts({ researchHeld: true, twoStep: true, reviewStatus: "approved" }))).toBe("approved");
  });

  it("the writing failed: needs attention", () => {
    expect(queueStateOf(facts({ status: "failed" }))).toBe("warning");
    expect(queueStateOf(facts({ status: "failed", twoStep: true }))).toBe("warning");
  });

  it("a draft its owner published on the website is published; one RepGet's later delivery took offline is not", () => {
    expect(queueStateOf(facts({ publishedUrl: LIVE_URL, firstLiveAt: WENT_LIVE }))).toBe("published");
    expect(queueStateOf(facts({ publishedUrl: LIVE_URL, firstLiveAt: WENT_LIVE, takenOffline: true }))).not.toBe("published");
    expect(queueStateOf(facts({ publishedUrl: LIVE_URL }))).not.toBe("published");
  });

  it("being written: writing", () => {
    expect(queueStateOf(facts({ status: "generating" }))).toBe("writing");
    expect(queueStateOf(facts({ status: "queued" }))).toBe("writing");
    expect(queueStateOf(facts({ status: "queued", twoStep: true, held: true }))).toBe("writing");
  });

  it("a plain written draft: ready to review", () => {
    expect(queueStateOf(facts())).toBe("review");
  });

  it("live on the website: published, whatever the row's status says", () => {
    expect(queueStateOf(facts({ status: "published", publishedUrl: LIVE_URL, firstLiveAt: WENT_LIVE }))).toBe("published");
    expect(queueStateOf(facts({ status: "published" }))).toBe("published");
    // A rewrite of a live post reads "draft" on the row; firstLiveAt says it went live.
    expect(queueStateOf(facts({ publishedUrl: LIVE_URL, firstLiveAt: WENT_LIVE }))).toBe("published");
    expect(queueStateOf(facts({ publishedUrl: LIVE_URL, firstLiveAt: WENT_LIVE, reviewStatus: "approved" }))).toBe("published");
  });

  it("sent to WordPress as a draft (URL, never live): still the customer's to publish", () => {
    expect(queueStateOf(facts({ publishedUrl: LIVE_URL }))).toBe("review");
    expect(queueStateOf(facts({ publishedUrl: LIVE_URL, reviewStatus: "approved" }))).toBe("approved");
    expect(queueStateOf(facts({ publishedUrl: LIVE_URL, reviewStatus: "approved", twoStep: true }))).toBe("approved");
  });

  it("never produces 'scheduled' or 'planned': those come from elsewhere (reserved, and calendar items)", () => {
    const seen = new Set<string>();
    for (const status of ["draft", "published", "failed", "generating", "queued"])
      for (const reviewStatus of [null, "pending", "approved"])
        for (const publishedUrl of [null, LIVE_URL])
          for (const firstLiveAt of [null, WENT_LIVE])
            for (const flags of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15])
              seen.add(
                queueStateOf({
                  status, reviewStatus, publishedUrl, firstLiveAt,
                  researchHeld: Boolean(flags & 1), twoStep: Boolean(flags & 2), held: Boolean(flags & 4), hasStored: Boolean(flags & 8),
                }),
              );
    expect([...seen].sort()).toEqual(["approved", "published", "review", "warning", "writing"]);
  });
});

describe("readyCount and the ready states", () => {
  it("counts what the customer can act on now: ready to publish plus ready to review", () => {
    expect(READY_STATES).toEqual(["approved", "review"]);
    const counts = { ...emptyCounts(), approved: 2, review: 3, warning: 4, scheduled: 1, published: 7, planned: 9, writing: 5 };
    expect(readyCount(counts)).toBe(5);
    expect(readyCount(emptyCounts())).toBe(0);
  });

  it("emptyCounts has every state at zero", () => {
    expect(Object.keys(emptyCounts()).sort()).toEqual([...QUEUE_STATES].sort());
    expect(Object.values(emptyCounts()).every((count) => count === 0)).toBe(true);
  });
});

describe("sortQueue", () => {
  const item = (id: string, state: QueueArticle["state"], plannedDay: string | null): QueueArticle => ({ id, title: id, state, plannedDay, volume: null });

  it("ready to publish first, then by how finished; within a state by planned day, undated last, then by id", () => {
    const list = [
      item("p", "planned", "2026-12-01"),
      item("w", "writing", "2026-12-01"),
      item("r-late", "review", "2026-12-20"),
      item("a-none", "approved", null),
      item("pub", "published", "2026-11-01"),
      item("a-late", "approved", "2026-12-10"),
      item("warn", "warning", "2026-12-02"),
      item("r-early", "review", "2026-12-05"),
      item("a-early-b", "approved", "2026-12-03"),
      item("a-early-a", "approved", "2026-12-03"),
      item("s", "scheduled", "2026-12-04"),
    ];
    expect(list.sort(sortQueue).map((entry) => entry.id)).toEqual([
      "a-early-a", "a-early-b", "a-late", "a-none",
      "r-early", "r-late",
      "warn", "s", "pub", "w", "p",
    ]);
  });
});
