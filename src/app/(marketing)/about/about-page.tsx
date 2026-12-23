import Image from "next/image";
import Link from "next/link";

import { DEFAULT_LOCALE, localePath, type Locale } from "@/lib/i18n/config";
import { ABOUT_COPY } from "@/lib/marketing/about/copy";
import { CASE_STUDY_PATH } from "@/lib/marketing/case-study-image-studio";
import { cardFiguresWithOwnLabels, imageStudioDefaults } from "@/lib/success-stories/image-studio-defaults";
import type { CaseStudySettings } from "@/lib/success-stories/image-studio-fields";

import styles from "./about.module.css";

/** The founder, as the blog's author page and the case study name him: not translated. */
const FOUNDER_NAME = "Dumitru Culiuc";
// The same photograph as the homepage (Daniel, 2026-12-23).
const FOUNDER_PORTRAIT = "/images/home/founder-dumitru-culiuc-2026-12.webp";
const MARK = "/images/repget-mark.png";

/**
 * The RepGet Network (client, 2026-12-04: /network, and /discover becomes
 * /network/explore). localePath prefixes them once they are translated pages.
 */
const NETWORK_PATH = "/network";
const NETWORK_EXPLORE_PATH = "/network/explore";

/** The design's line icons (24x24, stroked), one symbol each. */
const ICONS = {
  search: (
    <>
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </>
  ),
  spark: <path d="m12 2 2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2Z" />,
  doc: <path d="M13 3H5v18h14V9l-6-6Zm0 0v6h6M8 13h8m-8 4h6" />,
  social: (
    <>
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="5" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m9 10 6-3m-6 7 6 3" />
    </>
  ),
  link: <path d="m10 13 4-4M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m5 1 1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0" transform="translate(1 0) scale(.92 1)" />,
  health: <path d="M3 4v16h18M5 14h4l3-7 3 10 3-5h3" />,
  check: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5m0-8h.01" />
    </>
  ),
};

function Icon({ name, size, strokeWidth = 1.7 }: { name: keyof typeof ICONS; size?: number; strokeWidth?: number }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[name]}
    </svg>
  );
}

/** The platform's cards in the design's order: the last, the Network, is the dark one. */
const FEATURE_ICONS: (keyof typeof ICONS)[] = ["doc", "link", "spark", "social", "health", "spark"];

/**
 * /about (client's design, repget-about-redesign-v3.html, 2026-12-04: "Our
 * about page is weak, improve it"), in the site's own frame: the marketing
 * layout supplies the real header, footer, offer bar and theme, so the
 * design's mock menu, promo bar, footer and script are not here.
 *
 * Every figure is the case study's own (the first two homepage-card figures of Admin -> Success stories -> Image Studio); everything else is the
 * design's words, translated (lib/marketing/about/copy.ts). Static: no
 * client code.
 */
