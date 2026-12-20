import Link from "next/link";

import type { PlanRow } from "@/lib/billing-shared";
import { pricingCopy } from "@/lib/i18n/home/pricing";

import { PlansSection } from "../../_plans/plans-section";
import type { SectionProps } from "../types";
import styles from "./pricing.module.css";

/**
 * Pricing on the homepage: the pricing page's own plans
 * (_plans/plans-section.tsx, client's design of 2026-12-19), from the same
 * rows and the same offer, so the two pages and checkout cannot differ, and
 * the line to the team under them. With no plans to read (a build without a
 * database) the cards are left out rather than showing prices checkout would
 * not honour.
 */
export function Pricing({ locale, href, plans, offer = false }: SectionProps & { plans: PlanRow[]; offer?: boolean }) {
  const t = pricingCopy(locale);
  return (
    <PlansSection locale={locale} plans={plans} offer={offer} id="pricing" compareId="compare-plans">
      <div className={styles.more}>
        <div>
          <strong>{t.moreTitle}</strong>
          <p>{t.moreBody}</p>
        </div>
        <Link prefetch={false} href={href("/contact")}>
          {t.talk} ↗
        </Link>
      </div>
    </PlansSection>
  );
}
