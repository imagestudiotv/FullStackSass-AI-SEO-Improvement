import Image from "next/image";

import type { Locale } from "@/lib/i18n/config";
import { networkFunnelCopy } from "@/lib/i18n/network-funnel";
import { signupShowcaseCopy } from "@/lib/i18n/signup-showcase";

import styles from "./signup-showcase.module.css";

/** The three signals around the mascots, with the design's marks. */
const NODES = [
  { mark: "⌕", className: styles.nodeSearch },
  { mark: "✦", className: styles.nodeAi },
  { mark: "↗", className: styles.nodeSocial },
];

/** The Network design's own marks for the same three (repget-network-step1-signup.html .art-label svg). */
const NETWORK_MARKS = [
  <svg key="search" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <circle cx="10" cy="10" r="6" />
    <path d="m15 15 5 5" />
  </svg>,
  <svg key="spark" viewBox="0 0 24 24" fill="currentColor">
    <path d="M12 1 15 9 23 12 15 15 12 23 9 15 1 12 9 9Z" />
  </svg>,
  <svg key="arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M5 19 19 5M8 5h11v11" />
  </svg>,
];

/**
 * The right-hand panel of the sign-up page (client's design, 2026-11-15,
 * repget-signup-inline-owl.html: "replace the right panel only"). One dark
 * panel in both themes: the gecko waves, the owl stands with both wings open,
 * and three signals sit around them. Only the gecko's hand moves, so nothing
 * shifts while someone is typing; reduced motion stops it.
 *
 * From lg it fills the column beside the form. Below that it is not shown,
 * as in the design: on a phone the form is the page.
 *
 * `variant="network"`: the same scene with the Network's words
 * (repget-network-step1-signup.html, 2026-12-08: "change the text of right
 * side to match the network promises"), for sign-up and sign-in from the
 * Network. That one IS shown on a phone, under the form, as its design does,
 * and keeps its design's proportions: the art is one 820:435 box with the
 * signals placed on it, and from lg it shrinks to the height the panel has
 * left, so the whole panel fits the window (design check, 2026-12-09: the
 * footer line was cut off at 1600x770).
 */
export function SignUpShowcase({ locale, variant = "default" }: { locale: Locale; variant?: "default" | "network" }) {
  const network = variant === "network";
  const t = network ? networkFunnelCopy(locale).showcase : signupShowcaseCopy(locale);

  return (
    <section className={network ? `${styles.cell} ${styles.network}` : styles.cell} aria-labelledby="signup-showcase-title">
      <div className={styles.promo}>
        <header className={styles.top}>
          <p className={styles.kicker}>{t.kicker}</p>
          <h2 id="signup-showcase-title" className={styles.heading}>
            {t.titleLead}
            <em>{t.titleAccent}</em>
          </h2>
          <p className={styles.lead}>{t.lead}</p>
        </header>

        <div className={styles.scene} role="img" aria-label={t.sceneLabel}>
          {/* The Network's art box; on sign-up's own panel it lays nothing out (display: contents). */}
          <div className={styles.art}>
            <svg className={styles.connect} viewBox="0 0 720 440" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
              <defs>
                <linearGradient id="signup-showcase-line" x1="0" x2="1">
                  <stop stopColor="#ee6e28" stopOpacity="0" />
                  <stop offset=".5" stopColor="#ff9c52" stopOpacity=".82" />
                  <stop offset="1" stopColor="#ff8c42" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M114 225c92-165 346-162 458-42" fill="none" stroke="url(#signup-showcase-line)" strokeWidth="2" />
              <path d="M173 311c140 102 363 58 435-71" fill="none" stroke="url(#signup-showcase-line)" strokeWidth="1.7" />
              <circle cx="205" cy="123" r="3.2" fill="#ff9347" />
              <circle cx="567" cy="260" r="3.5" fill="#ff9347" />
              <path d="M339 50l5 12 12 5-12 5-5 12-5-12-12-5 12-5z" fill="#ff9959" opacity=".75" />
              <path d="M642 114l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#ff9959" />
            </svg>
            <div className={`${styles.character} ${styles.gecko}`}>
              <Image className={styles.geckoPhoto} src="/images/signup/gecko-photo.webp" alt="" width={292} height={292} unoptimized />
              <Image className={styles.geckoHand} src="/images/signup/gecko-hand.webp" alt="" width={292} height={292} unoptimized />
            </div>
            <div className={`${styles.character} ${styles.owl}`}>
              <Image className={styles.owlPhoto} src="/images/signup/owl.webp" alt="" width={640} height={577} unoptimized />
            </div>
            {NODES.map((node, index) => (
              <div key={node.mark} className={`${styles.node} ${node.className}`}>
                <b aria-hidden="true">{network ? NETWORK_MARKS[index] : node.mark}</b> {t.nodes[index]}
              </div>
            ))}
          </div>
        </div>

        <footer className={styles.bottom}>
          <div className={styles.footLabel}>
            {t.footLead} <em>{t.footAccent}</em>
            <div className={styles.footNote}>{t.footNote}</div>
          </div>
          <div className={styles.footTag}>{t.tag}</div>
        </footer>
      </div>
    </section>
  );
}
