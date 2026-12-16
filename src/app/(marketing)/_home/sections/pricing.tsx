import Link from "next/link";

import { formatPrice, type PlanRow } from "@/lib/billing-shared";
import { planDisplayPrice } from "@/lib/billing/display-prices";
import { pricingPageCopy } from "@/lib/i18n/pricing-page";
import { featuresPageCopy } from "@/lib/i18n/features-page";
import { pricingCopy, type HomePackageId } from "@/lib/i18n/home/pricing";
import { PRODUCT_TOOLS } from "@/lib/marketing/product-tools";
import { GROW_VISIBILITY_TIER, signUpForPlan } from "@/lib/plans/features";
import { freePlanDisplay, isRetiredFromSale, type FreePlanCounter } from "@/lib/plans/free-plan";
import type { SectionProps } from "../types";
import styles from "./pricing.module.css";

/** The design's class names, through the module: c("rgp-card rgp-featured"). */
const c = (names: string) =>
  names
    .split(" ")
    .map((name) => styles[name] ?? name)
    .join(" ");

/**
 * Pricing (client's design, 2026-11-03: "One platform. Everything to grow.";
 * <section class="rgp-packages" id="pricing">), ported as drawn.
 *
 * The figures are the plans on sale, the rows /pricing and checkout read, so
 * the price on this page is the price charged; the design's words for each
 * tier come from lib/i18n/home/pricing.ts. Launch EUR 99, Grow EUR 149 (most
 * popular, raised) and Scale EUR 349 are scripts/plan-catalog.mjs. With no
 * plans to read (a build without a database) the cards are left out rather
 * than showing prices checkout would not honour.
 *
 * Every "Get Started" goes through sign-up to that plan, "Talk to our team" to
 * the contact page.
 *
 * THE FREE PLAN COMES FIRST, where Launch was (Daniel, 2026-11-19: "We will
 * replace it with our basic Launch plan"): its words and figures are
 * freePlanDisplay's (lib/plans/free-plan.ts), the card /pricing and onboarding
 * draw too, with the launch counter when the page could read it. This page
 * is built ahead and refreshed in the background, so the counter can trail
 * by up to the page's refresh time.
 *
 * GROW + VISIBILITY (client, 2026-12-08, step-34 design: "under the packages
 * the grow+visibility plan too"): the design's dark "Featured offer" band,
 * its price and its articles, social posts and search terms read from the
 * grow_visibility row (lib/plans/features.ts GROW_VISIBILITY_TIER), so it
 * says what checkout sells; no row on sale, no band. A direct purchase:
 * "Explore offer" starts it as /pricing's bundle button does (sign-up to
 * that plan, no trial).
 *
 * THE PRICE IS planDisplayPrice's (lib/billing/display-prices.ts), the one
 * /pricing, Billing and checkout read: with the REPGET launch price on, the
 * regular price struck beside the one charged, in /pricing's own words. It
 * showed the regular EUR 149 while /pricing and checkout said EUR 89.
 */
