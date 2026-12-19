import { explorePath, feedPath } from "@/lib/club/links";
import type { Locale } from "@/lib/i18n/config";
import { POINTS_COPY } from "@/lib/i18n/network-points";
import { PRO_BENEFITS_COPY } from "@/lib/i18n/pro-benefits";

import { PointsCompact } from "./points-compact";
import { PointsPanel, type PointsLinks } from "./points-panel";
import { ProBenefits } from "./pro-benefits";

const linksFor = (locale: Locale): PointsLinks => ({ explore: explorePath(locale), compose: feedPath(locale, { compose: 1 }) });

/**
 * The points box for a signed-in member's page (docs/points.md), with the
 * "What Pro gives" popup its last button opens. The caller has asked the
 * switch (lib/points/switch.ts pointsEnabled). Its numbers are read by the
 * browser when it is shown, so a page that carries it is no slower.
 */
export function PointsBox({ locale, className }: { locale: Locale; className?: string }) {
  return (
    <>
      <PointsPanel copy={POINTS_COPY[locale]} locale={locale} links={linksFor(locale)} className={className} />
      <ProBenefitsMount locale={locale} />
    </>
  );
}

/** The slim card over the feed on a phone; the caller hides it where the side column stands beside the page. */
export function PointsCard({ locale }: { locale: Locale }) {
  return <PointsCompact copy={POINTS_COPY[locale]} locale={locale} links={linksFor(locale)} />;
}

/** Two on one page are harmless: one takes the event. Only this language's words go to the browser. */
function ProBenefitsMount({ locale }: { locale: Locale }) {
  const { title, lead, close, error, retry, choose, perMonth, business, grow } = PRO_BENEFITS_COPY[locale];
  return <ProBenefits copy={{ title, lead, close, error, retry, choose, perMonth, business, grow }} locale={locale} />;
}
