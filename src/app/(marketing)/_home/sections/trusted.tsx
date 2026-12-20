import Link from "next/link";
import type { CSSProperties } from "react";

import { RemoteAvatar } from "@/components/network/remote-picture";
import { initialsOf } from "@/lib/club/handles";
import { explorePath, profilePath } from "@/lib/club/links";
import { compareIntegrationsCopy } from "@/lib/i18n/home/compare-integrations";
import { trustedCopy, trustedTitle } from "@/lib/i18n/home/trusted";
import { isHotLinked, smallest } from "@/lib/images/small-copy";
import type { TrustedBusinesses } from "@/lib/marketing/trusted-businesses";
import { TRUSTED_LOGOS_MIN, TRUSTED_LOGOS_MOVE, type TrustedLogo } from "@/lib/marketing/trusted-rules";

import type { SectionProps } from "../types";

import { IntegrationsPause } from "./integrations-pause";
import styles from "./trusted.module.css";

/**
 * The business's own logo. Its name beside it is the link's name, so a screen
 * reader skips this. One on the business's server may stop loading: it then
 * shows the initials, as on the Network.
 */
function Logo({ logo }: { logo: TrustedLogo }) {
  return (
    <span className={styles.mark} aria-hidden="true">
      {isHotLinked(logo.logoUrl) ? (
        <RemoteAvatar src={logo.logoUrl} name={logo.name} initials={initialsOf(logo.name)} className={styles.remote} />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element -- already a small file: the uploaded logo's 160px copy, or one of ours.
        <img src={smallest(logo.logoUrl)} alt="" width={40} height={40} loading="lazy" decoding="async" />
      )}
    </span>
  );
}

/** One pass of the row. `copy` is the second pass, which only hides the loop's seam: not read, not reachable. */
function Logos({ logos, locale, copy = false, label }: { logos: TrustedLogo[]; copy?: boolean; label?: string } & Pick<SectionProps, "locale">) {
  return (
    <ul className={styles.group} aria-hidden={copy || undefined} aria-label={label}>
      {logos.map((logo) => (
        <li key={logo.id}>
          <Link href={profilePath(locale, logo.handle)} prefetch={false} tabIndex={copy ? -1 : undefined}>
            <Logo logo={logo} />
            <span className={styles.name}>{logo.name}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/**
 * "Already trusted by N businesses registered on RepGet Network" (client,
 * 2026-12-19, after a screenshot of another site's logo row), right under the
 * hero: the Network's real count, the logos picked in Admin -> Trusted logos,
 * each leading to its Network profile, and a link to all of them.
 *
 * On a desktop a long row glides slowly, pausing under the pointer, under
 * keyboard focus and with its button; on a phone it is swiped. Reduced
 * motion: it stands still, wrapped. Fewer than TRUSTED_LOGOS_MIN logos: no
 * row. Neither a number nor a row: no section.
 */
export function Trusted({ locale, trusted }: Pick<SectionProps, "locale"> & { trusted: TrustedBusinesses }) {
  const logos = trusted.logos.length >= TRUSTED_LOGOS_MIN ? trusted.logos : [];
  if (trusted.count === null && logos.length === 0) return null;

  const t = trustedCopy(locale);
  const pause = compareIntegrationsCopy(locale).integrations;
  const moves = logos.length >= TRUSTED_LOGOS_MOVE;

  return (
    <section id="trusted-by" className={styles.section} aria-labelledby="trusted-by-title">
      <h2 id="trusted-by-title">{trustedTitle(locale, trusted.count)}</h2>
      {logos.length > 0 ? (
        <div className={styles.viewport} data-moves={moves || undefined}>
          <div className={styles.track} style={{ "--logos": logos.length } as CSSProperties}>
            <Logos logos={logos} locale={locale} label={t.listLabel} />
            {moves ? <Logos logos={logos} locale={locale} copy /> : null}
          </div>
        </div>
      ) : null}
      <div className={styles.foot}>
        <Link className={styles.all} href={explorePath(locale)} prefetch={false}>
          {t.link}
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M5 12h14m-6-6 6 6-6 6" />
          </svg>
        </Link>
        {moves ? (
          <IntegrationsPause className={styles.pause} pausedClass={styles.paused} labels={{ pause: pause.pause, resume: pause.resume, pauseLabel: pause.pauseLabel, resumeLabel: pause.resumeLabel }} />
        ) : null}
      </div>
    </section>
  );
}
