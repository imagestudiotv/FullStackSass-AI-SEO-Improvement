import { PayoutSetup, type SetupState } from "@/components/partners/payout-setup";
import { CreditHistory } from "@/components/partners/credit-history";
import { CreditPayoutSetup } from "@/components/partners/credit-payout-setup";
import { PayoutStatus } from "@/components/partners/payout-status";
import { PayPalPayoutSetup } from "@/components/partners/paypal-payout-setup";
import { localePath } from "@/lib/i18n/config";
import { PARTNER_CASH_COPY } from "@/lib/i18n/dec16-partner-cash";
import { partnerPayoutStatus } from "@/lib/partners/application/queries/payout-status";
import { PAYOUT_STATUS_COPY } from "@/lib/partners/presentation/payout-status-copy";
import { payoutStatusView } from "@/lib/partners/presentation/views";
import { PARTNER_CREDITS_COPY } from "@/lib/partners/presentation/credits-copy";
import { payPalPayoutAvailability } from "@/lib/partners/application/use-cases/paypal-payouts";
import { PARTNER_PAYPAL_COPY } from "@/lib/partners/presentation/paypal-copy";
import { payoutSetupStatus, syncPayoutAccount } from "@/lib/partners/application/use-cases/manage-payout-account";
import { fill } from "@/lib/partners/presentation/copy";
import { partnerDeps } from "@/lib/partners/server";

import { countryNames, requirePartnerPage } from "../portal";

export const dynamic = "force-dynamic";

export async function generateMetadata() {
  const { copy } = await requirePartnerPage();
  return { title: copy.portal.settings.title };
}

/**
 * Profile and payout setup. Coming back from Stripe (?onboarding=returned)
 * re-reads the account from Stripe first - the return itself proves nothing,
 * so the state shown is always what Stripe says.
 */
