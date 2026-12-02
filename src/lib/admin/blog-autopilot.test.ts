import { asc, desc, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { adminAuditLog, blogAutopilotRuns, blogAutopilotTopics, blogCategories, blogPosts, jobOutbox } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * Admin -> Blog -> Autopilot (client, 2026-10-16): the settings, and the
 * topic list's rules - order, no duplicates, nothing changed under a run,
 * failed topics back at the front.
 */

const state = vi.hoisted(() => ({ db: null as unknown, session: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => state.session }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
// "Write one now" sends its job through the outbox; the queue is mocked, nothing leaves the process.
const inngestMock = vi.hoisted(() => ({ send: vi.fn(async () => ({ ids: ["evt"] })) }));
vi.mock("@/inngest/client", () => ({ inngest: inngestMock }));
// RepGet's own topic choice is tested in lib/blog/autopilot/suggest.test.ts; here only the action around it.
const suggest = vi.hoisted(() => ({ topics: vi.fn(), SuggestError: class SuggestError extends Error {} }));
vi.mock("@/lib/blog/autopilot/suggest", () => ({ suggestTopics: suggest.topics, SuggestError: suggest.SuggestError }));

import {
  addBlogAutopilotTopics,
  deleteBlogAutopilotTopic,
  getBlogAutopilotAdmin,
  moveBlogAutopilotTopic,
  retryBlogAutopilotTopic,
  saveBlogAutopilotSettings,
  saveBlogAutopilotTopic,
  suggestBlogAutopilotTopics,
  writeBlogAutopilotNow,
} from "@/lib/admin/blog-autopilot";
import { parseEntityLines, parseTopicLines } from "@/app/(site)/admin/blog/autopilot/autopilot-topics";
import { autopilotLanguages, DEFAULT_AUTOPILOT, readAutopilotSettings, romeHourLabel } from "@/lib/blog/autopilot/settings";

let test: TestDb;
const ADMIN = "admin@repget.test";

beforeAll(async () => {
  vi.stubEnv("ADMIN_EMAILS", ADMIN);
  test = await createTestDb();
  state.db = test.db;
});

beforeEach(async () => {
  state.session = { user: { id: "admin_user", email: ADMIN, emailVerified: true }, session: { id: "s", activeOrganizationId: null } };
  await test.db.delete(blogAutopilotTopics);
});

const queue = async () =>
  (await test.db.select().from(blogAutopilotTopics).orderBy(asc(blogAutopilotTopics.sortOrder))).filter((row) => row.status === "queued").map((row) => row.topic);
const topicId = async (topic: string) => (await test.db.select().from(blogAutopilotTopics).where(eq(blogAutopilotTopics.topic, topic)))[0].id;
const add = (...topics: string[]) => addBlogAutopilotTopics({ topics: topics.map((topic) => ({ topic })) });

describe("settings", () => {
  it("start off, at 06:00 UTC, in every language - until saved", async () => {
    expect(await readAutopilotSettings()).toEqual(DEFAULT_AUTOPILOT);
    expect(DEFAULT_AUTOPILOT).toMatchObject({ enabled: false, runHour: 6, languages: ["es", "fr", "it", "de", "ro"] });
  });

  it("add Romanian to languages saved before the blog had it (2026-12-02), and keep a later choice as saved", () => {
    const stored = ["es", "fr", "it", "de"];
    expect(autopilotLanguages(stored, new Date("2026-11-14T04:08:00Z"))).toEqual(["es", "fr", "it", "de", "ro"]);
    expect(autopilotLanguages(stored, new Date("2026-12-03T09:00:00Z"))).toEqual(["es", "fr", "it", "de"]);
    expect(autopilotLanguages(["it"], new Date("2026-12-03T09:00:00Z"))).toEqual(["it"]);
    // A form's own languages are taken as sent.
    expect(autopilotLanguages(stored)).toEqual(["es", "fr", "it", "de"]);
  });

  it("are saved, cleaned, and the change is in the admin log", async () => {
    const saved = await saveBlogAutopilotSettings({ enabled: true, runHour: 7, languages: ["it", "xx", "de", "it", "en"] });
    expect(saved).toMatchObject({ ok: true, data: { enabled: true, runHour: 7, languages: ["it", "de"], updatedBy: ADMIN } });
    expect(await readAutopilotSettings()).toMatchObject({ enabled: true, runHour: 7, languages: ["it", "de"] });
    const [log] = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.action, "blog.autopilot_settings_saved"));
    expect(log).toMatchObject({ actorEmail: ADMIN, summary: "Turned the blog autopilot on" });
    expect(await saveBlogAutopilotSettings({ enabled: true, runHour: 24, languages: [] })).toEqual({ ok: false, error: "Choose the hour to write at" });
    expect(await saveBlogAutopilotSettings({ enabled: true, runHour: 6.5, languages: [] })).toEqual({ ok: false, error: "Choose the hour to write at" });
  });

  it("can ask for up to five articles a day (client, 2026-10-20: not just one)", async () => {
    expect(DEFAULT_AUTOPILOT.articlesPerDay).toBe(1);
    expect(await saveBlogAutopilotSettings({ enabled: true, runHour: 5, articlesPerDay: 3, languages: ["es"] })).toMatchObject({ ok: true, data: { articlesPerDay: 3 } });
    expect((await readAutopilotSettings()).articlesPerDay).toBe(3);
    const [log] = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.action, "blog.autopilot_settings_saved")).orderBy(desc(adminAuditLog.createdAt)).limit(1);
    expect(log.detail).toMatchObject({ articlesPerDay: 3 });
    for (const wrong of [0, 6, 2.5, Number.NaN]) {
      expect(await saveBlogAutopilotSettings({ enabled: true, runHour: 5, articlesPerDay: wrong, languages: [] })).toEqual({ ok: false, error: "Choose 1 to 5 articles a day" });
    }
    // A form that does not send it (from before the setting): one a day.
    expect(await saveBlogAutopilotSettings({ enabled: true, runHour: 5, languages: [] })).toMatchObject({ ok: true, data: { articlesPerDay: 1 } });
  });

  it("write new posts as Dumitru Culiuc by default, or as the RepGet team (Daniel, 2026-12-02)", async () => {
    expect(DEFAULT_AUTOPILOT.author).toBe("Dumitru Culiuc");
    expect((await readAutopilotSettings()).author).toBe("Dumitru Culiuc");
    // Saved before the setting existed: the column's default.
    expect(await saveBlogAutopilotSettings({ enabled: false, runHour: 6, languages: [] })).toMatchObject({ ok: true, data: { author: "Dumitru Culiuc" } });
    expect(await saveBlogAutopilotSettings({ enabled: false, runHour: 6, languages: [], author: "RepGet team" })).toMatchObject({ ok: true, data: { author: "RepGet team" } });
    expect((await readAutopilotSettings()).author).toBe("RepGet team");
    // A form that does not send it keeps the choice.
    expect(await saveBlogAutopilotSettings({ enabled: false, runHour: 6, languages: [] })).toMatchObject({ ok: true, data: { author: "RepGet team" } });
    expect(await saveBlogAutopilotSettings({ enabled: false, runHour: 6, languages: [], author: "Jane Doe" })).toEqual({ ok: false, error: "Choose who the articles are written as" });
    const log = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.action, "blog.autopilot_settings_saved"));
    expect(log.some((entry) => (entry.detail as { author?: string } | null)?.author === "RepGet team")).toBe(true);
  });

  it("are for administrators only", async () => {
    state.session = { user: { id: "u", email: "customer@example.test", emailVerified: true }, session: { id: "s", activeOrganizationId: null } };
    await expect(saveBlogAutopilotSettings({ enabled: true, runHour: 6, languages: [] })).rejects.toThrow();
    await expect(add("Anything")).rejects.toThrow();
    await expect(getBlogAutopilotAdmin()).rejects.toThrow();
  });

  it("show the hour in Rome too, summer and winter", () => {
    expect(romeHourLabel(6, new Date("2026-07-01T00:00:00Z"))).toBe("08:00 in Rome");
    expect(romeHourLabel(6, new Date("2026-12-01T00:00:00Z"))).toBe("07:00 in Rome");
  });
});

