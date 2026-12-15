import { randomUUID } from "node:crypto";

import { and, eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { user } from "@/lib/db/auth-tables";
import { addonPurchases, creditLedger, member, organization, websiteProjectFiles, websiteProjectMessages, websiteProjects } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * The website project workspace (Dec 8 ticket) on a disposable database:
 * who sees what, the one quote and its payment through the ordinary wallet,
 * stages, approvals, files and their retention, and the emails each step
 * sends - to the customer in their language, to the administrators in English.
 */

const state = vi.hoisted(() => ({
  db: null as unknown,
  org: { orgId: "", userId: "" },
  guest: false,
  admin: { userId: "admin_1", email: "admin@repget.test" } as { userId: string; email: string } | null,
  stored: new Map<string, number>(),
}));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const notifyMock = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@/lib/notifications/create", () => ({ notify: notifyMock }));
const sendEmail = vi.hoisted(() => vi.fn<(options: { to: string; subject: string; html: string; text: string }) => Promise<{ ok: true; id: string }>>(async () => ({ ok: true as const, id: "email_1" })));
vi.mock("@/lib/email/send", () => ({ sendEmail, emailConfigured: () => true }));
vi.mock("@/lib/admin/guard", () => ({
  adminEmails: () => ["admin@repget.test"],
  requireAdmin: vi.fn(async () => {
    if (!state.admin) throw new Error("Not found");
    return state.admin;
  }),
  adminFromSession: () => null,
}));
vi.mock("@/lib/auth-guard", () => ({ getSession: vi.fn(async () => ({ user: { id: "admin_1", name: "Ana Admin" } })) }));
vi.mock("@/lib/tenant", () => ({ requireOrg: vi.fn(async () => ({ ...state.org, role: "owner" })) }));
vi.mock("@/lib/websites/accessible", () => ({ hasOnlySharedWork: vi.fn(async () => state.guest) }));
vi.mock("@/lib/i18n/app-locale", async () => {
  const { getMessages } = await import("@/lib/i18n/messages");
  return { getAppMessages: async () => ({ t: getMessages("en"), locale: "en" }) };
});
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("./files", () => ({
  projectStorageAvailable: () => true,
  projectFilePath: (org: string, project: string, file: string, ext: string) => `${org}/${project}/${file}.${ext}`,
  signedProjectUpload: vi.fn(async (path: string) => `https://storage.test/upload/${path}`),
  storedProjectFileSize: vi.fn(async (path: string) => state.stored.get(path) ?? null),
  deleteProjectFiles: vi.fn(async (paths: string[]) => {
    for (const path of paths) state.stored.delete(path);
    return true;
  }),
}));

import { payWebsiteProject } from "./actions";
import { adminSendMessage, adminSetQuote } from "./admin";
import { composeClientEmail } from "./emails";
import { composeAdminEmail } from "./notify";
import {
  completeHandover,
  declineProject,
  deleteExpiredProjectFiles,
  fileForReader,
  fileForUser,
  finishUpload,
  getAdminProject,
  getClientProject,
  listClientProjects,
  listInbox,
  markRead,
  postMessage,
  prepareUpload,
  requestApproval,
  respondToApproval,
  setQuote,
  startProject,
  updateBrief,
  updateStage,
  type ClientActor,
  type TeamActor,
} from "./service";
import { answerProjectApproval, getMyWebsiteProject, sendProjectMessage, startWebsiteProject } from "./workspace-actions";
import { checkProjectFile, MAX_PROJECT_FILE_BYTES } from "./workspace-shared";
import { LOCALES } from "@/lib/i18n/config";

let test: TestDb;
const team: TeamActor = { side: "team", userId: "admin_1", email: "admin@repget.test", name: "Ana Admin" };

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  // The administrator is a user too: messages and files name who wrote them.
  await test.db.insert(user).values({ id: team.userId, name: "Ana Admin", email: team.email, emailVerified: true, createdAt: new Date(), updatedAt: new Date() });
});
beforeEach(() => {
  sendEmail.mockClear();
  notifyMock.mockClear();
  state.guest = false;
  state.admin = { userId: "admin_1", email: "admin@repget.test" };
});

