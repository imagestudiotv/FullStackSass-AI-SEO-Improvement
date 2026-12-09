import Image from "next/image";

import { copilotFounderReviewsCopy } from "@/lib/i18n/home/copilot-founder-reviews";
import { getMessages } from "@/lib/i18n/messages";
import { FOUNDER } from "@/lib/marketing/founder";

import { rich } from "../text";
import type { SectionProps } from "../types";
import styles from "./founder.module.css";

/** The design's class names, through the module. */
const c = (names: string) =>
  names
    .split(" ")
    .map((name) => styles[name] ?? name)
    .join(" ");

/** The founder's photograph (client, 2026-12-08, step-34 design): 800 x 915, from the design's 1201 x 1373. */
export const FOUNDER_PHOTO = "/images/home/founder-dumitru-culiuc-2026-12.webp";

/**
 * Built by (client, 2026-12-08, step-34 design `founderSection()`): the
 * founder, in his own words, with his new photograph in a circle and two
 * badges that say what the copy says - a length of experience he gave
 * ("20+ years", 2026-12-08), not a result.
 */
export function Founder({ locale }: SectionProps) {
  const t = copilotFounderReviewsCopy(locale).founder;

  return (
    <section className={c("rg-founder")} id="repget-founder" aria-labelledby="rg-founder-heading">
      <div className={c("shell rg-founder-inner")}>
        <div className={c("rg-founder-copy")}>
          <span className={c("rg-founder-kicker")}>{t.eyebrow}</span>
          <h2 id="rg-founder-heading">{FOUNDER.name}</h2>
          <p className={c("rg-founder-role")}>{t.role}</p>
          <p className={c("rg-founder-text")}>{rich(t.body)}</p>
          <p className={c("rg-founder-text")}>{rich(t.body2)}</p>
          <div className={c("rg-founder-socials")} role="group" aria-label={t.profilesLabel}>
            {FOUNDER.profiles.map((profile) => (
              <a
                key={profile.network}
                target="_blank"
                rel="noopener noreferrer"
                href={profile.url}
                aria-label={`${t.profile.replace("{name}", FOUNDER.name).replace("{network}", profile.label)} ${getMessages(locale).home.opensInNewTab}`}
              >
                {profile.network === "linkedin" ? <LinkedInMark /> : <InstagramMark />}
                {profile.label}
              </a>
            ))}
          </div>
        </div>

        <div className={c("rg-founder-visual")}>
          <figure className={c("rg-founder-photo")}>
            <Image src={FOUNDER_PHOTO} alt={t.portraitAlt} width={800} height={915} sizes="(max-width: 700px) 360px, 440px" loading="lazy" />
          </figure>
          <div className={c("rg-founder-badge experience")}>
            <span className={c("rg-founder-badge-icon")}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="3" y="5" width="18" height="16" rx="3" />
                <path d="M7 3v4m10-4v4M3 10h18" />
              </svg>
            </span>
            <div>
              <strong>{t.yearsValue}</strong>
              <small>{t.yearsLabel}</small>
            </div>
          </div>
          <div className={c("rg-founder-badge led")}>
            <span className={c("rg-founder-badge-icon")}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m4 20 1.5-6.5L16 3a2.1 2.1 0 0 1 3 0l2 2a2.1 2.1 0 0 1 0 3L10.5 18.5 4 20Z M13 6l5 5M5.5 13.5l5 5" />
              </svg>
            </span>
            <div>
              <strong>{t.ledValue}</strong>
              <small>{t.ledLabel}</small>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** LinkedIn's mark, as the step-34 design draws it on the profile button. */
function LinkedInMark() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M20.5 2h-17A1.5 1.5 0 0 0 2 3.5v17A1.5 1.5 0 0 0 3.5 22h17a1.5 1.5 0 0 0 1.5-1.5v-17A1.5 1.5 0 0 0 20.5 2ZM8 19H5V9h3ZM6.5 7.7a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4ZM19 19h-3v-5.3c0-1.3-.5-2-1.5-2-1.2 0-1.8.8-1.8 2V19h-3V9h3v1.4A3.5 3.5 0 0 1 16 8.7c2 0 3 1.3 3 3.8Z" />
    </svg>
  );
}

/** Instagram's outline, as the step-34 design draws it on the profile button. */
function InstagramMark() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" focusable="false">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r=".8" fill="currentColor" stroke="none" />
    </svg>
  );
}
