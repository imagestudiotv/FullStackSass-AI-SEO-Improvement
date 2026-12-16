import { MIN_REASON_LENGTH, type AdminContext, type PartnerContext, type SystemContext } from "../contracts/commands";
import { fail, ok, type Result } from "../contracts/results";
import type { AccountReadiness, ConnectAccountGateway } from "../ports/payout-gateway";
import type { PartnerRecord, StripeAccountRecord } from "../ports/repositories";
import type { PartnerDeps } from "./deps";

/**
 * A partner's connected Stripe account: creation, Stripe-hosted onboarding,
 * and readiness.
 *
 * ONE ACCOUNT PER PARTNER AND ENVIRONMENT. The row is reserved first (a
 * unique index), then the account is created with a stable idempotency key,
 * so a double click, a retry or two tabs make one account. Every request with
 * that key is counted before it is sent. A refusal proves only that THAT
 * request made nothing: the reservation is forgotten when all of them were
 * refused, and kept, with its key, while one has no answer, until Stripe or an
 * administrator says what happened. Stripe collects
 * identity and bank details; nothing sensitive is stored here.
 *
 * RETURNING FROM STRIPE PROVES NOTHING. Stripe sends the partner back to the
 * return URL when they finish OR when they click "save for later". Readiness
 * is always read from the account itself (retrieve, or a verified
 * account.updated event), never inferred from the redirect.
 */

/**
 * A connected account's readiness, with its bank payouts made manual first
 * when they are not. Accounts v2 start on Stripe's daily schedule; the
 * schedule is set at creation, and this repairs a missed or undone step
 * whenever an account is read - before a status is stored and before a
 * transfer. If Stripe refuses or cannot be reached, the readiness is returned
 * as read: an account whose schedule is not manual is never "ready"
 * (readinessFromAccount), so nothing is sent to it.
 */
export async function accountReadiness(connect: ConnectAccountGateway, accountId: string): Promise<AccountReadiness> {
  const readiness = await connect.retrieveAccount(accountId);
  if (readiness.payoutInterval === "manual" || readiness.status === "deauthorized") return readiness;
  try {
    await connect.ensureManualPayouts(accountId);
  } catch {
    console.warn("[partners] a connected account's payouts could not be made manual yet; it stays not ready");
    return readiness;
  }
  return connect.retrieveAccount(accountId);
}

export type PayoutSetupState = "not_started" | "setup_required" | "verification_pending" | "restricted" | "ready";

/** The idempotency key of one RESERVATION: a new one after a refusal, so a corrected country is a new request to Stripe. */
export function creationKey(partnerId: string, environment: string, reservation: string): string {
  return `partner-account:${partnerId}:${environment}:${reservation}`;
}

export function setupState(account: StripeAccountRecord | null): PayoutSetupState {
  if (!account || !account.stripeAccountId) return "not_started";
  switch (account.status) {
    case "ready":
      return "ready";
    case "verification_pending":
      return "verification_pending";
    case "restricted":
    case "deauthorized":
      return "restricted";
    default:
      return "setup_required";
  }
}

type Access = { context: PartnerContext; partner: PartnerRecord };

/**
 * Each of these calls Stripe; the platform's Stripe rate limit is shared with
 * checkout and billing, so one partner reloading cannot use it up.
 */
const STRIPE_BUDGET = { perPartnerPerMinute: 12 };
const IDEMPOTENCY_WINDOW_MS = 23 * 60 * 60 * 1000;
/** After the last moment a creation could have been requested, plus the time one can take. */
const UNCONFIRMED_CLEARABLE_MS = 24 * 60 * 60 * 1000;

async function withinStripeBudget(deps: PartnerDeps, partnerId: string): Promise<boolean> {
  return deps.burstLimiter.admit([{ key: `partner-stripe:${partnerId}`, limit: STRIPE_BUDGET.perPartnerPerMinute, windowSeconds: 60 }], "partner.stripe");
}

