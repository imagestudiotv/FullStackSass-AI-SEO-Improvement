import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { articles, calendarItems, freePlanAccounts, subscriptions, user } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * The review queue made for 30-70 articles a day (client, 2026-12-12): every
 * article is reviewed by hand, soonest delivery first, a red marker within
 * 6 hours, "Approve & next", the overview's count of what is due soon; and the
 * facts on the review page (which article of the website, its plan, who
 * approved it).
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));
vi.mock("@/lib/auth", () => ({ ensureOrganization: async () => {} }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: () => {}, notFound: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }), headers: async () => new Headers() }));
vi.mock("@/inngest/client", () => ({
  inngest: { send: vi.fn(async () => ({ ids: [] })), createFunction: (config: unknown, handler: unknown) => ({ config, handler }) },
}));

import { getAttention } from "@/lib/admin/dashboard";
import { getReviewArticle, getReviewQueue, nextArticleToReview } from "@/lib/admin/network";
import { ageLabel, approverLabel, dueMarker, ordinal, sequenceLabel, trialMarker, waitingReason, websitePlanLabel } from "@/lib/admin/review-facts";
import { AUTO_RELEASE_ACTOR } from "@/lib/articles/first-article-release";
import { MANDATORY_COMPONENTS, type CheckStatus } from "@/lib/articles/guard-types";
import { reviewHash } from "@/lib/articles/review";

/** One result for every mandatory check: the given ones first, then passes. */
const checks = (...first: CheckStatus[]) =>
  MANDATORY_COMPONENTS.map((component, i) => ({ component, status: first[i] ?? "pass", code: "c", field: null, detail: "d", excerpt: null }));

describe("the facts, in words", () => {
  it("counts articles in English ordinals", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual([
      "1st", "2nd", "3rd", "4th", "11th", "12th", "13th", "21st", "22nd", "23rd", "101st", "111th",
    ]);
    expect(sequenceLabel(3, 2)).toBe("3rd article · 2 published");
  });

  it("names the website's plan as the customer activity page does", () => {
    expect(websitePlanLabel({ subscriptionStatus: null, planName: null, onFree: true })).toBe("Free");
    expect(websitePlanLabel({ subscriptionStatus: "trialing", planName: "Grow", onFree: false })).toBe("Trial · Grow");
    expect(websitePlanLabel({ subscriptionStatus: "active", planName: "Grow + Visibility", onFree: false })).toBe("Grow + Visibility");
    expect(websitePlanLabel({ subscriptionStatus: "past_due", planName: "Scale", onFree: false })).toBe("Scale · past due");
    expect(websitePlanLabel({ subscriptionStatus: null, planName: null, onFree: false })).toBe("No plan");
  });

  it("says who approved: an administrator by name, the old automatic approvals as they were", () => {
    const names = new Map([["dan@repget.test", "Dan Admin"]]);
    expect(approverLabel("Dan@RepGet.test", names, AUTO_RELEASE_ACTOR)).toBe("Dan Admin");
    expect(approverLabel("other@repget.test", names, AUTO_RELEASE_ACTOR)).toBe("other@repget.test");
    expect(approverLabel(AUTO_RELEASE_ACTOR, names, AUTO_RELEASE_ACTOR)).toBe("RepGet (automatic checks)");
    expect(approverLabel(null, names, AUTO_RELEASE_ACTOR)).toBeNull();
  });

  it("marks what is due within 6 hours, or overdue", () => {
    const now = new Date("2026-12-12T10:00:00Z");
    expect(dueMarker(new Date("2026-12-12T17:00:00Z"), now)).toBeNull();
    expect(dueMarker(new Date("2026-12-12T15:30:00Z"), now)).toBe("due in 5h");
    expect(dueMarker(new Date("2026-12-12T10:20:00Z"), now)).toBe("due now");
    expect(dueMarker(new Date("2026-12-12T06:00:00Z"), now)).toBe("overdue 4h");
    expect(dueMarker(null, now)).toBeNull();
  });

  it("says how old an article is, and when a trial is about to end", () => {
    const now = new Date("2026-12-12T10:00:00Z");
    const at = (hours: number) => new Date(now.getTime() + hours * 3600_000);
    expect([-0.5, -5.5, -24, -300].map((hours) => ageLabel(at(hours), now))).toEqual(["new", "5h old", "1 day old", "12 days old"]);
    expect([-1, 0.5, 20.5, 49].map((hours) => trialMarker(at(hours), now))).toEqual([null, "trial ends now", "trial ends in 20h", null]);
    expect(trialMarker(null, now)).toBeNull();
  });

  it("says why an article with automatic checks waits; nothing about one without them", () => {
    const reason = (stored: unknown, checksCurrent = true) => waitingReason({ assessed: true, checks: stored, checksCurrent })?.label;
    expect(waitingReason({ assessed: false, checks: null, checksCurrent: false })).toBeNull();
    expect(reason(checks("block", "block", "warning"))).toBe("2 serious findings, 1 to check");
    expect(reason(checks("block"))).toBe("1 serious finding");
    expect(reason(checks("warning", "unavailable"))).toBe("2 points to check");
    // A mandatory check with no result is not a pass.
    expect(reason(checks().slice(1))).toBe("1 point to check");
    expect(reason(checks())).toBe("Checks passed");
    expect(reason(checks(), false)).toBe("Changed since the checks");
    expect(reason({ not: "a list" })).toBe("Checks unreadable");
  });
});