describe("the topic list", () => {
  it("adds to the end, one or many, and never the same topic twice", async () => {
    expect(await add("Local SEO for restaurants")).toEqual({ ok: true, data: { added: 1, skipped: [] } });
    expect(await addBlogAutopilotTopics({ topics: [{ topic: "Service page SEO", keyword: "service page seo" }, { topic: "local seo  FOR restaurants" }, { topic: "Schema for small sites" }] })).toEqual({
      ok: true,
      data: { added: 2, skipped: ["local seo FOR restaurants"] },
    });
    expect(await queue()).toEqual(["Local SEO for restaurants", "Service page SEO", "Schema for small sites"]);
    const [service] = await test.db.select().from(blogAutopilotTopics).where(eq(blogAutopilotTopics.topic, "Service page SEO"));
    expect(service).toMatchObject({ keyword: "service page seo", source: "admin", status: "queued", createdBy: ADMIN });
  });

  it("refuses an already written topic, and says which line is wrong in a list", async () => {
    await add("Written before");
    await test.db.update(blogAutopilotTopics).set({ status: "written" }).where(eq(blogAutopilotTopics.topic, "Written before"));
    expect(await add("written before")).toEqual({ ok: true, data: { added: 0, skipped: ["written before"] } });
    expect(await add("ok topic", "x")).toEqual({ ok: false, error: "Line 2: Write what the article should be about" });
    expect(await add("a".repeat(201))).toEqual({ ok: false, error: "Keep the topic under 200 characters - add the details as notes" });
    expect(await addBlogAutopilotTopics({ topics: [] })).toEqual({ ok: false, error: "Write what the article should be about" });
  });

  it("moves a waiting topic up and down", async () => {
    await add("One", "Two", "Three");
    expect(await moveBlogAutopilotTopic(await topicId("Three"), "up")).toEqual({ ok: true, data: null });
    expect(await queue()).toEqual(["One", "Three", "Two"]);
    await moveBlogAutopilotTopic(await topicId("One"), "down");
    expect(await queue()).toEqual(["Three", "One", "Two"]);
    // The first cannot go higher.
    await moveBlogAutopilotTopic(await topicId("Three"), "up");
    expect(await queue()).toEqual(["Three", "One", "Two"]);
  });

  it("edits a waiting topic, but never one being written or already written", async () => {
    await add("Draft topic", "Other topic", "Busy topic");
    const id = await topicId("Draft topic");
    expect(await saveBlogAutopilotTopic({ id, topic: "Better topic", keyword: "better", notes: "Mention prices" })).toEqual({ ok: true, data: null });
    expect((await test.db.select().from(blogAutopilotTopics).where(eq(blogAutopilotTopics.id, id)))[0]).toMatchObject({
      topic: "Better topic",
      keyword: "better",
      notes: "Mention prices",
    });
    expect(await saveBlogAutopilotTopic({ id, topic: "other TOPIC" })).toEqual({ ok: false, error: "Another topic already says that" });
    // A description in the search phrase box (2026-10-20) is refused, saying where it goes; a question is a phrase.
    const description = "Turn customer questions and search opportunities into a realistic publishing schedule.";
    expect(await saveBlogAutopilotTopic({ id, topic: "Better topic", keyword: description })).toMatchObject({ ok: false, error: expect.stringContaining("put the description in the notes") });
    expect(await saveBlogAutopilotTopic({ id, topic: "Better topic", keyword: "one two three four five six seven eight nine ten eleven" })).toMatchObject({ ok: false });
    expect(await saveBlogAutopilotTopic({ id, topic: "Better topic", keyword: "how do I check where my website ranks?" })).toEqual({ ok: true, data: null });
    expect(await addBlogAutopilotTopics({ topics: [{ topic: "SEO content calendar", keyword: description }] })).toMatchObject({ ok: false, error: expect.stringContaining("not a search phrase") });
    const busy = await topicId("Busy topic");
    await test.db.update(blogAutopilotTopics).set({ status: "writing" }).where(eq(blogAutopilotTopics.id, busy));
    expect(await saveBlogAutopilotTopic({ id: busy, topic: "Changed" })).toMatchObject({ ok: false, error: expect.stringContaining("being written") });
    expect(await deleteBlogAutopilotTopic(busy)).toMatchObject({ ok: false, error: expect.stringContaining("being written") });
  });

  it("removes a written topic without touching its post", async () => {
    const [category] = await test.db.insert(blogCategories).values({ name: `Guides ${Date.now()}`, slug: `guides-${Date.now()}` }).returning();
    const [post] = await test.db.insert(blogPosts).values({ slug: `p-${Date.now()}`, title: "A post", category: category.name, author: "RepGet team" }).returning();
    await add("Has a post");
    const id = await topicId("Has a post");
    await test.db.update(blogAutopilotTopics).set({ status: "written", postId: post.id, writtenAt: new Date() }).where(eq(blogAutopilotTopics.id, id));
    const page = await getBlogAutopilotAdmin();
    expect(page.written).toEqual([expect.objectContaining({ topic: "Has a post", post: { id: post.id, title: "A post", status: "draft" } })]);
    expect(await deleteBlogAutopilotTopic(id)).toEqual({ ok: true, data: null });
    expect((await test.db.select().from(blogPosts).where(eq(blogPosts.id, post.id))).length).toBe(1);
  });

  it("puts a failed topic back at the front", async () => {
    await add("First", "Second", "Broken");
    const broken = await topicId("Broken");
    await test.db.update(blogAutopilotTopics).set({ status: "failed", error: "The AI did not answer" }).where(eq(blogAutopilotTopics.id, broken));
    expect((await getBlogAutopilotAdmin()).failed).toEqual([expect.objectContaining({ topic: "Broken", error: "The AI did not answer" })]);
    expect(await retryBlogAutopilotTopic(broken)).toEqual({ ok: true, data: null });
    expect(await queue()).toEqual(["Broken", "First", "Second"]);
    expect(await retryBlogAutopilotTopic(broken)).toMatchObject({ ok: false });
  });
});