async function workspace(options: { locale?: string; balance?: number } = {}): Promise<ClientActor> {
  const organizationId = `org_${randomUUID().slice(0, 8)}`;
  const userId = `user_${randomUUID().slice(0, 8)}`;
  await test.db.insert(organization).values({ id: organizationId, name: `Studio ${organizationId.slice(4)}`, slug: organizationId, createdAt: new Date() });
  await test.db.insert(user).values({ id: userId, name: "Ada", email: `${userId}@example.com`, emailVerified: true, locale: options.locale ?? "en", createdAt: new Date(), updatedAt: new Date() });
  await test.db.insert(member).values({ id: randomUUID(), organizationId, userId, role: "owner", createdAt: new Date() });
  if (options.balance) await test.db.insert(creditLedger).values({ organizationId, type: "purchase", amount: options.balance, idempotencyKey: `seed:${randomUUID()}` });
  state.org = { orgId: organizationId, userId };
  return { side: "client", organizationId, userId, locale: "en" };
}

async function opened(actor: ClientActor, overrides: Partial<Parameters<typeof startProject>[1]> = {}) {
  const result = await startProject(actor, {
    kind: "new",
    requestKey: randomUUID(),
    name: "Aurenia Studio",
    siteType: "business",
    brief: "We are an interior design studio and need an elegant website.",
    domain: "aureniastudio.com",
    contactName: "Ada",
    contactEmail: "ada@example.com",
    ...overrides,
  });
  if (!result.ok) throw new Error(result.error);
  return result.id;
}

const emailsTo = (address: string) => sendEmail.mock.calls.map(([options]) => options).filter((options) => options.to === address);

describe("opening a project", () => {
  it("records the brief as the first message, once per form, and tells the administrators", async () => {
    const actor = await workspace();
    const requestKey = randomUUID();
    const input = { kind: "improvements" as const, requestKey, name: "Northline", siteType: "performance", brief: "Our mobile pages are slow and the form fails.", domain: "https://www.northline.example/shop", contactName: "Ada", contactEmail: "ADA@example.com" };
    const first = await startProject(actor, input);
    const again = await startProject(actor, input);
    expect(first.ok && again.ok && first.id === again.id && again.created === false).toBe(true);
    const [project] = await test.db.select().from(websiteProjects).where(eq(websiteProjects.organizationId, actor.organizationId));
    expect(project).toMatchObject({ kind: "improvements", stage: 0, status: "quote_requested", domain: "northline.example", siteType: "performance", contactEmail: "ada@example.com" });
    expect(project.existingUrl).toBe("https://www.northline.example/shop");
    const messages = await test.db.select().from(websiteProjectMessages).where(eq(websiteProjectMessages.projectId, project.id));
    expect(messages).toHaveLength(1);
    expect(messages[0]).toMatchObject({ author: "client", kind: "text", body: input.brief });
    expect(emailsTo("admin@repget.test")).toHaveLength(1);
    expect(emailsTo("admin@repget.test")[0].subject).toContain("New request: Website improvements");
  });

  it("refuses a short brief, a type of the other track, a bad domain or template, in the customer's language", async () => {
    const actor = { ...(await workspace()), locale: "de" as const };
    const base = { kind: "new" as const, requestKey: randomUUID(), name: "X", brief: "Long enough brief for a new website.", contactName: "A", contactEmail: "a@example.com" };
    expect(await startProject(actor, { ...base, brief: "short" })).toMatchObject({ ok: false, code: "briefShort", error: "Bitte beschreiben Sie Ihre Idee in mindestens 20 Zeichen." });
    expect(await startProject(actor, { ...base, siteType: "performance" })).toMatchObject({ ok: false, code: "siteType" });
    expect(await startProject(actor, { ...base, domain: "not a domain" })).toMatchObject({ ok: false, code: "domain" });
    expect(await startProject(actor, { ...base, conceptTemplate: "../x" })).toMatchObject({ ok: false, code: "template" });
  });

  it("stores the chosen concept template and posts the concept in the conversation", async () => {
    const actor = await workspace();
    const id = await opened(actor, { conceptTemplate: "business-classic" });
    const detail = await getClientProject(actor.organizationId, id);
    expect(detail?.conceptTemplate).toBe("business-classic");
    expect(detail?.messages.map((m) => m.kind)).toEqual(["text", "concept"]);
  });
});