let test: TestDb;
const ADMIN = "admin@repget.test";
const asAdmin = { user: { id: "admin_user", email: ADMIN, emailVerified: true }, session: { id: "s", activeOrganizationId: null } };
const HOUR = 3600_000;

beforeAll(async () => {
  vi.stubEnv("ADMIN_EMAILS", ADMIN);
  test = await createTestDb();
  state.db = test.db;
});

beforeEach(async () => {
  state.session = asAdmin;
  await test.client.exec("delete from articles; delete from calendar_items;");
});

async function waiting(websiteId: string, dueInHours: number | null, over: Partial<typeof articles.$inferInsert> = {}) {
  let calendarItemId: string | null = null;
  if (dueInHours !== null) {
    const [item] = await test.db
      .insert(calendarItems)
      .values({ websiteId, title: `Topic ${randomUUID()}`, scheduledFor: new Date(Date.now() + dueInHours * HOUR), status: "generated" })
      .returning();
    calendarItemId = item.id;
  }
  const [row] = await test.db
    .insert(articles)
    .values({ websiteId, title: `Due ${dueInHours}`, bodyHtml: "<p>x</p>", status: "draft", reviewStatus: "pending", calendarItemId, ...over })
    .returning();
  return row;
}

describe("the review queue, soonest delivery first", () => {
  it("orders what waits by its delivery, marks what is due within 6 hours, and Approve & next follows the same order", async () => {
    const { websiteId } = await seedWebsite(test);
    const later = await waiting(websiteId, 30);
    const soon = await waiting(websiteId, 3);
    const overdue = await waiting(websiteId, -2);
    const tomorrow = await waiting(websiteId, 20);

    const queue = await getReviewQueue();
    const listed = queue.articles.filter((row) => !row.approvedCurrent);
    expect(listed.map((row) => row.id)).toEqual([overdue.id, soon.id, tomorrow.id, later.id]);
    expect(listed.map((row) => row.dueMarker)).toEqual(["overdue 2h", "due in 2h", null, null]);

    expect(await nextArticleToReview(overdue.id)).toBe(soon.id);
    expect(await nextArticleToReview(soon.id)).toBe(overdue.id);
    expect((await getAttention()).reviewDueSoon).toBe(2);
    expect((await getAttention()).awaitingReview).toBe(4);
  });

  it("puts an article with no planned moment first: it is due from when it was written", async () => {
    const { websiteId } = await seedWebsite(test);
    const planned = await waiting(websiteId, 2);
    const unplanned = await waiting(websiteId, null, { createdAt: new Date(Date.now() - HOUR) });
    expect((await getReviewQueue()).articles.map((row) => row.id)).toEqual([unplanned.id, planned.id]);
  });

  it("opens next exactly the article the queue lists first, the first-article tie-break included", async () => {
    const established = await seedWebsite(test);
    await test.db.insert(articles).values({ websiteId: established.websiteId, title: "Live", status: "published", createdAt: new Date(Date.now() - 86400_000) });
    const newcomer = await seedWebsite(test);
    const due = new Date(Date.now() + 2 * HOUR);
    const [item1] = await test.db.insert(calendarItems).values({ websiteId: established.websiteId, title: `T ${randomUUID()}`, scheduledFor: due, status: "generated" }).returning();
    const [item2] = await test.db.insert(calendarItems).values({ websiteId: newcomer.websiteId, title: `T ${randomUUID()}`, scheduledFor: due, status: "generated" }).returning();
    // Same due moment; the established site's article was written first, the newcomer's is its first article.
    await test.db.insert(articles).values({ websiteId: established.websiteId, title: "Regular", bodyHtml: "<p>x</p>", status: "draft", reviewStatus: "pending", calendarItemId: item1.id, createdAt: new Date(Date.now() - 3 * HOUR) });
    const [first] = await test.db.insert(articles).values({ websiteId: newcomer.websiteId, title: "First", bodyHtml: "<p>x</p>", status: "draft", reviewStatus: "pending", calendarItemId: item2.id, createdAt: new Date(Date.now() - HOUR) }).returning();
    const listed = (await getReviewQueue()).articles.filter((row) => !row.approvedCurrent);
    expect(listed[0].id).toBe(first.id);
    expect(await nextArticleToReview(randomUUID())).toBe(listed[0].id);
  });

  it("puts the articles of a trial about to end before all others, the soonest end on top, and Approve & next follows", async () => {
    const trial = async (endsInHours: number) => {
      const { websiteId } = await seedWebsite(test, { status: "trialing" });
      await test.db.update(subscriptions).set({ currentPeriodEnd: new Date(Date.now() + endsInHours * HOUR) }).where(eq(subscriptions.websiteId, websiteId));
      return waiting(websiteId, 40);
    };
    const { websiteId } = await seedWebsite(test);
    const overdue = await waiting(websiteId, -2);
    const farTrial = await trial(70);
    const nearTrial = await trial(30.5);
    const endingTrial = await trial(5.5);

    const listed = (await getReviewQueue()).articles;
    expect(listed.map((row) => row.id)).toEqual([endingTrial.id, nearTrial.id, overdue.id, farTrial.id]);
    expect(listed.map((row) => row.trial)).toEqual(["trial ends in 5h", "trial ends in 30h", null, null]);
    expect(listed.every((row) => row.waiting === null && row.age === "new")).toBe(true);
    expect(await nextArticleToReview(endingTrial.id)).toBe(nearTrial.id);
    expect(await nextArticleToReview(nearTrial.id)).toBe(endingTrial.id);
  });

  it("lists a waiting rewrite of a live post when it has automatic checks, and says why it waits", async () => {
    const { websiteId } = await seedWebsite(test);
    const live = { status: "published", publishedUrl: "https://shop.example/platters" };
    await waiting(websiteId, null, { ...live, title: "Without checks" });
    const rewrite = await waiting(websiteId, null, { ...live, title: "With checks" });
    const save = (revision: string) => test.db.update(articles).set({ assessment: { revision, checks: checks("block") } }).where(eq(articles.id, rewrite.id));

    await save(reviewHash(rewrite));
    const [only, ...others] = (await getReviewQueue()).articles;
    expect(others).toEqual([]);
    expect(only).toMatchObject({ id: rewrite.id, waiting: { label: "1 serious finding" } });

    await save("an earlier text");
    expect((await getReviewQueue()).articles[0].waiting?.label).toBe("Changed since the checks");
  });

  it("answers null when nothing else is waiting", async () => {
    const { websiteId } = await seedWebsite(test);
    const only = await waiting(websiteId, 5);
    expect(await nextArticleToReview(only.id)).toBeNull();
  });
});

