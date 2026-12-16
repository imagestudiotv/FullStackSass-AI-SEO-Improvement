import Link from "next/link";

import { discoveryPath, explorePath, feedPath, opportunitiesPath, profilePath, rankingsPath } from "@/lib/club/links";
import { screenReady } from "@/lib/club/network-screens";
import type { SideBoxes } from "@/lib/club/rankings";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";
import { format, formatNumber } from "@/lib/i18n/format";

import { Avatar } from "./avatar";
import { Icon } from "./icon";

/**
 * The right column's boxes under the menu (16 Dec 2026 design: .discover-card,
 * .gh-pulse, .rk-side): three businesses of the day, the Network's four
 * starting points, and the month's top three by reputation actually earned.
 * A link to a screen shows once that screen is finished (network-screens.ts).
 */

export function DiscoverBox({ locale, businesses }: { locale: Locale; businesses: SideBoxes["discover"] }) {
  const copy = DEC17_NETWORK_COPY[locale].side;
  if (businesses.length === 0) return null;
  return (
    <section className="panel n17-box" aria-labelledby="n17-discover">
      <div className="n17-box-head">
        <h3 id="n17-discover">{copy.discover}</h3>
        <Link className="n17-viewall" href={explorePath(locale)}>
          {copy.viewAll}
        </Link>
      </div>
      <div className="n17-discover-list">
        {businesses.map((business) => (
          <Link className="n17-discover-item" key={business.id} href={profilePath(locale, business.handle)}>
            <Avatar name={business.businessName} handle={business.handle} logoUrl={business.logoUrl} />
            <span className="n17-discover-meta">
              <strong>{business.businessName}</strong>
              <small>{business.category || copy.business}</small>
            </span>
            <Icon name="chevron" className="sm n17-chevron" />
          </Link>
        ))}
      </div>
    </section>
  );
}

export function PulseBox({ locale }: { locale: Locale }) {
  const copy = DEC17_NETWORK_COPY[locale].side;
  const links = [
    { key: "listings", href: explorePath(locale, { type: "web" }), label: copy.pulseListings, shown: true },
    { key: "opportunities", href: opportunitiesPath(locale), label: copy.pulseOpportunities, shown: screenReady("opportunities") },
    { key: "community", href: feedPath(locale), label: copy.pulseCommunity, shown: true },
    { key: "discovery", href: discoveryPath(locale), label: copy.pulseDiscovery, shown: screenReady("discovery") },
  ];
  return (
    <section className="panel n17-box n17-pulse" aria-labelledby="n17-pulse">
      <h3 id="n17-pulse">{copy.pulse}</h3>
      {links
        .filter((link) => link.shown)
        .map((link) => (
          <Link key={link.key} href={link.href}>
            <span>{link.label}</span>
            <Icon name="arrow" className="sm" />
          </Link>
        ))}
    </section>
  );
}

export function TopBusinessesBox({ locale, top }: { locale: Locale; top: SideBoxes["top"] }) {
  const copy = DEC17_NETWORK_COPY[locale].side;
  const linked = screenReady("rankings");
  if (top.length === 0 && !linked) return null;
  return (
    <section className="panel n17-box n17-top" aria-labelledby="n17-top">
      <h3 id="n17-top">{copy.top}</h3>
      {top.length === 0 ? (
        <p className="n17-note">{copy.topEmpty}</p>
      ) : (
        <ol>
          {top.map((business) => (
            <li key={business.id}>
              <span className="n17-position">{business.position}</span>
              <Link href={profilePath(locale, business.handle)}>
                <Avatar name={business.businessName} handle={business.handle} logoUrl={business.logoUrl} size="small" />
                <strong>{business.businessName}</strong>
              </Link>
              <small>{format(copy.topPoints, { points: formatNumber(business.points, locale) })}</small>
            </li>
          ))}
        </ol>
      )}
      {linked ? (
        <Link className="n17-more" href={rankingsPath(locale)}>
          {copy.topAll} <Icon name="arrow" className="sm" />
        </Link>
      ) : null}
    </section>
  );
}

export function SideBoxesColumn({ locale, boxes }: { locale: Locale; boxes: SideBoxes }) {
  return (
    <>
      <DiscoverBox locale={locale} businesses={boxes.discover} />
      <PulseBox locale={locale} />
      <TopBusinessesBox locale={locale} top={boxes.top} />
    </>
  );
}
