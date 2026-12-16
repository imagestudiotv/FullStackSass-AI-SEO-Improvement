import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, expect, it, vi } from "vitest";

import { calendarItems } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

const state = vi.hoisted(() => ({ db: null as unknown, siteId: "" }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/websites/require-editor", () => ({ requireEditor: vi.fn(async () => ({ ok: true, context: { userId: "u", site: { id: state.siteId } } })) }));
vi.mock("@/lib/i18n/app-locale", () => ({ resolveAppLocale: vi.fn(async () => "fr") }));
vi.mock("@/lib/keywords/research-job", () => ({ startResearchJob: vi.fn(), researchSiteKey: (id: string) => id }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { DEC17_ARTICLES_PLAN } from "@/lib/i18n/dec17-articles-plan";
import { updateCalendarItem } from "./actions";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

it("says a change was not saved when the plan was rebuilt and the topic is gone", async () => {
  const { websiteId } = await seedWebsite(test);
  state.siteId = websiteId;
  const [item] = await test.db.insert(calendarItems).values({ websiteId, title: "Old", status: "planned" }).returning({ id: calendarItems.id });
  expect(await updateCalendarItem(websiteId, item.id, { title: "New" })).toEqual({ ok: true, data: null });
  expect((await test.db.select({ title: calendarItems.title }).from(calendarItems).where(eq(calendarItems.id, item.id)))[0].title).toBe("New");
  expect(await updateCalendarItem(websiteId, randomUUID(), { title: "New" })).toEqual({ ok: false, error: DEC17_ARTICLES_PLAN.fr.topicGone });
});
