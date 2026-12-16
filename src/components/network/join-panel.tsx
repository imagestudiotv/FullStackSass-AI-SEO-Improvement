import Link from "next/link";

import { localePath, type Locale } from "@/lib/i18n/config";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";

import { Icon } from "./icon";
import { ShellIcon } from "./shell-icon";

/**
 * The visitor's left column (16 Dec 2026 design: .business-invite and
 * .growth-invite): the invitation to a free business profile with the
 * address it gets, then "Grow beyond the Network." to RepGet's homepage.
 */
export function JoinPanel({ locale, signUpHref }: { locale: Locale; signUpHref: string }) {
  const copy = DEC17_NETWORK_COPY[locale].join;
  return (
    <section className="panel n17-invite" aria-labelledby="n17-invite-title">
      <p className="n17-eyebrow">{copy.eyebrow}</p>
      <h2 id="n17-invite-title">{copy.title}</h2>
      <p className="n17-invite-body">{copy.body}</p>
      <ul>
        {copy.benefits.map((benefit) => (
          <li key={benefit}>
            <Icon name="check" className="sm" />
            <span>{benefit}</span>
          </li>
        ))}
      </ul>
      <div className="n17-address" role="img" aria-label={copy.address}>
        <Icon name="globe" className="sm" />
        <span>
          {copy.domain}
          <strong>{copy.handle}</strong>
        </span>
      </div>
      <a className="n17-cta" href={signUpHref}>
        <span>{copy.cta}</span>
        <span className="n17-cta-arrow">
          <ShellIcon name="arrowup" className="sm" />
        </span>
      </a>
      <p className="n17-invite-note">{copy.note}</p>
    </section>
  );
}

export function GrowPanel({ locale }: { locale: Locale }) {
  const copy = DEC17_NETWORK_COPY[locale].grow;
  return (
    <section className="panel n17-grow" aria-labelledby="n17-grow-title">
      <div className="n17-grow-brand">
        <span>
          <Icon name="trending" />
        </span>
        {copy.brand}
      </div>
      <h2 id="n17-grow-title">{copy.title}</h2>
      <p>{copy.body}</p>
      <Link className="n17-grow-link" href={localePath(locale, "/")}>
        {copy.cta} <ShellIcon name="arrowup" className="sm" />
      </Link>
    </section>
  );
}
