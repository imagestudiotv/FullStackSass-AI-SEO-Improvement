import { randomUUID } from "node:crypto";

import { and, eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  addons,
  adminAuditLog,
  creditLedger,
  member,
  organization,
  partnerCommissions,
  partnerCreditGrants,
  partnerCreditTopups,
  partnerLedgerEntries,
  partnerPayPalPayouts,
  partnerProfiles,
  partnerReviewCases,
  partnerSettlements,
  partnerStripeAccounts,
  user,
} from "@/lib/db/schema";
import { settingsFromEnv } from "@/lib/partners/infrastructure/settings";
import { createTestDb, type TestDb } from "@/test/db";
import { fakeBilling, fakePayouts, partnerTestDeps, readiness, seedPartner, seedStripeCustomer, seedUser, seedWorkspace, setControl } from "@/test/partners";

/**
 * The switch from RepGet credits to money (PARTNER_PAYOUT_FORM=cash), and
 * back: the same commission is never paid twice and never lost, whatever it
 * was doing at that moment. Two deployments of one program - the same
 * database, clock, Stripe and customers - that differ only in that variable.
 */

const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: (_t, p) => Reflect.get(state.db as object, p) }),
  isDatabaseConfigured: () => true,
}));

import type { AdminContext } from "../contracts/commands";
import { partnerPayoutStatus } from "../queries/payout-status";
import { captureSignupEligibility } from "./attribute-new-customer";
import { cashNoticePreview, sendCashNoticeBatch, startCashNotice } from "./cash-notice";
import { executeSettlement } from "./execute-transfer";
import { clearUnconfirmedAccount, startPayoutSetup } from "./manage-payout-account";
import { changePartnerCountry } from "./partner-country";
import { chooseCreditWorkspace, convertMaturedCommissions, convertPartnerCommissions, topUpCreditFractions } from "./partner-credits";
import { payoutMode } from "./payout-mode";
import type { PayPalPayoutGateway } from "../ports/payout-gateway";
import { confirmManualPayPalPayout, manualSendProblem, recordManualPayPalPayout, setPayPalRecipient, verifyPayPalRecipient } from "./paypal-payouts";
import { cancelSettlement, prepareSettlement, runMonthlySettlements } from "./prepare-settlement";
import { processChargeAdjustments } from "./process-adjustment";
import { processInvoice } from "./process-payment";
import { recordReferralClick } from "./record-referral-click";
import { sendWelcome } from "./review-application";

let test: TestDb;
const DAY = 86_400_000;
const admin: AdminContext = { kind: "admin", userId: "a", email: "admin@repget.test" };
const eur = (partnerId: string) => ({ partnerId, currency: "eur" });

beforeAll(async () => {
  test = await createTestDb();
  state.db = test.db;
  await setControl(test.db, "partner_program", true);
  await setControl(test.db, "partner_commissions", true);
  await test.db.insert(addons).values([{ slug: `credits_${randomUUID()}`, name: "100 credits", priceCents: 7900, creditsGranted: 100, kind: "credits" }]);
});
beforeEach(() => setControl(test.db, "partner_payouts", true));

const PAYPAL = { PARTNER_PAYPAL_PAYOUTS: "manual", PARTNER_PAYPAL_FEE_BEARER: "repget", PARTNER_PAYPAL_PAYOUT_COUNTRIES: "IN" };

function world(extra: Record<string, string> = {}, environment: "test" | "live" = "test") {
  const billing = fakeBilling();
  const stripe = fakePayouts(environment);
  stripe.fund("eur", 1_000_000);
  const settings = (form: string) =>
    settingsFromEnv({ STRIPE_SECRET_KEY: `sk_${environment}_fake`, NEXT_PUBLIC_APP_URL: "https://repget.test", PARTNER_PAYOUT_FORM: form, ...extra } as unknown as NodeJS.ProcessEnv);
  const made = partnerTestDeps(test.db, { billing: billing.source, connect: stripe.gateway, payouts: stripe.gateway, settings: settings("credits") });
  made.deps.random = { ...made.deps.random, indexes: (n: number) => [1, 2, 3, 4, 5, 6].slice(0, n) };
  return { ...made, environment, billing, stripe, credits: made.deps, cash: { ...made.deps, settings: settings("cash") } };
}
type World = ReturnType<typeof world>;