export function Pricing({
  locale,
  href,
  plans,
  freeCounter = null,
  offer = false,
  freeFlow = false,
}: SectionProps & { plans: PlanRow[]; freeCounter?: FreePlanCounter | null; offer?: boolean; /** The Free 3-article flow is on: Free is three articles in all. */ freeFlow?: boolean }) {
  const t = pricingCopy(locale);
  const card = pricingPageCopy(locale).card;
  const { tools } = featuresPageCopy(locale);
  const packages = plans.filter((plan) => plan.interval === "month" && plan.tier in t.packages && !isRetiredFromSale(plan.tier));
  const free = freePlanDisplay(locale, freeCounter, freeFlow);
  const bundle = plans.find((plan) => plan.interval === "month" && plan.tier === GROW_VISIBILITY_TIER) ?? null;
  const number = (n: number) => n.toLocaleString(locale === "en" ? "en-IE" : locale);
  const plain = (text: string) => text.replaceAll("**", "");

  return (
    <section className={c("rgp-packages")} id="pricing" aria-labelledby="rgp-title">
      <div className={c("rgp-container")}>
        <header className={c("rgp-heading")}>
          <div className={c("rgp-eyebrow")}>{t.eyebrow}</div>
          <h2 id="rgp-title">
            {t.titleLead} <em>{t.titleAccent}</em>
          </h2>
          <p>{t.sub}</p>
          <div className={c("rgp-unified-row")} aria-label={t.includedLabel}>
            {/* The five tools, named and ordered as everywhere else (lib/marketing/product-tools.ts). */}
            {PRODUCT_TOOLS.map((tool) => (
              <span key={tool}>{tools[tool].name}</span>
            ))}
          </div>
        </header>
        {packages.length > 0 ? (
          <div className={c("rgp-grid")} aria-label={t.gridLabel}>
            <article className={c("rgp-card rgp-free")} aria-label={free.name}>
              <div className={c("rgp-card-top")}>
                <span className={c("rgp-tier")}>01 / {free.badge}</span>
              </div>
              <h3>{free.name}</h3>
              <p className={c("rgp-intro")}>{free.desc}</p>
              <div className={c("rgp-price")}>
                <span className={c("rgp-euro")}>€</span>
                <strong>0</strong>
                <span className={c("rgp-time")}>{t.perMonth}</span>
              </div>
              <p className={c("rgp-free-caption")}>{free.caption}</p>
              <div className={c("rgp-capacity")}>
                <div>
                  <strong>{free.articles.count}</strong>
                  <small>{free.articles.caption ?? t.articles}</small>
                </div>
                <div>
                  <strong>{free.limits.socialPostsPerMonth}</strong>
                  <small>{t.posts}</small>
                </div>
              </div>
              <ul>
                {free.features.slice(2).map((feature) => (
                  <li key={feature}>{plain(feature)}</li>
                ))}
                {free.locked.map((feature) => (
                  <li key={feature} className={c("rgp-locked")}>
                    {plain(feature)}
                  </li>
                ))}
              </ul>
              {free.counter ? (
                <div className={c("rgp-free-counter")}>
                  <span>{free.counter.text}</span>
                  <div role="progressbar" aria-label={free.counter.label} aria-valuemin={0} aria-valuemax={free.counter.cap} aria-valuenow={free.counter.taken}>
                    <i style={{ width: `${free.counter.percent}%` }} />
                  </div>
                </div>
              ) : null}
              <Link prefetch={false} className={c("rgp-action rgp-free-action")} href={free.ctaHref} aria-label={free.ctaLabel}>
                {free.cta} <span aria-hidden="true">↗</span>
              </Link>
            </article>
            {packages.map((plan, index) => {
              const words = t.packages[plan.tier as HomePackageId];
              const featured = plan.tier === "grow";
              const shown = planDisplayPrice(plan, offer);
              // "€99" as the design sets it: the symbol small, the amount large.
              const price = formatPrice(shown.chargedCents, plan.currency);
              const amount = price.replace(/^\D+/, "");
              return (
                <article key={plan.id} className={c(featured ? "rgp-card rgp-featured" : "rgp-card")} aria-label={words.label}>
                  <div className={c("rgp-card-top")}>
                    <span className={c("rgp-tier")}>
                      {String(index + 2).padStart(2, "0")} / {t.allInOne}
                    </span>
                    {featured ? <span className={c("rgp-popular")}>{t.popular}</span> : null}
                  </div>
                  <h3>{plan.name}</h3>
                  <p className={c("rgp-intro")}>{words.intro}</p>
                  {shown.strikeCents !== null ? (
                    <div className={c("rgp-offer-row")}>
                      <span className={c("rgp-offer-badge")}>{card.offerBadge}</span>
                      <del>{formatPrice(shown.strikeCents, plan.currency)}</del>
                      <span>{card.wasLabel}</span>
                    </div>
                  ) : null}
                  <div className={c("rgp-price")}>
                    <span className={c("rgp-euro")}>{price.slice(0, price.length - amount.length)}</span>
                    <strong>{amount}</strong>
                    <span className={c("rgp-time")}>{t.perMonth}</span>
                  </div>
                  {shown.discount === "repget" ? <p className={c("rgp-offer-caption")}>{card.monthlyCaption}</p> : null}
                  <div className={c("rgp-capacity")}>
                    <div>
                      <strong>{plan.articleLimit}</strong>
                      <small>{t.articles}</small>
                    </div>
                    {plan.socialPostLimit > 0 ? (
                      <div>
                        <strong>{plan.socialPostLimit}</strong>
                        <small>{t.posts}</small>
                      </div>
                  ) : null}
                </div>
                <ul>
                  {words.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
                <Link prefetch={false} className={c("rgp-action")} href={signUpForPlan(plan.tier)}>
                  {t.getStarted} <span aria-hidden="true">↗</span>
                </Link>
              </article>
            );
          })}
        </div>
        ) : null}
        {bundle ? <VisibilityOffer locale={locale} plan={bundle} number={number} /> : null}
        <div className={c("rgp-bottom")}>
          <div className={c("rgp-bottom-left")}>
            <strong>{t.moreTitle}</strong>
            <p>{t.moreBody}</p>
          </div>
          <Link prefetch={false} href={href("/contact")}>{t.talk} ↗</Link>
        </div>
      </div>
    </section>
  );
}

/**
 * The "Featured offer" band (step-34 design, `.rg27-offer`): Grow +
 * Visibility with the row's own figures and price.
 */
function VisibilityOffer({ locale, plan, number }: { locale: SectionProps["locale"]; plan: PlanRow; number: (n: number) => string }) {
  const t = pricingCopy(locale).offer;
  const price = formatPrice(plan.priceCents, plan.currency);
  const body = t.body
    .replace("{articles}", number(plan.articleLimit))
    .replace("{posts}", number(plan.socialPostLimit))
    .replace("{terms}", number(plan.keywordLimit));
  return (
    <div className={c("rg27-offer")} data-offer={plan.tier}>
      <div>
        <div className={c("rg27-kicker")}>{t.kicker}</div>
        <h3>{t.title}</h3>
        <p>{body}</p>
      </div>
      <div className={c("rg27-offer-right")}>
        <strong>
          {price}
          <small>{t.perMonth}</small>
        </strong>
        <Link prefetch={false} href={signUpForPlan(GROW_VISIBILITY_TIER)} aria-label={t.ctaLabel.replace("{price}", price)}>
          {t.cta}
          <svg className={c("rg27-ico")} viewBox="0 0 24 24" aria-hidden="true">
            <path d="M5 12h14m-6-6 6 6-6 6" />
          </svg>
        </Link>
      </div>
    </div>
  );
}