describe("who sees what", () => {
  it("a customer sees only their own workspace's projects, and never an internal note or file", async () => {
    const mine = await workspace();
    const id = await opened(mine);
    const other = await workspace();

    expect(await getClientProject(other.organizationId, id)).toBeNull();
    expect(await listClientProjects(other.organizationId)).toEqual([]);
    expect(await postMessage(other, id, { body: "hello" })).toMatchObject({ ok: false, code: "notFound" });
    expect(await markRead(other, id)).toMatchObject({ ok: false, code: "notFound" });
    expect(await updateBrief(other, id, { name: "Taken", brief: "Trying to change someone else's brief." })).toMatchObject({ ok: false, code: "notFound" });

    await postMessage(team, id, { body: "Internal: check their budget", internal: true });
    await postMessage(team, id, { body: "Thanks, we are on it." });
    const seen = await getClientProject(mine.organizationId, id);
    expect(seen?.messages.map((m) => m.body)).toEqual([expect.stringContaining("interior design"), "Thanks, we are on it."]);
    const admin = await getAdminProject(id);
    expect(admin?.messages.some((m) => m.internal && m.body === "Internal: check their budget")).toBe(true);
    // A customer's message can never be marked internal.
    await postMessage({ ...mine }, id, { body: "From the client", internal: true } as never);
    const row = await test.db.select().from(websiteProjectMessages).where(eq(websiteProjectMessages.body, "From the client"));
    expect(row[0].internal).toBe(false);
  });

  it("files: the customer's own workspace only, never internal ones; administrators all", async () => {
    const mine = await workspace();
    const id = await opened(mine);
    const other = await workspace();

    const shared = await prepareUpload(team, id, { name: "design.pdf", type: "application/pdf", size: 2000 });
    const note = await prepareUpload(team, id, { name: "costs.pdf", type: "application/pdf", size: 2000, internal: true });
    if (!shared.ok || !note.ok) throw new Error("prepare failed");
    const rows = await test.db.select().from(websiteProjectFiles).where(eq(websiteProjectFiles.projectId, id));
    for (const file of rows) state.stored.set(file.storagePath, 2000);
    expect((await finishUpload(team, shared.fileId)).ok).toBe(true);
    expect((await finishUpload(team, note.fileId)).ok).toBe(true);

    expect(await fileForReader({ side: "client", organizationId: mine.organizationId }, shared.fileId)).toMatchObject({ fileName: "design.pdf" });
    expect(await fileForReader({ side: "client", organizationId: mine.organizationId }, note.fileId)).toBeNull();
    expect(await fileForReader({ side: "client", organizationId: other.organizationId }, shared.fileId)).toBeNull();
    expect(await fileForReader({ side: "team" }, note.fileId)).toMatchObject({ fileName: "costs.pdf" });
    expect(await fileForUser({ userId: mine.userId, isAdmin: false }, shared.fileId)).toMatchObject({ fileName: "design.pdf" });
    expect(await fileForUser({ userId: other.userId, isAdmin: false }, shared.fileId)).toBeNull();
    expect(await fileForUser({ userId: mine.userId, isAdmin: false }, note.fileId)).toBeNull();

    const detail = await getClientProject(mine.organizationId, id);
    expect(detail?.files.map((f) => f.name)).toEqual(["design.pdf"]);
    expect(detail?.files[0].href).toBe(`/api/website-projects/files/${shared.fileId}`);
    // The team's shared file was emailed to the customer; the internal one was not.
    expect(emailsTo("ada@example.com").map((e) => e.subject)).toEqual(["New file for Aurenia Studio"]);
  });

  it("unread counts: the customer's messages for the team, the team's (not notes) for the customer", async () => {
    const mine = await workspace();
    const id = await opened(mine);
    // Each step a few milliseconds apart: read markers compare times.
    const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
    let inbox = await listInbox({});
    expect(inbox.projects.find((p) => p.id === id)?.unread).toBe(1);
    await tick();
    await markRead(team, id);
    await tick();
    await postMessage(team, id, { body: "Note", internal: true });
    await postMessage(team, id, { body: "Hello from the team" });
    expect((await listClientProjects(mine.organizationId))[0].unread).toBe(1);
    await tick();
    await postMessage(mine, id, { body: "Thanks!" });
    inbox = await listInbox({});
    expect(inbox.projects.find((p) => p.id === id)?.unread).toBe(1);
    expect((await listClientProjects(mine.organizationId))[0].unread).toBe(0);
  });

  it("the workspace actions refuse someone here only for another workspace's website, and the admin actions anyone not an admin", async () => {
    const mine = await workspace();
    const id = await opened(mine);
    state.guest = true;
    expect(await sendProjectMessage(id, "hi")).toMatchObject({ ok: false });
    expect(await getMyWebsiteProject(id)).toBeNull();
    state.guest = false;
    expect((await getMyWebsiteProject(id))?.id).toBe(id);
    state.admin = null;
    await expect(adminSendMessage(id, "hi", false)).rejects.toThrow("Not found");
    await expect(adminSetQuote(id, { title: "T", scope: "A scope long enough", credits: 10 })).rejects.toThrow("Not found");
  });

  it("inbox filters and search", async () => {
    const mine = await workspace();
    const id = await opened(mine, { name: "Zebra Searchable Bakery" });
    await setQuote(team, id, { title: "Site", scope: "Five pages and a menu.", credits: 100 });
    expect((await listInbox({ query: "zebra searchable" })).projects.map((p) => p.id)).toEqual([id]);
    expect((await listInbox({ query: `WP-${id.replace(/-/g, "").slice(0, 6)}` })).projects.map((p) => p.id)).toContain(id);
    expect((await listInbox({ filter: "new" })).projects.some((p) => p.id === id)).toBe(false);
    expect((await listInbox({ filter: "active" })).projects.some((p) => p.id === id)).toBe(true);
    expect((await listInbox({ kind: "improvements" })).projects.some((p) => p.id === id)).toBe(false);
  });
});