describe("a comparison topic (client, 2026-11-05)", () => {
  const comparison = (...names: string[]) => ({ entities: names.map((name) => ({ name, url: "" })), brief: "For a small shop.", criteria: ["Price"] });
  const compare = (topic: string, ...names: string[]) => ({ topic, articleType: "comparison", comparison: comparison(...names) });

  it("is stored with its type, what it compares and its brief; an ordinary topic stays informative, in the same queue and order", async () => {
    expect(await addBlogAutopilotTopics({ topics: [{ topic: "An ordinary topic" }, compare("Acme or Beta for a small shop", "Acme", "Beta"), { topic: "Another ordinary topic" }] })).toEqual({ ok: true, data: { added: 3, skipped: [] } });
    expect(await queue()).toEqual(["An ordinary topic", "Acme or Beta for a small shop", "Another ordinary topic"]);
    const page = await getBlogAutopilotAdmin();
    expect(page.queued.map((topic) => topic.articleType)).toEqual(["informative", "comparison", "informative"]);
    expect(page.queued[0].comparison).toBeNull();
    expect(page.queued[1].comparison).toEqual({ entities: [{ name: "Acme", url: null }, { name: "Beta", url: null }], brief: "For a small shop.", criteria: ["Price"] });
  });

  it("is written in its turn, by the same queue", async () => {
    await addBlogAutopilotTopics({ topics: [{ topic: "First in the list" }, compare("Acme or Beta for a small shop", "Acme", "Beta")] });
    const id = await topicId("Acme or Beta for a small shop");
    await moveBlogAutopilotTopic(id, "up");
    expect(await queue()).toEqual(["Acme or Beta for a small shop", "First in the list"]);
  });

  it("is refused without two things to compare, or with a bad address", async () => {
    expect(await addBlogAutopilotTopics({ topics: [compare("Only one thing to compare", "Acme")] })).toEqual({ ok: false, error: "Name at least 2 things to compare" });
    const bad = { topic: "A bad address here", articleType: "comparison", comparison: { entities: [{ name: "Acme", url: "ftp://x.example" }, { name: "Beta", url: "" }] } };
    expect(await addBlogAutopilotTopics({ topics: [bad] })).toEqual({ ok: false, error: 'The address for "Acme" is not a web address' });
  });

  it("is refused when its title compares things that are not on the list, and a failed one is fixed by editing it (2026-11-16)", async () => {
    const title = "RepGet vs Semrush: Which Is Better for Small Business SEO and AI Visibility?";
    expect(await addBlogAutopilotTopics({ topics: [compare(title, "Pricing and value", "Keyword research")] })).toEqual({
      ok: false,
      error: expect.stringContaining('The title compares "RepGet" and "Semrush", but "What to compare" names none of them'),
    });

    // One saved before the check, then failed: trying it again unchanged is refused; edited, it can be.
    const [{ id }] = await test.db
      .insert(blogAutopilotTopics)
      .values({ topic: title, articleType: "comparison", comparison: comparison("Pricing and value", "Keyword research"), status: "failed", error: "The sources do not support this comparison", sortOrder: 1, source: "admin" })
      .returning({ id: blogAutopilotTopics.id });
    expect(await retryBlogAutopilotTopic(id)).toEqual({ ok: false, error: expect.stringMatching(/names none of them.*Edit the topic first$/) });
    expect(await saveBlogAutopilotTopic({ id, ...compare(title, "RepGet", "Semrush") })).toEqual({ ok: true, data: null });
    const [edited] = await test.db.select().from(blogAutopilotTopics).where(eq(blogAutopilotTopics.id, id));
    expect(edited).toMatchObject({ status: "failed", error: null });
    expect(await retryBlogAutopilotTopic(id)).toEqual({ ok: true, data: null });
  });

  it("cannot be added twice however it is worded: A vs B and B vs A are one article", async () => {
    await addBlogAutopilotTopics({ topics: [compare("Acme or Beta for a small shop", "Acme", "Beta")] });
    expect(await addBlogAutopilotTopics({ topics: [compare("Beta versus Acme, a guide", "BETA", "acme")] })).toEqual({ ok: true, data: { added: 0, skipped: ["Beta versus Acme, a guide"] } });
    expect(await addBlogAutopilotTopics({ topics: [compare("Acme, Beta and Gamma", "Acme", "Beta", "Gamma")] })).toMatchObject({ ok: true, data: { added: 1 } });
    // Within one list too.
    expect(await addBlogAutopilotTopics({ topics: [compare("Delta or Echo", "Delta", "Echo"), compare("Echo or Delta", "Echo", "Delta")] })).toEqual({ ok: true, data: { added: 1, skipped: ["Echo or Delta"] } });
  });

  it("is refused when already written, and can be written again only after failing", async () => {
    await addBlogAutopilotTopics({ topics: [compare("Acme or Beta for a small shop", "Acme", "Beta")] });
    const id = await topicId("Acme or Beta for a small shop");
    await test.db.update(blogAutopilotTopics).set({ status: "written" }).where(eq(blogAutopilotTopics.id, id));
    expect(await addBlogAutopilotTopics({ topics: [compare("Beta versus Acme", "Beta", "Acme")] })).toMatchObject({ data: { added: 0 } });
    await test.db.update(blogAutopilotTopics).set({ status: "failed" }).where(eq(blogAutopilotTopics.id, id));
    expect(await addBlogAutopilotTopics({ topics: [compare("Beta versus Acme", "Beta", "Acme")] })).toMatchObject({ data: { added: 1 } });
  });

  it("is not tried again when the same comparison has been added since it failed, whatever its state: that would pay twice", async () => {
    await addBlogAutopilotTopics({ topics: [compare("Acme or Beta for a small shop", "Acme", "Beta")] });
    const id = await topicId("Acme or Beta for a small shop");
    await test.db.update(blogAutopilotTopics).set({ status: "failed", error: "No sources" }).where(eq(blogAutopilotTopics.id, id));
    await addBlogAutopilotTopics({ topics: [compare("Beta versus Acme", "Beta", "Acme")] });
    const other = await topicId("Beta versus Acme");

    for (const status of ["queued", "writing", "written"]) {
      await test.db.update(blogAutopilotTopics).set({ status }).where(eq(blogAutopilotTopics.id, other));
      expect(await retryBlogAutopilotTopic(id)).toEqual({ ok: false, error: expect.stringContaining("Another topic already compares those") });
    }
    const [row] = await test.db.select().from(blogAutopilotTopics).where(eq(blogAutopilotTopics.id, id));
    expect(row.status).toBe("failed");

    // Once the other one is gone or failed too, it can be tried again.
    await test.db.update(blogAutopilotTopics).set({ status: "failed" }).where(eq(blogAutopilotTopics.id, other));
    expect(await retryBlogAutopilotTopic(id)).toEqual({ ok: true, data: null });
    expect((await test.db.select().from(blogAutopilotTopics).where(eq(blogAutopilotTopics.id, id)))[0].status).toBe("queued");
  });

  it("can be edited into another comparison and back to an ordinary topic, but not into one already waiting", async () => {
    await addBlogAutopilotTopics({ topics: [compare("Acme or Beta for a small shop", "Acme", "Beta"), compare("Gamma or Delta for a small shop", "Gamma", "Delta")] });
    const id = await topicId("Gamma or Delta for a small shop");
    expect(await saveBlogAutopilotTopic({ id, ...compare("Gamma or Delta for a small shop", "Beta", "Acme") })).toEqual({ ok: false, error: "Another topic already compares those" });
    expect(await saveBlogAutopilotTopic({ id, ...compare("Gamma or Delta for a small shop", "Gamma", "Delta", "Echo") })).toEqual({ ok: true, data: null });
    // Saving it unchanged is not a clash with itself.
    expect(await saveBlogAutopilotTopic({ id, ...compare("Gamma or Delta for a small shop", "Gamma", "Delta", "Echo") })).toEqual({ ok: true, data: null });
    expect(await saveBlogAutopilotTopic({ id, topic: "Gamma or Delta for a small shop" })).toEqual({ ok: true, data: null });
    const [row] = await test.db.select().from(blogAutopilotTopics).where(eq(blogAutopilotTopics.id, id));
    expect(row).toMatchObject({ articleType: "informative", comparison: null });
  });

  it("shows a run's sources and the links removed to administrators, without its pages' text", async () => {
    await addBlogAutopilotTopics({ topics: [compare("Acme or Beta for a small shop", "Acme", "Beta")] });
    const id = await topicId("Acme or Beta for a small shop");
    await test.db.insert(blogAutopilotRuns).values({
      runDate: "2026-11-05",
      trigger: "manual",
      topicId: id,
      status: "done",
      detail: {
        costs: { "research-comparison": 0.02, "plan-article": 0.3 },
        research: { checkedAt: "2026-11-05T10:00:00.000Z", entities: [{ name: "Acme", status: "researched", notes: [] }], sources: [{ id: "S1", entity: "Acme", url: "https://r.example/a", title: "A page", retrievedAt: "2026-11-05" }] },
        comparison: { facts: [{ entity: "Acme", claim: "A claim", sourceId: "S1", quote: "Its words" }], unverified: ["Beta: price"] },
        links: { internal: 1, fragments: 0, removed: [{ href: "https://ext.example", text: "words", reason: "a link to another website" }] },
      },
    });
    const run = (await getBlogAutopilotAdmin()).runs.find((item) => item.topic === "Acme or Beta for a small shop")!;
    expect(run.costs.research).toBeCloseTo(0.02);
    expect(run.costUsd).toBeCloseTo(0.32);
    expect(run.removedLinks).toEqual([{ href: "https://ext.example", text: "words", reason: "a link to another website" }]);
    expect(run.provenance).toMatchObject({ sources: [{ url: "https://r.example/a" }], facts: [{ quote: "Its words" }], unverified: ["Beta: price"] });
    await test.db.delete(blogAutopilotRuns);
  });

  it("an older run has no provenance", async () => {
    await test.db.insert(blogAutopilotRuns).values({ runDate: "2026-10-05", trigger: "manual", status: "done", detail: { links: { internal: 1, external: 1, removed: [] } } });
    const [run] = (await getBlogAutopilotAdmin()).runs;
    expect(run.provenance).toBeNull();
    expect(run.removedLinks).toEqual([]);
    await test.db.delete(blogAutopilotRuns);
  });
});