export default async function PartnerSettingsPage({ searchParams }: PageProps<"/partner/settings">) {
  const { access, copy, locale } = await requirePartnerPage();
  const t = copy.portal;
  const deps = partnerDeps();
  const params = await searchParams;

  if (params.onboarding === "returned") {
    const synced = await syncPayoutAccount(deps, access.context, { partnerId: access.partner.id }).catch(() => null);
    if (synced && !synced.ok && synced.reason !== "not_found" && synced.reason !== "disabled") {
      console.warn("[partners] could not read the account after onboarding", { reason: synced.reason });
    }
  }
  const status = await payoutSetupStatus(deps, access.partner.id);
  const state: SetupState = status.configured ? status.state : "unavailable";
  const country = access.partner.country ?? "";
  const countryName = countryNames([country], locale)[0]?.name ?? country;
  const supported = deps.settings.payoutCountries().includes(country);
  const requirements = status.configured && status.account ? [...status.account.requirementsPastDue, ...status.account.requirementsCurrentlyDue] : [];
  // Partners paid through PayPal (paypal-payouts.ts): offered only where the server says it can run.
  const paypal = payPalPayoutAvailability(deps, access.partner);
  const environment = deps.settings.environment();
  const paypalAccount = environment ? await deps.uow.repositories.paypalPayouts.findAccount(access.partner.id, environment) : null;
  const method = await deps.uow.repositories.paypalPayouts.payoutMethodOf(access.partner.id);
  const showPayPal = access.partner.status === "active" && (paypal.available || paypalAccount !== null || method === "paypal");

  // Partners paid in RepGet credits (owner's decision 2026-11-07): the cash setup is hidden while so.
  const credits = (deps.settings.payoutForm?.() ?? "cash") === "credits";
  const repos = deps.uow.repositories;
  const cashCopy = PARTNER_CASH_COPY[locale].portal;
  const money = (minor: number | bigint, currency: string) =>
    new Intl.NumberFormat(locale, { style: "currency", currency: currency.toUpperCase() }).format(Number(minor) / 100);
  // Credits already received stay visible after partners are paid in money.
  const received = (environment ? await repos.credits.received(access.partner.id, environment, credits ? 12 : 100) : []).map((receipt) => ({
    id: receipt.id,
    date: new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(receipt.createdAt),
    commission: receipt.amount === null ? cashCopy.history.rounding : money(receipt.amount, receipt.currency),
    credits: receipt.credits,
    workspace: receipt.workspace ?? cashCopy.history.workspaceGone,
  }));
  const creditView = credits
    ? await (async () => {
        const [workspaces, current, pack] = await Promise.all([
          access.partner.userId ? repos.credits.ownedWorkspaces(access.partner.userId) : Promise.resolve([]),
          repos.credits.creditWorkspaceOf(access.partner.id),
          repos.credits.smallestPack(),
        ]);
        return {
          workspaces,
          current,
          rate: pack ? { credits: String(pack.credits), price: money(pack.priceCents, pack.currency) } : null,
          grants: received.map(({ id, date, commission, credits: given }) => ({ id, date, commission, credits: given })),
        };
      })()
    : null;

  const payoutStatus = await partnerPayoutStatus(deps, access.partner);
  const payoutCopy = PAYOUT_STATUS_COPY[locale];
  // A country only PayPal covers: its setup is below, so Stripe's "not available in your country" would be a dead end.
  const showStripe = supported || state !== "not_started" || !paypal.available;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold tracking-tight">{t.settings.title}</h1>
      <PayoutStatus view={payoutStatusView(payoutStatus, payoutCopy, locale)} contactHref={localePath(locale, "/contact")} settingsHref="#payout-setup" />
      <div id="payout-setup" className="scroll-mt-4 space-y-6">
      {creditView ? <CreditPayoutSetup copy={PARTNER_CREDITS_COPY[locale]} {...creditView} /> : null}
      {credits || !showStripe ? null : (
        <>
          <div>
            <h2 className="text-lg font-semibold">{t.setup.title}</h2>
            <p className="mt-1 max-w-xl text-sm text-muted-foreground">{t.setup.intro}</p>
          </div>
          <PayoutSetup
            state={state}
            copy={t.setup}
            canAct={access.partner.status === "active" && supported}
            countryLine={supported ? fill(t.setup.country, { country: countryName }) : fill(t.setup.countryUnsupported, { country: countryName })}
            requirements={requirements}
            refusedMessage={payoutCopy.setupRefused}
          />
        </>
      )}
      {showPayPal && !credits ? (
        <PayPalPayoutSetup
          copy={PARTNER_PAYPAL_COPY[locale]}
          account={paypalAccount ? { receiver: paypalAccount.receiver, status: paypalAccount.status } : null}
          method={method}
          manual={paypal.available && paypal.mode === "manual"}
          canChooseStripe={state === "ready"}
          noMethodYet={cashCopy.noMethodYet}
        />
      ) : null}
      </div>
      {!credits && received.length > 0 ? <CreditHistory copy={cashCopy.history} columns={PARTNER_CREDITS_COPY[locale]} rows={received} /> : null}
      <section className="rounded-xl border bg-card p-6" aria-labelledby="profile-title">
        <h2 id="profile-title" className="font-semibold">{t.settings.profile}</h2>
        <dl className="mt-4 grid gap-4 text-sm sm:grid-cols-2">
          <Fact label={t.settings.name} value={access.partner.displayName} />
          <Fact label={t.settings.email} value={access.partner.contactEmail} />
          <Fact label={t.settings.country} value={countryName} />
          <Fact label={t.settings.code} value={access.partner.referralCode} mono />
          <Fact label={t.settings.status} value={t.settings.statuses[access.partner.status]} />
        </dl>
      </section>
    </div>
  );
}

function Fact({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={mono ? "mt-0.5 font-mono break-all" : "mt-0.5 break-words"}>{value}</dd>
    </div>
  );
}
