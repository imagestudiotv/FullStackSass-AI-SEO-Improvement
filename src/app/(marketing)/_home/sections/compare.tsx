import Image from "next/image";

import type { PlanRow } from "@/lib/billing-shared";
import { planDisplayPrice } from "@/lib/billing/display-prices";
import type { Locale } from "@/lib/i18n/config";
import { compareIntegrationsCopy } from "@/lib/i18n/home/compare-integrations";

import type { SectionProps } from "../types";

import styles from "./compare.module.css";
import { SmoothAnchor } from "./smooth-anchor";

/** The design's class names, hyphens and all, mapped to the module's. */
const c = (names: string) =>
  names
    .split(" ")
    .map((n) => styles[n] ?? n)
    .join(" ");

/** The tier the comparison quotes. */
const COMPARED_TIER = "grow";

/**
 * The separate tools RepGet stands in for, with the design's estimated
 * monthly costs in euro cents (client, 2026-12-08: "the figures are right",
 * no sources to show). The design's marks and colours; names are in the copy.
 */
export const SEPARATE_TOOL_COSTS = [
  { mark: "S", tone: "s", cents: 13995 },
  { mark: "S", tone: "su", cents: 4900 },
  { mark: "A", tone: "wr", cents: 20000 },
  { mark: "↗", tone: "bl", cents: 60000 },
  { mark: "▶", tone: "vd", cents: 8500 },
  { mark: "P", tone: "p", cents: 9500 },
  { mark: "B", tone: "b", cents: 3000 },
] as const;

const NUMBER_LOCALE: Record<Locale, string> = { en: "en-IE", es: "es-ES", fr: "fr-FR", it: "it-IT", de: "de-DE", ro: "ro-RO" };

/**
 * A price in the reader's way of writing it: "€89" in English (as formatPrice), "89 €" in German.
 * `fraction`: "auto" shows cents only when there are any; 0 or 2 always that many (the design's tool costs: "€49.00").
 */
export function money(cents: number, currency: string, locale: Locale, { fraction = "auto" }: { fraction?: "auto" | 0 | 2 } = {}): string {
  const digits = fraction === "auto" ? (cents % 100 === 0 ? 0 : 2) : fraction;
  return new Intl.NumberFormat(NUMBER_LOCALE[locale] ?? "en-IE", {
    style: "currency",
    currency: currency.toUpperCase(),
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(cents / 100);
}

const fill = (text: string, values: Record<string, string | number>) => text.replace(/\{(\w+)\}/g, (match, key: string) => (key in values ? String(values[key]) : match));

const CHECK = (
  <svg className={c("ico")} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="m5 12 4 4L19 6" />
  </svg>
);
const ARROW = (
  <svg className={c("ico")} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    <path d="M5 12h14m-6-6 6 6-6 6" />
  </svg>
);

/**
 * "How does RepGet compare?" (client's step-34 design, 2026-12-08,
 * repget-step-34-graphite-backlink.html `costComparison`), ported as drawn:
 * RepGet Grow beside the separate tools and services it replaces.
 *
 * THE GROW PRICE IS THE ONE CHECKOUT CHARGES: planDisplayPrice of the Grow
 * row (lib/billing/display-prices.ts), the price the pricing cards, /pricing
 * and checkout read - the launch price while the REPGET offer is on, the list
 * price otherwise. Its articles, social posts and search terms are the same
 * row's. Nothing here is typed in; the separate tools' costs are the design's
 * estimates (SEPARATE_TOOL_COSTS) and their total is added up from them.
 *
 * No Grow row to read (a build without a database): no section, rather than a
 * comparison without RepGet's side.
 *
 * "Explore pricing" goes to the pricing section on this page (#pricing).
 */
export function Compare({ locale, plans, offer }: SectionProps & { plans: PlanRow[]; offer: boolean }) {
  const t = compareIntegrationsCopy(locale).compare;
  const grow = plans.find((plan) => plan.tier === COMPARED_TIER && plan.interval === "month");
  if (!grow) return null;

  const shown = planDisplayPrice(grow, offer);
  const currency = grow.currency;
  const number = (n: number | null | undefined) => (n ?? 0).toLocaleString(NUMBER_LOCALE[locale] ?? "en-IE");
  const values = { articles: number(grow.articleLimit), posts: number(grow.socialPostLimit), terms: number(grow.keywordLimit) };
  const totalCents = SEPARATE_TOOL_COSTS.reduce((sum, tool) => sum + tool.cents, 0);
  // "~€1,200": the sum (€1,198.95) to the nearest hundred, as the design rounds it.
  const roundedTotal = Math.round(totalCents / 10000) * 10000;

  return (
    <section className={c("rg-compare")} id="cost-comparison" aria-labelledby="rg-compare-title">
      <div className={c("rg-compare-wrap")}>
        <header className={c("rg-compare-head")}>
          <div className={c("rg-compare-kicker")}>{t.kicker}</div>
          <h2 id="rg-compare-title">
            {t.title} <span>{t.accent}</span>
          </h2>
          <p>{t.sub}</p>
        </header>
        <div className={c("rg-compare-grid")}>
          <article className={c("rg-compare-card own")}>
            <div className={c("rg-compare-top")}>
              <div className={c("rg-compare-brand")}>
                <Image className={c("rg-compare-logo day")} src="/images/repget-logo.png" alt="RepGet" width={136} height={34} loading="lazy" />
                <Image className={c("rg-compare-logo night")} src="/images/repget-logo-light.png" alt="RepGet" width={136} height={34} loading="lazy" />
                <span className={c("rg-compare-tag")}>{t.tag}</span>
              </div>
              <h3>{fill(t.planTitle, { plan: grow.name })}</h3>
              <div className={c("rg-compare-price")} data-compare-price="">
                {money(shown.chargedCents, currency, locale)} <span>{t.perMonth}</span>
              </div>
              <p className={c("rg-compare-price-note")}>{shown.discount === "repget" ? t.offerNote : t.regularNote}</p>
            </div>
            <div className={c("rg-compare-body")}>
              <div className={c("rg-compare-caption")}>{t.ownCaption}</div>
              <ul className={c("rg-compare-list rg-compare-included")}>
                {t.included.map(([title, detail]) => (
                  <li key={title}>
                    <span className={c("rg-compare-check")}>{CHECK}</span>
                    <div>
                      <strong>{fill(title, values)}</strong>
                      <small>{fill(detail, values)}</small>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
            <div className={c("rg-compare-bottom")}>
              <SmoothAnchor href="#pricing" className={c("btn")}>
                {t.explore} {ARROW}
              </SmoothAnchor>
            </div>
          </article>
          <article className={c("rg-compare-card")}>
            <div className={c("rg-compare-top")}>
              <h3>{t.othersTitle}</h3>
              <div className={c("rg-compare-price")}>
                ~{money(roundedTotal, currency, locale, { fraction: 0 })} <span>{t.perMonth}</span>
              </div>
            </div>
            <div className={c("rg-compare-body")}>
              <div className={c("rg-compare-caption")}>{t.othersCaption}</div>
              <ul className={c("rg-compare-costs")}>
                {SEPARATE_TOOL_COSTS.map((tool, index) => (
                  <li key={tool.tone}>
                    <span className={c(`rg-compare-toolmark ${tool.tone}`)} aria-hidden="true">
                      {tool.mark}
                    </span>
                    <span className={c("rg-compare-toolname")}>{t.tools[index]}</span>
                    <span className={c("rg-compare-cost")}>{money(tool.cents, currency, locale, { fraction: 2 })}</span>
                  </li>
                ))}
              </ul>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
