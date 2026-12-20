import Link from "next/link";
import type { ReactNode } from "react";

import { cardPrices, ON_SALE_TIERS, type CardPrices } from "@/app/(marketing)/pricing/prices";
import { formatPrice, type PlanRow } from "@/lib/billing-shared";
import { planDisplayPrice } from "@/lib/billing/display-prices";
import type { Locale } from "@/lib/i18n/config";
import { featuresPageCopy } from "@/lib/i18n/features-page";
import { format } from "@/lib/i18n/format";
import { planOfferCopy, type PlanOfferCopy } from "@/lib/i18n/plan-offer";
import { pricingPageCopy } from "@/lib/i18n/pricing-page";
import { PRODUCT_TOOLS } from "@/lib/marketing/product-tools";
import { GROW_VISIBILITY_TIER, signUpForPlan, TRIAL_DAYS } from "@/lib/plans/features";
import { COMPARE_KEYS, compareValue, planBullets, planFigures, type CompareValue } from "@/lib/plans/offer";

import styles from "./plans-section.module.css";

/**
 * The plans (client, 2026-12-19, RepGet-Pricing-v4.html), ported 1:1 for the
 * pricing page and the homepage: the heading, Starter / Grow / Scale, the
 * "Featured offer" band (Grow + Visibility), the comparison, and a dialog for
 * each plan.
 *
 * EVERY FIGURE IS A PLAN ROW'S (listPlans, what checkout charges): prices
 * through cardPrices, so the struck price and "40% off" show only while the
 * REPGET offer is on and covers the plan; articles, posts and search terms
 * from the row. A plan that is not on sale is left out. The words are
 * lib/i18n/plan-offer.ts, the table's facts lib/plans/offer.ts.
 *
 * Beyond the design: the Monthly / Yearly switch (Daniel, 2026-12-20: yearly
 * plans stay), the RepGet Impact line, and in each dialog the button that
 * signs up for the plan, above the design's "Back to plans".
 *
 * NO BROWSER CODE: the switch is two radio buttons the stylesheet reads, the
 * dialogs are the browser's own popovers, the table a <details>. Where a
 * browser has no popovers, "Choose" is a plain sign-up link instead.
 */
