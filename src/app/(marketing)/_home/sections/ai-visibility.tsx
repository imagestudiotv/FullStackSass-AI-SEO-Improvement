import Link from "next/link";

import { aiWhyCopy } from "@/lib/i18n/home/ai-why";
import { TOOL_ANCHORS } from "@/lib/marketing/product-tools";

import { ScrollProgress } from "../scroll-progress";
import { StripIcon } from "../strip-icons";
import type { SectionProps } from "../types";
import styles from "./ai-visibility.module.css";

/** The design's class names, through the module: c("rg-ai-chip chat"). */
const c = (names: string) =>
  names
    .split(" ")
    .map((n) => styles[n] ?? n)
    .join(" ");

/** The design's `icon('arrow')`. */
const ARROW = (
  <svg className={styles.ico} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 12h14m-6-6 6 6-6 6" />
  </svg>
);

/**
 * "Don't just rank. Get recommended." - AI Visibility (client, 2026-12-08,
 * repget-step-34-graphite-backlink.html, `rg-ai-feature`), ported as drawn:
 * the copy on the left, and on the right a 3D scanner (stacked golden shells,
 * a radar screen and a sample "Brand mentioned" answer) with ChatGPT, Gemini
 * and Claude floating round it - the client asked for all three by name.
 *
 * The scanner turns a little as the page scrolls past it: ScrollProgress
 * sets `--p`, and ai-visibility.module.css derives the design's angles
 * from it. Reduced motion: one fixed pose, nothing floats or sweeps.
 *
 * "Explore AI Visibility" goes to the tool on /features.
 */
export function AiVisibility({ locale, href }: SectionProps) {
  const t = aiWhyCopy(locale).ai;

  return (
    <section className={c("rg-ai-feature")} id="ai-visibility-showcase" aria-labelledby="rg-ai-title">
      <div className={c("rg-ai-inner")}>
        <div className={c("rg-ai-copy")}>
          <div className={c("rg-ai-kicker")}>{t.kicker}</div>
          <h2 id="rg-ai-title">
            {t.title} <span>{t.titleAccent}</span>
          </h2>
          <p>{t.body[0]}</p>
          <p>{t.body[1]}</p>
          <Link prefetch={false} className={c("rg-ai-more")} href={`${href("/features")}#${TOOL_ANCHORS.aiVisibility}`}>
            {t.more} {ARROW}
          </Link>
        </div>
        <ScrollProgress className={c("rg-ai-art")} role="img" ariaLabel={t.artLabel}>
          <svg className={c("rg-ai-orbit")} viewBox="0 0 520 520" aria-hidden="true">
            <ellipse cx="260" cy="260" rx="240" ry="155" transform="rotate(-36 260 260)" />
            <ellipse cx="260" cy="260" rx="225" ry="145" transform="rotate(40 260 260)" />
            <ellipse className={c("rg-ai-orbit-hot")} cx="260" cy="260" rx="240" ry="155" transform="rotate(-36 260 260)" />
            <circle cx="111" cy="113" r="3" fill="#e9b08d" />
            <circle cx="447" cy="378" r="3" fill="#f2a375" />
            <circle cx="430" cy="139" r="3" fill="#e9b08d" />
          </svg>
          <div className={c("rg-ai-plinth")} />
          <div className={c("rg-ai-object")}>
            <div className={c("rg-ai-float")}>
              {[6, 5, 4, 3, 2, 1].map((n) => (
                <div key={n} className={c(`rg-ai-shell layer${n}`)} />
              ))}
              <div className={c("rg-ai-face")}>
                <div className={c("rg-ai-screen")}>
                  <div className={c("rg-ai-display-top")}>
                    <span>{t.screen}</span>
                    <i className={c("rg-ai-status-dot")} />
                  </div>
                  <div className={c("rg-ai-radar")}>
                    <svg viewBox="0 0 200 200" aria-hidden="true">
                      <circle cx="100" cy="100" r="91" />
                      <circle cx="100" cy="100" r="76" />
                      <circle cx="100" cy="100" r="60" />
                      <circle cx="100" cy="100" r="44" />
                      <circle className={c("rg-ai-sweep")} cx="100" cy="100" r="77" />
                      <path d="M100 4v13 M100 183v13 M4 100h13 M183 100h13" stroke="#e9a978" opacity=".55" />
                    </svg>
                    <div className={c("rg-ai-star")}>
                      <svg viewBox="0 0 64 64" aria-hidden="true">
                        <path d="M32 2Q35 26 62 32Q35 37 32 62Q27 37 2 32Q27 26 32 2Z" />
                      </svg>
                    </div>
                  </div>
                  <div className={c("rg-ai-answer")}>
                    <span className={c("rg-ai-answer-icon")}>R</span>
                    <span>
                      <strong>{t.mentioned}</strong>
                      <small>{t.example}</small>
                    </span>
                    <span className={c("rg-ai-check")}>&#10003;</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          {/* Product names: the same in every language. */}
          <div className={c("rg-ai-chip chat")}>
            <span className={c("rg-ai-chip-icon")}>
              <StripIcon name="ChatGPT" />
            </span>
            ChatGPT
          </div>
          <div className={c("rg-ai-chip gem")}>
            <span className={c("rg-ai-chip-icon")}>&#10022;</span>Gemini
          </div>
          <div className={c("rg-ai-chip claude")}>
            <span className={c("rg-ai-chip-icon")}>&#10038;</span>Claude
          </div>
        </ScrollProgress>
      </div>
    </section>
  );
}
