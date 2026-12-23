import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { impactProjects, impactPublications } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * "Suggest a publication" on a public Impact report, on a database made from
 * the real migrations (0144 included): what a reader may send, that a
 * suggestion is in no number and not in the report until the owner adds it,
 * how many a visitor may send, and the owner's email at most once a day. No
 * email leaves the computer: the sender is a stand-in. Every name, link and
 * address here is made up.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }), isDatabaseConfigured: () => true }));
vi.mock("@/lib/admin/guard", () => ({ isAdminEmail: () => false }));
vi.mock("@/lib/site-url", () => ({ siteUrl: () => "https://app.example.test" }));

import { readManageProject, removeRow, setInReport } from "./manage";
import { isSuggestion } from "./manage-types";
import { readPublicReport } from "./report";
import { mailSuggestions, SUGGEST_MIN_ELAPSED_MS, SUGGEST_RATE, suggestionsEmail, suggestPublication, type SuggestInput } from "./suggest";

let test: TestDb;
const NOW = new Date("2026-12-23T12:00:00Z");
const tag = () => randomUUID().slice(0, 8);

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
}, 240_000);

async function owner(locale = "en") {
  const userId = `u_${tag()}`;
  await test.db.insert(user).values({ id: userId, name: "Owner", email: `${userId}@mail.test`, emailVerified: true, locale });
  const orgId = `org_${tag()}`;
  await test.db.insert(organization).values({ id: orgId, name: "WS", slug: orgId, createdAt: NOW });
  await test.db.insert(member).values({ id: `m_${tag()}`, organizationId: orgId, userId, role: "owner", createdAt: NOW });
  return { userId, orgId, email: `${userId}@mail.test` };
}

async function project(more: Partial<typeof impactProjects.$inferInsert> = {}, who?: Awaited<ReturnType<typeof owner>>) {
  const mine = who ?? (await owner());
  const [row] = await test.db
    .insert(impactProjects)
    .values({ organizationId: mine.orgId, createdBy: mine.userId, name: "Bread week", preparedBy: "Alpine Bakery", slug: `p-${tag()}`, reportReference: `RGI-${tag()}`, visibility: "public", publishedAt: NOW, ...more })
    .returning();
  return { project: row, who: mine };
}

const input = (slug: string, more: Partial<SuggestInput> = {}): SuggestInput => ({ slug, url: `https://news.example.org/bread-week-${tag()}`, email: "", trap: "", elapsedMs: 5_000, ...more });
const visitor = () => ({ visitor: `v_${tag()}` });
const kept = (projectId: string) => test.db.select().from(impactPublications).where(eq(impactPublications.projectId, projectId));