async function partner(w: World, { workspace = true, stripe = true, country = "IT" } = {}) {
  const p = await seedPartner(test.db, { country });
  const organizationId = workspace ? await seedWorkspace(test.db, p.userId) : null;
  if (organizationId) await chooseCreditWorkspace(w.credits, { partnerId: p.partnerId, organizationId });
  if (stripe) {
    const accountId = `acct_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
    await test.db.insert(partnerStripeAccounts).values({ partnerId: p.partnerId, environment: w.environment, stripeAccountId: accountId, status: "ready", country, detailsSubmitted: true, payoutsEnabled: true, transfersCapability: "active", payoutInterval: "manual", creationKey: randomUUID() });
    w.stripe.accounts.set(accountId, readiness(accountId, { status: "ready", country, detailsSubmitted: true, payoutsEnabled: true, transfersCapability: "active", requirementsCurrentlyDue: [], metadataPartnerId: p.partnerId }));
  }
  return { ...p, workspace: organizationId! };
}

/** One referred customer paying EUR 99.00 `daysAgo` days ago: a EUR 24.75 commission. */
async function commission(w: World, code: string, daysAgo = 40) {
  const now = w.clock.now();
  w.clock.set(new Date(now.getTime() - (daysAgo + 1) * DAY));
  const click = await recordReferralClick(w.credits, { code, existingToken: null, landingPath: "/", referrerHost: null, visitor: randomUUID() });
  const createdAt = w.clock.now();
  const person = await seedUser(test.db, { createdAt });
  const orgId = await seedWorkspace(test.db, person.id, { createdAt });
  await captureSignupEligibility(w.credits, { userId: person.id, email: person.email, createdAt, method: "email", trackingToken: click.setCookie!.token, ipAddress: null, userAgent: null });
  const customerId = await seedStripeCustomer(test.db, orgId);
  w.clock.set(now);
  const invoice = w.billing.invoice({ customerId, total: 9900, collections: [{ cash: 9900, paidAt: new Date(now.getTime() - daysAgo * DAY) }] });
  await processInvoice(w.credits, invoice.invoiceId, "test");
  return invoice.collections[0].chargeId!;
}

const balance = async (organizationId: string) =>
  (await test.db.select().from(creditLedger).where(and(eq(creditLedger.organizationId, organizationId), eq(creditLedger.type, "partner_commission")))).reduce((sum, row) => sum + row.amount, 0);
const settlementsOf = async (partnerId: string) =>
  (await test.db.select().from(partnerSettlements).where(eq(partnerSettlements.partnerId, partnerId))).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
const statusesOf = async (partnerId: string) =>
  (await test.db.select({ s: partnerCommissions.status }).from(partnerCommissions).where(eq(partnerCommissions.partnerId, partnerId))).map((row) => row.s).sort();
/** Everything settled for the partner, credits and money, in cents: what must never exceed what was earned. */
const settled = async (partnerId: string) =>
  (await test.db.select().from(partnerLedgerEntries).where(and(eq(partnerLedgerEntries.partnerId, partnerId), eq(partnerLedgerEntries.kind, "transfer_confirmed")))).reduce((sum, row) => sum - Number(row.amount), 0);
const monthly = async (deps: World["cash"], partnerId: string) => (await runMonthlySettlements(deps)).results.find((row) => row.partnerId === partnerId)?.outcome;
const recordFor = async (w: World, partnerId: string) => (await w.credits.uow.repositories.partners.findById(partnerId))!;

describe("the first monthly run after the switch", () => {
  it("pays in money only what was not converted: mature now, immature once it matures", async () => {
    const w = world();
    const p = await partner(w);
    await commission(w, p.code);
    await convertMaturedCommissions(w.credits);
    expect(await balance(p.workspace)).toBe(31);
    // Two more: one mature at the switch, one 10 days old. The sweep in credits has not run again.
    await commission(w, p.code, 35);
    await commission(w, p.code, 10);

    // EUR 24.75 is under the EUR 25.00 minimum: carried over, never converted, never lost.
    expect(await monthly(w.cash, p.partnerId)).toMatchObject({ kind: "carried_forward", reason: "below_threshold" });
    expect((await convertPartnerCommissions(w.cash, eur(p.partnerId))).kind).toBe("skipped");

    w.clock.advance(31 * DAY);
    const outcome = await monthly(w.cash, p.partnerId);
    expect(outcome).toMatchObject({ kind: "created", transferAmount: BigInt(4950) });
    const [, cash] = await settlementsOf(p.partnerId);
    await executeSettlement(w.cash, cash.id);
    expect(await settled(p.partnerId)).toBe(3 * 2475);
    expect(await statusesOf(p.partnerId)).toEqual(["paid", "paid", "paid"]);
    // Back in credits there is nothing left to convert.
    expect((await convertPartnerCommissions(w.credits, eur(p.partnerId))).kind).toBe("skipped");
    expect(w.stripe.created.transfers).toBe(1);
  });

  it("pays a partner who never had a workspace everything that waited", async () => {
    const w = world();
    const p = await partner(w, { workspace: false });
    await commission(w, p.code);
    await commission(w, p.code);
    expect(await convertPartnerCommissions(w.credits, eur(p.partnerId))).toMatchObject({ reason: "no_credit_workspace" });
    expect(await monthly(w.cash, p.partnerId)).toMatchObject({ kind: "created", transferAmount: BigInt(4950) });
  });

  it("deducts a refund of a commission that had been paid as credits, once", async () => {
    const w = world();
    const p = await partner(w);
    const charge = await commission(w, p.code);
    await convertPartnerCommissions(w.credits, eur(p.partnerId));
    w.billing.setCharge(charge, { refunded: 9900 });
    await processChargeAdjustments(w.cash, charge, "test");
    for (let i = 0; i < 3; i += 1) await commission(w, p.code);
    expect(await monthly(w.cash, p.partnerId)).toMatchObject({ kind: "created", transferAmount: BigInt(4950), offset: BigInt(2475) });
    expect(await balance(p.workspace)).toBe(31);
  });

  it("moves nothing while the form alone was switched: the payouts switch still decides", async () => {
    const w = world();
    const p = await partner(w);
    await commission(w, p.code);
    await commission(w, p.code);
    await setControl(test.db, "partner_payouts", false);
    expect(await payoutMode(w.cash)).toBe("cash_pending");
    expect(await monthly(w.cash, p.partnerId)).toEqual({ kind: "skipped", reason: "payouts_disabled" });
    expect((await convertPartnerCommissions(w.cash, eur(p.partnerId))).kind).toBe("skipped");
    expect(await settlementsOf(p.partnerId)).toEqual([]);
    expect(await settled(p.partnerId)).toBe(0);
  });

  it("a conversion and a payout started together pay the commissions once", async () => {
    const w = world();
    const p = await partner(w);
    await commission(w, p.code);
    await commission(w, p.code);
    // Two deployments overlapping during the switch: the old one still converts while the new one pays.
    const [converted, prepared] = await Promise.all([
      convertPartnerCommissions(w.credits, eur(p.partnerId)),
      prepareSettlement(w.cash, { kind: "system", origin: "test" }, { ...eur(p.partnerId), runKey: "2026-10" }),
    ]);
    expect([converted.kind === "converted", prepared.kind === "created"].filter(Boolean)).toHaveLength(1);
    for (const row of await settlementsOf(p.partnerId)) if (row.payoutMethod === "stripe") await executeSettlement(w.cash, row.id);
    await convertPartnerCommissions(w.credits, eur(p.partnerId));
    expect(await settled(p.partnerId)).toBe(4950);
  });
});

describe("going back to credits", () => {
  it("releases a payout nothing was sent for, and its commissions become credits", async () => {
    const w = world();
    const p = await partner(w);
    await commission(w, p.code);
    await commission(w, p.code);
    await monthly(w.cash, p.partnerId);
    const [open] = await settlementsOf(p.partnerId);
    // While it is open, the commissions are reserved: nothing to convert.
    expect((await convertPartnerCommissions(w.credits, eur(p.partnerId))).kind).toBe("skipped");
    await executeSettlement(w.credits, open.id);
    expect((await settlementsOf(p.partnerId))[0]).toMatchObject({ state: "canceled", canceledReason: "cash_payouts_off" });
    expect(await convertPartnerCommissions(w.credits, eur(p.partnerId))).toMatchObject({ kind: "converted", amount: BigInt(4950), credits: 62 });
    expect(w.stripe.created.transfers).toBe(0);
  });

  it("keeps a transfer whose answer was lost reserved until Stripe says what happened: never also credits", async () => {
    const w = world();
    const p = await partner(w);
    await commission(w, p.code);
    await commission(w, p.code);
    await monthly(w.cash, p.partnerId);
    const [open] = await settlementsOf(p.partnerId);
    w.stripe.loseNextTransferAnswer();
    await executeSettlement(w.cash, open.id);
    expect((await settlementsOf(p.partnerId))[0].state).toBe("transfer_unknown");
    expect((await convertPartnerCommissions(w.credits, eur(p.partnerId))).kind).toBe("skipped");
    // Stripe had made it: found, and settled once, though partners are in credits again.
    w.clock.advance(DAY / 24);
    await executeSettlement(w.credits, open.id);
    expect(await settled(p.partnerId)).toBe(4950);
    expect((await convertPartnerCommissions(w.credits, eur(p.partnerId))).kind).toBe("skipped");
    expect(await balance(p.workspace)).toBe(0);
    expect(w.stripe.created.transfers).toBe(1);
  });

  it("never releases a manual PayPal payout by itself: a person may have sent it already", async () => {
    const w = world(PAYPAL);
    const p = await partner(w, { stripe: false, country: "IN" });
    await setPayPalRecipient(w.cash, { partnerId: p.partnerId, email: "p@example.test" });
    expect(await verifyPayPalRecipient(w.cash, { partnerId: p.partnerId, code: "123456" })).toMatchObject({ ok: true });
    await commission(w, p.code);
    await commission(w, p.code);
    expect(await monthly(w.cash, p.partnerId)).toMatchObject({ kind: "created" });
    const [open] = await settlementsOf(p.partnerId);
    await executeSettlement(w.credits, open.id);
    expect((await settlementsOf(p.partnerId))[0].state).toBe("reserved");
    expect((await convertPartnerCommissions(w.credits, eur(p.partnerId))).kind).toBe("skipped");
    expect(await recordManualPayPalPayout(w.credits, admin, { settlementId: open.id, transactionId: "TX123456789012345", note: "sent before the switch back" })).toMatchObject({ ok: true });
  });
});

/**
 * A PayPal payout prepared for a PERSON to send may have been sent at any
 * moment without RepGet knowing. One prepared for PayPal's API was sent only
 * if an attempt says so.
 */
describe("a PayPal payout, when something is switched off before it is settled", () => {
  const TX = "9AB12345CD6789012";
  const second: AdminContext = { kind: "admin", userId: "b", email: "second@repget.test" };

  /** The same program with other PayPal settings; PayPal's API is a spy that answers as told. */
  function payPalWorld(mode: "manual" | "automated") {
    const w = world({ ...PAYPAL, PARTNER_PAYPAL_PAYOUTS: mode });
    const sent: string[] = [];
    const answers: Awaited<ReturnType<PayPalPayoutGateway["createPayout"]>>[] = [];
    const made = { batchId: "B-1", senderBatchId: "", batchStatus: "SUCCESS", itemId: `I-${randomUUID()}`, itemStatus: "SUCCESS", transactionId: TX, amount: BigInt(4950), currency: "eur", fee: null, receiver: null, error: null };
    const gateway: PayPalPayoutGateway = {
      environment: () => "test",
      createPayout: async (input) => (sent.push(input.senderBatchId), answers.shift() ?? { kind: "succeeded", value: made }),
      getBatch: async () => made,
      getItem: async () => made,
    };
    const as = (form: "cash" | "credits", payPalMode: string) => ({
      ...w.cash,
      paypalPayouts: gateway,
      settings: settingsFromEnv({ STRIPE_SECRET_KEY: "sk_test_fake", NEXT_PUBLIC_APP_URL: "https://repget.test", ...PAYPAL, PARTNER_PAYOUT_FORM: form, PARTNER_PAYPAL_PAYOUTS: payPalMode } as unknown as NodeJS.ProcessEnv),
    });
    return { w, sent, answers, as, prepared: as("cash", mode) };
  }

  /** EUR 49.50 reserved for an Indian partner who has a workspace, so it would convert if it were released. */
  async function reserved(env: ReturnType<typeof payPalWorld>) {
    const p = await partner(env.w, { stripe: false, country: "IN" });
    await setPayPalRecipient(env.prepared, { partnerId: p.partnerId, email: "india@example.test" });
    await verifyPayPalRecipient(env.prepared, { partnerId: p.partnerId, code: "123456" });
    await commission(env.w, p.code);
    await commission(env.w, p.code);
    expect(await monthly(env.prepared, p.partnerId)).toMatchObject({ kind: "created" });
    const [open] = await settlementsOf(p.partnerId);
    await executeSettlement(env.prepared.settings.paypalPayoutMode?.() === "manual" ? env.prepared : { ...env.prepared, settings: env.as("cash", "off").settings }, open.id);
    return { ...p, id: open.id };
  }
  const casesOf = (settlementId: string) => test.db.select().from(partnerReviewCases).where(eq(partnerReviewCases.settlementId, settlementId));
  const stateOf = async (partnerId: string) => (await settlementsOf(partnerId))[0].state;

  const LATER = [
    { name: "payouts switched off", payouts: false, form: "cash", mode: "manual" },
    { name: "PayPal payouts set to off", payouts: true, form: "cash", mode: "off" },
    { name: "PayPal payouts set to automated", payouts: true, form: "cash", mode: "automated" },
    { name: "partners back on credits", payouts: true, form: "credits", mode: "manual" },
    { name: "everything off and back on credits", payouts: false, form: "credits", mode: "off" },
  ] as const;

  it.each(LATER)("manual, $name, 8 days later: still reserved, one review case, nothing paid in another way", async ({ payouts, form, mode }) => {
    const env = payPalWorld("manual");
    const p = await reserved(env);
    const now = env.as(form, mode);
    await setControl(test.db, "partner_payouts", payouts);
    env.w.clock.advance(8 * DAY);
    await executeSettlement(now, p.id);
    env.w.clock.advance(2 * DAY);
    await executeSettlement(now, p.id);
    expect(await stateOf(p.partnerId)).toBe("reserved");
    expect((await casesOf(p.id)).map((row) => row.summary)).toEqual([expect.stringContaining("PayPal")]);
    await setControl(test.db, "partner_payouts", true);
    expect((await convertPartnerCommissions(env.as("credits", mode), eur(p.partnerId))).kind).toBe("skipped");
    expect((await monthly(env.as("cash", mode), p.partnerId))?.kind).not.toBe("created");
    expect(await balance(p.workspace)).toBe(0);
    expect(env.sent).toEqual([]);
  });

  it.each(LATER)("manual, $name: a payment already sent can still be recorded and confirmed, and is settled once", async ({ payouts, form, mode }) => {
    const env = payPalWorld("manual");
    const p = await reserved(env);
    const now = env.as(form, mode);
    await setControl(test.db, "partner_payouts", payouts);
    env.w.clock.advance(8 * DAY);
    await executeSettlement(now, p.id);
    expect(await recordManualPayPalPayout(now, admin, { settlementId: p.id, transactionId: TX, note: "sent last week" })).toMatchObject({ ok: true });
    expect(await confirmManualPayPalPayout(now, second, { settlementId: p.id, confirmation: TX })).toEqual({ ok: true, value: null });
    expect(await stateOf(p.partnerId)).toBe("paid");
    await setControl(test.db, "partner_payouts", true);
    expect((await convertPartnerCommissions(env.as("credits", mode), eur(p.partnerId))).kind).toBe("skipped");
    expect(await settled(p.partnerId)).toBe(4950);
    expect(await balance(p.workspace)).toBe(0);
  });

  it("manual: a hold, a refund or a new PayPal address since does not hide a payment already sent", async () => {
    const env = payPalWorld("manual");
    const p = await partner(env.w, { stripe: false, country: "IN" });
    await setPayPalRecipient(env.prepared, { partnerId: p.partnerId, email: "india@example.test" });
    await verifyPayPalRecipient(env.prepared, { partnerId: p.partnerId, code: "123456" });
    const charge = await commission(env.w, p.code);
    await commission(env.w, p.code);
    await monthly(env.prepared, p.partnerId);
    const [open] = await settlementsOf(p.partnerId);
    await setPayPalRecipient(env.prepared, { partnerId: p.partnerId, email: "other@example.test" });
    env.w.billing.setCharge(charge, { refunded: 9900 });
    await processChargeAdjustments(env.prepared, charge, "test");
    await test.db.update(partnerProfiles).set({ payoutHoldReason: "checking" }).where(eq(partnerProfiles.id, p.partnerId));
    expect(await recordManualPayPalPayout(env.prepared, admin, { settlementId: open.id, transactionId: TX, note: "" })).toMatchObject({ ok: true });
    // To the address it was prepared for, whatever the partner set since.
    const [attempt] = await test.db.select().from(partnerPayPalPayouts).where(eq(partnerPayPalPayouts.settlementId, open.id));
    expect(attempt).toMatchObject({ receiver: "india@example.test", amount: BigInt(4950) });
    expect(await confirmManualPayPalPayout(env.prepared, second, { settlementId: open.id, confirmation: TX })).toMatchObject({ ok: true });
    expect(await settled(p.partnerId)).toBe(4950);
    // The refund is owed back, and taken from later commissions.
    const ledger = await env.prepared.uow.repositories.commissions.ledgerSum(p.partnerId, "test", "eur");
    expect(ledger.liability).toBe(BigInt(-2475));
  });

  it("manual: the review case comes back while nobody acted, one at a time", async () => {
    const env = payPalWorld("manual");
    const p = await reserved(env);
    const after = async (days: number) => {
      env.w.clock.advance(days * DAY);
      await executeSettlement(env.prepared, p.id);
      return (await casesOf(p.id)).map((row) => row.status).sort();
    };
    const resolve = async () => test.db.update(partnerReviewCases).set({ status: "resolved", resolvedAt: env.w.clock.now() }).where(and(eq(partnerReviewCases.settlementId, p.id), eq(partnerReviewCases.status, "open")));
    expect(await after(6)).toEqual([]);
    expect(await after(2)).toEqual(["open"]);
    expect(await after(7)).toEqual(["open"]);
    await resolve();
    expect(await after(1)).toEqual(["resolved"]);
    expect(await after(7)).toEqual(["open", "resolved"]);
    await resolve();
    // Recorded: nothing left to ask.
    expect(await recordManualPayPalPayout(env.prepared, admin, { settlementId: p.id, transactionId: TX, note: "" })).toMatchObject({ ok: true });
    expect(await after(20)).toEqual(["resolved", "resolved"]);
  });

  it("manual: says when it must not be sent any more, and why", async () => {
    const env = payPalWorld("manual");
    const p = await partner(env.w, { stripe: false, country: "IN" });
    await setPayPalRecipient(env.prepared, { partnerId: p.partnerId, email: "india@example.test" });
    await verifyPayPalRecipient(env.prepared, { partnerId: p.partnerId, code: "123456" });
    const charge = await commission(env.w, p.code);
    await commission(env.w, p.code);
    await monthly(env.prepared, p.partnerId);
    const open = async () => (await env.prepared.uow.repositories.settlements.findById((await settlementsOf(p.partnerId))[0].id))!;
    const problem = async (deps = env.prepared) => manualSendProblem(deps, await open());
    expect(await problem()).toBeNull();
    // RepGet never sends a manual one itself, so a person still can after a change to automated.
    expect(await problem(env.as("cash", "automated"))).toBeNull();
    expect(await problem(env.as("credits", "manual"))).toBe("cash_payouts_off");
    expect(await problem(env.as("cash", "off"))).toBe("paypal_payouts_off");
    await setControl(test.db, "partner_payouts", false);
    expect(await problem()).toBe("payouts_disabled");
    await setControl(test.db, "partner_payouts", true);
    const profile = (values: Partial<typeof partnerProfiles.$inferInsert>) => test.db.update(partnerProfiles).set(values).where(eq(partnerProfiles.id, p.partnerId));
    await profile({ payoutHoldReason: "checking" });
    expect(await problem()).toBe("payout_hold");
    await profile({ payoutHoldReason: null, status: "suspended" });
    expect(await problem()).toBe("partner_suspended");
    await profile({ status: "active" });
    expect(await problem()).toBeNull();
    env.w.billing.setCharge(charge, { refunded: 4950 });
    await processChargeAdjustments(env.prepared, charge, "test");
    expect(await problem()).toBe("allocations_changed");
    await setPayPalRecipient(env.prepared, { partnerId: p.partnerId, email: "new@example.test" });
    expect(await problem()).toBe("paypal_address_changed");
    await verifyPayPalRecipient(env.prepared, { partnerId: p.partnerId, code: "123456" });
    expect(await problem()).toBe("paypal_address_changed");
  });

  it("automated: released when the address changed before anything was sent, and prepared again for the new one", async () => {
    const env = payPalWorld("automated");
    const p = await reserved(env);
    await setPayPalRecipient(env.prepared, { partnerId: p.partnerId, email: "new@example.test" });
    await verifyPayPalRecipient(env.prepared, { partnerId: p.partnerId, code: "123456" });
    await executeSettlement(env.prepared, p.id);
    expect(env.sent).toEqual([]);
    expect((await settlementsOf(p.partnerId))[0]).toMatchObject({ state: "canceled", canceledReason: "paypal_address_changed" });
    expect(await monthly(env.prepared, p.partnerId)).toMatchObject({ kind: "created", transferAmount: BigInt(4950) });
    expect((await settlementsOf(p.partnerId)).find((row) => row.state === "reserved")).toMatchObject({ paypalReceiver: "new@example.test" });
  });

  it("automated: one that may have been sent keeps its address", async () => {
    const env = payPalWorld("automated");
    const p = await reserved(env);
    env.answers.push({ kind: "unknown", message: "timeout" }, { kind: "unknown", message: "timeout" });
    await executeSettlement(env.prepared, p.id);
    await setPayPalRecipient(env.prepared, { partnerId: p.partnerId, email: "new@example.test" });
    await verifyPayPalRecipient(env.prepared, { partnerId: p.partnerId, code: "123456" });
    env.w.clock.advance(DAY);
    await executeSettlement(env.prepared, p.id);
    expect(await stateOf(p.partnerId)).toBe("transfer_unknown");
    const rows = await test.db.select().from(partnerPayPalPayouts).where(eq(partnerPayPalPayouts.settlementId, p.id));
    expect(rows.map((row) => row.receiver)).toEqual(["india@example.test"]);
  });

  it("manual: only a person cancels it, and it can then be paid again", async () => {
    const env = payPalWorld("manual");
    const p = await reserved(env);
    expect(await cancelSettlement(env.prepared, { kind: "system", origin: "test" }, p.id, "any reason")).toMatchObject({ ok: false, detail: "manual_payout_may_be_sent" });
    expect(await cancelSettlement(env.prepared, admin, p.id, "Checked in PayPal: never sent")).toEqual({ ok: true, value: null });
    expect(await convertPartnerCommissions(env.as("credits", "manual"), eur(p.partnerId))).toMatchObject({ kind: "converted", credits: 62 });
    expect(await recordManualPayPalPayout(env.prepared, admin, { settlementId: p.id, transactionId: TX, note: "" })).toMatchObject({ ok: false, detail: "state_canceled" });
  });

  it("automated, never sent: released after a week, and never offered to a person in manual mode", async () => {
    const env = payPalWorld("automated");
    const p = await reserved(env);
    const manual = env.as("cash", "manual");
    expect(await recordManualPayPalPayout(manual, admin, { settlementId: p.id, transactionId: TX, note: "" })).toMatchObject({ ok: false, detail: "not_manual_mode" });
    await executeSettlement(manual, p.id);
    expect(await stateOf(p.partnerId)).toBe("reserved");
    env.w.clock.advance(8 * DAY);
    await executeSettlement(manual, p.id);
    expect(await stateOf(p.partnerId)).toBe("canceled");
    expect(env.sent).toEqual([]);
  });

  it("automated: back on credits no new payout starts, not even after one PayPal refused for now", async () => {
    const env = payPalWorld("automated");
    const p = await reserved(env);
    env.answers.push({ kind: "refused", code: "INSUFFICIENT_FUNDS", message: "low" });
    await executeSettlement(env.prepared, p.id);
    expect(env.sent).toHaveLength(1);
    expect(await stateOf(p.partnerId)).toBe("reserved");
    await executeSettlement(env.as("credits", "automated"), p.id);
    expect(env.sent).toHaveLength(1);
    expect(await stateOf(p.partnerId)).toBe("canceled");
    expect(await convertPartnerCommissions(env.as("credits", "automated"), eur(p.partnerId))).toMatchObject({ kind: "converted", credits: 62 });
  });

  it("automated: a lost answer is asked again with the same ids back on credits, and settled once", async () => {
    const env = payPalWorld("automated");
    const p = await reserved(env);
    env.answers.push({ kind: "unknown", message: "timeout" });
    await executeSettlement(env.prepared, p.id);
    const credits = env.as("credits", "automated");
    expect((await convertPartnerCommissions(credits, eur(p.partnerId))).kind).toBe("skipped");
    env.w.clock.advance(DAY);
    await executeSettlement(credits, p.id);
    await executeSettlement(credits, p.id);
    expect(new Set(env.sent).size).toBe(1);
    expect(await stateOf(p.partnerId)).toBe("paid");
    expect(await settled(p.partnerId)).toBe(4950);
    expect((await convertPartnerCommissions(credits, eur(p.partnerId))).kind).toBe("skipped");
  });
});

describe("a bank transfer already made when partners go back to credits", () => {
  async function transferred() {
    const w = world();
    const p = await partner(w);
    await commission(w, p.code);
    await commission(w, p.code);
    await monthly(w.cash, p.partnerId);
    const [open] = await settlementsOf(p.partnerId);
    // The transfer is made; the partner's balance is not available yet.
    w.stripe.holdConnected(true);
    await executeSettlement(w.cash, open.id);
    expect((await settlementsOf(p.partnerId))[0].state).toBe("transferred");
    w.stripe.holdConnected(false);
    return { w, p, id: open.id };
  }

  it("reaches the bank with the form on credits and payouts left on", async () => {
    const { w, p, id } = await transferred();
    await executeSettlement(w.credits, id);
    expect(w.stripe.created).toEqual({ transfers: 1, payouts: 1 });
    expect((await convertPartnerCommissions(w.credits, eur(p.partnerId))).kind).toBe("skipped");
  });

  it("waits while payouts are off, and goes on when they are on again", async () => {
    const { w, id } = await transferred();
    await setControl(test.db, "partner_payouts", false);
    expect((await executeSettlement(w.credits, id)).detail).toBe("payouts_paused");
    expect(w.stripe.created.payouts).toBe(0);
    await setControl(test.db, "partner_payouts", true);
    await executeSettlement(w.credits, id);
    expect(w.stripe.created.payouts).toBe(1);
  });
});

describe("the last fraction of a credit", () => {
  it("is rounded up once, only when money is really paid, and never granted again back in credits", async () => {
    const w = world();
    const p = await partner(w);
    await commission(w, p.code); // 31.33 credits: 31 granted, EUR 0.26 left over
    await convertPartnerCommissions(w.credits, eur(p.partnerId));
    await topUpCreditFractions(w.credits);
    await setControl(test.db, "partner_payouts", false);
    await topUpCreditFractions(w.cash);
    expect(await balance(p.workspace)).toBe(31);

    await setControl(test.db, "partner_payouts", true);
    await Promise.all([topUpCreditFractions(w.cash), topUpCreditFractions(w.cash)]);
    await topUpCreditFractions(w.cash);
    expect(await balance(p.workspace)).toBe(32);
    expect(await test.db.select().from(partnerCreditTopups).where(eq(partnerCreditTopups.partnerId, p.partnerId))).toHaveLength(1);
    // The commission stays settled for what it was: no ledger entry, nothing owed.
    expect(await settled(p.partnerId)).toBe(2475);

    // Back to credits: 2 x 24.75 is 62.66 credits in all, 62 whole ones, 32 already there.
    await commission(w, p.code);
    expect(await convertPartnerCommissions(w.credits, eur(p.partnerId))).toMatchObject({ kind: "converted", credits: 30 });
    expect(await balance(p.workspace)).toBe(62);
    // And to money once more: the new fraction, once.
    await topUpCreditFractions(w.cash);
    await topUpCreditFractions(w.cash);
    expect(await balance(p.workspace)).toBe(63);
    const received = await w.cash.uow.repositories.credits.received(p.partnerId, "test", 20);
    expect(received.map((row) => row.credits).sort((a, b) => a - b)).toEqual([1, 1, 30, 31]);
    expect(received.filter((row) => row.amount === null)).toHaveLength(2);
  });

  it("goes to another workspace of the partner when the first is gone, and waits when there is none", async () => {
    const w = world();
    const p = await partner(w);
    await commission(w, p.code);
    await convertPartnerCommissions(w.credits, eur(p.partnerId));
    await test.db.delete(member).where(and(eq(member.organizationId, p.workspace), eq(member.userId, p.userId)));
    await topUpCreditFractions(w.cash);
    expect(await test.db.select().from(partnerCreditTopups).where(eq(partnerCreditTopups.partnerId, p.partnerId))).toHaveLength(0);
    const other = await seedWorkspace(test.db, p.userId);
    await topUpCreditFractions(w.cash);
    expect(await balance(other)).toBe(1);
  });

  it("gives nothing when the conversions came out whole", async () => {
    const w = world();
    const p = await partner(w);
    await commission(w, p.code);
    await convertPartnerCommissions(w.credits, eur(p.partnerId));
    // EUR 24.49 is exactly 31 credits at EUR 0.79.
    await test.db.update(partnerCreditGrants).set({ amount: BigInt(2449) }).where(eq(partnerCreditGrants.partnerId, p.partnerId));
    await topUpCreditFractions(w.cash);
    expect(await balance(p.workspace)).toBe(31);
  });
});

describe("what was received as credits, after the switch", () => {
  it("stays listed with its date, amount and workspace, and nobody paid reads that payouts have not started", async () => {
    const w = world();
    const p = await partner(w);
    const fresh = await partner(w);
    await commission(w, p.code);
    await convertPartnerCommissions(w.credits, eur(p.partnerId));
    const [row] = await w.cash.uow.repositories.credits.received(p.partnerId, "test", 10);
    const [workspace] = await test.db.select().from(organization).where(eq(organization.id, p.workspace));
    expect(row).toMatchObject({ amount: BigInt(2475), currency: "eur", credits: 31, workspace: workspace.name });
    expect((await partnerPayoutStatus(w.cash, await recordFor(w, p.partnerId))).received).toEqual({ credits: true, cash: false });
    expect((await partnerPayoutStatus(w.cash, await recordFor(w, fresh.partnerId))).received).toEqual({ credits: false, cash: false });
    // A workspace deleted since does not hide what was received.
    await test.db.delete(organization).where(eq(organization.id, p.workspace));
    expect(await w.cash.uow.repositories.credits.received(p.partnerId, "test", 10)).toMatchObject([{ credits: 31, workspace: null }]);
  });
});

describe("a partner in a country no method covers", () => {
  it("is told where payouts reach, and becomes payable as soon as PayPal covers the country, without an administrator", async () => {
    const p = await partner(world(), { stripe: false, country: "IN" });
    const before = world();
    const status = await partnerPayoutStatus(before.cash, await recordFor(before, p.partnerId));
    expect(status).toMatchObject({ step: "country", covered: { paypal: [] } });
    expect(status.covered!.bank).toContain("IT");

    const w = world(PAYPAL);
    expect(await partnerPayoutStatus(w.cash, await recordFor(w, p.partnerId))).toMatchObject({ step: "paypal_confirm", covered: null });
    await setPayPalRecipient(w.cash, { partnerId: p.partnerId, email: "p2@example.test" });
    expect(w.mail.at(-1)).toMatchObject({ link: "https://repget.test/partner/settings#payout-setup" });
    await verifyPayPalRecipient(w.cash, { partnerId: p.partnerId, code: "123456" });
    // Confirming is choosing, where PayPal is the only way.
    expect(await w.cash.uow.repositories.paypalPayouts.payoutMethodOf(p.partnerId)).toBe("paypal");
    expect((await partnerPayoutStatus(w.cash, await recordFor(w, p.partnerId))).step).toBe("paypal_ready");
  });

  it("keeps the bank payout chosen where Stripe can pay them too", async () => {
    const w = world({ ...PAYPAL, PARTNER_PAYPAL_PAYOUT_COUNTRIES: "IT" });
    const p = await partner(w);
    await setPayPalRecipient(w.cash, { partnerId: p.partnerId, email: "p3@example.test" });
    await verifyPayPalRecipient(w.cash, { partnerId: p.partnerId, code: "123456" });
    expect(await w.cash.uow.repositories.paypalPayouts.payoutMethodOf(p.partnerId)).toBe("stripe");
  });
});

describe("an administrator correcting a partner's country", () => {
  it("changes it with a reason, in the log, and the Stripe account is then made in the new country", async () => {
    const w = world();
    const p = await partner(w, { stripe: false, country: "IN" });
    const stale = { context: { kind: "partner" as const, userId: p.userId, partnerId: p.partnerId }, partner: await recordFor(w, p.partnerId) };
    expect(await changePartnerCountry(w.cash, admin, p.partnerId, "FR", "no")).toMatchObject({ ok: false, detail: "reason" });
    expect(await changePartnerCountry(w.cash, admin, p.partnerId, "XX", "Moved to France")).toMatchObject({ ok: false, detail: "country_unknown" });
    expect(await changePartnerCountry(w.cash, admin, p.partnerId, "fr", "Moved to France")).toEqual({ ok: true, value: { country: "FR", changed: true } });
    const [entry] = await test.db.select().from(adminAuditLog).where(and(eq(adminAuditLog.targetId, p.partnerId), eq(adminAuditLog.action, "partner.country_changed")));
    expect(entry.detail).toMatchObject({ from: "IN", to: "FR", reason: "Moved to France" });
    // The partner's open page still says India: the server reads the country again.
    expect(await startPayoutSetup(w.cash, stale)).toMatchObject({ ok: true });
    expect(w.stripe.calls.find((call) => call.method === "createConnectedAccount")?.args).toMatchObject({ country: "FR" });
    // Now a Stripe account exists for France.
    expect(await changePartnerCountry(w.cash, admin, p.partnerId, "IT", "Wrong again")).toMatchObject({ ok: false, detail: "stripe_account_other_country" });
  });

  it("is refused while a payout is open, and puts a PayPal partner back on the bank where PayPal does not reach", async () => {
    const w = world(PAYPAL);
    const p = await partner(w, { stripe: false, country: "IN" });
    await setPayPalRecipient(w.cash, { partnerId: p.partnerId, email: "p4@example.test" });
    await verifyPayPalRecipient(w.cash, { partnerId: p.partnerId, code: "123456" });
    await commission(w, p.code);
    await commission(w, p.code);
    await monthly(w.cash, p.partnerId);
    expect(await changePartnerCountry(w.cash, admin, p.partnerId, "IT", "Lives in Italy")).toMatchObject({ ok: false, detail: "payout_open" });
    await test.db.update(partnerSettlements).set({ state: "canceled" }).where(eq(partnerSettlements.partnerId, p.partnerId));
    expect(await changePartnerCountry(w.cash, admin, p.partnerId, "IT", "Lives in Italy")).toMatchObject({ ok: true });
    expect(await w.cash.uow.repositories.paypalPayouts.payoutMethodOf(p.partnerId)).toBe("stripe");
  });
});

describe("a Stripe account that was never made", () => {
  const accessOf = async (w: World, p: { userId: string; partnerId: string }) => ({ context: { kind: "partner" as const, userId: p.userId, partnerId: p.partnerId }, partner: await recordFor(w, p.partnerId) });
  const rowOf = async (partnerId: string) => (await test.db.select().from(partnerStripeAccounts).where(eq(partnerStripeAccounts.partnerId, partnerId)))[0] ?? null;
  const refusing = (w: World, outcome: { kind: "refused"; code: string | null; message: string } | { kind: "unknown"; message: string }) => {
    const deps = { ...w.cash, connect: { ...w.stripe.gateway, createConnectedAccount: async () => outcome } };
    return deps;
  };

  it("is forgotten when Stripe clearly refused it: the country can be corrected and setup works, even days later", async () => {
    const w = world();
    const p = await partner(w, { stripe: false, country: "FR" });
    expect(await startPayoutSetup(refusing(w, { kind: "refused", code: "parameter_invalid", message: "no" }), await accessOf(w, p))).toMatchObject({ ok: false, reason: "invalid" });
    expect(await rowOf(p.partnerId)).toBeNull();
    expect(await changePartnerCountry(w.cash, admin, p.partnerId, "IT", "Lives in Italy")).toMatchObject({ ok: true });
    w.clock.advance(3 * DAY);
    expect(await startPayoutSetup(w.cash, await accessOf(w, p))).toMatchObject({ ok: true });
    expect((await rowOf(p.partnerId))!.stripeAccountId).not.toBeNull();
  });

  it("stays reserved when the answer was lost, also if a later request is turned away at the door", async () => {
    const w = world();
    const p = await partner(w, { stripe: false, country: "FR" });
    await startPayoutSetup(refusing(w, { kind: "unknown", message: "timeout" }), await accessOf(w, p));
    const first = await rowOf(p.partnerId);
    expect(first).toMatchObject({ stripeAccountId: null });
    // No refusal of a later request says what became of the first.
    for (const code of ["rate_limited", "rate_limit", "lock_timeout", "parameter_invalid", null]) await startPayoutSetup(refusing(w, { kind: "refused", code, message: "no" }), await accessOf(w, p));
    expect((await rowOf(p.partnerId))?.id).toBe(first!.id);
    expect(await changePartnerCountry(w.cash, admin, p.partnerId, "IT", "Lives in Italy")).toMatchObject({ ok: false, detail: "stripe_account_unconfirmed" });
  });

  it("stays reserved while another tab's request with the same key has no answer", async () => {
    const w = world();
    const p = await partner(w, { stripe: false, country: "FR" });
    let answer!: (outcome: { kind: "unknown"; message: string }) => void;
    const waiting = new Promise<{ kind: "unknown"; message: string }>((resolve) => (answer = resolve));
    let asked!: () => void;
    const started = new Promise<void>((resolve) => (asked = resolve));
    const slow = { ...w.cash, connect: { ...w.stripe.gateway, createConnectedAccount: async () => (asked(), waiting) } };
    const firstTab = startPayoutSetup(slow, await accessOf(w, p));
    await started;
    const reserved = await rowOf(p.partnerId);
    await startPayoutSetup(refusing(w, { kind: "refused", code: "parameter_invalid", message: "no" }), await accessOf(w, p));
    answer({ kind: "unknown", message: "timeout" });
    await firstTab;
    expect((await rowOf(p.partnerId))?.id).toBe(reserved!.id);
  });

  it("can be cleared by an administrator once no request can still be running, with a reason in the log", async () => {
    const w = world();
    const p = await partner(w, { stripe: false, country: "FR" });
    await startPayoutSetup(refusing(w, { kind: "unknown", message: "timeout" }), await accessOf(w, p));
    expect(await clearUnconfirmedAccount(w.cash, admin, p.partnerId, "Looked at Stripe: none")).toMatchObject({ ok: false, detail: "account_may_be_created" });
    w.clock.advance(2 * DAY);
    expect(await startPayoutSetup(w.cash, await accessOf(w, p))).toMatchObject({ ok: false, detail: "account_unresolved" });
    expect(await clearUnconfirmedAccount(w.cash, admin, p.partnerId, "no")).toMatchObject({ ok: false, detail: "reason" });
    expect(await clearUnconfirmedAccount(w.cash, admin, p.partnerId, "Looked at Stripe: none")).toEqual({ ok: true, value: null });
    expect(await test.db.select().from(adminAuditLog).where(and(eq(adminAuditLog.targetId, p.partnerId), eq(adminAuditLog.action, "partner.stripe_reservation_cleared")))).toHaveLength(1);
    expect(await startPayoutSetup(w.cash, await accessOf(w, p))).toMatchObject({ ok: true });
    // A real account is never cleared.
    w.clock.advance(2 * DAY);
    expect(await clearUnconfirmedAccount(w.cash, admin, p.partnerId, "Looked at Stripe: none")).toMatchObject({ ok: false, detail: "no_unconfirmed_account" });
  });
});

describe("the email saying that partners are paid in money", () => {
  it("goes out only when asked, while money is paid, once per partner and in their language", async () => {
    // Only this test's partners: everyone seeded before counts as told.
    await test.db.update(partnerProfiles).set({ cashNoticeSentAt: new Date() });
    const w = world({ PARTNER_LIVE_PAYOUTS: "enabled" }, "live");
    const ready = await partner(w);
    const italian = await partner(w, { stripe: false });
    await test.db.update(user).set({ locale: "it" }).where(eq(user.id, italian.userId));
    const elsewhere = await partner(w, { stripe: false, country: "IN" });
    const suspended = await partner(w);
    await test.db.update(partnerProfiles).set({ status: "suspended" }).where(eq(partnerProfiles.id, suspended.partnerId));

    expect(await cashNoticePreview(w.credits)).toMatchObject({ allowed: false, waiting: 3 });
    expect(await startCashNotice(w.credits, admin, 3)).toMatchObject({ ok: false, detail: "cash_not_running" });
    expect(await sendCashNoticeBatch(w.credits)).toMatchObject({ sent: 0, stopped: true });
    await setControl(test.db, "partner_payouts", false);
    expect(await startCashNotice(w.cash, admin, 3)).toMatchObject({ ok: false, detail: "cash_not_running" });
    await setControl(test.db, "partner_payouts", true);

    expect(await cashNoticePreview(w.cash)).toEqual({ allowed: true, waiting: 3, unpayable: 1 });
    expect(await startCashNotice(w.cash, admin, 2)).toMatchObject({ ok: false, detail: "count_changed" });
    expect(await startCashNotice(w.cash, admin, 3)).toEqual({ ok: true, value: { partners: 3 } });
    expect(await test.db.select().from(adminAuditLog).where(eq(adminAuditLog.action, "partner.cash_notice_started"))).toHaveLength(1);
    expect(w.mail).toEqual([]);

    // The mailer is down: nobody counts as told, and the next batch tries them again.
    w.failMail(true);
    expect((await sendCashNoticeBatch(w.cash)).failed).toHaveLength(3);
    w.failMail(false);
    await Promise.all([sendCashNoticeBatch(w.cash), sendCashNoticeBatch(w.cash)]);
    await sendCashNoticeBatch(w.cash);
    expect(w.mail.map((mail) => mail.kind).sort()).toEqual(["cash:ready:en", "cash:stripe:it", "cash:unavailable:en"]);
    expect(await startCashNotice(w.cash, admin, 0)).toMatchObject({ ok: false, detail: "nobody_to_tell" });
    expect((await recordFor(w, elsewhere.partnerId)).cashNoticeSentAt).not.toBeNull();
    expect((await recordFor(w, suspended.partnerId)).cashNoticeSentAt).toBeNull();
    expect((await recordFor(w, ready.partnerId)).cashNoticeSentAt).not.toBeNull();
  });

  it("is never sent from a deployment with a Stripe TEST key: no real money moves there", async () => {
    await test.db.update(partnerProfiles).set({ cashNoticeSentAt: new Date() });
    const w = world();
    const p = await partner(w);
    expect(await payoutMode(w.cash)).toBe("cash");
    expect(await cashNoticePreview(w.cash)).toMatchObject({ allowed: false, waiting: 1 });
    expect(await startCashNotice(w.cash, admin, 1)).toMatchObject({ ok: false, detail: "cash_not_live" });
    expect(await sendCashNoticeBatch(w.cash)).toMatchObject({ sent: 0, stopped: true });
    // Nor does a welcome email there count as having told them.
    await sendWelcome(w.cash, p.partnerId);
    expect((await recordFor(w, p.partnerId)).cashNoticeSentAt).toBeNull();
  });

  it("keeps one key per partner, so a retry after a lost answer is the same email", async () => {
    await test.db.update(partnerProfiles).set({ cashNoticeSentAt: new Date() });
    const w = world({ PARTNER_LIVE_PAYOUTS: "enabled" }, "live");
    const p = await partner(w);
    const keys: unknown[] = [];
    const deps = { ...w.cash, mailer: { ...w.cash.mailer, sendCashNotice: async (input: { idempotencyKey: string }) => (keys.push(input.idempotencyKey), { ok: keys.length > 1, error: "timeout" }) } };
    expect((await sendCashNoticeBatch(deps)).failed).toEqual([p.partnerId]);
    expect((await sendCashNoticeBatch(deps)).sent).toBe(1);
    expect(keys).toEqual([`partner-cash-notice:${p.partnerId}`, `partner-cash-notice:${p.partnerId}`]);
  });

  it("is not sent to a partner whose welcome email already said it; one welcomed before the switch still gets it", async () => {
    const w = world({ PARTNER_LIVE_PAYOUTS: "enabled" }, "live");
    const before = await partner(w);
    await sendWelcome(w.credits, before.partnerId);
    expect((await recordFor(w, before.partnerId)).cashNoticeSentAt).toBeNull();
    const after = await partner(w);
    await sendWelcome(w.cash, after.partnerId);
    expect((await recordFor(w, after.partnerId)).cashNoticeSentAt).not.toBeNull();
  });
});
