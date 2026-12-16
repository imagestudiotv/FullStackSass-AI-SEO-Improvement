import { randomUUID } from "node:crypto";

import { beforeAll, describe, expect, it, vi } from "vitest";

import { createTestDb, type TestDb } from "@/test/db";
import { fakeBilling, partnerTestDeps, seedPartner, seedStripeCustomer, seedUser, seedWorkspace, setControl } from "@/test/partners";

/**
 * Admin -> Partners -> Attribution: the payments counted for each referral.
 * The count is a subquery inside a select from ONE table, where Drizzle
 * writes a column without its table name: `f.attribution_id = "id"` then
 * compares a payment with itself, and every referral showed 0 payments.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import { captureSignupEligibility } from "../../../application/use-cases/attribute-new-customer";
import { processInvoice } from "../../../application/use-cases/process-payment";
import { recordReferralClick } from "../../../application/use-cases/record-referral-click";

let test: TestDb;
const DAY = 86_400_000;

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  await setControl(test.db, "partner_program", true);
  await setControl(test.db, "partner_commissions", true);
});

describe("the referrals list", () => {
  it("counts each referral's own commissioned payments", async () => {
    const billing = fakeBilling();
    const w = partnerTestDeps(test.db, { billing: billing.source });
    const partner = await seedPartner(test.db);
    const now = w.clock.now();

    /** One referred workspace with this many paid invoices. */
    const referred = async (payments: number) => {
      w.clock.set(new Date(now.getTime() - 30 * DAY));
      const click = await recordReferralClick(w.deps, { code: partner.code, existingToken: null, landingPath: "/", referrerHost: null, visitor: randomUUID() });
      const createdAt = w.clock.now();
      const person = await seedUser(test.db, { createdAt });
      const organizationId = await seedWorkspace(test.db, person.id, { createdAt });
      await captureSignupEligibility(w.deps, { userId: person.id, email: person.email, createdAt, method: "email", trackingToken: click.setCookie!.token, ipAddress: null, userAgent: null });
      const customerId = await seedStripeCustomer(test.db, organizationId);
      w.clock.set(now);
      for (let i = 0; i < payments; i += 1) {
        const invoice = billing.invoice({ customerId, total: 9900, collections: [{ cash: 9900, paidAt: new Date(now.getTime() - (20 - i) * DAY) }] });
        await processInvoice(w.deps, invoice.invoiceId, "test");
      }
      return organizationId;
    };
    const twice = await referred(2);
    const once = await referred(1);

    const list = await w.deps.uow.repositories.reporting.referrals({ partnerId: partner.partnerId, offset: 0, limit: 10 });
    expect(list.total).toBe(2);
    expect(Object.fromEntries(list.rows.map((row) => [row.organizationId, row.payments]))).toEqual({ [twice]: 2, [once]: 1 });
  });
});