describe("the quote and its payment", () => {
  it("one quote: replaced while unpaid, paid from the ordinary wallet, then closed to changes", async () => {
    const mine = await workspace({ locale: "fr", balance: 2000 });
    const id = await opened(mine);

    expect((await setQuote(team, id, { title: "Website development", scope: "Homepage, services, contact.", credits: 2400 })).ok).toBe(true);
    let [row] = await test.db.select().from(websiteProjects).where(eq(websiteProjects.id, id));
    expect(row).toMatchObject({ status: "quoted", stage: 1, creditCost: 2400, quoteTitle: "Website development" });
    expect(emailsTo("ada@example.com").at(-1)?.subject).toBe("Votre proposition pour Aurenia Studio est prête");

    expect((await setQuote(team, id, { title: "Website development v2", scope: "Homepage, services, blog.", credits: 2600 })).ok).toBe(true);
    expect(emailsTo("ada@example.com").at(-1)?.subject).toBe("Votre proposition pour Aurenia Studio a été mise à jour");
    const quotes = await test.db.select().from(websiteProjectMessages).where(and(eq(websiteProjectMessages.projectId, id), eq(websiteProjectMessages.kind, "quote")));
    expect(quotes.map((q) => [q.credits, q.status]).sort()).toEqual([
      [2400, "replaced"],
      [2600, "open"],
    ]);

    // The price on screen is compared, never charged: the old one is refused.
    state.org = { orgId: mine.organizationId, userId: mine.userId };
    expect(await payWebsiteProject(id, 2400)).toMatchObject({ ok: false, reason: "price_changed", credits: 2600 });
    expect(await payWebsiteProject(id, 2600)).toMatchObject({ ok: false, reason: "not_enough" });
    [row] = await test.db.select().from(websiteProjects).where(eq(websiteProjects.id, id));
    expect(row.stage).toBe(1);

    await test.db.insert(creditLedger).values({ organizationId: mine.organizationId, type: "purchase", amount: 1000, idempotencyKey: `seed:${randomUUID()}` });
    expect(await payWebsiteProject(id, 2600)).toEqual({ ok: true, credits: 2600 });
    expect(await payWebsiteProject(id, 2600)).toEqual({ ok: true, credits: 2600 });
    [row] = await test.db.select().from(websiteProjects).where(eq(websiteProjects.id, id));
    expect(row).toMatchObject({ status: "paid", stage: 2, creditsPaid: 2600 });
    const [{ balance }] = await test.db
      .select({ balance: sql<number>`sum(${creditLedger.amount})::int` })
      .from(creditLedger)
      .where(eq(creditLedger.organizationId, mine.organizationId));
    expect(balance).toBe(400);
    const purchase = await test.db.select().from(addonPurchases).where(eq(addonPurchases.id, id));
    expect(purchase).toHaveLength(1);
    const messages = await test.db.select().from(websiteProjectMessages).where(eq(websiteProjectMessages.projectId, id));
    expect(messages.find((m) => m.kind === "quote" && m.credits === 2600)?.status).toBe("paid");
    expect(messages.some((m) => m.author === "system" && m.kind === "progress" && m.stage === 2 && m.credits === 2600)).toBe(true);
    expect(emailsTo("admin@repget.test").at(-1)?.subject).toContain("Paid:");

    // Extra work after payment is a new request.
    expect(await setQuote(team, id, { title: "More", scope: "Another page please.", credits: 100 })).toMatchObject({ ok: false, code: "stale" });
    expect(await declineProject(team, id, "Too late")).toMatchObject({ ok: false });
  });

  it("an improvement project is paid under its own add-on", async () => {
    const mine = await workspace({ balance: 500 });
    const id = await opened(mine, { kind: "improvements", siteType: "technical" });
    await setQuote(team, id, { title: "Fix the form", scope: "Repair the enquiry form and test it.", credits: 300 });
    state.org = { orgId: mine.organizationId, userId: mine.userId };
    expect(await payWebsiteProject(id, 300)).toEqual({ ok: true, credits: 300 });
    const [purchase] = await test.db.select().from(addonPurchases).where(eq(addonPurchases.id, id));
    expect(purchase.creditsPaid).toBe(300);
  });
});

