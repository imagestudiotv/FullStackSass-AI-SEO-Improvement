import Image from "next/image";
import Link from "next/link";

import { copilotStoriesCopy } from "@/lib/i18n/home/copilot-stories";
import type { ImageStudioCardData } from "@/lib/success-stories/image-studio-read";

import type { SectionProps } from "../types";
import type { HomeCustomerStory } from "./customer-stories";
import styles from "./success-stories.module.css";

/** The design's class names, through the module: c("cover studio rg-case-brand"). */
const c = (names: string) =>
  names
    .split(" ")
    .map((name) => styles[name] ?? name)
    .join(" ");

const TITLE_ID = "repget-stories-heading";
const DUMITRU = { name: "Dumitru Culiuc", site: "dumitruculiuc.com" } as const;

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

const sameName = (a: string, b: string) => a.trim().replace(/\s+/g, " ").toLowerCase() === b.toLowerCase();

/**
 * "Growth worth documenting." (client, 2026-12-08, step-34 design,
 * `caseSection()`): TWO cards, as drawn.
 *
 *  - Image Studio: its logo, and the figures and note the owner edits in
 *    Admin -> Success stories -> Image Studio (getImageStudioCard, read by the
 *    page and passed in as `imageStudio`), so a monthly update changes the
 *    homepage without a release. To its case study.
 *  - Dumitru Culiuc: the website launch, to his success story. Its address is
 *    the published story's (Admin -> Success stories, found by name in
 *    `stories`); without one, the success stories page.
 *
 * "All success stories" goes to /success-stories. The id is the previous
 * customer stories section's.
 */
export function SuccessStories({
  locale,
  href,
  imageStudio,
  stories = [],
}: SectionProps & {
  /** The Image Studio card's figures, note and address in this language (lib/success-stories/image-studio-read.ts getImageStudioCard). */
  imageStudio: ImageStudioCardData;
  /** The published story cards (lib/success-stories/stories.ts customerStoriesSection), for Dumitru's address. */
  stories?: HomeCustomerStory[];
}) {
  const t = copilotStoriesCopy(locale).stories;
  const dumitruHref = stories.find((story) => sameName(story.name, DUMITRU.name))?.href ?? href("/success-stories");

  return (
    <section id="repget-customer-stories" className={c("section white")} aria-labelledby={TITLE_ID}>
      <div className={c("shell")}>
        <div className={c("sectionhead")}>
          <div>
            <div className={c("eyebrow")}>{t.eyebrow}</div>
            <h2 id={TITLE_ID}>{t.title}</h2>
            <p>{t.sub}</p>
          </div>
          <Link prefetch={false} className={c("btn outline")} href={href("/success-stories")}>
            {t.allStories}
            {ARROW}
          </Link>
        </div>
        <div className={c("case-grid")}>
          <article className={c("case")}>
            <div className={c("cover studio rg-case-brand")}>
              <Image
                className={c("rg-case-studio-mark")}
                src="/images/home/success-image-studio-logo.webp"
                alt={t.studio.logoAlt}
                width={750}
                height={114}
                sizes="320px"
                loading="lazy"
              />
            </div>
            <span className={c("case-tag")}>{t.studio.tag}</span>
            <h3>{t.studio.title}</h3>
            <p>{t.studio.body}</p>
            {imageStudio.figures.length > 0 ? (
              <div className={c("case-stats")}>
                {imageStudio.figures.map((figure) => (
                  <div key={`${figure.value} ${figure.label}`}>
                    <b>{figure.value}</b>
                    <small>{figure.label}</small>
                  </div>
                ))}
              </div>
            ) : null}
            <Link prefetch={false} className={c("btn text")} href={imageStudio.href}>
              {t.studio.cta}
              {UP}
            </Link>
            {imageStudio.note ? <small>{imageStudio.note}</small> : null}
          </article>
          <article className={c("case")}>
            <div className={c("cover artist rg-case-brand")}>
              <div className={c("rg-case-person")}>
                <Image src="/images/home/success-dumitru-culiuc.webp" alt="" width={84} height={84} sizes="50px" loading="lazy" />
                <div>
                  <strong>{DUMITRU.name}</strong>
                  <small>{DUMITRU.site}</small>
                </div>
              </div>
            </div>
            <span className={c("case-tag")}>{t.dumitru.tag}</span>
            <h3>{t.dumitru.title}</h3>
            <p>{t.dumitru.body}</p>
            <Link prefetch={false} className={c("btn text")} href={dumitruHref}>
              {t.dumitru.cta}
              {UP}
            </Link>
          </article>
        </div>
      </div>
    </section>
  );
}
