import type { SignInCompactCopy } from "@/lib/i18n/sign-in-compact";

import styles from "./sign-in-compact.module.css";

/** The three tiles' marks: a page, a link, a magnifier with a plus. */
const TILE_ICONS = [
  "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5",
  "M10 13.5a4.5 4.5 0 0 0 6.4 0l3-3A4.5 4.5 0 0 0 13 4.1l-1.6 1.6M14 10.5a4.5 4.5 0 0 0-6.4 0l-3 3A4.5 4.5 0 0 0 11 19.9l1.6-1.6",
  null,
];

const TILE_CLASSES = [styles.tileOne, styles.tileTwo, styles.tileThree];

/** The growth line through the tiles, as drawn (720 x 440). */
const LINE = "M0 380 Q35 380 78 350 L265 247 L496 140 L720 25";

/**
 * The sign-in page's right-hand poster (client's design, 2026-12-08,
 * repget-sign-in-compact.html): "The RepGet effect", the headline, three
 * stair tiles (Create / Build / Be found) on a dashed growth line that
 * travels slowly, and the owl peeking over the last tile. The owl is the
 * site's own picture (public/images/signup/owl.webp), not the design's crop.
 * Hidden below 900px, where the strip under the form takes its place.
 * Nothing here can take focus from the form.
 */
export function SignInPoster({ copy }: { copy: SignInCompactCopy }) {
  return (
    <aside className={styles.poster} aria-label={copy.posterLabel}>
      <header className={styles.posterHeader}>
        <p className={styles.micro}>{copy.micro}</p>
        <span className={styles.index}>{copy.index}</span>
      </header>

      <div className={styles.headline}>
        <h2>
          {copy.headlineLead}
          <br />
          {copy.headlineMiddle} <em>{copy.headlineAccent}</em>
        </h2>
        <p>{copy.lead}</p>
      </div>

      <div className={styles.artStage}>
        <div className={styles.art} role="img" aria-label={copy.artLabel}>
          <div className={styles.artGrid} />
          <span className={styles.axisLabel} aria-hidden="true">
            {copy.axis}
          </span>
          <svg className={styles.artPath} viewBox="0 0 720 440" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id="sign-in-poster-shade" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="#df813d" stopOpacity=".13" />
                <stop offset="1" stopColor="#df813d" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d="M0 415 L0 380 Q35 380 78 350 L265 247 L496 140 L720 25 L720 440 H0 Z" fill="url(#sign-in-poster-shade)" />
            <path d={LINE} stroke="#d45415" opacity=".18" strokeWidth="6" fill="none" strokeLinecap="round" />
            <path className={styles.track} d={LINE} />
            <path d="M704 22 L720 25 L714 41" fill="none" stroke="#c64b0b" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>

          {copy.tiles.map((tile, index) => (
            <div key={tile.kicker} className={`${styles.tile} ${TILE_CLASSES[index]}`} aria-hidden="true">
              {index === 2 ? (
                <div className={styles.owlPeek}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- a small static picture inside a scaled drawing */}
                  <img src="/images/signup/owl.webp" alt="" width={640} height={577} />
                </div>
              ) : null}
              <div className={styles.tileTop}>
                <span className={styles.tileIcon}>
                  <svg viewBox="0 0 24 24">
                    {TILE_ICONS[index] ? (
                      <path d={TILE_ICONS[index]!} />
                    ) : (
                      <>
                        <circle cx="10.8" cy="10.8" r="6.4" />
                        <path d="m15.4 15.4 4.6 4.6M10.8 7.5v6.6M7.5 10.8h6.6" />
                      </>
                    )}
                  </svg>
                </span>
                <span className={styles.tileKicker}>{tile.kicker}</span>
              </div>
              <div>
                <h3>{tile.title}</h3>
                <p>{tile.text}</p>
              </div>
            </div>
          ))}

          <div className={styles.artCaption} aria-hidden="true">
            <span>{copy.captionSmall}</span>
            <strong>{copy.captionStrong}</strong>
          </div>
        </div>
      </div>

      <footer className={styles.posterFoot}>
        <div>
          <strong>{copy.footStrong}</strong>
          <small>{copy.footSmall}</small>
        </div>
        <span className={styles.footMark}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 17 10 10l4 4 7-7m-6 0h6v6" />
          </svg>
          {copy.footMark}
        </span>
      </footer>
    </aside>
  );
}

/** The strip under the form below 900px, where the poster is not shown. */
export function SignInMobileStrip({ copy }: { copy: SignInCompactCopy }) {
  return (
    <div className={styles.mobileStrip}>
      <div>
        <strong>{copy.stripStrong}</strong>
        <span>{copy.stripSmall}</span>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- decorative, 46px */}
      <img src="/images/signup/owl.webp" alt="" width={46} height={41} loading="lazy" />
    </div>
  );
}
