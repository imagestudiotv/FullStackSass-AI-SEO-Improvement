import { redirect } from "next/navigation";

import { OnboardingAside } from "@/components/onboarding/onboarding-aside";
import { TestimonialRail } from "@/components/onboarding/testimonial-rail";
import { listPublishedTestimonials } from "@/lib/marketing/testimonials-db";
import { PayPalPendingNotice } from "@/components/paypal-pending-notice";
import { PayPalReturn } from "@/components/paypal-return";
import { WizardProgress } from "@/components/wizard-progress";
import { requireSession } from "@/lib/auth-guard";
import { twoStepArticles } from "@/lib/articles/review";
import { getAppMessages } from "@/lib/i18n/app-locale";
import { OFFER_CODE, WINBACK_OFFER_CODE } from "@/lib/i18n/offer-code";
import { ARTICLE_DELIVERY } from "@/lib/i18n/article-delivery";
import { PAYPAL_PENDING_COPY } from "@/lib/i18n/paypal-pending";
import { listPlans } from "@/lib/billing";
import { readCheckoutReturn, startedDashboardPath } from "@/lib/billing/return-to";
import { hasUnfinishedPayPalApproval, isTrialEligible, planScreenOffer } from "@/lib/billing/checkouts";
import { DIRECT_PURCHASE } from "@/lib/i18n/direct-purchase";
import { pricingPageCopy, type PricingTierId } from "@/lib/i18n/pricing-page";
import { db } from "@/lib/db";
import { getOnboardingState } from "@/lib/onboarding/steps";
import { isPayPalAvailable } from "@/lib/paypal/actions";
import { planBenefits } from "@/lib/plans/benefits";
import { isDirectPurchaseTier, planFeatures, toPickerPlan, TRIAL_DAYS } from "@/lib/plans/features";
import { eq } from "drizzle-orm";
import { isNetworkSource } from "@/lib/auth/new-user";
import { MESSAGES_PER_DAY } from "@/lib/club/config";
import { clubProfiles, websites } from "@/lib/db/schema";
import { networkFunnelCopy } from "@/lib/i18n/network-funnel";
import { NETWORK_FUNNEL_TIERS } from "@/lib/club/funnel";
import { formatEuro } from "@/lib/club/pay-config";
import { payMethodsFor } from "@/lib/club/pay-prices";
import { proPrices } from "@/lib/club/shell-rules";
import { NETWORK_JOIN_COPY } from "@/lib/i18n/network-join";
import { NETWORK_PAY_COPY } from "@/lib/i18n/network-pay";
import { pointsEnabled } from "@/lib/points/switch";
import { requireOrg } from "@/lib/tenant";
import { format } from "@/lib/i18n/format";
import { freePlanCopy } from "@/lib/i18n/free-plan";
import { FREE_TIER, freePlanDisplay } from "@/lib/plans/free-plan";
import { freeFlowEnabled } from "@/lib/plans/free-flow-server";
import { getFreePlanCounter } from "@/lib/plans/free-plan-server";
import { autoStartedFree } from "@/lib/plans/auto-free";
import { OnboardingQuestions } from "@/components/onboarding/onboarding-questions";
import { ONBOARDING_QUESTIONS_COPY } from "@/lib/i18n/onboarding-questions";
import { CheckoutPending } from "./checkout-pending";
import { FreeStep } from "./free-step";
import { NetworkJoinStep } from "./network-join-step";
import { NetworkPlanStep, type NetworkPaidCard } from "./network-plan-step";
import { PlanStep } from "./plan-step";

export const metadata = { title: "Choose your plan" };

export const dynamic = "force-dynamic";

/**
 * The plan: the last step, then the dashboard (Stripe, PayPal, or Free at once).
 *
 * The client: "I think after these steps, the user should be redirected to
 * billing page" — agreed, and this is that page, inside the onboarding shell
 * rather than the dashboard's /billing, which carries the sidebar this flow
 * deliberately hides.
 *
 * /billing is NOT replaced: it is where an existing customer changes or
 * cancels a plan, and it keeps its own layout. This screen is the one-time
 * purchase at the end of setup.
 */