describe("suggestPublication", () => {
  it("keeps a reader's link as a waiting suggestion, in no number and not in the report", async () => {
    const { project: mine, who } = await project();
    expect(await suggestPublication(input(mine.slug, { url: "https://www.news.example.org/bread-week", email: " Reader@Mail.Test " }), visitor(), undefined, NOW)).toEqual({ ok: true });
    const [row] = await kept(mine.id);
    expect(row).toMatchObject({ channel: "article", relationship: "mention", publisher: "news.example.org", approval: "pending", inPublicReport: false, suggesterEmail: "reader@mail.test", source: "manual" });
    expect(row.suggestedAt?.toISOString()).toBe(NOW.toISOString());

    const report = (await readPublicReport(mine.slug, undefined, NOW))!;
    expect(report.rows).toHaveLength(0);
    expect(JSON.stringify(report)).not.toContain("reader@mail.test");

    const desk = (await readManageProject({ userId: who.userId, admin: null }, mine.id, undefined, NOW))!.project;
    const waiting = desk.rows.filter(isSuggestion);
    expect(waiting).toHaveLength(1);
    expect(waiting[0]).toMatchObject({ url: "https://www.news.example.org/bread-week", suggesterEmail: "reader@mail.test" });
  });

  it("'Add to report' puts it in the report; 'Dismiss' deletes it", async () => {
    const { project: mine, who } = await project();
    const actor = { userId: who.userId, admin: null };
    await suggestPublication(input(mine.slug, { url: "https://news.example.org/one" }), visitor(), undefined, NOW);
    await suggestPublication(input(mine.slug, { url: "https://news.example.org/two" }), visitor(), undefined, NOW);
    const [one, two] = (await kept(mine.id)).sort((a, b) => a.url!.localeCompare(b.url!));
    expect((await setInReport(actor, mine.id, { recordId: one.id }, true, undefined, NOW)).ok).toBe(true);
    expect((await removeRow(actor, mine.id, { recordId: two.id }, undefined, NOW)).ok).toBe(true);
    const left = await kept(mine.id);
    expect(left.map((row) => [row.url, row.approval, row.inPublicReport])).toEqual([["https://news.example.org/one", "approved", true]]);
    expect((await readPublicReport(mine.slug, undefined, NOW))!.rows.map((row) => row.url)).toEqual(["https://news.example.org/one"]);
    // A dismissed link may be sent again.
    expect(await suggestPublication(input(mine.slug, { url: "https://news.example.org/two" }), visitor(), undefined, NOW)).toEqual({ ok: true });
  });

  it("thanks a bot without keeping anything", async () => {
    const { project: mine } = await project();
    expect(await suggestPublication(input(mine.slug, { trap: "https://spam.example.org" }), visitor(), undefined, NOW)).toEqual({ ok: true });
    expect(await suggestPublication(input(mine.slug, { elapsedMs: SUGGEST_MIN_ELAPSED_MS - 1 }), visitor(), undefined, NOW)).toEqual({ ok: true });
    expect(await suggestPublication(input(mine.slug, { elapsedMs: Number.NaN }), visitor(), undefined, NOW)).toEqual({ ok: true });
    expect(await kept(mine.id)).toHaveLength(0);
  });

  it("refuses what is not a full public link, Network posts, short links and a wrong email", async () => {
    const { project: mine } = await project();
    const refused = async (more: Partial<SuggestInput>) => suggestPublication(input(mine.slug, more), visitor(), undefined, NOW);
    expect(await refused({ url: "" })).toEqual({ ok: false, code: "url" });
    expect(await refused({ url: "not a link" })).toEqual({ ok: false, code: "url" });
    expect(await refused({ url: "http://localhost:3000/post" })).toEqual({ ok: false, code: "url" });
    expect(await refused({ url: `https://news.example.org/${"a".repeat(3000)}` })).toEqual({ ok: false, code: "url" });
    expect(await refused({ url: "https://repget.com/network/post/abc" })).toEqual({ ok: false, code: "network" });
    expect(await refused({ url: "https://www.facebook.com/share/p/AbC123/" })).toEqual({ ok: false, code: "short_link" });
    expect(await refused({ email: "not-an-email" })).toEqual({ ok: false, code: "email" });
    expect(await kept(mine.id)).toHaveLength(0);
  });

  it("refuses a link the project has already, however it is written", async () => {
    const { project: mine } = await project();
    await suggestPublication(input(mine.slug, { url: "https://news.example.org/bread" }), visitor(), undefined, NOW);
    expect(await suggestPublication(input(mine.slug, { url: "https://www.news.example.org/bread/" }), visitor(), undefined, NOW)).toEqual({ ok: false, code: "duplicate" });
    expect(await kept(mine.id)).toHaveLength(1);
  });

  it("is closed on private, sample, removed and unknown reports", async () => {
    const shut = [(await project({ visibility: "private" })).project, (await project({ isSample: true })).project, (await project({ removedAt: NOW })).project];
    for (const one of shut) expect(await suggestPublication(input(one.slug), visitor(), undefined, NOW)).toEqual({ ok: false, code: "closed" });
    expect(await suggestPublication(input("p-nothing-here"), visitor(), undefined, NOW)).toEqual({ ok: false, code: "closed" });
    for (const one of shut) expect(await kept(one.id)).toHaveLength(0);
  });

  it(`takes ${SUGGEST_RATE.perVisitorPerHour} an hour from one visitor, then asks for later`, async () => {
    const { project: mine } = await project();
    const same = visitor();
    for (let i = 0; i < SUGGEST_RATE.perVisitorPerHour; i += 1) expect(await suggestPublication(input(mine.slug), same, undefined, NOW)).toEqual({ ok: true });
    expect(await suggestPublication(input(mine.slug), same, undefined, NOW)).toEqual({ ok: false, code: "too_many" });
    // Somebody else is not held back, and an hour later the first one may again.
    expect(await suggestPublication(input(mine.slug), visitor(), undefined, NOW)).toEqual({ ok: true });
    expect(await suggestPublication(input(mine.slug), same, undefined, new Date(NOW.getTime() + 3_601_000))).toEqual({ ok: true });
    expect(await kept(mine.id)).toHaveLength(SUGGEST_RATE.perVisitorPerHour + 2);
  });
});