export async function startPayoutSetup(deps: PartnerDeps, access: Access): Promise<Result<{ url: string }>> {
  if (access.partner.status !== "active") return fail("forbidden", "suspended");
  const connect = deps.connect;
  if (!connect) return fail("disabled", "stripe_not_configured");
  const environment = connect.environment();
  if (!(await withinStripeBudget(deps, access.partner.id))) return fail("rate_limited");

  const repos = deps.uow.repositories;
  const key = creationKey(access.partner.id, environment, deps.random.uuid());
  /*
    The country is read again and the account row reserved under the partner's
    row lock, the one an administrator's change of country takes
    (partner-country.ts): the account is always created in the country the
    partner has, never in one corrected a moment before. No Stripe call here.
  */
  const reserved = await deps.uow.transaction(async (tx) => {
    const partner = await tx.partners.lock(access.partner.id);
    const current = partner?.country?.toUpperCase() ?? "";
    if (!deps.settings.payoutCountries().includes(current)) return null;
    const now = deps.clock.now();
    const account = await tx.stripeAccounts.reserve(access.partner.id, environment, key, current, now);
    const expired = !account.stripeAccountId && now.getTime() - account.createdAt.getTime() > IDEMPOTENCY_WINDOW_MS;
    if (!account.stripeAccountId && !expired) await tx.stripeAccounts.requestStarted(account.id);
    return { account, country: current, expired };
  });
  if (!reserved) return fail("invalid", "country_not_supported");
  const { country } = reserved;
  let account = reserved.account;
  if (reserved.expired) {
    /*
      Reserved more than a day ago and never confirmed: Stripe may have made the
      account while the answer was lost, and its idempotency key has expired, so
      a new request could make a SECOND account. A person checks first.
    */
    await repos.reviews.open({
      kind: "payout_discrepancy",
      dedupeKey: `account_unresolved:${account.id}`,
      environment,
      partnerId: access.partner.id,
      attributionId: null,
      commissionId: null,
      settlementId: null,
      paymentFactId: null,
      organizationId: null,
      summary: "A connected-account creation for this partner was never confirmed; look for an account with this partner's repget_partner_id metadata at Stripe before letting them retry",
      evidence: { creationKey: account.creationKey, reservedAt: account.createdAt.toISOString() },
    });
    return fail("provider_outcome_unknown", "account_unresolved");
  }
  if (!account.stripeAccountId) {
    const created = await connect.createConnectedAccount({
      partnerId: access.partner.id,
      email: access.partner.contactEmail,
      country,
      idempotencyKey: account.creationKey,
    });
    if (created.kind === "refused") {
      const reservationId = account.id;
      await deps.uow.transaction(async (tx) => {
        await tx.partners.lock(access.partner.id);
        // Every request with this key was refused: no account exists, the country can change, and a later try starts afresh.
        if ((await tx.stripeAccounts.requestRefused(reservationId)) === 0) await tx.stripeAccounts.release(reservationId);
      });
      return fail("invalid", created.code ?? "account_refused");
    }
    // The same idempotency key is used next time, so a lost answer cannot make a second account.
    if (created.kind === "unknown") return fail("provider_outcome_unknown");
    const accountId = created.value.accountId;
    const { creationKey: usedKey, id: reservationId } = account;
    await deps.uow.transaction(async (tx) => {
      await tx.partners.lock(access.partner.id);
      // An administrator may have cleared the reservation meanwhile: the account exists, so it is kept all the same.
      const row = await tx.stripeAccounts.reserve(access.partner.id, environment, usedKey, country, deps.clock.now());
      await tx.stripeAccounts.attach(row.id, accountId);
      if (row.id !== reservationId) console.warn("[partners] a connected account was attached to a new reservation");
    });
    account = { ...account, stripeAccountId: accountId, status: "onboarding" };
  }
  return onboardingLink(deps, account.stripeAccountId!);
}

/**
 * An administrator looked at Stripe and found no account for this partner:
 * the reservation left by a creation whose answer was lost is forgotten, so
 * the partner can start again and their country can be corrected. Only after
 * no request with its key can still be running or be repeated
 * (startPayoutSetup stops at 23 hours), and never one that has an account.
 */
export async function clearUnconfirmedAccount(deps: PartnerDeps, admin: AdminContext, partnerId: string, reason: string): Promise<Result<null>> {
  if (reason.trim().length < MIN_REASON_LENGTH) return fail("invalid", "reason");
  const environment = deps.settings.environment();
  if (!environment) return fail("disabled", "stripe_not_configured");
  return deps.uow.transaction(async (tx): Promise<Result<null>> => {
    if (!(await tx.partners.lock(partnerId))) return fail("not_found");
    const account = await tx.stripeAccounts.find(partnerId, environment);
    if (!account || account.stripeAccountId) return fail("invalid", "no_unconfirmed_account");
    if (!unconfirmedClearable(account, deps.clock.now())) return fail("conflict", "account_may_be_created");
    if (!(await tx.stripeAccounts.release(account.id))) return fail("conflict");
    await tx.audit.record({
      actorEmail: admin.email,
      action: "partner.stripe_reservation_cleared",
      targetType: "partner",
      targetId: partnerId,
      summary: "Cleared a Stripe account creation that was never confirmed, having checked that Stripe has no account for this partner",
      detail: { reason: reason.trim(), creationKey: account.creationKey, country: account.country ?? "none" },
    });
    return ok(null);
  });
}

/** Whether an administrator may clear this reservation now (the admin page offers it then). */
export function unconfirmedClearable(account: Pick<StripeAccountRecord, "stripeAccountId" | "createdAt"> | null, now: Date): boolean {
  return account !== null && !account.stripeAccountId && now.getTime() - account.createdAt.getTime() > UNCONFIRMED_CLEARABLE_MS;
}

