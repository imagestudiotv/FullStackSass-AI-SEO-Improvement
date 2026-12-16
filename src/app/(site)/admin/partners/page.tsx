import Link from "next/link";

import { requireAdmin } from "@/lib/admin/guard";
import { adminProgramOverview } from "@/lib/partners/application/queries/admin-overview";
import { cashNoticePreview } from "@/lib/partners/application/use-cases/cash-notice";
import { retryFailedStripeWorkAction, setPartnerControlAction, startCashNoticeAction } from "@/lib/partners/presentation/admin-actions";
import { cashChecklist, type ChecklistState } from "@/lib/partners/presentation/cash-readiness";
import { partnerDeps } from "@/lib/partners/server";

import { AdminPage, AdminPageHeader, AdminSection, AdminStat } from "../_ui/page";
import { AdminStatus } from "../_ui/status";
import { ReasonAction } from "./_ui/reason-action";

export const dynamic = "force-dynamic";
export const metadata = { title: "Affiliate program" };

const SWITCHES = [
  {
    key: "partner_program",
    title: "Program visibility",
    on: "Applications and new partner-link tracking are open. The public page offers the application form.",
    off: "Applications are closed and partner links record nothing new. Approved partners keep their portal and history.",
  },
  {
    key: "partner_commissions",
    title: "Commission processing",
    on: "Stripe payments are turned into commissions as they arrive.",
    off: "Affiliate work from Stripe events is still RECORDED and waits; it is processed once this is switched on.",
  },
  {
    key: "partner_payouts",
    title: "Payouts (money movement)",
    on: "Monthly settlements, Stripe transfers and new bank payouts may start. Live money additionally needs PARTNER_LIVE_PAYOUTS=enabled.",
    off: "No new settlement, transfer or bank payout starts. Operations already sent to Stripe keep being tracked and reconciled.",
  },
] as const;

const CHECK: Record<ChecklistState, { tone: "success" | "danger" | "neutral" | "info"; label: string }> = {
  ok: { tone: "success", label: "Ready" },
  missing: { tone: "danger", label: "Missing" },
  optional: { tone: "neutral", label: "Off" },
  manual: { tone: "info", label: "Check by hand" },
};

const PAID_IN = {
  credits: "RepGet credits (PARTNER_PAYOUT_FORM)",
  cash_pending: "money once payouts can run; nothing is being paid yet",
  cash: "money, through Stripe Connect or PayPal",
} as const;

/**
 * Admin -> Affiliate program: the three switches (each with a reason,
 * audited), what is configured on this deployment, and what needs a person.
 */
