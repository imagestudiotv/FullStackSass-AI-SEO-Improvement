import type { AdminContext } from "../contracts/commands";
import { fail, ok, type Result } from "../contracts/results";
import type { PartnerRecord } from "../ports/repositories";
import type { PartnerDeps } from "./deps";
import { payoutMode } from "./payout-mode";
import { payPalPayoutAvailability } from "./paypal-payouts";

/**
 * "You are now paid in money; add your bank or PayPal details": one email to
 * every active partner, in their language, after the switch to cash.
 *
 * ONLY BY A PERSON. An administrator starts it, having seen how many it goes
 * to; nothing sends it by itself. Only while cash payouts really run
 * with LIVE money (a deployment with a Stripe test key pays nobody), checked
 * when asked and again before each batch, so switching payouts off stops
 * what is left.
 *
 * ONCE PER PARTNER. partner_profiles.cash_notice_sent_at is claimed before
 * the email is handed over and released if the mailer refused, so a job
 * repeated, two clicks, or a second start later never send it twice. The
 * email carries one key per partner: a retry after a lost answer is the same
 * email to the provider, which does not deliver it again. A
 * partner approved after the switch reads the same in their welcome email,
 * which claims it too (review-application.ts sendWelcome).
 */

export type CashSetup = "ready" | "stripe" | "paypal" | "stripe_or_paypal" | "unavailable";

export const CASH_NOTICE_BATCH = 10;

/** The methods that can pay this partner here: the same answer the welcome email gives. */
export function cashMethods(deps: PartnerDeps, partner: Pick<PartnerRecord, "country">): Exclude<CashSetup, "ready"> {
  const stripe = deps.settings.payoutCountries().includes(partner.country?.toUpperCase() ?? "");
  const paypal = payPalPayoutAvailability(deps, partner).available;
  return stripe && paypal ? "stripe_or_paypal" : stripe ? "stripe" : paypal ? "paypal" : "unavailable";
}

/** Why the email may not go out here, or null. It would only be true where real money is paid. */
async function notAllowed(deps: PartnerDeps): Promise<"cash_not_running" | "cash_not_live" | null> {
  if ((await payoutMode(deps)) !== "cash") return "cash_not_running";
  return deps.settings.environment() === "live" ? null : "cash_not_live";
}

/** Whether being told "you are paid in money" here is the real thing (the welcome email asks too). */
export async function cashNoticeAllowed(deps: PartnerDeps): Promise<boolean> {
  return (await notAllowed(deps)) === null;
}

export type CashNoticePreview = { allowed: boolean; waiting: number; unpayable: number };

/** What the button would do now: how many partners are still to be told, and how many of them we cannot pay yet. */
export async function cashNoticePreview(deps: PartnerDeps): Promise<CashNoticePreview> {
  const [allowed, waiting] = await Promise.all([cashNoticeAllowed(deps), deps.uow.repositories.partners.withoutCashNotice()]);
  return { allowed, waiting: waiting.length, unpayable: waiting.filter((partner) => cashMethods(deps, partner) === "unavailable").length };
}

/** Records the administrator's request and the job that sends the emails. `expected`: the number they were shown. */
export async function startCashNotice(deps: PartnerDeps, admin: AdminContext, expected: number, note: string | null = null): Promise<Result<{ partners: number }>> {
  const problem = await notAllowed(deps);
  if (problem) return fail("disabled", problem);
  return deps.uow.transaction(async (repos) => {
    const waiting = await repos.partners.withoutCashNotice();
    if (waiting.length === 0) return fail("invalid", "nobody_to_tell");
    // Someone joined, or was told, since the page was opened: the person confirms the real number.
    if (waiting.length !== expected) return fail("conflict", "count_changed");
    await repos.outbox.enqueue({ name: "partners/cash-notice.send", id: `partners/cash-notice:${deps.random.uuid()}`, data: { requestedBy: admin.email } });
    await repos.audit.record({
      actorEmail: admin.email,
      action: "partner.cash_notice_started",
      targetType: "partner_program",
      targetId: "cash-notice",
      summary: `Started the email telling ${waiting.length} ${waiting.length === 1 ? "partner" : "partners"} that they are now paid in money`,
      detail: { partners: waiting.length, ...(note ? { note } : {}) },
    });
    return ok({ partners: waiting.length });
  });
}

async function noticeSetup(deps: PartnerDeps, partner: PartnerRecord): Promise<CashSetup> {
  const environment = deps.settings.environment();
  const methods = cashMethods(deps, partner);
  if (!environment) return methods;
  const repos = deps.uow.repositories;
  if ((await repos.paypalPayouts.payoutMethodOf(partner.id)) === "paypal") {
    const account = await repos.paypalPayouts.findAccount(partner.id, environment);
    return account?.status === "verified" && payPalPayoutAvailability(deps, partner).available ? "ready" : methods;
  }
  const account = await repos.stripeAccounts.find(partner.id, environment);
  return account?.stripeAccountId && account.status === "ready" ? "ready" : methods;
}

/** One small batch. `sent + failed === 0`: nothing is left, or cash stopped running. */
export async function sendCashNoticeBatch(deps: PartnerDeps, options: { exclude?: string[] } = {}): Promise<{ sent: number; failed: string[]; left: number; stopped: boolean }> {
  if (!(await cashNoticeAllowed(deps))) return { sent: 0, failed: [], left: 0, stopped: true };
  const repos = deps.uow.repositories;
  const skip = new Set(options.exclude ?? []);
  const waiting = (await repos.partners.withoutCashNotice()).filter((partner) => !skip.has(partner.id));
  const failed: string[] = [];
  let sent = 0;
  for (const { id } of waiting.slice(0, CASH_NOTICE_BATCH)) {
    const partner = await repos.partners.findById(id);
    // Claimed first: told by another run, or suspended, since the list was read.
    if (!partner || !(await repos.partners.claimCashNotice(id, deps.clock.now()))) continue;
    let ok = false;
    try {
      const user = partner.userId ? await repos.directory.findUser(partner.userId) : null;
      const result = await deps.mailer.sendCashNotice({
        to: partner.contactEmail,
        name: partner.displayName,
        locale: user?.locale ?? null,
        setup: await noticeSetup(deps, partner),
        settingsUrl: `${deps.settings.appUrl()}/partner/settings#payout-setup`,
        idempotencyKey: `partner-cash-notice:${id}`,
      });
      ok = result.ok;
      if (!result.ok) console.error(`[partners] cash notice not sent to partner ${id}: ${result.error ?? "unknown"}`);
    } catch (error) {
      console.error(`[partners] cash notice not sent to partner ${id}`, error);
    }
    if (ok) sent += 1;
    else {
      await repos.partners.releaseCashNotice(id);
      failed.push(id);
    }
  }
  return { sent, failed, left: Math.max(0, waiting.length - CASH_NOTICE_BATCH), stopped: false };
}
