import Link from "next/link";

import { siteFrameWords } from "@/lib/i18n/frame/site-frame";
import type { SectionProps } from "../types";
import styles from "./final-cta.module.css";

/**
 * The closing band (client, 2026-12-08, point 21: "We change the footer
 * banner to a simpler one"; repget-step-34-graphite-backlink.html
 * rg27FinalCTA), ported as drawn: a warm gradient box with the kicker, the
 * headline, one line and "Start free", which opens sign-up.
 *
 * It replaces the dark cta.html banner (2026-11-11) with its two ways to start
 * and one field; the hero keeps the free website check.
 *
 * The blog's pages end with it too (blog/post-view.tsx and the lists).
 * Sign-up is /sign-up for every language: it reads the language from the
 * page the visitor came from (lib/i18n/app-locale.ts authLocale).
 */
export function FinalCta({ locale }: SectionProps) {
  const t = siteFrameWords(locale).finalCta;

  return (
    <section className={styles.final} id="repget-final-cta" aria-labelledby="repget-final-title">
      <div className={styles.wrap}>
        <div className={styles.inner}>
          <div>
            <p className={styles.kicker}>{t.kicker}</p>
            <h2 id="repget-final-title">{t.title}</h2>
            <p className={styles.body}>{t.body}</p>
          </div>
          <div className={styles.actions}>
            <Link prefetch={false} className={styles.button} href="/sign-up">
              {t.button}
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
