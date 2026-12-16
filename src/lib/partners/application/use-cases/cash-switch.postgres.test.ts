import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("@/inngest/client", () => ({ inngest: { send: vi.fn() } }));

import { addons, creditLedger, partnerCreditTopups, partnerLedgerEntries, partnerProfiles, partnerSettlements, partnerStripeAccounts } from "@/lib/db/schema";
import type { Database } from "@/lib/db/types";
import { settingsFromEnv } from "@/lib/partners/infrastructure/settings";
import { fakeBilling, fakePayouts, partnerTestDeps, readiness, seedPartner, seedStripeCustomer, seedUser, seedWorkspace, setControl } from "@/test/partners";
import { createPostgresTestDb, testPostgresUrl } from "@/test/postgres";

import { captureSignupEligibility } from "./attribute-new-customer";
import { sendCashNoticeBatch } from "./cash-notice";
import { executeSettlement } from "./execute-transfer";
import { startPayoutSetup } from "./manage-payout-account";
import { changePartnerCountry } from "./partner-country";
import { chooseCreditWorkspace, convertPartnerCommissions, topUpCreditFractions } from "./partner-credits";
import { prepareSettlement } from "./prepare-settlement";
import { processInvoice } from "./process-payment";
import { recordReferralClick } from "./record-referral-click";

/**
 * The switch from credits to money on a REAL Postgres, where the old and the
 * new deployment, and several workers, act on one partner at the same moment.
 */

const available = Boolean(testPostgresUrl());
let env: Awaited<ReturnType<typeof createPostgresTestDb>>;
let dbs: Database[];
const DAY = 86_400_000;

beforeAll(async () => {
  if (!available) return;
  env = await createPostgresTestDb(4, { prefix: "partner_cash_dec16" });
  dbs = env.dbs as unknown as Database[];
  for (const key of ["partner_program", "partner_commissions", "partner_payouts"] as const) await setControl(dbs[0], key, true);
  await dbs[0].insert(addons).values([{ slug: `credits_${randomUUID()}`, name: "100 credits", priceCents: 7900, creditsGranted: 100, kind: "credits" }]);
}, 120_000);

afterAll(async () => {
  if (available) await env.dispose();
});

async function setup(commissions: number) {
  const billing = fakeBilling();
  const stripe = fakePayouts();
  stripe.fund("eur", 1_000_000);
  const on = (db: Database, form: "credits" | "cash", keys: Record<string, string> = { STRIPE_SECRET_KEY: "sk_test_x" }) =>
    partnerTestDeps(db, {
      billing: billing.source,
      connect: stripe.gateway,
      payouts: stripe.gateway,
      settings: settingsFromEnv({ ...keys, NEXT_PUBLIC_APP_URL: "https://repget.test", PARTNER_PAYOUT_FORM: form } as unknown as NodeJS.ProcessEnv),
    });
  const credits = on(dbs[0], "credits");
  const partner = await seedPartner(dbs[0], { country: "IT" });
  const workspace = await seedWorkspace(dbs[0], partner.userId);
  await chooseCreditWorkspace(credits.deps, { partnerId: partner.partnerId, organizationId: workspace });
  const now = credits.clock.now();
  for (let i = 0; i < commissions; i += 1) {
    credits.clock.set(new Date(now.getTime() - 41 * DAY));
    const click = await recordReferralClick(credits.deps, { code: partner.code, existingToken: null, landingPath: "/", referrerHost: null, visitor: randomUUID() });
    const createdAt = credits.clock.now();
    const person = await seedUser(dbs[0], { createdAt });
    const orgId = await seedWorkspace(dbs[0], person.id, { createdAt });
    await captureSignupEligibility(credits.deps, { userId: person.id, email: person.email, createdAt, method: "email", trackingToken: click.setCookie!.token, ipAddress: null, userAgent: null });
    credits.clock.set(now);
    const invoice = billing.invoice({ customerId: await seedStripeCustomer(dbs[0], orgId), total: 9900, collections: [{ cash: 9900, paidAt: new Date(now.getTime() - 40 * DAY) }] });
    await processInvoice(credits.deps, invoice.invoiceId, "test");
  }
  return { partner, workspace, stripe, credits, cash: dbs.slice(1).map((db) => on(db, "cash")), live: dbs.slice(1).map((db) => on(db, "cash", { STRIPE_SECRET_KEY: "sk_live_x", PARTNER_LIVE_PAYOUTS: "enabled" })), target: { partnerId: partner.partnerId, currency: "eur" } };
}