export function PlansSection({
  locale,
  plans,
  offer,
  headingLevel = 2,
  id,
  compareId,
  children,
}: {
  locale: Locale;
  /** The plans on sale (lib/billing.ts listPlans). */
  plans: PlanRow[];
  /** Whether the REPGET offer is on (REPGET_OFFER_ENABLED). */
  offer: boolean;
  headingLevel?: 1 | 2;
  /** The section's anchor, and the comparison's: a link to it opens the table. */
  id: string;
  compareId: string;
  /** Under the comparison. */
  children?: ReactNode;
}) {
  const t = planOfferCopy(locale);
  const page = pricingPageCopy(locale);
  const { tools } = featuresPageCopy(locale);
  const monthly = new Map(plans.filter((plan) => plan.interval === "month").map((plan) => [plan.tier, plan]));
  const annual = new Map(plans.filter((plan) => plan.interval === "year").map((plan) => [plan.tier, plan]));
  const bundle = monthly.get(GROW_VISIBILITY_TIER) ?? null;
  const cards = ON_SALE_TIERS.filter((tier) => monthly.has(tier)).map((tier) => {
    const plan = monthly.get(tier)!;
    const prices = cardPrices(plan, annual.get(tier) ?? null, offer);
    return { tier, plan, prices };
  });
  const yearly = cards.some((card) => card.prices.yearly);
  const discounted = cards.some((card) => card.prices.monthly.price !== card.prices.monthly.regular);
  const cheapest = [...cards].sort((a, b) => planDisplayPrice(a.plan, offer).chargedCents - planDisplayPrice(b.plan, offer).chargedCents)[0];

  const Title = `h${headingLevel}` as "h1" | "h2";
  const Name = `h${headingLevel + 1}` as "h2" | "h3";
  const Small = `h${headingLevel + 2}` as "h3" | "h4";
  const dialogId = (tier: string) => `${id}-${tier.replace("_", "-")}`;
  const before = (index: number) => cards[index - 1]?.plan.name ?? null;

  return (
    <section className={styles.root} id={id} aria-labelledby={`${id}-title`}>
      <div className={styles.main}>
        <header className={styles.header}>
          <p className={styles.eyebrow}>{t.eyebrow}</p>
          <Title id={`${id}-title`} className={styles.title}>
            {t.titleLead} <span>{t.titleAccent}</span>
          </Title>
          {cheapest ? <p className={styles.lead}>{format(t.body, { price: cheapest.prices.monthly.price })}</p> : null}
          {/* The five tools, named and ordered as everywhere else (lib/marketing/product-tools.ts). */}
          <ul className={styles.benefits}>
            {PRODUCT_TOOLS.map((tool) => (
              <li key={tool}>{tools[tool].name}</li>
            ))}
          </ul>
        </header>

        {cards.length > 0 ? (
          <>
            {yearly ? (
              <fieldset className={styles.billing}>
                <legend className={styles.sr}>{page.billing.label}</legend>
                <span className={styles.switch}>
                  {(["month", "year"] as const).map((period) => (
                    <label key={period}>
                      {/* A name of its own on each page, so going back keeps the choice the browser restored. */}
                      <input type="radio" name={`${id}-period`} value={period} defaultChecked={period === "month"} data-period={period} />
                      <span>{period === "month" ? page.billing.monthly : page.billing.yearly}</span>
                    </label>
                  ))}
                </span>
                <span className={styles.saving}>{discounted ? page.billing.saving : page.billing.savingPlain}</span>
              </fieldset>
            ) : null}

            <div className={styles.grid}>
              {cards.map(({ tier, plan, prices }, index) => (
                <article key={tier} className={tier === "grow" ? `${styles.card} ${styles.popular}` : styles.card} data-plan={tier}>
                  {tier === "grow" ? <p className={styles.mark}>{t.popular}</p> : null}
                  <Name className={styles.name}>{plan.name}</Name>
                  <p className={styles.tagline}>{t.tiers[tier].tagline}</p>
                  <Price t={t} prices={prices} words={page.card} />
                  <Choose tier={tier} target={dialogId(tier)} arrow={"\u3000↗"}>
                    {format(t.choose, { plan: plan.name })}
                  </Choose>
                  <Stats t={t} plan={plan} locale={locale} />
                  <Small className={styles.label}>{before(index) ? format(t.everythingPlus, { plan: before(index)! }) : format(t.includedIn, { plan: plan.name })}</Small>
                  <Bullets lines={planBullets(plan, locale)} />
                </article>
              ))}
            </div>
          </>
        ) : null}

        {bundle ? (
          <aside className={styles.offer} data-offer={bundle.tier} aria-labelledby={`${id}-offer`}>
            <div>
              <p className={styles.kicker}>{t.bundle.kicker}</p>
              <Name className={styles.name} id={`${id}-offer`}>
                {bundle.name}
              </Name>
              <p className={styles.offerBody}>{format(t.bundle.body, planFigures(bundle, locale))}</p>
            </div>
            <p className={styles.offerPrice}>
              <b>{formatPrice(bundle.priceCents, bundle.currency)}</b> {t.perMonth}
            </p>
            <Choose tier={bundle.tier} target={dialogId(bundle.tier)}>
              {t.bundle.cta}
            </Choose>
          </aside>
        ) : null}

        {cards.length > 0 ? (
          // A link to #compare: the browser opens the table itself, before React looks.
          <details className={styles.compare} suppressHydrationWarning>
            <summary>{t.compare.title}</summary>
            <div id={compareId} className={styles.tableWrap}>
              <table aria-label={t.compare.tableLabel}>
                <thead>
                  <tr>
                    <th scope="col">{t.compare.included}</th>
                    {cards.map(({ tier, plan }) => (
                      <th key={tier} scope="col" data-popular={tier === "grow" || undefined}>
                        {plan.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <th scope="row">{t.compare.rows.price.label}</th>
                    {cards.map(({ tier, prices }) => (
                      <td key={tier} data-popular={tier === "grow" || undefined}>
                        {prices.monthly.price}
                      </td>
                    ))}
                  </tr>
                  {COMPARE_KEYS.map((key) => (
                    <tr key={key} data-row={key}>
                      <th scope="row">
                        {t.compare.rows[key].label}
                        {t.compare.rows[key].sub ? <span>{t.compare.rows[key].sub}</span> : null}
                      </th>
                      {cards.map(({ tier, plan }) => (
                        <td key={tier} data-popular={tier === "grow" || undefined}>
                          <Cell value={compareValue(key, plan, locale)} t={t} />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className={styles.note}>{t.compare.note}</p>
            </div>
          </details>
        ) : null}

        {children}
      </div>

      {cards.map(({ tier, plan, prices }, index) => (
        <PlanDialog
          key={tier}
          id={dialogId(tier)}
          t={t}
          title={
            <>
              {plan.name} · <Both monthly={prices.monthly.price} yearly={(prices.yearly ?? prices.monthly).price} />
              {t.perMonthShort}
            </>
          }
          tagline={t.tiers[tier].tagline}
          stats={<Stats t={t} plan={plan} locale={locale} />}
          lines={[...(before(index) ? [format(t.everything, { plan: before(index)! })] : []), ...planBullets(plan, locale)]}
          href={signUpForPlan(tier)}
          cta={format(t.dialog.start, { days: TRIAL_DAYS })}
          note={t.dialog.startNote}
          heading={Name}
        />
      ))}
      {bundle ? (
        <PlanDialog
          id={dialogId(bundle.tier)}
          t={t}
          title={`${bundle.name} · ${formatPrice(bundle.priceCents, bundle.currency)}${t.perMonthShort}`}
          tagline={t.bundle.tagline}
          stats={<Stats t={t} plan={bundle} locale={locale} />}
          lines={planBullets(bundle, locale)}
          href={signUpForPlan(bundle.tier)}
          cta={format(t.dialog.buy, { plan: bundle.name })}
          note={format(t.dialog.buyNote, { price: formatPrice(bundle.priceCents, bundle.currency) })}
          heading={Name}
        />
      ) : null}
    </section>
  );
}

/** A figure in each billing period; the stylesheet shows the one chosen. */
function Both({ monthly, yearly }: { monthly: string; yearly: string }) {
  if (monthly === yearly) return monthly;
  return (
    <>
      <span data-month>{monthly}</span>
      <span data-year>{yearly}</span>
    </>
  );
}

function Price({ t, prices, words }: { t: PlanOfferCopy; prices: CardPrices; words: { wasLabel: string; yearlyCaption: string; plainYearlyCaption: string } }) {
  const { monthly } = prices;
  const year = prices.yearly ?? monthly;
  const off = monthly.price !== monthly.regular;
  return (
    <>
      <p className={styles.price}>
        <b>
          <Both monthly={monthly.price} yearly={year.price} />
        </b>{" "}
        {t.perMonth}{" "}
        {off ? (
          <>
            {/* Yearly, the regular price is in the line below ("was EUR 820/year"): both would not fit beside the chip. */}
            <s data-month>
              <span className={styles.sr}>{words.wasLabel} </span>
              {monthly.regular}
            </s>{" "}
            <small>{t.off}</small>
          </>
        ) : null}
      </p>
      {prices.yearly ? (
        <p className={styles.caption} data-year>
          {format(off ? words.yearlyCaption : words.plainYearlyCaption, { price: prices.yearly.total, regular: prices.yearly.regularTotal })}
        </p>
      ) : null}
    </>
  );
}

/** Opens the plan's dialog; without popovers in the browser, the sign-up link itself. */
function Choose({ tier, target, arrow = " ↗", children }: { tier: string; target: string; /** With the design's wide space before it on the cards. */ arrow?: string; children: ReactNode }) {
  return (
    <>
      <button type="button" popoverTarget={target} aria-haspopup="dialog" className={styles.cta}>
        {children}
        <span aria-hidden="true">{arrow}</span>
      </button>
      <Link prefetch={false} href={signUpForPlan(tier)} className={`${styles.cta} ${styles.noPopover}`}>
        {children}
        <span aria-hidden="true">{arrow}</span>
      </Link>
    </>
  );
}

function Stats({ t, plan, locale }: { t: PlanOfferCopy; plan: PlanRow; locale: Locale }) {
  const figures = planFigures(plan, locale);
  return (
    <div className={styles.stats}>
      <div>
        <b>{figures.articles}</b>
        {t.statArticles}
      </div>
      <div>
        <b>{figures.posts}</b>
        {t.statPosts}
      </div>
    </div>
  );
}

function Bullets({ lines }: { lines: string[] }) {
  return (
    <ul className={styles.list}>
      {lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  );
}

function PlanDialog({
  id,
  t,
  title,
  tagline,
  stats,
  lines,
  href,
  cta,
  note,
  heading: Heading,
}: {
  id: string;
  t: PlanOfferCopy;
  title: ReactNode;
  tagline: string;
  stats: ReactNode;
  lines: string[];
  href: string;
  cta: string;
  note: string;
  heading: "h2" | "h3";
}) {
  return (
    <div id={id} popover="auto" role="dialog" aria-labelledby={`${id}-name`} className={styles.dialog}>
      <Heading id={`${id}-name`} className={styles.name}>
        {title}
      </Heading>
      <p className={styles.dialogText}>{tagline}</p>
      {stats}
      <Bullets lines={lines} />
      <Link prefetch={false} href={href} className={`${styles.cta} ${styles.start}`}>
        {cta} <span aria-hidden="true">↗</span>
      </Link>
      <p className={styles.dialogNote}>{note}</p>
      <button type="button" popoverTarget={id} popoverTargetAction="hide" className={`${styles.cta} ${styles.back}`}>
        {t.dialog.back}
      </button>
    </div>
  );
}

function Cell({ value, t }: { value: CompareValue; t: PlanOfferCopy }) {
  if (value.kind === "text") return value.text;
  if (value.kind === "priority") return <span className={styles.priority}>{t.compare.priority}</span>;
  return (
    <span role="img" aria-label={value.kind === "yes" ? t.compare.yes : t.compare.no} className={value.kind === "yes" ? styles.yes : undefined}>
      {value.kind === "yes" ? "✓" : "—"}
    </span>
  );
}
