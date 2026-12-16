import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { adminAuditLog, pipelineEvents } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/** The same failure again and again reaches the team once a day; old records go. */

const state = vi.hoisted(() => ({ db: null as unknown, ok: true, sent: [] as { to: string; subject: string; text: string }[] }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/admin/guard", () => ({ adminEmails: () => ["team@repget.test"] }));
vi.mock("@/lib/email/send", () => ({
  sendEmail: vi.fn(async (email: { to: string; subject: string; text: string }) => {
    state.sent.push(email);
    return { ok: state.ok };
  }),
}));

import { alertRepeatedFailures, KEEP_EVENTS_DAYS, prunePipelineEvents, REPEATED_AFTER } from "./pipeline-watch";

const now = new Date();
const later = (hours: number) => new Date(now.getTime() + hours * 3_600_000);

let test: TestDb;
beforeAll(async () => { test = await createTestDb(); state.db = test.db; });
afterAll(async () => { await test.client.close(); });
beforeEach(async () => {
  await test.db.delete(pipelineEvents);
  await test.db.delete(adminAuditLog);
  state.sent.length = 0;
  state.ok = true;
});

const seed = (n: number, stage: string, code: string, level: string, createdAt = later(-1)) =>
  test.db.insert(pipelineEvents).values(Array.from({ length: n }, () => ({ stage, code, level, createdAt })));

describe("alertRepeatedFailures", () => {
  it("stays quiet under the threshold, for notes and for older events", async () => {
    await seed(REPEATED_AFTER.warning - 1, "media", "cover_failed", "warning");
    await seed(REPEATED_AFTER.error - 1, "delivery", "publish_job_given_up", "error");
    await seed(50, "checks", "article_held", "info");
    await seed(50, "links", "link_check_failed", "warning", later(-25));
    expect(await alertRepeatedFailures(now)).toEqual([]);
    expect(state.sent).toHaveLength(0);
  });

  it("sends one email for all of them, once a day for each", async () => {
    await seed(REPEATED_AFTER.warning, "media", "cover_failed", "warning");
    await seed(REPEATED_AFTER.error, "delivery", "publish_job_given_up", "error");
    expect(await alertRepeatedFailures(now)).toEqual(["delivery:publish_job_given_up", "media:cover_failed"]);
    expect(state.sent).toHaveLength(1);
    expect(state.sent[0].text).toContain(`media: cover failed - ${REPEATED_AFTER.warning} times`);
    // PGlite's now() is in this computer's time zone; production's is UTC.
    await test.db.update(adminAuditLog).set({ createdAt: now });

    await seed(REPEATED_AFTER.warning, "media", "cover_failed", "warning");
    expect(await alertRepeatedFailures(later(1))).toEqual([]);
    // Another one the same day is news; the first is told again only the next day, when it still repeats.
    await seed(REPEATED_AFTER.warning, "links", "link_check_failed", "warning", later(1));
    expect(await alertRepeatedFailures(later(2))).toEqual(["links:link_check_failed"]);
    await seed(REPEATED_AFTER.warning, "media", "cover_failed", "warning", later(24));
    expect(await alertRepeatedFailures(later(25))).toEqual(["media:cover_failed"]);
    expect(state.sent).toHaveLength(3);
  });

  it("records it only after a send was accepted, so a failed one is tried again", async () => {
    await seed(REPEATED_AFTER.error, "research", "sources_failed", "error");
    state.ok = false;
    expect(await alertRepeatedFailures(now)).toEqual([]);
    expect(await test.db.select().from(adminAuditLog)).toHaveLength(0);
    state.ok = true;
    expect(await alertRepeatedFailures(now)).toEqual(["research:sources_failed"]);
    expect(await test.db.select().from(adminAuditLog)).toMatchObject([{ actorEmail: "RepGet", targetId: "research:sources_failed", organizationId: null }]);
  });
});

describe("prunePipelineEvents", () => {
  it("deletes only what is older than the kept days, in batches", async () => {
    await seed(5, "media", "cover_failed", "warning", later(-24 * KEEP_EVENTS_DAYS - 1));
    await seed(2, "media", "cover_failed", "warning", later(-24 * KEEP_EVENTS_DAYS + 1));
    expect(await prunePipelineEvents(now, 2)).toBe(5);
    expect(await test.db.select().from(pipelineEvents)).toHaveLength(2);
  });
});
