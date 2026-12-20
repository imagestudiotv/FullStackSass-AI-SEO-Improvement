import Link from "next/link";
import { Fragment } from "react";

import { formatPrice, type PlanRow } from "@/lib/billing-shared";
import { localePath, type Locale } from "@/lib/i18n/config";
import { assistantWords, notCheckedWords } from "@/lib/geo/engine-words";
import { format } from "@/lib/i18n/format";
import { pricingPageCopy } from "@/lib/i18n/pricing-page";
import type { Testimonial } from "@/lib/marketing/testimonials";
import { GROW_VISIBILITY_TIER } from "@/lib/plans/features";
import { planFigures } from "@/lib/plans/offer";

import { Reviews } from "../_home/sections/reviews";
import { PlansSection } from "../_plans/plans-section";
import { ON_SALE_TIERS } from "./prices";
import styles from "./pricing.module.css";

/** The design's class names, through the module: c("trial container"). */
const c = (names: string) =>
  names
    .split(" ")
    .map((name) => styles[name] ?? name)
    .join(" ");

/** {starterArticles}, {growTerms}, {scaleQuestions}...: the figures the answers quote, from the plan rows. */
function answerFigures(plans: Map<string, PlanRow>, locale: Locale): Record<string, string> {
  const values: Record<string, string> = {};
  for (const tier of ON_SALE_TIERS) {
    const plan = plans.get(tier);
    if (!plan) continue;
    for (const [name, value] of Object.entries(planFigures(plan, locale))) values[`${tier}${name[0].toUpperCase()}${name.slice(1)}`] = value;
  }
  return values;
}

/**
 * The pricing page body, the same for every language: the plans
 * (_plans/plans-section.tsx, the client's design of 2026-12-19), then the
 * homepage's customer stories, the questions and the free trial of the design
 * of 2026-11-11. The site's own header and footer frame it.
 *
 * Every figure is a plan row's, the answers' too: an answer that names a plan
 * that is not on sale is left out rather than shown with a gap in it.
 */