describe("stages, approvals and the handover", () => {
  it("work stages need the payment; the last stage is the handover's; each change emails the stage in the customer's language", async () => {
    const mine = await workspace({ locale: "ro", balance: 1000 });
    const id = await opened(mine, { kind: "improvements", siteType: "seo" });
    expect(await updateStage(team, id, { stage: 3 })).toMatchObject({ ok: false });
    expect(await updateStage(team, id, { stage: 5 })).toMatchObject({ ok: false });
    expect(await completeHandover(team, id, { notes: "Done and dusted" })).toMatchObject({ ok: false });

    await setQuote(team, id, { title: "SEO fixes", scope: "Titles, metadata, internal links.", credits: 1000 });
    state.org = { orgId: mine.organizationId, userId: mine.userId };
    await payWebsiteProject(id, 1000);
    sendEmail.mockClear();

    expect(await updateStage(team, id, { stage: 3, details: "Titles are done." })).toEqual({ ok: true, stageChanged: true });
    expect(emailsTo("ada@example.com")[0].subject).toBe("Aurenia Studio: Implementare");
    expect(emailsTo("ada@example.com")[0].text).toContain("Titles are done.");
    expect(await updateStage(team, id, { stage: 3, details: "Metadata next." })).toEqual({ ok: true, stageChanged: false });
    expect(emailsTo("ada@example.com")[1].subject).toBe("Noutăți despre Aurenia Studio");

    // The database itself refuses "completed" without the handover.
    await expect(test.db.update(websiteProjects).set({ stage: 5 }).where(eq(websiteProjects.id, id))).rejects.toThrow();

    expect(await completeHandover(team, id, { finalUrl: "aurenia.example", notes: "Access details are in the shared file." })).toEqual({ ok: true });
    const [row] = await test.db.select().from(websiteProjects).where(eq(websiteProjects.id, id));
    expect(row).toMatchObject({ status: "fulfilled", stage: 5, finalUrl: "https://aurenia.example/" });
    const [purchase] = await test.db.select().from(addonPurchases).where(eq(addonPurchases.id, id));
    expect(purchase.status).toBe("fulfilled");
    const handover = emailsTo("ada@example.com").at(-1)!;
    expect(handover.subject).toBe("Aurenia Studio este finalizat");
    expect(handover.text).toContain("https://aurenia.example/");
    expect(await updateStage(team, id, { stage: 4 })).toMatchObject({ ok: false });
    expect(await requestApproval(team, id, { title: "Late review" })).toMatchObject({ ok: false });
  });

  it("approvals are answered once, by the project's own workspace; changes need feedback; the team hears of it", async () => {
    const mine = await workspace();
    const id = await opened(mine);
    expect((await requestApproval(team, id, { title: "Homepage design - V1", details: "Please check the hero." })).ok).toBe(true);
    expect(emailsTo("ada@example.com").at(-1)?.subject).toBe("Your review is requested: Aurenia Studio");
    const [approval] = await test.db.select().from(websiteProjectMessages).where(and(eq(websiteProjectMessages.projectId, id), eq(websiteProjectMessages.kind, "approval")));

    const other = await workspace();
    expect(await respondToApproval(other, approval.id, { approve: true })).toMatchObject({ ok: false, code: "approvalClosed" });
    expect(await respondToApproval(mine, approval.id, { approve: false })).toMatchObject({ ok: false, code: "feedbackEmpty" });
    sendEmail.mockClear();
    state.org = { orgId: mine.organizationId, userId: mine.userId };
    expect(await answerProjectApproval(approval.id, { approve: false, feedback: "Bigger photos, please." })).toEqual({ ok: true });
    expect(emailsTo("admin@repget.test")[0].subject).toContain("Changes requested");
    expect(await respondToApproval(mine, approval.id, { approve: true })).toMatchObject({ ok: false, code: "approvalClosed" });
    const [answered] = await test.db.select().from(websiteProjectMessages).where(eq(websiteProjectMessages.id, approval.id));
    expect(answered).toMatchObject({ status: "revision", response: "Bigger photos, please." });
    expect((await listInbox({})).projects.find((p) => p.id === id)?.unread).toBeGreaterThan(0);
  });

  it("declining tells the customer why, and closes the quote", async () => {
    const mine = await workspace({ locale: "es" });
    const id = await opened(mine);
    await setQuote(team, id, { title: "Site", scope: "Five pages and a menu.", credits: 100 });
    expect(await declineProject(team, id, "We do not build casinos.")).toEqual({ ok: true });
    const last = emailsTo("ada@example.com").at(-1)!;
    expect(last.subject).toBe("Sobre su solicitud: Aurenia Studio");
    expect(last.text).toContain("We do not build casinos.");
    const quotes = await test.db.select().from(websiteProjectMessages).where(and(eq(websiteProjectMessages.projectId, id), eq(websiteProjectMessages.kind, "quote")));
    expect(quotes.every((q) => q.status === "replaced")).toBe(true);
  });
});

