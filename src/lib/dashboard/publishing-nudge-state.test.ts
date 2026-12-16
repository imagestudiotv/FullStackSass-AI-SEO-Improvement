import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { nextActionPreferences, organization, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

const state = vi.hoisted(() => ({ db: null as unknown, userId: "user-a" }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/websites/require-editor", () => ({
  requireEditor: async (websiteId: string) => ({ ok: true, context: { userId: state.userId, site: { id: websiteId } } }),
}));

import { dismissPublishingNudge, snoozePublishingNudge } from "./publishing-nudge-actions";
import { nudgeCloseKey, nudgeDismissKey, nudgeSignature, NUDGE_KEY_PREFIX, publishingNudgeHidden, snoozeUntil } from "./publishing-nudge-state";
import { restoreNextActions } from "./next-action-actions";

vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
afterAll(async () => {
  await test.client.close();
});

async function site() {
  const orgId = randomUUID();
  await test.db.insert(organization).values({ id: orgId, name: "QA", slug: orgId, createdAt: new Date() });
  const [row] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: "https://example.test", domain: "example.test", generationMode: "manual" })
    .returning();
  return row.id;
}

const a1 = randomUUID();
const a2 = randomUUID();
const a3 = randomUUID();

describe("the publishing reminder's server state (client, 2026-12-12: 'saying the same thing each day')", () => {
  it("treats the ready set as order-free and keys it per person", () => {
    expect(nudgeSignature([a2, a1])).toBe(nudgeSignature([a1, a2]));
    expect(nudgeDismissKey("u", [a2, a1])).toBe(nudgeDismissKey("u", [a1, a2]));
    expect(nudgeDismissKey("u", [a1])).not.toBe(nudgeDismissKey("u", [a1, a2]));
    expect(nudgeDismissKey("u", [a1])).not.toBe(nudgeDismissKey("v", [a1]));
    expect(nudgeDismissKey("u", [a1]).startsWith(NUDGE_KEY_PREFIX)).toBe(true);
  });

  it("snoozes until the browser's own midnight, never longer than a day and a half", () => {
    const now = new Date("2026-12-12T21:30:00Z");
    expect(snoozeUntil("2026-12-12T23:00:00.000Z", now).toISOString()).toBe("2026-12-12T23:00:00.000Z");
    // Missing, in the past, nonsense or days away: the next UTC midnight.
    for (const bad of [null, "2026-12-12T20:00:00Z", "not a date", "2026-12-20T00:00:00Z"]) {
      expect(snoozeUntil(bad, now).toISOString()).toBe("2026-12-13T00:00:00.000Z");
    }
  });

  it("hides it on every device for the rest of the day after Remind me tomorrow", async () => {
    const websiteId = await site();
    state.userId = "user-a";
    expect(await publishingNudgeHidden(websiteId, "user-a", [a1])).toBe(false);
    const midnight = new Date(Date.now() + 3 * 3600_000).toISOString();
    await snoozePublishingNudge(websiteId, midnight);
    expect(await publishingNudgeHidden(websiteId, "user-a", [a1])).toBe(true);
    // Whatever is ready: the snooze is for the day, not for a set.
    expect(await publishingNudgeHidden(websiteId, "user-a", [a1, a2])).toBe(true);
    // Someone else on the same website still sees it.
    expect(await publishingNudgeHidden(websiteId, "user-b", [a1])).toBe(false);
    // The next day it is back.
    expect(await publishingNudgeHidden(websiteId, "user-a", [a1], new Date(Date.now() + 4 * 3600_000))).toBe(false);
  });

  it("hides it for a week after the X, whatever is written meanwhile, and after that while the same articles are ready", async () => {
    const websiteId = await site();
    state.userId = "user-a";
    await dismissPublishingNudge(websiteId, [a2, a1]);
    expect(await publishingNudgeHidden(websiteId, "user-a", [a1, a2])).toBe(true);
    const sixDays = new Date(Date.now() + 6.9 * 86400_000);
    const eightDays = new Date(Date.now() + 8 * 86400_000);
    // A new article is written, or one is published: still hidden, for a week.
    expect(await publishingNudgeHidden(websiteId, "user-a", [a1, a2, a3], sixDays)).toBe(true);
    expect(await publishingNudgeHidden(websiteId, "user-a", [a1], sixDays)).toBe(true);
    expect(await publishingNudgeHidden(websiteId, "user-b", [a1, a2])).toBe(false);
    // Then back when there is something new to say.
    expect(await publishingNudgeHidden(websiteId, "user-a", [a1, a2, a3], eightDays)).toBe(false);
    expect(await publishingNudgeHidden(websiteId, "user-a", [a1, a2], eightDays)).toBe(true);
    await dismissPublishingNudge(websiteId, [a1, a2, a3]);
    expect(await publishingNudgeHidden(websiteId, "user-a", [a1, a2, a3], eightDays)).toBe(true);
    expect(await publishingNudgeHidden(websiteId, "user-a", [a1, a2], eightDays)).toBe(false);
    const rows = await test.db.select().from(nextActionPreferences);
    // One week and one dismissal per person, however often it is closed.
    expect(rows.filter((row) => row.websiteId === websiteId)).toHaveLength(2);
  });

  it("is not undone by restoring Home's postponed next actions", async () => {
    const websiteId = await site();
    state.userId = "user-a";
    await dismissPublishingNudge(websiteId, [a1]);
    await test.db
      .insert(nextActionPreferences)
      .values({ websiteId, taskKey: "draft:abc", actorId: "user-a", snoozedUntil: new Date(Date.now() + 86400_000) });
    await restoreNextActions(websiteId);
    const keys = (await test.db.select().from(nextActionPreferences)).filter((r) => r.websiteId === websiteId).map((r) => r.taskKey);
    expect(keys.sort()).toEqual([nudgeCloseKey("user-a"), nudgeDismissKey("user-a", [a1])].sort());
  });

  it("refuses anything but article ids", async () => {
    const websiteId = await site();
    await expect(dismissPublishingNudge(websiteId, ["not-an-id"])).rejects.toThrow();
    await expect(dismissPublishingNudge(websiteId, [])).rejects.toThrow();
  });
});