export function AboutPageContent({
  locale = DEFAULT_LOCALE,
  imageStudio,
}: {
  locale?: Locale;
  /** Image Studio's figures as edited in Admin -> Success stories -> Image Studio (lib/success-stories/image-studio-read.ts); none: the October ones. */
  imageStudio?: CaseStudySettings;
}) {
  const t = ABOUT_COPY[locale];
  const path = (to: string) => localePath(locale, to);
  const nodes = [
    { key: "search", className: styles.nodeSearch, icon: "search", copy: t.art.search },
    { key: "ai", className: styles.nodeAi, icon: "spark", copy: t.art.ai },
    { key: "content", className: styles.nodeContent, icon: "doc", copy: t.art.content },
    { key: "social", className: styles.nodeSocial, icon: "social", copy: t.art.social },
    { key: "links", className: styles.nodeLinks, icon: "link", copy: t.art.links },
  ] as const;

  return (
    <div className={styles.page}>
      <section aria-labelledby="about-title" className={styles.hero}>
        <div className={`${styles.shell} ${styles.heroGrid}`}>
          <div>
            <p className={styles.kicker}>{t.hero.kicker}</p>
            <h1 id="about-title">
              {t.hero.title} <span>{t.hero.titleEm}</span>
            </h1>
            <p className={styles.lead}>{t.hero.lead}</p>
            <div className={styles.actions}>
              <Link className={`${styles.btn} ${styles.btnDark}`} href={path("/features")}>
                {t.hero.discover}{" "}
                <span aria-hidden="true" className={styles.arr}>
                  ↗
                </span>
              </Link>
              <a className={`${styles.btn} ${styles.btnLight}`} href="#our-story">
                {t.hero.story} <span aria-hidden="true">↓</span>
              </a>
            </div>
            <p className={styles.heroFoot}>
              <Icon name="check" size={16} />
              {t.hero.foot}
            </p>
          </div>

          <div className={styles.heroArt} role="img" aria-label={t.art.label}>
            <div className={styles.artTop}>{t.art.top}</div>
            <div className={`${styles.orbit} ${styles.orbitThree}`} />
            <div className={styles.orbit} />
            <div className={`${styles.orbit} ${styles.orbitTwo}`} />
            <svg
              className={styles.connectors}
              viewBox="0 0 560 430"
              preserveAspectRatio="none"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeDasharray="4 5"
            >
              <path d="M280 206 115 108M280 206 450 108M280 206 115 300M280 206 450 300M280 206 280 366" />
            </svg>
            <div className={styles.core}>
              <Image src={MARK} alt="" width={56} height={56} />
              <strong>RepGet</strong>
            </div>
            {nodes.map((node) => (
              <div key={node.key} className={`${styles.node} ${node.className}`}>
                <i>
                  <Icon name={node.icon} strokeWidth={1.8} />
                </i>
                <div>
                  {node.copy.title}
                  <small>{node.copy.sub}</small>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="about-mission" className={`${styles.mission} ${styles.divider}`} id="our-story">
        <div className={`${styles.shell} ${styles.missionGrid}`}>
          <div>
            <p className={styles.kicker}>{t.mission.kicker}</p>
            <h2 id="about-mission">{t.mission.title}</h2>
          </div>
          <div className={styles.missionCopy}>
            {t.mission.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            <p>
              <strong>{t.mission.strong}</strong>
            </p>
            <div className={styles.missionBottom}>
              <span aria-hidden="true">↗</span> {t.mission.bottom}
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="about-platform" className={`${styles.section} ${styles.platform}`} id="platform">
        <div className={styles.shell}>
          <div className={styles.sectionHead}>
            <div>
              <p className={styles.kicker}>{t.platform.kicker}</p>
              <h2 id="about-platform">
                {t.platform.title[0]}
                <br />
                {t.platform.title[1]}
              </h2>
            </div>
            <p>{t.platform.intro}</p>
          </div>
          <div className={styles.featureGrid}>
            {t.platform.features.map((feature, index) => (
              <article key={feature.title} className={index === t.platform.features.length - 1 ? `${styles.feature} ${styles.featureDark}` : styles.feature}>
                <div className={styles.miniIcon}>
                  <Icon name={FEATURE_ICONS[index]} />
                </div>
                <h3>{feature.title}</h3>
                <p>{feature.body}</p>
              </article>
            ))}
          </div>
          <div className={styles.platformTail}>
            <span>{t.platform.tail}</span>
            <Link className={styles.textlink} href={path(NETWORK_PATH)}>
              {t.platform.link} <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="about-values" className={styles.section}>
        <div className={styles.shell}>
          <div className={styles.sectionHead}>
            <div>
              <p className={styles.kicker}>{t.values.kicker}</p>
              <h2 id="about-values">
                {t.values.title[0]}
                <br />
                {t.values.title[1]}
              </h2>
            </div>
            <p>{t.values.intro}</p>
          </div>
          <div className={styles.valuesGrid}>
            {t.values.items.map((value, index) => (
              <article key={value.title} className={styles.value}>
                <div className={styles.num}>{`0${index + 1} /`}</div>
                <div>
                  <h3>{value.title}</h3>
                  <p>{value.body}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section aria-labelledby="about-founder" className={styles.founder} id="founder">
        <div className={`${styles.shell} ${styles.founderPanel}`}>
          <div className={styles.portrait}>
            <div className={styles.portraitFallback} aria-hidden="true">
              <strong>DC.</strong>
              <small>{t.founder.fallback}</small>
            </div>
            <Image src={FOUNDER_PORTRAIT} alt={t.founder.alt} fill sizes="(max-width: 800px) 100vw, 510px" className={styles.portraitImage} />
            <div className={styles.tag}>{t.founder.tag}</div>
          </div>
          <div className={styles.founderCopy}>
            <p className={styles.kicker}>{t.founder.kicker}</p>
            <h2 id="about-founder">{t.founder.title}</h2>
            {t.founder.paragraphs.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
            <div className={styles.founderSign}>
              <div>
                <strong>{FOUNDER_NAME}</strong>
                <small>{t.founder.role}</small>
              </div>
              <Link className={styles.textlink} href={path("/contact")}>
                {t.founder.contact} <span aria-hidden="true">↗</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="about-proof" className={styles.proof}>
        <div className={`${styles.shell} ${styles.proofCard}`}>
          <div>
            <p className={styles.kicker}>{t.proof.kicker}</p>
            <h2 id="about-proof">
              {t.proof.title[0]}
              <br />
              {t.proof.title[1]}
            </h2>
            <p>{t.proof.body}</p>
            <Link className={styles.textlink} href={path(CASE_STUDY_PATH)}>
              {t.proof.link} <span aria-hidden="true">↗</span>
            </Link>
          </div>
          <div className={styles.proofData}>
            {cardFiguresWithOwnLabels(imageStudio ?? imageStudioDefaults(), locale, [t.proof.keywords, t.proof.articles]).map((figure, index) => (
              <div key={index} className={styles.metric}>
                <strong>{figure.value}</strong>
                <span>{figure.label}</span>
              </div>
            ))}
            <div className={`${styles.metric} ${styles.metricNote}`}>
              <Icon name="info" size={17} />
              <span>{t.proof.note}</span>
            </div>
          </div>
        </div>
      </section>

      <section aria-labelledby="about-audience" className={styles.audience}>
        <div className={styles.shell}>
          <div className={styles.sectionHead}>
            <div>
              <p className={styles.kicker}>{t.audience.kicker}</p>
              <h2 id="about-audience">
                {t.audience.title[0]}
                <br />
                {t.audience.title[1]}
              </h2>
            </div>
            <p>{t.audience.intro}</p>
          </div>
          <div className={styles.audienceGrid}>
            {t.audience.cards.map((card) => (
              <article key={card.title} className={styles.audienceCard}>
                <h3>{card.title}</h3>
                <p>{card.body}</p>
              </article>
            ))}
          </div>
          <div className={styles.community}>
            <div>
              <h3>{t.audience.community.title}</h3>
              <p>{t.audience.community.body}</p>
            </div>
            <Link className={styles.textlink} href={path(NETWORK_EXPLORE_PATH)}>
              {t.audience.community.link} <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </section>

      <section aria-labelledby="about-cta" className={`${styles.shell} ${styles.finalCta}`}>
        <p className={styles.kicker}>{t.cta.kicker}</p>
        <h2 id="about-cta">
          {t.cta.title[0]}
          <br />
          {t.cta.title[1]}
        </h2>
        <p>{t.cta.body}</p>
        <div className={styles.actions}>
          <Link className={`${styles.btn} ${styles.btnDark}`} href={path("/sign-up")}>
            {t.cta.start}{" "}
            <span aria-hidden="true" className={styles.arr}>
              ↗
            </span>
          </Link>
          <Link className={`${styles.btn} ${styles.btnLight}`} href={path(NETWORK_PATH)}>
            {t.cta.network} <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </section>
    </div>
  );
}