/** The refresh URL: a new single-use link for an account that already exists. Never creates one. */
export async function refreshOnboardingLink(deps: PartnerDeps, access: Access): Promise<Result<{ url: string }>> {
  if (access.partner.status !== "active") return fail("forbidden", "suspended");
  const connect = deps.connect;
  if (!connect) return fail("disabled", "stripe_not_configured");
  const account = await deps.uow.repositories.stripeAccounts.find(access.partner.id, connect.environment());
  if (!account?.stripeAccountId) return fail("not_found");
  if (!(await withinStripeBudget(deps, access.partner.id))) return fail("rate_limited");
  return onboardingLink(deps, account.stripeAccountId);
}

async function onboardingLink(deps: PartnerDeps, accountId: string): Promise<Result<{ url: string }>> {
  const appUrl = deps.settings.appUrl();
  const link = await deps.connect!.createOnboardingLink({
    accountId,
    refreshUrl: `${appUrl}/partner/connect/refresh`,
    returnUrl: `${appUrl}/partner/settings?onboarding=returned`,
  });
  return ok({ url: link.url });
}

/**
 * Reads the account from Stripe and stores its readiness. Refuses an
 * account that is not this partner's, or not this environment's - a
 * mismatched id or livemode never updates anything.
 */
export async function syncPayoutAccount(
  deps: PartnerDeps,
  actor: PartnerContext | SystemContext,
  target: { partnerId: string } | { stripeAccountId: string; livemode: boolean },
): Promise<Result<{ state: PayoutSetupState; account: StripeAccountRecord }>> {
  const connect = deps.connect;
  if (!connect) return fail("disabled", "stripe_not_configured");
  // A partner's own refreshes are budgeted; webhooks and jobs (system) are not.
  if (actor.kind === "partner" && !(await withinStripeBudget(deps, actor.partnerId))) return fail("rate_limited");
  const environment = connect.environment();
  const repos = deps.uow.repositories;

  let account: StripeAccountRecord | null;
  if ("partnerId" in target) {
    if (actor.kind === "partner" && actor.partnerId !== target.partnerId) return fail("forbidden");
    account = await repos.stripeAccounts.find(target.partnerId, environment);
  } else {
    if ((target.livemode ? "live" : "test") !== environment) return fail("invalid", "wrong_environment");
    account = await repos.stripeAccounts.findByStripeId(target.stripeAccountId);
    if (account && account.environment !== environment) return fail("invalid", "wrong_environment");
  }
  if (!account?.stripeAccountId) return fail("not_found");

  const readiness = await accountReadiness(connect, account.stripeAccountId);
  if ((readiness.livemode ? "live" : "test") !== account.environment) return fail("invalid", "wrong_environment");
  if (readiness.metadataPartnerId && readiness.metadataPartnerId !== account.partnerId) {
    return fail("invalid", "account_owner_mismatch");
  }
  const values = {
    status: readiness.status,
    country: readiness.country,
    defaultCurrency: readiness.defaultCurrency,
    detailsSubmitted: readiness.detailsSubmitted,
    payoutsEnabled: readiness.payoutsEnabled,
    transfersCapability: readiness.transfersCapability,
    requirementsCurrentlyDue: readiness.requirementsCurrentlyDue,
    requirementsPastDue: readiness.requirementsPastDue,
    requirementsPendingVerification: readiness.requirementsPendingVerification,
    disabledReason: readiness.disabledReason,
    currentDeadline: readiness.currentDeadline,
    payoutInterval: readiness.payoutInterval,
  };
  await repos.stripeAccounts.updateReadiness(account.id, { ...values, syncedAt: deps.clock.now() });
  const updated = { ...account, ...values };
  return ok({ state: setupState(updated), account: updated });
}

/** The Express Dashboard, where the partner manages their bank account with Stripe. */
export async function openPayoutDashboard(deps: PartnerDeps, access: Access): Promise<Result<{ url: string }>> {
  const connect = deps.connect;
  if (!connect) return fail("disabled", "stripe_not_configured");
  const account = await deps.uow.repositories.stripeAccounts.find(access.partner.id, connect.environment());
  if (!account?.stripeAccountId || !account.detailsSubmitted) return fail("onboarding_incomplete");
  if (!(await withinStripeBudget(deps, access.partner.id))) return fail("rate_limited");
  return ok(await connect.createDashboardLink(account.stripeAccountId));
}

/** What the portal shows about payout setup, from the stored readiness. */
export async function payoutSetupStatus(deps: PartnerDeps, partnerId: string) {
  const environment = deps.settings.environment();
  if (!environment || !deps.connect) return { configured: false as const };
  const account = await deps.uow.repositories.stripeAccounts.find(partnerId, environment);
  return { configured: true as const, environment, state: setupState(account), account };
}