describe("messages and emails", () => {
  it("the customer's message emails the administrators; the team's emails the customer; a note emails nobody", async () => {
    const mine = await workspace({ locale: "it" });
    const id = await opened(mine);
    sendEmail.mockClear();
    state.org = { orgId: mine.organizationId, userId: mine.userId };
    expect((await sendProjectMessage(id, "Here is our logo idea")).ok).toBe(true);
    expect(emailsTo("admin@repget.test")).toHaveLength(1);
    expect(emailsTo("admin@repget.test")[0].text).toContain("Here is our logo idea");
    expect(emailsTo("ada@example.com")).toHaveLength(0);

    sendEmail.mockClear();
    await postMessage(team, id, { body: "Noted", internal: true });
    expect(sendEmail).not.toHaveBeenCalled();
    await postMessage(team, id, { body: "Grazie, ci lavoriamo." });
    expect(emailsTo("ada@example.com")[0].subject).toBe("Nuovo messaggio su Aurenia Studio");
    expect(notifyMock).toHaveBeenCalledWith(expect.objectContaining({ organizationId: mine.organizationId, type: "website.message", href: `/website-projects?project=${id}` }));
  });

  it("every email in every language fills its placeholders", () => {
    const keys = ["message", "file", "quote", "quoteReplaced", "approval", "progress", "stage", "handover", "declined"] as const;
    for (const locale of LOCALES) {
      for (const key of keys) {
        const composed = composeClientEmail(
          { projectId: randomUUID(), key, credits: 1200, vars: { title: "Homepage", file: "logo.png" }, excerpt: "Some <b>words</b>", finalUrl: "https://x.example/", reason: "r", stageOf: { track: "creation", stage: 2 } },
          { name: "Aurenia" },
          locale,
        );
        expect(`${composed.subject} ${composed.text}`).not.toMatch(/\{[a-z]+\}/);
        expect(composed.html).not.toContain("<b>words</b>");
        expect(composed.html).toContain(`lang="${locale}"`);
      }
    }
    for (const stage of ["requested", "paid", "message", "approved", "revision"] as const) {
      const composed = composeAdminEmail({ organizationId: "o", kindLabel: "New website", stage, credits: 5, projectName: "A", projectId: "p", excerpt: "<x>" }, "W");
      expect(composed.html).not.toContain("<x>");
      expect(composed.link).toContain("/admin/website-projects?project=p");
    }
  });

  it("says a client shared a file, and quotes only what they wrote (15 Dec)", () => {
    const event = { organizationId: "o", kindLabel: "Website improvements", stage: "message" as const, projectName: "A", projectId: "p", fileName: "menu <1>.pdf" };
    const composed = composeAdminEmail({ ...event, excerpt: null }, "W");
    expect(composed.subject).toBe("New file: A (W)");
    expect(composed.text).toContain("A (W) shared a file in their website improvements project: menu <1>.pdf");
    expect(composed.html).not.toContain("<blockquote");
    expect(composed.html).not.toContain("<1>");
    expect(composeAdminEmail({ ...event, excerpt: "Our new menu" }, "W").html).toContain("Our new menu</blockquote>");
    // The request itself carries the brief, cut to a readable length.
    const requested = composeAdminEmail({ ...event, stage: "requested", fileName: null, excerpt: "b".repeat(900) }, "W");
    expect(requested.text).toContain(`${"b".repeat(599)}…`);
    expect(requested.text).not.toContain("b".repeat(600));
  });

  it("starting through the workspace action uses the caller's own workspace", async () => {
    const mine = await workspace();
    state.org = { orgId: mine.organizationId, userId: mine.userId };
    const result = await startWebsiteProject({ kind: "redesign", requestKey: randomUUID(), name: "Forma", siteType: "portfolio", brief: "A new design for our portfolio site.", domain: "forma.example", contactName: "A", contactEmail: "a@example.com" });
    expect(result.ok).toBe(true);
    const rows = await test.db.select().from(websiteProjects).where(eq(websiteProjects.organizationId, mine.organizationId));
    expect(rows.map((r) => r.kind)).toEqual(["redesign"]);
  });
});

