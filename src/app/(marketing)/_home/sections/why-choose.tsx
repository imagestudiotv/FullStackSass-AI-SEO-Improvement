import Link from "next/link";

import { aiWhyCopy } from "@/lib/i18n/home/ai-why";
import { TOOL_ANCHORS } from "@/lib/marketing/product-tools";

import { ScrollProgress } from "../scroll-progress";
import { StripIcon, type StripIconName } from "../strip-icons";
import type { SectionProps } from "../types";
import styles from "./why-choose.module.css";

/** The design's class names, through the module: c("rg-why-layer social"). */
const c = (names: string) =>
  names
    .split(" ")
    .map((n) => styles[n] ?? n)
    .join(" ");

const SOCIAL: StripIconName[] = ["Instagram", "LinkedIn", "X", "YouTube"];

const slabs = (count: number) => Array.from({ length: count }, (_, i) => <div key={i} className={c("rg-why-slab")} />);

/**
 * "Why choose RepGet?" - content automation, "One workspace. Every channel."
 * (client, 2026-12-08, repget-step-34-graphite-backlink.html, `rg-why`),
 * ported as drawn: an exploded 3D stack - the graphite RepGet base, a social
 * layer (Instagram, LinkedIn, X, YouTube) and an article layer - beside the
 * copy.
 *
 * The stack turns and opens a little as the page scrolls past it:
 * ScrollProgress sets `--p`, why-choose.module.css derives the design's
 * angles and the layers' gap from it. Reduced motion: one fixed pose.
 *
 * "Explore content automation" goes to the articles tool on /features.
 */
export function WhyChoose({ locale, href }: SectionProps) {
  const t = aiWhyCopy(locale).why;

  return (
    <section className={c("rg-why")} id="why-choose-repget" aria-labelledby="rg-why-title">
      <div className={c("rg-why-wrap")}>
        <h2 className={c("rg-why-title")} id="rg-why-title">
          {t.title}
        </h2>
        <div className={c("rg-why-grid")}>
          <ScrollProgress className={c("rg-why-art")} role="img" ariaLabel={t.artLabel}>
            <div className={c("rg-why-shadow")} />
            <div className={c("rg-why-object")}>
              <div className={c("rg-why-platform")}>
                {slabs(4)}
                <div className={c("rg-why-base-face")}>
                  <div className={c("rg-why-socket")}>
                    <div className={c("rg-why-core")}>R</div>
                  </div>
                </div>
                <div className={c("rg-why-status")}>
                  {Array.from({ length: 8 }, (_, i) => (
                    <i key={i} />
                  ))}
                </div>
              </div>
              <div className={c("rg-why-layer social")}>
                <div className={c("rg-why-float")}>
                  {slabs(3)}
                  <div className={c("rg-why-face")}>
                    <div className={c("rg-why-social-grid")}>
                      {SOCIAL.map((name) => (
                        <span key={name}>
                          <StripIcon name={name} />
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <div className={c("rg-why-layer article")}>
                <div className={c("rg-why-float")}>
                  {slabs(3)}
                  <div className={c("rg-why-face")}>
                    <div className={c("rg-why-doc")}>
                      <b />
                      <i />
                      <i />
                      <i />
                      <i />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </ScrollProgress>
          <div className={c("rg-why-copy")}>
            <div className={c("rg-why-kicker")}>{t.kicker}</div>
            <h3>
              {t.heading} <span>{t.headingAccent}</span>
            </h3>
            <p>{t.body[0]}</p>
            <p>{t.body[1]}</p>
            <Link prefetch={false} className={c("rg-why-more")} href={`${href("/features")}#${TOOL_ANCHORS.articles}`}>
              {t.more}{" "}
              <svg className={c("ico")} viewBox="0 0 24 24" aria-hidden="true">
                <path d="M5 12h14m-6-6 6 6-6 6" />
              </svg>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
