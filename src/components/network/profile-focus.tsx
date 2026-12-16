import Link from "next/link";

import type { ConnectionMark } from "@/lib/club/connection-rules";
import { meetPath } from "@/lib/club/links";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";
import { NETWORK_PROFILE_DEC17_COPY } from "@/lib/i18n/dec17-network-profile";

import { ConnectButton } from "./connect-button";
import { EngageIcon } from "./engage-icon";
import { Icon } from "./icon";

/**
 * "Business in focus" on a profile's Overview (16 Dec 2026 design
 * .profile-focus): what it offers, its achievements, and Connect - the place
 * a connection request is sent from and answered on. The owner's third card
 * leads to Meet Businesses.
 */
export function ProfileFocus({
  locale,
  profile,
  owner,
  servicesHref,
  achievementsHref,
  connection,
  signInHref,
}: {
  locale: Locale;
  profile: { id: string; name: string };
  owner: boolean;
  /** Its products and services, or its About when it has none. */
  servicesHref: string;
  achievementsHref: string;
  connection: ConnectionMark;
  /** Null when signed in. */
  signInHref: string | null;
}) {
  const copy = NETWORK_PROFILE_DEC17_COPY[locale].focus;
  return (
    <section className="panel n17-focus" aria-labelledby="n17-focus-title">
      <div className="n17-focus-head">
        <div>
          <h2 id="n17-focus-title">{copy.title}</h2>
          <p>{copy.text}</p>
        </div>
        <EngageIcon name="sparkle" />
      </div>
      <div className="n17-focus-grid">
        <Link className="n17-focus-item" href={servicesHref} scroll={servicesHref.includes("#")}>
          <Icon name="compass" />
          <strong>{copy.discover.title}</strong>
          <small>{copy.discover.text}</small>
          <span className="n17-focus-link">
            {copy.discover.link} <Icon name="arrow" className="sm" />
          </span>
        </Link>
        <Link className="n17-focus-item" href={achievementsHref} scroll={false}>
          <Icon name="chart" />
          <strong>{copy.progress.title}</strong>
          <small>{copy.progress.text}</small>
          <span className="n17-focus-link">
            {copy.progress.link} <Icon name="arrow" className="sm" />
          </span>
        </Link>
        {owner ? (
          <Link className="n17-focus-item" href={meetPath(locale)}>
            <EngageIcon name="handshake" />
            <strong>{copy.work.title}</strong>
            <small>{copy.work.text}</small>
            <span className="n17-focus-link">
              {copy.work.link} <Icon name="arrow" className="sm" />
            </span>
          </Link>
        ) : (
          <div className="n17-focus-item" id="connect">
            <EngageIcon name="handshake" />
            <strong>{copy.work.title}</strong>
            <small>{copy.work.text}</small>
            <ConnectButton profileId={profile.id} name={profile.name} initial={connection} copy={DEC17_NETWORK_COPY[locale].connect} signInHref={signInHref} className="n17-focus-link" link />
          </div>
        )}
      </div>
    </section>
  );
}