describe("the things to compare, as typed", () => {
  it("reads one per line, with an optional address after a bar", () => {
    expect(parseEntityLines(" Acme SEO | https://acme.example/pricing \n\nBeta Rank\r\n")).toEqual([
      { name: "Acme SEO", url: "https://acme.example/pricing" },
      { name: "Beta Rank", url: "" },
    ]);
  });
});

describe("a pasted list", () => {
  it("reads one topic per line, with an optional search phrase after a bar", () => {
    expect(parseTopicLines("Local SEO for restaurants | local seo restaurants\n\n  Service pages  \r\nA | b | c")).toEqual([
      { topic: "Local SEO for restaurants", keyword: "local seo restaurants" },
      { topic: "Service pages", keyword: "" },
      { topic: "A", keyword: "b | c" },
    ]);
  });
});

describe("write one now", () => {
  beforeEach(async () => {
    await test.db.delete(blogAutopilotRuns);
    await test.db.delete(jobOutbox);
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
  });

  it("takes the first topic at once and sends the job, logged as the administrator", async () => {
    await add("First", "Second");
    expect(await writeBlogAutopilotNow()).toEqual({ ok: true, data: { topic: "First" } });
    const page = await getBlogAutopilotAdmin();
    expect(page.writing.map((topic) => topic.topic)).toEqual(["First"]);
    expect(page.queued.map((topic) => topic.topic)).toEqual(["Second"]);
    expect(page.runs).toEqual([expect.objectContaining({ trigger: "manual", status: "running", topic: "First", costUsd: null, words: null, translations: null, warnings: [] })]);
    expect(page.runs[0].costs).toEqual({ research: 0, writing: 0, pictures: 0, translations: 0 });
    expect(inngestMock.send).toHaveBeenCalledWith(expect.objectContaining({ name: "blog/autopilot.run" }));
    const [log] = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.action, "blog.autopilot_run_started"));
    expect(log).toMatchObject({ actorEmail: ADMIN, summary: `Started writing "First" with the blog autopilot` });

    // A second press while it is written is refused, and nothing more is taken.
    expect(await writeBlogAutopilotNow()).toEqual({ ok: false, error: "An article is being written right now - wait for it to finish" });
    expect(await queue()).toEqual(["Second"]);
  });

  it("shows what a finished run cost and what to check in its draft", async () => {
    await add("First");
    await writeBlogAutopilotNow();
    await test.db.update(blogAutopilotRuns).set({ status: "done", detail: { costs: { "plan-article": 0.3, "write-part-1": 0.2234, "picture-en-1": 0.19, "picture-en-2": 0.19, "translate-it-fields": 0.12, bogus: "x" }, translations: { it: "post-it", de: "post-de" }, words: 3412, warnings: ["The article has 2 tables; the blog's posts have 3 to 5.", 7] } });
    const [run] = (await getBlogAutopilotAdmin()).runs;
    expect(run.costUsd).toBeCloseTo(1.0234, 6);
    expect(run.costs.writing).toBeCloseTo(0.5234, 6);
    expect(run.costs.pictures).toBeCloseTo(0.38, 6);
    expect(run.costs.translations).toBeCloseTo(0.12, 6);
    expect(run.translations).toBe(2);
    expect(run).toMatchObject({
      words: 3412,
      warnings: ["The article has 2 tables; the blog's posts have 3 to 5."],
    });
  });

  it("is refused with nothing to write, without the AI, and for anyone but an administrator", async () => {
    expect(await writeBlogAutopilotNow()).toEqual({ ok: false, error: "Add a topic first - nothing is waiting to be written" });
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    await add("First");
    expect(await writeBlogAutopilotNow()).toMatchObject({ ok: false, error: expect.stringContaining("ANTHROPIC_API_KEY") });
    expect(await queue()).toEqual(["First"]);
    state.session = null;
    await expect(writeBlogAutopilotNow()).rejects.toThrow();
  });
});

