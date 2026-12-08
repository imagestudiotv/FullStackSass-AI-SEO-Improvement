"use client";

/*
  eslint-disable @next/next/no-img-element --
  The website's own favicon, on the customer's domain: not knowable ahead of
  time, so next/image cannot list it (see website-step.tsx).
*/

import { ArrowLeft, ArrowRight, Check, CircleCheck, Loader2, Lock, MailCheck, ShieldCheck, Sparkles, Users } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type KeyboardEvent } from "react";
import { toast } from "sonner";

import { PayPalPendingPrompt } from "@/components/paypal-pending-prompt";
import { formatPrice } from "@/lib/billing-shared";
import { perMonthOfYear, planDisplayPrice } from "@/lib/billing/display-prices";
import { format } from "@/lib/i18n/format";
import type { NetworkFunnelCopy } from "@/lib/i18n/network-funnel";
import type { PayPalPendingCopy } from "@/lib/i18n/paypal-pending";
import { readConsent } from "@/lib/consent";
import { trackMetaCheckout } from "@/lib/meta-pixel";
import { createPayPalCheckout } from "@/lib/paypal/actions";
import type { PickerPlan } from "@/lib/plans/features";
import { createCheckoutSession } from "@/lib/stripe/actions";

import { useEmailCode, useStartFree } from "./free-step";
import styles from "./network-plan.module.css";

export type NetworkPaidCard = {
  tier: "grow" | "scale";
  monthly: PickerPlan;
  annual: PickerPlan | null;
  /** What the plan includes: the pricing page's own list (lib/plans/benefits.ts). */
  features: string[];
};

type Choice = "free" | "grow" | "scale";

/** The pricing copy's `**bold**` marks, dropped: the design's lists are plain. */
const plain = (text: string) => text.replace(/\*\*/g, "");

/**
 * The Network funnel's plan step (client's design, 2026-12-08,
 * repget-funnel-business-pro-preview.html): Free first, then Grow and Scale
 * as stacked radio cards, "Your order" beside them.
 *
 * Every figure is today's: the plans' own prices and yearly prices
 * (planDisplayPrice, the same function checkout and /pricing use), the
 * saving worked out from the two prices charged, the plans' own lists, the
 * Free plan's limits. No Launch, no Grow + Visibility (client: not in this
 * funnel). A paid plan includes the Network Business profile
 * (lib/club/pay-config.ts PRO_INCLUDED_TIERS), with its real perks.
 *
 * Free starts at once (an emailed code first when the address is not
 * confirmed) and goes on to the profile review. A paid plan opens the same
 * card or PayPal checkout as the regular plan step, with its free trial, and
 * comes back to the dashboard, where a card leads to the profile review.
 */