export function PricingView({
  locale,
  plans,
  testimonials,
  offer,
}: {
  locale: Locale;
  /** The plans on sale (lib/billing.ts listPlans). */
  plans: PlanRow[];
  /** The published reviews (Admin -> Testimonials), for the homepage's customer stories. */
  testimonials: Testimonial[];
  /** Whether the REPGET offer is on (REPGET_OFFER_ENABLED). */
  offer: boolean;
}) {
  const t = pricingPageCopy(locale);
  const href = (path: string) => localePath(locale, path);
  const monthly = new Map(plans.filter((plan) => plan.interval === "month").map((plan) => [plan.tier, plan]));
  const bundle = monthly.get(GROW_VISIBILITY_TIER) ?? null;
  const values: Record<string, string> = {
    ...answerFigures(monthly, locale),
    // The assistants the AI visibility check asks on this deployment (lib/geo/engine-words.ts).
    assistants: assistantWords(locale),
    notChecked: notCheckedWords(locale),
    ...(bundle ? { price: formatPrice(bundle.priceCents, bundle.currency) } : {}),
  };
  // The questions about the bundle, and answers that name it, only while it is on sale.
  const groups = t.faq.groups
    .map((group) => ({
      ...group,
      items: group.items
        .filter((item) => bundle || !`${item.q} ${item.a}`.includes("Grow + Visibility"))
        .map((item) => ({ ...item, a: format(item.a, values) }))
        .filter((item) => !/\{\w+\}/.test(item.a)),
    }))
    .filter((group) => group.items.length > 0);
  const questions = groups.reduce((sum, group) => sum + group.items.length, 0);

  return (
    <div className={styles.pricing}>
      <PlansSection locale={locale} plans={plans} offer={offer} headingLevel={1} id="plans" compareId="compare" />

      {/* Customer stories: the homepage's section, from the published reviews (nothing while none is published). */}
      <Reviews locale={locale} href={href} testimonials={testimonials} />

      {/* Questions */}
      <section className={c("faq-home")} id="faq" aria-labelledby="faq-title">
        <div className={c("faq-home-inner")}>
          <div className={c("faq-intro")}>
            <div className={c("faq-eyebrow")}>{t.faq.eyebrow}</div>
            <h2 id="faq-title">
              {t.faq.titleLines
                .filter(Boolean)
                .map((line, index) => (
                  <Fragment key={line}>
                    {index > 0 ? <br /> : null}
                    {line}
                  </Fragment>
                ))}
            </h2>
            <p className={c("faq-description")}>{t.faq.description}</p>
            <p className={c("faq-contact")}>
              {t.faq.contactLead}{" "}
              <Link prefetch={false} href={href("/contact")}>
                {t.faq.contact}
              </Link>
            </p>
          </div>
          <div className={c("faq-panel")}>
            <div className={c("faq-panel-top")}>
              <span>{t.faq.panelTop}</span>
              <span>
                {t.faq.scrollMore} <span aria-hidden="true">↓</span>
              </span>
            </div>
            <div className={c("faq-scroll")} role="region" aria-label={t.faq.regionLabel} tabIndex={0}>
              {groups.map((group) => (
                <Fragment key={group.title}>
                  <div className={c("faq-group-heading")}>
                    <span>{group.title}</span>
                  </div>
                  <div className={c("faqs")}>
                    {group.items.map((item) => (
                      <details key={item.q}>
                        <summary>
                          {item.q}
                          <span className={c("plus")} aria-hidden="true">
                            +
                          </span>
                        </summary>
                        <p>
                          {item.a}
                          {item.link ? (
                            <>
                              {" "}
                              <Link prefetch={false} href={href("/refunds")}>
                                {item.link}
                              </Link>
                            </>
                          ) : null}
                        </p>
                      </details>
                    ))}
                  </div>
                </Fragment>
              ))}
            </div>
            <div className={c("faq-panel-bottom")}>
              <span>{format(t.faq.count, { n: questions })}</span>
              <span>
                {t.faq.scrollInside} <span aria-hidden="true">↕</span>
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Free trial */}
      <section className={c("trial container")} id="trial">
        <div className={c("trial-box")}>
          <div className={c("trial-left")}>
            <div className={c("eyebrow")}>
              <span className={c("dot")} /> {t.trial.eyebrow}
            </div>
            <h2>
              {t.trial.titleLines[0]}
              <br />
              {t.trial.titleLines[1]}
            </h2>
            <p>{t.trial.body}</p>
            <div className={c("trial-points")}>
              {t.trial.points.map((point) => (
                <span key={point}>{point}</span>
              ))}
            </div>
            <Link prefetch={false} className={c("btn btn-orange")} href="/sign-up">
              {t.trial.cta} ↗
            </Link>
          </div>
          <div aria-hidden="true" className={c("trial-right")}>
            <div className={c("mini-card mini-card-one")}>
              <div className={c("mc-kicker")}>{t.trial.card1Kicker}</div>
              <h4>{t.trial.card1Title}</h4>
              <div className={c("lines")}>
                <i />
                <i />
                <i />
              </div>
              <div className={c("status")}>{t.trial.card1Status}</div>
            </div>
            <div className={c("mini-card mini-card-two")}>
              <div className={c("mc-kicker")}>{t.trial.card2Kicker}</div>
              <h4>{t.trial.card2Title}</h4>
              <div className={c("stat-grid")}>
                {t.trial.card2Stats.map((stat) => (
                  <div key={stat.small} className={c("stat")}>
                    <b>{stat.strong}</b>
                    <small>{stat.small}</small>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
        <p className={c("trial-note")}>
          {t.trial.note}{" "}
          <Link prefetch={false} href={href("/refunds")}>
            {t.trial.noteLink}
          </Link>
          {t.trial.noteEnd}
        </p>
      </section>
    </div>
  );
}