export default async function OnboardingPlanPage({
  searchParams,
}: PageProps<"/onboarding/plan">) {
  const session = await requireSession();
  const { t, locale } = await getAppMessages(session.user.id);
  const { orgId } = await requireOrg();
  // Whether checkout will really give the free trial the page offers.
  const trialEligible = await isTrialEligible(db, orgId);

  const params = await searchParams;
  const siteParam = typeof params.site === "string" ? params.site : undefined;
  /** Back from a checkout (Stripe's ?checkout=, PayPal's ?paypal=). */
  const back = readCheckoutReturn(params);
  const paypalResult = typeof params.paypal === "string" ? params.paypal : undefined;
  /** The plan whose button was pressed (lib/plans/features.ts signUpForPlan). Only a choice on screen: nothing is bought from the address. */
  const chosenTier = typeof params.plan === "string" ? params.plan : undefined;

  const [state, paypalAvailable, allPlans] = await Promise.all([
    getOnboardingState(orgId, siteParam),
    isPayPalAvailable(),
    listPlans(),
  ]);

  if (!state.websiteId) redirect("/onboarding/website");

  /**
   * Already paid: there is nothing to buy here.
   *
   * Sends them on rather than showing a plan picker to someone who has a
   * plan — which would read as being asked to pay twice, and on a page whose
   * only button starts a checkout, that is worse than a detour.
   */
  /*
    Free started by RepGet itself when the analysis finished (lib/plans/
    auto-free.ts) is not the customer's choice: the plans stay on screen, and
    "Start Free" simply goes on to the dashboard. Back from a checkout, the
    waits below apply as for anyone.
  */
  const choosing = state.hasPlan && !back && (await autoStartedFree(state.websiteId));

  if (state.hasPlan && !choosing) {
    /*
      The Grow + Visibility button pressed by an owner whose website already
      pays: bought for ANOTHER website, through the add-a-website step, which
      brings them back here for it. Changing the paying site's plan stays in
      Billing.
    */
    if (isDirectPurchaseTier(chosenTier) && !siteParam) {
      redirect(`/onboarding/website?next=1&plan=${encodeURIComponent(chosenTier!)}`);
    }
    /*
      Into the dashboard for THIS website: onboarding ends here. Carrying
      ?site= matters: this redirect fires the moment a webhook lands, and
      dropping it would open the dashboard of somebody's first website after
      they paid for their second.
    */
    redirect(
      back?.outcome === "success"
        ? startedDashboardPath(state.websiteId)
        : `/dashboard?site=${encodeURIComponent(state.websiteId)}`,
    );
  }

  /**
   * Just paid, but the subscription has not landed yet.
   *
   * Stripe sends the browser back the instant the payment is authorised,
   * while the subscription row is written by the webhook a moment later —
   * so `hasPlan` above is routinely still false for the first few seconds
   * after a genuine, successful payment.
   *
   * Without this the customer is shown the plan picker again, which reads as
   * "your payment did not work" at the worst possible moment: they have been
   * charged, and the screen is asking them to pay a second time.
   *
   * Checkouts come back to the dashboard now, which waits the same way
   * (lib/dashboard/checkout-wait.ts); this is for one opened before that, or a
   * return that names no website.
   *
   * The waiting screen polls and moves on by itself. Entitlement is NEVER
   * granted from this redirect — it only decides what to show while the
   * webhook, which is the sole source of truth, catches up.
   */
  if (back?.outcome === "success") {
    return (
      <div>
        <WizardProgress current="plan" />
        {/*
          Back from PayPal: the subscription is read back from PayPal for
          this website, so a late webhook does not keep the customer
          waiting. Writes, so it runs as a Server Action from the browser.
        */}
        <PayPalReturn outcome={paypalResult} websiteId={state.websiteId} />
        <CheckoutPending
          websiteId={state.websiteId}
          t={t.app.onboarding}
        />
      </div>
    );
  }

  /*
    The Network's own choice (client, 2026-12-19; the switch in Admin -> Free
    Grow): Free or Business Pro, with the Grow plans one link away. A plan
    named in the address is that plan's step, as below.
  */
  if (isNetworkSource(typeof params.source === "string" ? params.source : null) && !chosenTier && (await pointsEnabled())) {
    const [site] = await db.select({ domain: websites.domain, brandName: websites.brandName }).from(websites).where(eq(websites.id, state.websiteId)).limit(1);
    const pro = NETWORK_PAY_COPY[locale].pro;
    const prices = proPrices();
    const month = payMethodsFor("pro_month");
    const year = payMethodsFor("pro_year");
    const words = networkFunnelCopy(locale).plans;
    const siteQuery = `site=${encodeURIComponent(state.websiteId)}`;
    return (
      <NetworkJoinStep
        copy={NETWORK_JOIN_COPY[locale].join}
        words={{ progressWebsite: words.progressWebsite, progressPlan: words.progressPlan, back: words.back, paypal: words.paypal }}
        websiteId={state.websiteId}
        businessName={site?.brandName?.trim() || site?.domain || ""}
        freeFeatures={pro.freeFeatures}
        proFeatures={pro.proFeatures}
        prices={{
          free: formatEuro(0, locale),
          month: formatEuro(prices.monthCents, locale),
          year: formatEuro(prices.yearCents, locale),
          yearPerMonth: formatEuro(prices.yearPerMonthCents, locale),
          savePercent: prices.savePercent,
        }}
        methods={{ month: { card: month.card, paypal: month.paypal }, year: { card: year.card, paypal: year.paypal } }}
        websiteHref={`/onboarding/website?source=network&change=${encodeURIComponent(state.websiteId)}`}
        growHref={`/onboarding/plan?${siteQuery}&plan=grow`}
      />
    );
  }

  /*
    The Network funnel (client, 2026-12-08, repget-funnel-business-pro-preview.html):
    Free first, then Grow and Scale with the Business Pro profile
    included; Free goes on to the profile review, a paid plan to checkout and
    then the dashboard. Never the Grow + Visibility bundle or Launch.
  */
  if (isNetworkSource(typeof params.source === "string" ? params.source : null) && !isDirectPurchaseTier(chosenTier)) {
    const funnel = networkFunnelCopy(locale);
    const [site] = await db
      .select({ domain: websites.domain, brandName: websites.brandName, status: websites.status, logoUrl: clubProfiles.logoUrl })
      .from(websites)
      .leftJoin(clubProfiles, eq(clubProfiles.websiteId, websites.id))
      .where(eq(websites.id, state.websiteId))
      .limit(1);
    const domain = site?.domain ?? "";
    const paid: NetworkPaidCard[] = [];
    for (const tier of NETWORK_FUNNEL_TIERS) {
      const monthly = allPlans.find((plan) => plan.interval === "month" && plan.tier === tier);
      if (!monthly) continue;
      const annual = allPlans.find((plan) => plan.interval === "year" && plan.tier === tier);
      const picker = toPickerPlan(monthly);
      paid.push({
        tier,
        monthly: picker,
        annual: annual ? toPickerPlan(annual) : null,
        features: planBenefits(picker, locale)?.features ?? planFeatures(picker),
      });
    }
    const counter = await getFreePlanCounter();
    const freeCard = freePlanDisplay(locale, counter, await freeFlowEnabled());
    const offer = await planScreenOffer(db, orgId);
    const unfinished = await hasUnfinishedPayPalApproval(db, { organizationId: orgId, websiteId: state.websiteId });
    const siteQuery = `site=${encodeURIComponent(state.websiteId)}`;
    return (
      <div>
        <PayPalReturn outcome={paypalResult} websiteId={state.websiteId} />
        {unfinished ? (
          <div className="mx-auto max-w-6xl px-4 pt-6">
            <PayPalPendingNotice websiteId={state.websiteId} copy={PAYPAL_PENDING_COPY[locale]} />
          </div>
        ) : null}
        <NetworkPlanStep
          copy={funnel.plans}
          websiteId={state.websiteId}
          domain={domain}
          businessName={site?.brandName?.trim() || domain}
          // The profile's picture once the analysis stored it, else the site's own favicon (initials if it does not load).
          logoUrl={site?.logoUrl ?? (domain ? `https://${domain}/favicon.ico` : null)}
          prepared={site?.status === "ready" || site?.status === "researching"}
          paid={paid}
          freeFeatures={[...freeCard.features, ...funnel.plans.freeNetwork.map((line) => format(line, { n: MESSAGES_PER_DAY.free }))]}
          freeFull={freeCard.counter?.full ?? false}
          freeStarted={choosing}
          repgetOn={offer === "repget"}
          trialEligible={trialEligible}
          trialDays={TRIAL_DAYS}
          paypalAvailable={paypalAvailable}
          paypalPlanIds={allPlans.filter((plan) => plan.paypalPlanId).map((plan) => plan.id)}
          paypalTrialPlanIds={allPlans.filter((plan) => plan.paypalPlanId && plan.paypalTrialPlanId).map((plan) => plan.id)}
          emailVerified={session.user.emailVerified === true}
          email={session.user.email}
          businessMessages={MESSAGES_PER_DAY.paid}
          reviewHref={`/onboarding/profile?${siteQuery}`}
          websiteHref={`/onboarding/website?source=network&change=${encodeURIComponent(state.websiteId)}`}
          paypalPendingCopy={PAYPAL_PENDING_COPY[locale]}
        />
      </div>
    );
  }

  /*
    A plan bought outright (the Grow + Visibility bundle) is on screen alone,
    and only when its button was pressed: no trial, no tier switch, no yearly
    price. Otherwise it is left out of the choice.
  */
  const direct = isDirectPurchaseTier(chosenTier)
    ? allPlans.find((plan) => plan.interval === "month" && plan.tier === chosenTier)
    : undefined;
  const monthlyPlans = direct
    ? [toPickerPlan(direct)]
    : allPlans.filter((plan) => plan.interval === "month" && !isDirectPurchaseTier(plan.tier)).map(toPickerPlan);
  const annualPlans = direct
    ? []
    : allPlans.filter((plan) => plan.interval === "year" && !isDirectPurchaseTier(plan.tier)).map(toPickerPlan);
  // REPGET is applied by itself (2026-11-11): the launch price, said on screen while it is on; else the win-back offer, for an account that was sent it.
  const offerOn = await planScreenOffer(db, orgId);
  /*
    The Free plan (2026-11-19, lib/plans/free-plan.ts), in Launch's place:
    on screen alone when its button was pressed (?plan=free) - one click, no
    card, no billing - and offered under a paid plan otherwise, while spots
    are left. The paid plans keep their free trial.
  */
  const freeCounter = await getFreePlanCounter();
  const freeCard = freePlanDisplay(locale, freeCounter, await freeFlowEnabled());
  const freeWords = freePlanCopy(locale).app;
  const sitePart = siteParam ? `site=${encodeURIComponent(siteParam)}&` : "";
  const showFree = chosenTier === FREE_TIER && !direct;
  // What each plan includes, in the reader's language: the pricing page's own lists (lib/plans/benefits.ts).
  const benefits: Record<string, string[]> = {};
  for (const plan of [...monthlyPlans, ...annualPlans]) {
    const listed = planBenefits(plan, locale);
    // The visibility perks too, as lines: on this screen they are part of what is bought.
    if (listed) benefits[plan.id] = [...listed.features, ...listed.perks.map((perk) => `**${perk.strong}** - ${perk.small}`)];
  }
  /*
    Each plan's one line and the usage note under its list, in the reader's
    language: the pricing page's own words (lib/i18n/pricing-page.ts), as
    Daniel's checkout card places them. The bundle's line is its banner's.
  */
  const page = pricingPageCopy(locale);
  const descriptions: Record<string, string> = {};
  for (const plan of [...monthlyPlans, ...annualPlans]) {
    const words = isDirectPurchaseTier(plan.tier) ? page.bundle.lede : page.plans[plan.tier as PricingTierId]?.desc;
    if (words) descriptions[plan.id] = words;
  }
  // The plans a PayPal subscription can be started for: mirrored into PayPal.
  const paypalPlanIds = allPlans.filter((plan) => plan.paypalPlanId).map((plan) => plan.id);
  // ...and those whose PayPal checkout gives the free trial too (their trial PayPal plan).
  const paypalTrialPlanIds = allPlans.filter((plan) => plan.paypalPlanId && plan.paypalTrialPlanId).map((plan) => plan.id);
  // A PayPal payment started and never finished blocks paying by card (review H1): offer to cancel it.
  const unfinishedPayPal = await hasUnfinishedPayPalApproval(db, { organizationId: orgId, websiteId: state.websiteId });

  return (
    <div>
      <WizardProgress current="plan" />
      {/*
        Back from PayPal's "Cancel and return": the approval left behind is
        released, so it does not block paying by card. Renders nothing.
      */}
      <PayPalReturn outcome={paypalResult} websiteId={state.websiteId} />
      {unfinishedPayPal ? (
        <div className="mx-auto max-w-6xl px-4 pt-6">
          <PayPalPendingNotice websiteId={state.websiteId} copy={PAYPAL_PENDING_COPY[locale]} />
        </div>
      ) : null}
      {/*
          Less headroom than the other steps. The client: "move the part a
          little up because the button start free trial is not visible in the
          main block and needs scrolling". On a 700px laptop the CTA started
          around 618px down — inside the viewport by a few pixels, which in
          practice means below the fold once a browser's own chrome is
          counted. Trimming the top padding and the gaps below buys back
          roughly 60px, which puts the button and the price on screen
          together.
        */}
        <div className="mx-auto max-w-6xl px-4 py-6 sm:py-8">
        {/*
          Equal columns, stretched.

          The rail was 0.85fr against the form's 1fr and sized to its own
          content, so it stopped roughly halfway down and left a block of
          empty panel beside the plan's feature list. The reference runs the
          two columns to the same height at roughly equal width, which is what
          makes them read as one composition rather than a card with a note
          next to it.

          `items-stretch` is the half that matters: without it a grid child
          is sized by its content, and no amount of height inside the aside
          can fill a track that has already collapsed.
        */}
        {/* The two short questions, once the analysis is done and only if it could not tell (lib/quality/questions.ts). */}
        <OnboardingQuestions websiteId={state.websiteId} t={t.app.quality} lead={ONBOARDING_QUESTIONS_COPY[locale].lead} />
        <div className="grid items-stretch gap-10 lg:grid-cols-2 lg:gap-12">
          <div>
            {showFree ? (
              <FreeStep
                websiteId={state.websiteId}
                card={freeCard}
                // Free already started for this website: pressing it only goes on, no code to ask (startFreePlan).
                emailVerified={session.user.emailVerified === true || choosing}
                email={session.user.email}
                paidHref={`/onboarding/plan?${sitePart}plan=grow`}
                paidLabel={format(freeWords.seePaid, { days: TRIAL_DAYS })}
                title={freeWords.stepTitle}
              />
            ) : (
              <>
                <PlanStep
                  initialTier={chosenTier}
                  t={t.app.onboarding}
                  monthlyPlans={monthlyPlans}
                  annualPlans={annualPlans}
                  paypalAvailable={paypalAvailable}
                  offerCopy={offerOn === "repget" ? OFFER_CODE[locale] : offerOn === "winback" ? WINBACK_OFFER_CODE[locale] : null}
                  directPurchase={direct ? DIRECT_PURCHASE[locale] : null}
                  paypalPlanIds={paypalPlanIds}
                  paypalTrialPlanIds={paypalTrialPlanIds}
                  websiteId={state.websiteId}
                  trialEligible={trialEligible}
                  emailVerified={session.user.emailVerified === true}
                  email={session.user.email}
                  benefits={benefits}
                  descriptions={descriptions}
                  usageNote={page.compare.usageNote}
                  paypalPendingCopy={PAYPAL_PENDING_COPY[locale]}
                />
                {/* Free, offered beside the paid plan while spots are left (never beside a direct purchase). */}
                {!direct && !freeCard.counter?.full ? (
                  <p className="mt-4 text-center text-sm text-muted-foreground">
                    <a href={`/onboarding/plan?${sitePart}plan=${FREE_TIER}`} className="font-medium text-foreground underline underline-offset-2">
                      {freeWords.preferFree}
                    </a>
                  </p>
                ) : null}
              </>
            )}
            {/*
              No "free trial or paid plan" comparison here any more (it was
              under the card from 2026-10-27): the 3-day trial IS the plan,
              with every feature (client, 2026-11-13: "normal service"), so
              the two columns would be the same list. The card says the one
              true thing - "€0 today · 3 days free", then the price - and its
              "What's included" list is what the trial gives.
            */}
          </div>

          <OnboardingAside
            title={t.app.onboarding.whatHappensSubscribe}
            note={(await twoStepArticles()) ? ARTICLE_DELIVERY[locale].onboardingNote : t.app.onboarding.weResearchKeywords}
            t={t.app.common}
          >
            {/*
              Customer quotes and the public review score, as the reference
              has here: the cards published in Admin -> Testimonials. Renders
              nothing at all while there are none.
            */}
            <TestimonialRail testimonials={await listPublishedTestimonials()} t={t.app.common} />
          </OnboardingAside>
        </div>
      </div>
    </div>
  );
}