describe("files", () => {
  it("checks type, size and name before anything is stored", () => {
    expect(checkProjectFile({ name: "logo.png", type: "image/png", size: 10 })).toMatchObject({ ok: true });
    expect(checkProjectFile({ name: "brief.docx", type: "", size: 10 })).toMatchObject({ ok: true, contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
    expect(checkProjectFile({ name: "site.zip", type: "application/x-zip-compressed", size: 10 })).toMatchObject({ ok: true });
    expect(checkProjectFile({ name: "virus.exe", type: "application/octet-stream", size: 10 })).toMatchObject({ ok: false, reason: "type" });
    expect(checkProjectFile({ name: "fake.png", type: "application/pdf", size: 10 })).toMatchObject({ ok: false, reason: "type" });
    expect(checkProjectFile({ name: "big.pdf", type: "application/pdf", size: MAX_PROJECT_FILE_BYTES + 1 })).toMatchObject({ ok: false, reason: "size" });
    expect(checkProjectFile({ name: "a/b.pdf", type: "application/pdf", size: 10 })).toMatchObject({ ok: false, reason: "name" });
  });

  it("a file is shown only once it arrived, at the size storage reports; nobody else can finish it", async () => {
    const mine = await workspace();
    const id = await opened(mine);
    const prepared = await prepareUpload(mine, id, { name: "photo.jpg", type: "image/jpeg", size: 100 });
    if (!prepared.ok) throw new Error("prepare failed");
    expect(await finishUpload(mine, prepared.fileId)).toMatchObject({ ok: false, code: "uploadMissing" });
    const [file] = await test.db.select().from(websiteProjectFiles).where(eq(websiteProjectFiles.id, prepared.fileId));
    state.stored.set(file.storagePath, 4321);
    const other = await workspace();
    expect(await finishUpload(other, prepared.fileId)).toMatchObject({ ok: false, code: "notFound" });
    expect((await getClientProject(mine.organizationId, id))?.files).toEqual([]);
    expect((await finishUpload(mine, prepared.fileId)).ok).toBe(true);
    const detail = await getClientProject(mine.organizationId, id);
    expect(detail?.files[0]).toMatchObject({ name: "photo.jpg", size: 4321, previewHref: `/api/website-projects/files/${prepared.fileId}?inline=1` });
    expect(detail?.messages.at(-1)).toMatchObject({ kind: "file", author: "client" });

    state.stored.set("x", 1);
    const big = await prepareUpload(mine, id, { name: "big.pdf", type: "application/pdf", size: 100 });
    if (!big.ok) throw new Error("prepare failed");
    const [bigFile] = await test.db.select().from(websiteProjectFiles).where(eq(websiteProjectFiles.id, big.fileId));
    state.stored.set(bigFile.storagePath, MAX_PROJECT_FILE_BYTES + 5);
    expect(await finishUpload(mine, big.fileId)).toMatchObject({ ok: false, code: "fileSize" });
    expect(await test.db.select().from(websiteProjectFiles).where(eq(websiteProjectFiles.id, big.fileId))).toEqual([]);
  });

  it("emails the team once for a file a client shares, and not for one RepGet adds (quiet)", async () => {
    const mine = await workspace();
    const id = await opened(mine);
    expect(emailsTo("admin@repget.test").at(-1)?.subject).toContain("New request");
    const upload = async (name: string, options?: { quiet?: boolean }) => {
      const prepared = await prepareUpload(mine, id, { name, type: "image/jpeg", size: 100 });
      if (!prepared.ok) throw new Error("prepare failed");
      const [file] = await test.db.select().from(websiteProjectFiles).where(eq(websiteProjectFiles.id, prepared.fileId));
      state.stored.set(file.storagePath, 100);
      sendEmail.mockClear();
      expect((await finishUpload(mine, prepared.fileId, options)).ok).toBe(true);
      return emailsTo("admin@repget.test");
    };
    expect(await upload("improvement-preview.jpg", { quiet: true })).toEqual([]);
    const sent = await upload("photo.jpg");
    expect(sent).toHaveLength(1);
    expect(sent[0].subject).toContain("New file");
    // Both are in the conversation.
    expect((await getClientProject(mine.organizationId, id))?.messages.filter((message) => message.kind === "file")).toHaveLength(2);
  });

  it("deletes stored files six months after the project ended, and unfinished uploads after a day", async () => {
    const mine = await workspace({ balance: 100 });
    const ended = await opened(mine);
    const open = await opened(mine, { requestKey: randomUUID() });
    for (const id of [ended, open]) {
      const prepared = await prepareUpload(mine, id, { name: "a.pdf", type: "application/pdf", size: 10 });
      if (!prepared.ok) throw new Error("prepare failed");
      const [file] = await test.db.select().from(websiteProjectFiles).where(eq(websiteProjectFiles.id, prepared.fileId));
      state.stored.set(file.storagePath, 10);
      await finishUpload(mine, prepared.fileId);
    }
    const stale = await prepareUpload(mine, open, { name: "never.pdf", type: "application/pdf", size: 10 });
    if (!stale.ok) throw new Error("prepare failed");
    await test.db.update(websiteProjectFiles).set({ createdAt: new Date(Date.now() - 2 * 86_400_000) }).where(eq(websiteProjectFiles.id, stale.fileId));

    await setQuote(team, ended, { title: "Site", scope: "Five pages and a menu.", credits: 100 });
    state.org = { orgId: mine.organizationId, userId: mine.userId };
    await payWebsiteProject(ended, 100);
    await completeHandover(team, ended, { notes: "All done here." });

    const now = new Date();
    // Five months on: kept.
    await test.db.update(websiteProjects).set({ fulfilledAt: new Date(now.getTime() - 150 * 86_400_000) }).where(eq(websiteProjects.id, ended));
    let result = await deleteExpiredProjectFiles(now);
    expect(result.deleted).toBe(0);
    expect(result.abandoned).toBeGreaterThanOrEqual(1);
    expect(await test.db.select().from(websiteProjectFiles).where(eq(websiteProjectFiles.id, stale.fileId))).toEqual([]);

    // Seven months on: gone from storage, the row kept as deleted, the open project's file untouched.
    await test.db.update(websiteProjects).set({ fulfilledAt: new Date(now.getTime() - 210 * 86_400_000) }).where(eq(websiteProjects.id, ended));
    result = await deleteExpiredProjectFiles(now);
    expect(result.deleted).toBe(1);
    const files = await test.db.select().from(websiteProjectFiles).where(eq(websiteProjectFiles.organizationId, mine.organizationId));
    expect(files.find((f) => f.projectId === ended)).toMatchObject({ status: "deleted" });
    expect(files.find((f) => f.projectId === open)).toMatchObject({ status: "ready" });
    const detail = await getClientProject(mine.organizationId, ended);
    expect(detail?.files[0].href).toBeNull();
  });
});
