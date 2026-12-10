import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { billingCheckouts, freePlanAccounts, platformControls, websites } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";

/**
 * "Confirm your email" 1 hour and 24 hours after sign-up (owner + Daniel,
 * 2026-12-10): a real business (wobblerborze.hu) added its website, never
 * confirmed the address, and nothing was written. Only while that is still
 * so, checked again at each moment.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
const sent = vi.hoisted(() => ({
  sendEmail: vi.fn<(options: { to: string; subject: string; text: string; html: string }) => Promise<{ ok: true; id: string }>>(async () => ({
    ok: true as const,
    id: `msg_${Math.random().toString(36).slice(2)}`,
  })),
}));
vi.mock("@/lib/email/send", () => sent);
vi.mock("@/inngest/client", () => ({
  inngest: { createFunction: vi.fn((config: unknown, handler: unknown) => ({ config, handler })) },
}));

import { lifecycleConfirmReminder } from "@/inngest/functions/lifecycle-emails";
import { LIFECYCLE_CONTROL_KEY } from "@/lib/email/lifecycle";
import { emailConfirmReminder } from "@/lib/email/lifecycle-triggers";

process.env.BETTER_AUTH_SECRET = "test-secret-for-unsubscribe-links";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});
beforeEach(async () => {
  sent.sendEmail.mockClear();
  await test.db
    .insert(platformControls)
    .values({ key: LIFECYCLE_CONTROL_KEY, enabled: true })
    .onConflictDoUpdate({ target: platformControls.key, set: { enabled: true } });
});

/** Someone who signed up, added a website and did not confirm the address (unless `verified`). */
async function signedUp(verified = false) {
  const userId = `user_${randomUUID()}`;
  const orgId = `org_${randomUUID()}`;
  await test.db.insert(user).values({ id: userId, name: "Ada", email: `${userId}@example.test`, emailVerified: verified });
  await test.db.insert(organization).values({ id: orgId, name: "Workspace", slug: orgId, createdAt: new Date() });
  await test.db.insert(member).values({ id: randomUUID(), organizationId: orgId, userId, role: "owner", createdAt: new Date() });
  const domain = `${randomUUID().slice(0, 8)}.example`;
  const [row] = await test.db
    .insert(websites)
    .values({ organizationId: orgId, url: `https://www.${domain}`, domain: `www.${domain}`, status: "ready" })
    .returning({ id: websites.id });
  return { userId, orgId, websiteId: row.id, domain };
}

describe("emailConfirmReminder", () => {
  it("sends the 1-hour and the 24-hour reminder once each, naming the website and leading to sign-in", async () => {
    const a = await signedUp();
    expect(await emailConfirmReminder(a.userId, false)).toMatchObject({ status: "sent" });
    expect(await emailConfirmReminder(a.userId, false)).toEqual({ status: "duplicate" });
    const first = sent.sendEmail.mock.calls[0][0];
    expect(first.to).toBe(`${a.userId}@example.test`);
    expect(first.subject).toBe(`Confirm your email so RepGet can start writing for ${a.domain}`);
    expect(first.text).toContain("/sign-in?next=%2Fonboarding%2Fplan");
    // No code in it: the plan step sends a fresh one.
    expect(first.text).not.toMatch(/\b\d{6}\b/);
    expect(first.text).not.toContain("last reminder");

    expect(await emailConfirmReminder(a.userId, true)).toMatchObject({ status: "sent" });
    expect(sent.sendEmail.mock.calls[1][0].text).toContain("This is the last reminder about this.");
  });

  it("is not sent once the address is confirmed", async () => {
    const a = await signedUp(true);
    expect(await emailConfirmReminder(a.userId, false)).toEqual({ status: "skipped", reason: "confirmed" });
    expect(sent.sendEmail).not.toHaveBeenCalled();
  });

  it("is not sent once Free started (an administrator's Start Free now) or a plan was chosen", async () => {
    const free = await signedUp();
    await test.db.insert(freePlanAccounts).values({ organizationId: free.orgId, websiteId: free.websiteId, domain: free.domain, userId: free.userId });
    expect(await emailConfirmReminder(free.userId, false)).toEqual({ status: "skipped", reason: "nothing_waiting" });

    const chose = await signedUp();
    await test.db.insert(billingCheckouts).values({ organizationId: chose.orgId, websiteId: chose.websiteId, provider: "stripe", status: "open" });
    expect(await emailConfirmReminder(chose.userId, false)).toEqual({ status: "skipped", reason: "nothing_waiting" });
    expect(sent.sendEmail).not.toHaveBeenCalled();
  });

  it("is not sent to someone who has not added a website (the setup reminder is for them)", async () => {
    const a = await signedUp();
    await test.db.delete(websites).where(eq(websites.id, a.websiteId));
    expect(await emailConfirmReminder(a.userId, false)).toEqual({ status: "skipped", reason: "nothing_waiting" });
  });
});

describe("lifecycle-confirm-reminder", () => {
  const run = (userId: string) => {
    const job = lifecycleConfirmReminder as unknown as { handler: (ctx: unknown) => Promise<Record<string, unknown>> };
    const sleeps: string[] = [];
    const step = {
      sleep: async (id: string) => void sleeps.push(id),
      run: async (_id: string, fn: () => unknown) => fn(),
    };
    return job.handler({ event: { data: { userId } }, step, logger: { info: vi.fn() } }).then((result) => ({ result, sleeps }));
  };

  it("waits 1 hour, sends, waits until 24 hours, sends the last one", async () => {
    const a = await signedUp();
    const { sleeps } = await run(a.userId);
    expect(sleeps).toEqual(["first-wait", "last-wait"]);
    expect(sent.sendEmail).toHaveBeenCalledTimes(2);
  });

  it("stops after the first moment when the address was confirmed by then", async () => {
    const a = await signedUp(true);
    const { sleeps } = await run(a.userId);
    expect(sleeps).toEqual(["first-wait"]);
    expect(sent.sendEmail).not.toHaveBeenCalled();
  });
});