export default async function AffiliateProgramPage() {
  const who = await requireAdmin();
  const [overview, notice] = await Promise.all([
    adminProgramOverview(partnerDeps(), { kind: "admin", userId: who.userId, email: who.email }),
    cashNoticePreview(partnerDeps()),
  ]);
  const { readiness } = overview;
  // Whether a secret is set, never the secret.
  const checklist = cashChecklist(readiness, {
    connectWebhookSecret: Boolean(process.env.STRIPE_CONNECT_WEBHOOK_SECRET),
    countriesConfigured: Boolean(process.env.PARTNER_PAYOUT_COUNTRIES?.trim()),
  });
  const people = `${notice.waiting} active ${notice.waiting === 1 ? "partner" : "partners"}`;
  const failedEvents = overview.providerEvents.find((row) => row.status === "failed")?.count ?? 0;
  const waitingEvents = overview.providerEvents.find((row) => row.status === "pending")?.count ?? 0;

  return (
    <AdminPage>
      <AdminPageHeader
        title="Affiliate program"
        description={`RepGet's partner program: applications, partner links, commissions on subscriptions paid by card or PayPal, and what partners are paid - ${PAID_IN[checklist.mode]}. Not the Partner Network (backlinks), and not the customers' credit referrals.`}
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <AdminStat label="Applications waiting" value={overview.openApplications} href="/admin/partners/applications" />
        <AdminStat label="Active partners" value={overview.activePartners} href="/admin/partners/partners" />
        <AdminStat label="Suspended partners" value={overview.suspendedPartners} href="/admin/partners/partners?status=suspended" />
        <AdminStat
          label="Open review cases"
          value={overview.openReviewCases}
          href="/admin/partners/reviews"
          hint={failedEvents ? `${failedEvents} Stripe events failed` : waitingEvents ? `${waitingEvents} Stripe events waiting` : undefined}
        />
        <AdminStat label="Commissions to review" value={overview.commissionsNeedingReview} href="/admin/partners/commissions?status=review" />
        <AdminStat label="Commissions held" value={overview.commissionsHeld} href="/admin/partners/commissions?status=held" />
        <AdminStat label="Payouts needing attention" value={overview.payoutsNeedingAttention} href="/admin/partners/payouts" hint="Unknown outcome, review or failed bank payout" />
        <AdminStat label="Partner referrals" value="Open" href="/admin/partners/attribution" />
      </div>

      {failedEvents > 0 ? (
        <AdminSection
          title="Stripe work that failed"
          description={`${failedEvents} Stripe event${failedEvents === 1 ? "" : "s"} could not be processed after every retry (each also has a review case). Fix the cause, then queue them again: every piece of work is idempotent.`}
          tone="danger"
          actions={
            <ReasonAction
              action={retryFailedStripeWorkAction}
              label="Queue again…"
              title="Queue the failed Stripe work again?"
              description="Puts every failed piece back in the queue, due now. Processing it twice changes nothing."
              confirmLabel="Queue again"
              success="Queued again"
            />
          }
        >
          <p className="text-sm text-muted-foreground">
            Details are in the{" "}
            <Link className="underline underline-offset-4" href="/admin/partners/reviews?kind=reconciliation">
              reconciliation review cases
            </Link>
            .
          </p>
        </AdminSection>
      ) : null}

      <AdminSection title="Reports and exports" description="CSV files from the same records the partner portal shows. No secrets, bank details or customer names and emails.">
        <ul className="flex flex-wrap gap-2 text-sm">
          {[
            { href: "/admin/partners/export/commissions", label: "Commissions (CSV)" },
            { href: "/admin/partners/export/settlements", label: "Payouts (CSV)" },
            { href: "/admin/partners/export/ledger", label: "Ledger (CSV)" },
            { href: "/admin/partners/coupons", label: "Coupons and campaigns" },
          ].map((item) => (
            <li key={item.href}>
              <Link href={item.href} className="inline-flex rounded-md border px-3 py-1.5 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </AdminSection>

      <AdminSection title="Program switches" description="Each switch is independent. Every change needs a reason and is recorded in the activity log." tone="danger" bodyClassName="p-0">
        <ul className="divide-y">
          {SWITCHES.map((item) => {
            const state = readiness.controls[item.key];
            return (
              <li key={item.key} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between sm:p-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{item.title}</p>
                    <AdminStatus tone={state.enabled ? "success" : "neutral"} label={state.enabled ? "On" : "Off"} />
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{state.enabled ? item.on : item.off}</p>
                  {state.updatedBy ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Last changed by {state.updatedBy}
                      {state.reason ? `: "${state.reason}"` : ""}
                    </p>
                  ) : null}
                </div>
                <ReasonAction
                  action={setPartnerControlAction.bind(null, item.key, !state.enabled)}
                  label={state.enabled ? "Switch off…" : "Switch on…"}
                  title={`${state.enabled ? "Switch off" : "Switch on"}: ${item.title}`}
                  description={state.enabled ? item.off : item.on}
                  confirmLabel={state.enabled ? "Switch off" : "Switch on"}
                  success={`${item.title}: ${state.enabled ? "off" : "on"}`}
                  tone={item.key === "partner_payouts" && !state.enabled ? "danger" : "default"}
                />
              </li>
            );
          })}
        </ul>
      </AdminSection>

      <AdminSection
        title="Paying partners in money"
        description={checklist.headline}
        bodyClassName="p-0"
      >
        <ul className="divide-y" aria-label="What is in place for paying partners in money">
          {checklist.items.map((entry) => (
            <li key={entry.key} className="flex flex-col gap-1.5 p-4 sm:flex-row sm:items-start sm:justify-between sm:gap-6 sm:px-5">
              <div className="min-w-0">
                <p className="text-sm font-medium break-words">{entry.label}</p>
                <p className="mt-0.5 text-sm break-words text-muted-foreground">{entry.value}</p>
              </div>
              <AdminStatus tone={CHECK[entry.state].tone} label={CHECK[entry.state].label} />
            </li>
          ))}
        </ul>
      </AdminSection>

      <AdminSection
        title="Tell partners they are paid in money"
        description="One email to every active partner, in their own language, asking for their bank or PayPal details. Nothing sends it automatically, and no partner gets it twice."
        actions={
          notice.allowed && notice.waiting > 0 ? (
            <ReasonAction
              action={startCashNoticeAction.bind(null, notice.waiting)}
              label={`Email ${notice.waiting} ${notice.waiting === 1 ? "partner" : "partners"}…`}
              title={`Send this email to ${people}?`}
              description={`It tells them that commissions are now paid in money and what to set up.${notice.unpayable > 0 ? ` ${notice.unpayable} of them ${notice.unpayable === 1 ? "is" : "are"} in a country no payout method covers yet: they read that their balance is kept.` : ""} It is sent in small groups and cannot be taken back.`}
              confirmLabel="Send the email"
              success="The email is being sent"
              reasonRequired={false}
            />
          ) : null
        }
      >
        <p className="text-sm text-muted-foreground">
          {notice.waiting === 0
            ? "Every active partner has been told."
            : notice.allowed
              ? `${people} not told yet${notice.unpayable > 0 ? `, ${notice.unpayable} of them in a country no payout method covers` : ""}.`
              : `${people} not told yet. It can be sent once payouts in LIVE money really run.`}
        </p>
      </AdminSection>

      <AdminSection title="This deployment" description="What the partner program can do here. Credentials are never shown.">
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <Fact label="Connect onboarding" value={readiness.connectConfigured ? "Available" : "Unavailable without a Stripe key"} />
          <Fact label="Connect webhook address" value="/api/stripe/connect-webhook" />
          <Fact
            label="Supported payments"
            value="Subscriptions paid by card (Stripe) or with PayPal, where PayPal's mode matches this environment. PayPal customers are attributed by referral link only (no coupons)."
          />
        </dl>
        <p className="mt-4 text-sm text-muted-foreground">
          Rules, rollout and support procedures: <code>docs/partner-program.md</code>. Partners and applications:{" "}
          <Link className="underline underline-offset-4" href="/admin/partners/applications">
            Partner applications
          </Link>
          .
        </p>
      </AdminSection>
    </AdminPage>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 break-words">{value}</dd>
    </div>
  );
}