const settled = async (partnerId: string) =>
  (await dbs[0].select().from(partnerLedgerEntries).where(and(eq(partnerLedgerEntries.partnerId, partnerId), eq(partnerLedgerEntries.kind, "transfer_confirmed")))).reduce((sum, row) => sum - Number(row.amount), 0);

describe.skipIf(!available)("the switch to money under concurrency (real Postgres)", () => {
  it("a conversion raced with the monthly run pays the commissions once, in one form", async () => {
    for (let round = 0; round < 4; round += 1) {
      const w = await setup(2);
      const accountId = `acct_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
      await dbs[0].insert(partnerStripeAccounts).values({ partnerId: w.partner.partnerId, environment: "test", stripeAccountId: accountId, status: "ready", country: "IT", detailsSubmitted: true, payoutsEnabled: true, transfersCapability: "active", payoutInterval: "manual", creationKey: randomUUID() });
      w.stripe.accounts.set(accountId, readiness(accountId, { status: "ready", detailsSubmitted: true, payoutsEnabled: true, transfersCapability: "active", requirementsCurrentlyDue: [], metadataPartnerId: w.partner.partnerId }));
      await Promise.all([
        convertPartnerCommissions(w.credits.deps, w.target),
        ...w.cash.map((cash) => prepareSettlement(cash.deps, { kind: "system", origin: "race" }, { ...w.target, runKey: "2026-10" })),
      ]);
      const rows = await dbs[0].select().from(partnerSettlements).where(eq(partnerSettlements.partnerId, w.partner.partnerId));
      expect(rows).toHaveLength(1);
      if (rows[0].payoutMethod === "stripe") await executeSettlement(w.cash[0].deps, rows[0].id);
      await convertPartnerCommissions(w.credits.deps, w.target);
      expect(await settled(w.partner.partnerId)).toBe(4950);
    }
  });

  it("several sweeps round the last credit up once, and tell a partner once", async () => {
    const w = await setup(1);
    await convertPartnerCommissions(w.credits.deps, w.target);
    await Promise.all(w.cash.map((cash) => topUpCreditFractions(cash.deps)));
    expect(await dbs[0].select().from(partnerCreditTopups).where(eq(partnerCreditTopups.partnerId, w.partner.partnerId))).toHaveLength(1);
    const rows = await dbs[0].select().from(creditLedger).where(and(eq(creditLedger.organizationId, w.workspace), eq(creditLedger.type, "partner_commission")));
    expect(rows.map((row) => row.amount).sort((a, b) => a - b)).toEqual([1, 31]);

    const [profile] = await dbs[0].select().from(partnerProfiles).where(eq(partnerProfiles.id, w.partner.partnerId));
    // The email goes out only where real money is paid.
    await Promise.all(w.live.map((cash) => sendCashNoticeBatch(cash.deps)));
    expect(w.live.flatMap((cash) => cash.mail).filter((mail) => mail.to === profile.contactEmail)).toHaveLength(1);
  });

  it("a change of country raced with the Stripe setup never leaves an account in another country than the partner's", async () => {
    for (let round = 0; round < 4; round += 1) {
      const w = await setup(0);
      const [setupWorld, adminWorld] = w.cash;
      const partner = (await setupWorld.deps.uow.repositories.partners.findById(w.partner.partnerId))!;
      await Promise.all([
        startPayoutSetup(setupWorld.deps, { context: { kind: "partner", userId: w.partner.userId, partnerId: partner.id }, partner }),
        changePartnerCountry(adminWorld.deps, { kind: "admin", userId: "a", email: "admin@repget.test" }, partner.id, "FR", "Lives in France"),
      ]);
      const [account] = await dbs[0].select().from(partnerStripeAccounts).where(eq(partnerStripeAccounts.partnerId, partner.id));
      const [profile] = await dbs[0].select().from(partnerProfiles).where(eq(partnerProfiles.id, partner.id));
      expect(account.country).toBe(profile.country);
    }
  });
});