describe("the review page's facts", () => {
  it("says which of the website's articles it is, how many are published, and the website's plan", async () => {
    const { websiteId } = await seedWebsite(test, { status: "trialing" });
    await test.db.insert(articles).values([
      { websiteId, title: "One", status: "published", createdAt: new Date(Date.now() - 3 * 86400_000) },
      { websiteId, title: "Two", status: "draft", publishedUrl: "https://x.example/two", firstLiveAt: new Date(), createdAt: new Date(Date.now() - 2 * 86400_000) },
    ]);
    const third = await waiting(websiteId, 4, { createdAt: new Date(Date.now() - 86400_000) });
    await test.db.insert(articles).values({ websiteId, title: "Four", status: "draft", createdAt: new Date(Date.now() + 60_000) });

    const review = await getReviewArticle(third.id);
    expect(review?.article).toMatchObject({ sequenceLabel: "3rd article · 2 published", planLabel: "Trial · Test plan", dueMarker: "due in 3h" });
    expect((await getReviewQueue()).articles.find((row) => row.id === third.id)).toMatchObject({ sequenceLabel: "3rd article · 2 published", planLabel: "Trial · Test plan" });
  });

  it("calls a Free website Free", async () => {
    const { orgId, websiteId } = await seedWebsite(test, { status: null });
    const userId = `u_${randomUUID()}`;
    await test.db.insert(user).values({ id: userId, name: "Free owner", email: `${userId}@example.test`, emailVerified: true, createdAt: new Date(), updatedAt: new Date() });
    await test.db.insert(freePlanAccounts).values({ organizationId: orgId, websiteId, domain: `free-${randomUUID()}.example`, userId });
    const article = await waiting(websiteId, 50);
    expect((await getReviewArticle(article.id))?.article.planLabel).toBe("Free");
  });

  it("names the administrator who approved, and keeps the old automatic approvals' words", async () => {
    const { websiteId } = await seedWebsite(test);
    await test.db.insert(user).values({ id: `u_${randomUUID()}`, name: "Dan Admin", email: "dan@repget.test", emailVerified: true, createdAt: new Date(), updatedAt: new Date() }).onConflictDoNothing();
    const byAdmin = await waiting(websiteId, 10, { reviewStatus: "approved", reviewApprovedBy: "dan@repget.test", reviewApprovedAt: new Date() });
    const automatic = await waiting(websiteId, 10, { reviewStatus: "approved", reviewApprovedBy: AUTO_RELEASE_ACTOR, reviewApprovedAt: new Date() });
    expect((await getReviewArticle(byAdmin.id))?.article.approvedByLabel).toBe("Dan Admin");
    expect((await getReviewArticle(automatic.id))?.article.approvedByLabel).toBe("RepGet (automatic checks)");
  });
});