describe("mailSuggestions", () => {
  const sender = () => vi.fn<(mail: { to: string; subject: string; html: string; text: string; idempotencyKey?: string }) => Promise<{ ok: true; id: string }>>(async () => ({ ok: true, id: "e_1" }));
  const mailsTo = (send: ReturnType<typeof sender>, email: string) => send.mock.calls.map(([mail]) => mail).filter((mail) => mail.to === email);

  it("tells the owner once a day, in their language, only about new suggestions", async () => {
    const who = await owner("ro");
    const { project: mine } = await project({ name: "Bread week" }, who);
    await suggestPublication(input(mine.slug), visitor(), undefined, NOW);
    await suggestPublication(input(mine.slug), visitor(), undefined, NOW);

    const send = sender();
    await mailSuggestions(undefined, new Date(NOW.getTime() + 60_000), send as never);
    const [mail] = mailsTo(send, who.email);
    expect(mail.subject).toContain("Bread week");
    expect(mail.html).toContain(`https://app.example.test/dashboard/impact/${mine.id}`);
    expect(mail.idempotencyKey).toBe(`impact-suggestions:${mine.id}:2026-12-23`);

    // A new one the same day waits for tomorrow; nothing new, no email.
    await suggestPublication(input(mine.slug), visitor(), undefined, new Date(NOW.getTime() + 120_000));
    await mailSuggestions(undefined, new Date(NOW.getTime() + 3_600_000), send as never);
    expect(mailsTo(send, who.email)).toHaveLength(1);
    await mailSuggestions(undefined, new Date(NOW.getTime() + 25 * 3_600_000), send as never);
    expect(mailsTo(send, who.email)).toHaveLength(2);
    expect(mailsTo(send, who.email)[1].subject).toBe(suggestionsEmail("ro", mine, 1).subject);
    await mailSuggestions(undefined, new Date(NOW.getTime() + 50 * 3_600_000), send as never);
    expect(mailsTo(send, who.email)).toHaveLength(2);
  });

  it("tries again the next day when the email was not sent", async () => {
    const who = await owner();
    const { project: mine } = await project({}, who);
    await suggestPublication(input(mine.slug), visitor(), undefined, NOW);
    const failing = vi.fn(async (mail: { to: string }) => (mail.to === who.email ? { ok: false as const, error: "down" } : { ok: true as const, id: "e_2" }));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await mailSuggestions(undefined, new Date(NOW.getTime() + 60_000), failing as never);
    warn.mockRestore();
    const [after] = await test.db.select({ mailedAt: impactProjects.suggestionsMailedAt }).from(impactProjects).where(eq(impactProjects.id, mine.id));
    expect(after.mailedAt).toBeNull();
    const send = sender();
    await mailSuggestions(undefined, new Date(NOW.getTime() + 120_000), send as never);
    expect(mailsTo(send, who.email)).toHaveLength(1);
  });

  it("writes the email in every language with the right plural", () => {
    expect(suggestionsEmail("en", { id: "p1", name: "Bread week" }, 1).subject).not.toBe(suggestionsEmail("en", { id: "p1", name: "Bread week" }, 3).subject);
    for (const locale of ["en", "es", "fr", "it", "de", "ro"] as const) {
      const mail = suggestionsEmail(locale, { id: "p1", name: "Bread <week>" }, 3);
      expect(mail.subject).toContain("3");
      expect(mail.html).toContain("Bread &lt;week&gt;");
      expect(mail.html + mail.subject).not.toMatch(/\{(?:project|count)\}/);
    }
  });
});