describe("RepGet's own topics", () => {
  beforeEach(() => {
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    suggest.topics.mockReset();
  });

  it("wait behind the administrators' topics, also ones added later", async () => {
    await add("Mine one");
    await test.db.insert(blogAutopilotTopics).values([
      { topic: "RepGet's one", source: "suggested", sortOrder: 50 },
      { topic: "RepGet's two", source: "suggested", sortOrder: 51 },
    ]);
    await add("Mine two", "Mine three");
    expect(await queue()).toEqual(["Mine one", "Mine two", "Mine three", "RepGet's one", "RepGet's two"]);
  });

  it("are chosen on request, and the choice is in the admin log", async () => {
    suggest.topics.mockResolvedValueOnce({ added: ["One", "Two"], costUsd: 0.06 });
    expect(await suggestBlogAutopilotTopics()).toEqual({ ok: true, data: { added: ["One", "Two"] } });
    expect(suggest.topics).toHaveBeenCalledWith({ requestedBy: ADMIN });
    const [log] = await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.summary, "RepGet chose 2 topics for the blog autopilot"));
    expect(log).toMatchObject({ actorEmail: ADMIN, action: "blog.autopilot_topics_added", detail: { topics: ["One", "Two"], source: "suggested", costUsd: 0.06 } });
  });

  it("say why they could not be chosen", async () => {
    suggest.topics.mockRejectedValueOnce(new suggest.SuggestError("Search data is not set up on this server"));
    expect(await suggestBlogAutopilotTopics()).toEqual({ ok: false, error: "Search data is not set up on this server" });
    vi.spyOn(console, "error").mockImplementation(() => {});
    suggest.topics.mockRejectedValueOnce(new Error("socket hang up"));
    expect(await suggestBlogAutopilotTopics()).toEqual({ ok: false, error: "RepGet could not choose topics just now. Try again in a minute." });
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect(await suggestBlogAutopilotTopics()).toMatchObject({ ok: false, error: expect.stringContaining("ANTHROPIC_API_KEY") });
    expect(suggest.topics).toHaveBeenCalledTimes(2);
  });
});