export function NetworkPlanStep({
  copy,
  websiteId,
  domain,
  businessName,
  logoUrl,
  prepared,
  paid,
  freeFeatures,
  freeFull,
  freeStarted,
  repgetOn,
  trialEligible,
  trialDays,
  paypalAvailable,
  paypalPlanIds,
  paypalTrialPlanIds,
  emailVerified,
  email,
  businessMessages,
  reviewHref,
  websiteHref,
  paypalPendingCopy,
}: {
  copy: NetworkFunnelCopy["plans"];
  websiteId: string;
  domain: string;
  businessName: string;
  logoUrl: string | null;
  /** The website has been read (the analysis is done). */
  prepared: boolean;
  paid: NetworkPaidCard[];
  freeFeatures: string[];
  /** Every Free spot is taken: only the paid plans' trial is left. */
  freeFull: boolean;
  /** RepGet already started Free for this website (lib/plans/auto-free.ts): no code is asked. */
  freeStarted: boolean;
  /** REPGET's launch price is on (lib/billing/display-prices.ts). */
  repgetOn: boolean;
  trialEligible: boolean;
  trialDays: number;
  paypalAvailable: boolean;
  paypalPlanIds: string[];
  paypalTrialPlanIds: string[];
  emailVerified: boolean;
  email: string;
  /** Messages a day with the Business profile (lib/club/config.ts MESSAGES_PER_DAY.paid). */
  businessMessages: number;
  reviewHref: string;
  websiteHref: string;
  paypalPendingCopy: PayPalPendingCopy;
}) {
  const router = useRouter();
  const [choice, setChoice] = useState<Choice>(freeFull ? "grow" : "free");
  const [annual, setAnnual] = useState(false);
  const [pending, setPending] = useState<"stripe" | "paypal" | null>(null);
  const [paypalBlock, setPayPalBlock] = useState<{ provider: "stripe" | "paypal"; failed: boolean } | null>(null);

  const code = useEmailCode({
    email,
    emailVerified: emailVerified || freeStarted,
    onNotice: (notice) => {
      if (notice === "sent") toast.success(format(copy.codeSent, { email }));
      else if (notice === "confirmed") toast.success(copy.codeConfirmed);
      else if (notice === "send_failed") toast.error(copy.codeFailed);
      else if (notice === "invalid") toast.error(copy.codeInvalid);
      else toast.error(copy.codeExpired);
    },
  });
  const free = useStartFree({
    websiteId,
    full: freeFull,
    onStarted: () => router.push(reviewHref),
    onRefused: (error, reason) => {
      if (reason === "email_unverified") code.setVerified(false);
      toast.error(error);
    },
  });

  /*
    The website is read while they choose: the page is refreshed until the
    analysis is done, so "Preparing" turns into "ready" without a reload.
  */
  useEffect(() => {
    if (prepared) return;
    let left = 20;
    const timer = setInterval(() => {
      left -= 1;
      if (left <= 0) clearInterval(timer);
      router.refresh();
    }, 6000);
    return () => clearInterval(timer);
  }, [prepared, router]);

  const order: Choice[] = ["free", ...paid.map((card) => card.tier)];
  const isFree = choice === "free";
  const card = paid.find((entry) => entry.tier === choice) ?? null;
  const yearly = Boolean(annual && card?.annual);
  const plan = card ? (yearly ? card.annual! : card.monthly) : null;
  const money = (cents: number) => formatPrice(cents, plan?.currency ?? paid[0]?.monthly.currency ?? "eur");
  const charged = plan ? planDisplayPrice(plan, repgetOn).chargedCents : 0;

  /*
    The saving the switch promises: from the two prices each plan really
    charges, and the smallest of them, so it is true of every card.
  */
  const savings = paid
    .filter((entry) => entry.annual && entry.monthly.priceCents * 12 > entry.annual.priceCents)
    .map((entry) => Math.round(((entry.monthly.priceCents * 12 - entry.annual!.priceCents) / (entry.monthly.priceCents * 12)) * 100));
  const saving = savings.length ? Math.min(...savings) : null;
  const anyAnnual = paid.some((entry) => entry.annual);

  const trial = trialEligible;
  const busyFree = free.starting || code.busy !== null;
  const needsCode = isFree ? !code.verified && !freeFull : trial && !code.verified;
  const paypal = Boolean(plan && paypalAvailable && paypalPlanIds.includes(plan.id));
  const paypalTrial = paypal && trial && Boolean(plan && paypalTrialPlanIds.includes(plan.id));

  async function checkout(provider: "stripe" | "paypal", afterCancel = false) {
    if (!plan) return;
    setPending(provider);
    // "onboarding": paying goes to this website's dashboard; walking away comes back here (lib/billing/return-to.ts).
    const result =
      provider === "paypal"
        ? await createPayPalCheckout(plan.id, websiteId, "onboarding")
        : await createCheckoutSession(plan.id, websiteId, "onboarding");
    if ("error" in result) {
      setPending(null);
      if (result.pendingPayPal) {
        setPayPalBlock({ provider, failed: afterCancel });
        return;
      }
      setPayPalBlock(null);
      toast.error(result.error);
      return;
    }
    await trackMetaCheckout(result.metaCheckout, readConsent());
    window.location.assign(result.url);
  }

  function next() {
    if (isFree) {
      void free.start();
      return;
    }
    void checkout("stripe");
  }

  const nextDisabled = isFree ? busyFree || free.full || needsCode : pending !== null || !plan || needsCode;

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    const step = event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 1;
    const to = order[(order.indexOf(choice) + step + order.length) % order.length];
    setChoice(to);
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-plan="${to}"]`)?.focus();
  }

  const terms = isFree
    ? copy.termsFree
    : trial
      ? format(yearly ? copy.termsTrialYear : copy.termsTrialMonth, { price: money(charged) })
      : format(yearly ? copy.termsNoTrialYear : copy.termsNoTrialMonth, { price: money(charged) });
  const planName = isFree ? "Free" : (plan?.name ?? "");

  return (
    <div className={styles.page}>
      <nav className={styles.progress} aria-label={copy.title}>
        <Link href={websiteHref}>
          <b>
            <Check aria-hidden="true" />
          </b>
          {copy.progressWebsite}
        </Link>
        <i aria-hidden="true" />
        <span className={styles.current} aria-current="step">
          <b>2</b>
          {copy.progressPlan}
        </span>
      </nav>

      <section className={styles.shell}>
        <header className={styles.heading}>
          <div className={styles.headingLeft}>
            <span className={styles.kicker}>STEP 02 / 02</span>
            <h1>{copy.title}</h1>
          </div>
          <div className={styles.chip}>
            <SiteLogo className={styles.chipLogo} url={logoUrl} name={businessName} />
            <span>{domain}</span>
          </div>
        </header>

        <div className={styles.body}>
          <div className={styles.intro}>
            <h2>{copy.heading}</h2>
            <p>{format(copy.intro, { name: businessName })}</p>
            <div className={`${styles.prep} ${prepared ? styles.ready : ""}`} role="status">
              {prepared ? <CircleCheck aria-hidden="true" /> : <Sparkles aria-hidden="true" />}
              <div>
                <strong>{prepared ? copy.prepared : copy.preparing}</strong>
                <small>{prepared ? copy.preparedNote : copy.preparingNote}</small>
              </div>
              <div className={styles.miniProgress} aria-hidden="true">
                <i style={{ width: prepared ? "100%" : "35%" }} />
              </div>
            </div>
          </div>

          {anyAnnual ? (
            <div className={styles.toolbar}>
              <button type="button" role="switch" aria-checked={annual} className={styles.annual} onClick={() => setAnnual((on) => !on)}>
                <span className={styles.switch} aria-hidden="true" />
                <b>{copy.payYearly}</b>
                {saving ? <span className={styles.saving}>{format(copy.save, { n: saving })}</span> : null}
              </button>
              <span className={styles.termLabel} aria-live="polite">
                {annual ? copy.billedYearly : copy.billedMonthly}
              </span>
            </div>
          ) : null}

          <div className={styles.layout}>
            <div className={styles.list} role="radiogroup" aria-label={copy.title} onKeyDown={onKey}>
              {order.map((key) => {
                const on = key === choice;
                if (key === "free") {
                  return (
                    <button
                      key="free"
                      type="button"
                      role="radio"
                      aria-checked={on}
                      tabIndex={on ? 0 : -1}
                      data-plan="free"
                      className={`${styles.card} ${styles.free}`}
                      onClick={() => setChoice("free")}
                    >
                      <span className={styles.radio} aria-hidden="true" />
                      <span className={styles.main}>
                        <span className={styles.title}>
                          Free <span className={`${styles.tag} ${styles.free}`}>{copy.tags.free}</span>
                          {on ? <span className={styles.selected}>{copy.selected}</span> : null}
                        </span>
                        <span className={styles.desc}>{copy.descriptions.free}</span>
                        <span className={styles.price}>
                          <strong>{money(0)}</strong>
                          <small>{copy.perMonth}</small>
                        </span>
                        <span className={styles.term}>{freeFull ? format(copy.freeFull, { days: trialDays }) : copy.freeTerm}</span>
                        <span className={styles.features}>
                          {freeFeatures.map((feature) => (
                            <span key={feature}>
                              <Check aria-hidden="true" />
                              {plain(feature)}
                            </span>
                          ))}
                        </span>
                      </span>
                    </button>
                  );
                }
                const entry = paid.find((item) => item.tier === key)!;
                const monthly = planDisplayPrice(entry.monthly, repgetOn);
                const year = entry.annual ? planDisplayPrice(entry.annual, repgetOn) : null;
                const showYear = annual && year;
                const perMonth = showYear ? perMonthOfYear(year.chargedCents) : monthly.chargedCents;
                const strike = showYear ? (year.strikeCents ? perMonthOfYear(year.strikeCents) : null) : monthly.strikeCents;
                const cur = (cents: number) => formatPrice(cents, entry.monthly.currency);
                return (
                  <button
                    key={key}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    tabIndex={on ? 0 : -1}
                    data-plan={key}
                    className={styles.card}
                    onClick={() => setChoice(key)}
                  >
                    <span className={styles.radio} aria-hidden="true" />
                    <span className={styles.main}>
                      <span className={styles.title}>
                        {entry.monthly.name}{" "}
                        <span className={`${styles.tag} ${key === "grow" ? styles.grow : ""}`}>{copy.tags[key]}</span>
                        {on ? <span className={styles.selected}>{copy.selected}</span> : null}
                      </span>
                      <span className={styles.desc}>{copy.descriptions[key]}</span>
                      <span className={styles.price}>
                        <strong>{cur(perMonth)}</strong>
                        <small>{copy.perMonth}</small>
                        {strike ? <del>{cur(strike)}</del> : null}
                      </span>
                      <span className={styles.term}>
                        {year
                          ? showYear
                            ? format(copy.yearlyTotal, { total: cur(year.chargedCents) })
                            : format(copy.orYearly, { price: cur(perMonthOfYear(year.chargedCents)) })
                          : " "}
                      </span>
                      <span className={styles.features}>
                        {entry.features.map((feature) => (
                          <span key={feature}>
                            <Check aria-hidden="true" />
                            {plain(feature)}
                          </span>
                        ))}
                      </span>
                      <span className={styles.business}>
                        <Sparkles aria-hidden="true" />
                        <span>
                          {copy.businessIncluded}
                          <small>{format(copy.businessPerks, { n: businessMessages })}</small>
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            <aside className={styles.orderColumn}>
              <div className={styles.order}>
                <h2>{copy.orderTitle}</h2>
                <div className={styles.orderBusiness}>
                  <SiteLogo className={styles.orderLogo} url={logoUrl} name={businessName} />
                  <div>
                    <b>{businessName}</b>
                    <small>{domain}</small>
                  </div>
                </div>
                <dl className={styles.rows}>
                  <div>
                    <dt>{copy.orderWebsite}</dt>
                    <dd>{domain}</dd>
                  </div>
                  <div>
                    <dt>{copy.orderPlan}</dt>
                    <dd>{isFree ? "Free" : planName}</dd>
                  </div>
                  <div>
                    <dt>{copy.orderBilling}</dt>
                    <dd>{isFree ? copy.noBilling : yearly ? copy.yearly : copy.monthly}</dd>
                  </div>
                  <div className={styles.due}>
                    <dt>{copy.dueToday}</dt>
                    <dd>{money(isFree || trial ? 0 : charged)}</dd>
                  </div>
                </dl>
                <div className={`${styles.benefit} ${!isFree && !trial ? styles.charged : ""}`}>
                  {isFree ? copy.benefitFree : trial ? format(copy.benefitTrial, { days: trialDays }) : copy.benefitNoTrial}
                </div>
                <p className={styles.terms}>{terms}</p>

                {needsCode ? (
                  <div className={styles.code}>
                    <p>
                      <MailCheck aria-hidden="true" />
                      {copy.confirmEmail}
                    </p>
                    {code.codeSent ? (
                      <form className={styles.codeRow} onSubmit={code.submitCode}>
                        <input
                          value={code.code}
                          onChange={(event) => code.setCode(event.target.value)}
                          inputMode="numeric"
                          autoComplete="one-time-code"
                          placeholder={copy.codePlaceholder}
                          aria-label={copy.codeLabel}
                        />
                        <button type="submit" disabled={code.busy !== null || code.code.length !== 6}>
                          {code.busy === "confirm" ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : copy.confirm}
                        </button>
                        <small>
                          {format(copy.sentTo, { email })}{" "}
                          <button type="button" className={styles.linkButton} onClick={code.sendCode} disabled={code.busy !== null}>
                            {copy.resend}
                          </button>
                        </small>
                      </form>
                    ) : (
                      <div className={styles.codeRow}>
                        <button type="button" onClick={code.sendCode} disabled={code.busy !== null}>
                          {code.busy === "send" ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : copy.sendCode}
                        </button>
                        <small>{format(copy.weSend, { email })}</small>
                      </div>
                    )}
                  </div>
                ) : null}

                <button type="button" className={`${styles.primary} ${isFree ? "" : styles.paid}`} onClick={next} disabled={nextDisabled}>
                  {(isFree && free.starting) || pending === "stripe" ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                  <span>{pending === "stripe" ? copy.starting : isFree ? copy.continueFree : copy.goToBilling}</span>
                  <ArrowRight aria-hidden="true" />
                </button>
                {!isFree && paypal ? (
                  <button
                    type="button"
                    className={styles.paypal}
                    onClick={() => void checkout("paypal")}
                    disabled={pending !== null || (paypalTrial && needsCode)}
                  >
                    {pending === "paypal" ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                    <span className={styles.pp} aria-hidden="true">
                      Pay<b>Pal</b>
                    </span>{" "}
                    {copy.paypal}
                  </button>
                ) : null}
                {paypalBlock ? (
                  <PayPalPendingPrompt
                    websiteId={websiteId}
                    copy={paypalPendingCopy}
                    failed={paypalBlock.failed}
                    onContinue={() => void checkout(paypalBlock.provider, true)}
                    className="mt-3 text-left"
                  />
                ) : null}
                <p className={styles.secure}>
                  {isFree ? <ShieldCheck aria-hidden="true" /> : <Lock aria-hidden="true" />}
                  {isFree ? copy.secureFree : copy.securePaid}
                </p>

                <div className={styles.nextBlock}>
                  <h3>{copy.nextTitle}</h3>
                  <ol>
                    {(isFree ? copy.nextFree : copy.nextPaid).map((line) => (
                      <li key={line}>
                        <CircleCheck aria-hidden="true" />
                        {line}
                      </li>
                    ))}
                  </ol>
                </div>
                <a className={styles.allPricing} href="/pricing" target="_blank" rel="noopener noreferrer">
                  {copy.allPlans} <ArrowRight aria-hidden="true" />
                </a>
              </div>

              <div className={styles.included}>
                <Users aria-hidden="true" />
                <div>
                  <b>{isFree ? copy.includedFreeTitle : copy.includedPaidTitle}</b>
                  <p>{isFree ? copy.includedFreeText : format(copy.includedPaidText, { plan: planName })}</p>
                </div>
              </div>
            </aside>
          </div>
        </div>

        <footer className={styles.bottom}>
          <Link className={styles.back} href={websiteHref}>
            <ArrowLeft aria-hidden="true" /> {copy.back}
          </Link>
          <span>{isFree ? copy.bottomFree : copy.bottomPaid}</span>
          <button type="button" className={styles.next} onClick={next} disabled={nextDisabled}>
            <span>{isFree ? copy.continueFree : copy.goToBilling}</span>
            <ArrowRight aria-hidden="true" />
          </button>
        </footer>
      </section>
    </div>
  );
}

/** The website's favicon, or its initials when there is none or it does not load. */
function SiteLogo({ url, name, className }: { url: string | null; name: string; className: string }) {
  const [broken, setBroken] = useState(false);
  const initials =
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0] ?? "")
      .join("")
      .toUpperCase() || "R";
  return (
    <span className={className} aria-hidden="true">
      {url && !broken ? <img src={url} alt="" onError={() => setBroken(true)} /> : initials}
    </span>
  );
}
