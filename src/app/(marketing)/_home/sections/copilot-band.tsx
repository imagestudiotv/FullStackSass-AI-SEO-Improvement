import Link from "next/link";

import { GUEST_COPILOT_TOOL } from "@/components/guest-copilot/guest-copilot";
import { GuestCopilotChat } from "@/components/guest-copilot/guest-copilot-chat";
import { guestCopilotCopy } from "@/lib/i18n/guest-copilot";
import { copilotStoriesCopy } from "@/lib/i18n/home/copilot-stories";

import type { SectionProps } from "../types";
import styles from "./copilot-band.module.css";

/** The design's class names, through the module: c("btn lime"). */
const c = (names: string) =>
  names
    .split(" ")
    .map((name) => styles[name] ?? name)
    .join(" ");

const TITLE_ID = "repget-copilot-band-title";

/** The design's `arrow` and `up` icons. */
const ARROW = (
  <svg className={styles.ico} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 12h14m-6-6 6 6-6 6" />
  </svg>
);
const UP = (
  <svg className={styles.ico} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 17 17 7M7 7h10v10" />
  </svg>
);

/**
 * The Growth Copilot band (client, 2026-12-08, step-34 design,
 * `copilotBand()`): "Not another dashboard. Your next move." on the dark
 * band, with "Unlock full access" (sign-up) and "Try the live tool" (the
 * free tool page, in a new tab as the design opens it).
 *
 * The design's right side is a canned demo chat; the client chose the REAL
 * guest Copilot there instead (three free questions a day, counted by the
 * server, lib/copilot/guest.ts): GuestCopilotChat in its `band` look - the
 * design's `.chat` card, shorter. Its words come from lib/i18n/guest-copilot.ts.
 *
 * The anchor is the old Copilot section's, `repget-copilot-connect`.
 */
export function CopilotBand({ locale, href }: SectionProps) {
  const t = copilotStoriesCopy(locale).band;
  const chat = guestCopilotCopy(locale).chat;

  return (
    <section id="repget-copilot-connect" className={c("section tight")} aria-labelledby={TITLE_ID}>
      <div className={c("shell")}>
        <div className={c("copilot-band")}>
          <div>
            <div className={c("eyebrow")}>{t.kicker}</div>
            <h2 id={TITLE_ID}>
              {t.titleLead}
              <br />
              {t.titleRest}
            </h2>
            <p>{t.body}</p>
            <div className={c("row")}>
              <Link prefetch={false} className={c("btn lime")} href="/sign-up">
                {t.unlock}
                {ARROW}
              </Link>
              <Link prefetch={false} className={c("btn rg-copilot-white")} href={href(GUEST_COPILOT_TOOL)} target="_blank" rel="noopener">
                {t.tryLive}
                {UP}
                <span className={c("sr-only")}> {t.opensInNewTab}</span>
              </Link>
            </div>
            <small className={c("note")}>{t.note}</small>
          </div>
          <div className={c("chat")}>
            <GuestCopilotChat copy={chat} locale={locale} signUpHref="/sign-up" band />
          </div>
        </div>
      </div>
    </section>
  );
}
