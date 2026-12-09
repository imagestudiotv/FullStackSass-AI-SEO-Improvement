import Image from "next/image";

import { compareIntegrationsCopy } from "@/lib/i18n/home/compare-integrations";

import type { SectionProps } from "../types";

import { IntegrationsPause } from "./integrations-pause";
import styles from "./integrations-wall.module.css";

/** The design's class names, hyphens and all, mapped to the module's. */
const c = (names: string) =>
  names
    .split(" ")
    .map((n) => styles[n] ?? n)
    .join(" ");

type Logo = { file: string; name: string; kind: "social" | "data" };

const logo = (file: string, name: string, kind: Logo["kind"] = "social"): Logo => ({ file, name, kind });

/**
 * The wall's three rows, in the design's order: every platform in exactly one
 * row (19), drawn from the design's own logo images
 * (public/images/home/integrations/). X is "X", as on the ribbon (client).
 */
export const INTEGRATION_ROWS: Logo[][] = [
  [
    logo("wordpress", "WordPress", "data"),
    logo("instagram", "Instagram"),
    logo("webflow", "Webflow", "data"),
    logo("linkedin", "LinkedIn"),
    logo("shopify", "Shopify", "data"),
    logo("youtube", "YouTube"),
    logo("threads", "Threads"),
  ],
  [
    logo("analytics", "Analytics", "data"),
    logo("x", "X"),
    logo("wix", "Wix", "data"),
    logo("bluesky", "Bluesky"),
    logo("search-console", "Search Console", "data"),
    logo("tiktok", "TikTok"),
  ],
  [
    logo("facebook", "Facebook"),
    logo("ghost", "Ghost", "data"),
    logo("pinterest", "Pinterest"),
    logo("webhooks", "Webhooks", "data"),
    logo("quora", "Quora"),
    logo("reddit", "Reddit"),
  ],
];

function Logos({ row, copy }: { row: Logo[]; copy: boolean }) {
  return (
    <div className={c("rg-motion-group")} aria-hidden={copy ? true : undefined}>
      {row.map((item) => (
        <span key={item.file} className={c("rg-motion-logo")} title={copy ? undefined : item.name}>
          <Image src={`/images/home/integrations/${item.file}.webp`} alt={copy ? "" : item.name} width={46} height={46} loading="lazy" unoptimized />
        </span>
      ))}
    </div>
  );
}

/**
 * "Connect to the tools you already use." (client's step-34 design,
 * 2026-12-08, repget-step-34-graphite-backlink.html
 * `integrationMotionSection`), ported as drawn: three rows of logos gliding
 * sideways, each row twice so the loop has no seam (the copy hidden from
 * screen readers), pausing under the pointer or keyboard focus, with the
 * design's "Pause animation" button. "See all integrations" opens the
 * integration guides.
 *
 * Reduced motion: the rows stand still, wrapped, with no copies and no button.
 */
export function IntegrationsWall({ locale, href }: SectionProps) {
  const t = compareIntegrationsCopy(locale).integrations;
  const connections = INTEGRATION_ROWS.flat().filter((item) => item.kind === "data").length;

  return (
    <section className={c("rg-integration-motion")} id="connected-platforms" aria-labelledby="rg-motion-heading">
      <div className={c("rg-motion-head")}>
        <h2 id="rg-motion-heading">{t.title}</h2>
        <p>
          {t.lines[0]}
          <br className={c("rg-motion-break")} /> {t.lines[1]}
        </p>
        <a className={c("btn rg-motion-cta")} href={href("/docs/integrations")}>
          {t.cta}
          <svg className={c("ico")} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="m9 18 6-6-6-6" />
          </svg>
        </a>
      </div>
      <div className={c("rg-motion-wall")} role="group" aria-label={t.wallLabel.replace("{count}", String(connections))}>
        <div className={c("rg-motion-rows")}>
          {INTEGRATION_ROWS.map((row, index) => (
            <div key={index} className={c(`rg-motion-row row-${index + 1}`)}>
              <div className={c("rg-motion-track")}>
                <Logos row={row} copy={false} />
                <Logos row={row} copy />
              </div>
            </div>
          ))}
        </div>
      </div>
      <IntegrationsPause className={c("rg-motion-pause")} pausedClass={c("is-paused")} labels={{ pause: t.pause, resume: t.resume, pauseLabel: t.pauseLabel, resumeLabel: t.resumeLabel }}
      />
    </section>
  );
}
