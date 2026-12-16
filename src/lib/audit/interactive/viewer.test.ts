import { randomUUID } from "node:crypto";

import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { member, organization, user } from "@/lib/db/auth-tables";
import { subscriptions } from "@/lib/db/schema";
import { createTestDb, type TestDb } from "@/test/db";
import { seedWebsite } from "@/test/fixtures";

/**
 * Who may see the whole report (viewer.ts): only an account with a plan paid
 * for or on trial. What a free account is told depends on whether it has a
 * website and has had its trial.
 */

const state = vi.hoisted(() => ({ db: null as unknown, userId: null as string | null }));
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }) }));
vi.mock("@/lib/auth-guard", () => ({ getSession: async () => (state.userId ? { user: { id: state.userId } } : null) }));

import { resolveAuditViewer } from "./viewer";

let test: TestDb;
beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
});

async function signIn(orgId: string | null) {
  const id = `user_${randomUUID()}`;
  await test.db.insert(user).values({ id, name: "Test person", email: `${id}@example.com`, createdAt: new Date(), updatedAt: new Date() });
  if (orgId) await test.db.insert(member).values({ id: `member_${id}`, organizationId: orgId, userId: id, role: "owner", createdAt: new Date() });
  state.userId = id;
}

/** A workspace with a website; a status makes a subscription that came from a real checkout. */
async function account(status: string | null) {
  const { orgId, websiteId } = await seedWebsite(test, { status });
  if (status) await test.db.update(subscriptions).set({ stripeSubscriptionId: `sub_${randomUUID()}` }).where(eq(subscriptions.organizationId, orgId));
  await signIn(orgId);
  return { domain: `${orgId}.example`, websiteId };
}

describe("who is looking at a report", () => {
  it("signed out: a visitor", async () => {
    state.userId = null;
    expect(await resolveAuditViewer("example.com")).toEqual({ kind: "anonymous" });
  });

  it("a plan paid for, on trial or with a payment being retried opens everything", async () => {
    for (const status of ["active", "trialing", "past_due"]) {
      const { domain, websiteId } = await account(status);
      expect(await resolveAuditViewer(domain), status).toEqual({ kind: "paid", websiteId });
    }
  });

  it("a free account does not, and may still have its trial", async () => {
    const { domain, websiteId } = await account(null);
    expect(await resolveAuditViewer(domain)).toEqual({ kind: "free", websiteId, hasWebsite: true, trialUsed: false });
    expect(await resolveAuditViewer("another.example")).toEqual({ kind: "free", websiteId: null, hasWebsite: true, trialUsed: false });
  });

  it("an ended plan is free again, without a second trial", async () => {
    const { domain, websiteId } = await account("canceled");
    expect(await resolveAuditViewer(domain)).toEqual({ kind: "free", websiteId, hasWebsite: true, trialUsed: true });
  });

  it("an account with no website yet, with or without a workspace", async () => {
    await signIn(null);
    expect(await resolveAuditViewer("example.com")).toEqual({ kind: "free", websiteId: null, hasWebsite: false });
    const orgId = `org_${randomUUID()}`;
    await test.db.insert(organization).values({ id: orgId, name: "Empty", slug: orgId, createdAt: new Date() });
    await signIn(orgId);
    expect(await resolveAuditViewer("example.com")).toMatchObject({ kind: "free", hasWebsite: false, trialUsed: false });
  });
});
