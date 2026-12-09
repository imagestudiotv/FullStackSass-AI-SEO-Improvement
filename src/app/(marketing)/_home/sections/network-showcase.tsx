import Image from "next/image";
import type { ReactNode } from "react";

import { networkShowcaseCopy } from "@/lib/i18n/home/network-showcase";

import { ScrollProgress } from "../scroll-progress";
import type { SectionProps } from "../types";

import styles from "./network-showcase.module.css";

/** The design's class names, hyphens and all, mapped to the module's. */
const c = (names: string) =>
  names
    .split(" ")
    .map((n) => styles[n] ?? n)
    .join(" ");

/** The design's line icons (its `svgPaths`), drawn the same way. */
const ICONS = {
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a15 15 0 0 1 0 18m0-18a15 15 0 0 0 0 18" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9" />
      <circle cx="9" cy="7" r="4" />
      <path d="M16 3a4 4 0 0 1 0 8" />
    </>
  ),
  message: <path d="M21 11.5a8.4 8.4 0 0 1-8.8 8.5 9.5 9.5 0 0 1-4-.9L3 21l1.9-4.9A8 8 0 0 1 3 11.5 8.5 8.5 0 0 1 12 3a8.5 8.5 0 0 1 9 8.5z" />,
  briefcase: (
    <>
      <rect x="3" y="7" width="18" height="14" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13a24 24 0 0 0 18 0M12 12v3" />
    </>
  ),
  file: <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8m-8 4h6" />,
} satisfies Record<string, ReactNode>;

function Ico({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className={c("ico")} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  );
}

function Tile({ n, icon }: { n: string; icon: keyof typeof ICONS }) {
  return (
    <div className={c(`rg30-tile ${n}`)}>
      <div className={c("rg30-tile-float")}>
        <div className={c("rg30-tile-face")}>
          <Ico name={icon} />
        </div>
      </div>
    </div>
  );
}

function Site({ side, title, icon }: { side: "site-a" | "site-b"; title: string; icon: keyof typeof ICONS }) {
  return (
    <div className={c(`rg30-site ${side}`)}>
      <div className={c("rg30-tile-float")}>
        <div className={c("rg30-site-face")}>
          <div className={c("rg30-site-bar")}>
            <Ico name="globe" />
            <span>{title}</span>
            <b>
              <i />
              <i />
              <i />
            </b>
          </div>
          <div className={c("rg30-site-layout")}>
            <span>
              <Ico name={icon} />
            </span>
            <div>
              <i />
              <i />
              <i />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * RepGet Network + Backlink Exchange (client's step-34 design, 2026-12-08,
 * repget-step-34-graphite-backlink.html `rg30NetworkShowcases`), after
 * "Growth from every direction": two rows, each a 3D drawing beside its
 * words, ported as drawn.
 *
 * Network: a dark business profile with four floating tiles and signals
 * running along its wires; "Explore the Network" goes to the public Network.
 * Backlink Exchange: two website tiles joined by a sculpted chain whose links
 * light up in turn; "Explore Backlink Exchange" goes to the Backlinks page.
 * Backlink Exchange is on every plan, so nothing here names a plan.
 *
 * The drawings are decoration with a label (role="img"); they turn a little
 * as the page scrolls past (ScrollProgress -> --p, the design's formulas in
 * the stylesheet) and float on their own. Reduced motion: still, square on.
 * Server-rendered, no image but the small RepGet mark (lazy).
 */
export function NetworkShowcase({ locale, href }: SectionProps) {
  const t = networkShowcaseCopy(locale);

  return (
    <section className={c("rg30-showcases")} id="network-and-backlinks" aria-label={t.label}>
      <div className={c("rg30-wrap")}>
        <article className={c("rg30-row rg30-net")} id="network-showcase" aria-labelledby="rg30-network-title">
          <ScrollProgress className={c("rg30-art rg30-network-art")} role="img" ariaLabel={t.network.artLabel}>
            <div className={c("rg30-world")}>
              <div className={c("rg30-hub-shadow")} />
              <svg className={c("rg30-orbits")} viewBox="0 0 580 480" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                <path className={c("rg30-line")} d="M128 120 Q230 100 290 240 T470 370 M455 118 Q400 128 290 240 T110 380" />
                <path className={c("rg30-line")} d="M128 120 Q90 250 110 380 M455 118 Q520 245 470 370" opacity=".55" />
                <path className={c("rg30-pulse")} d="M128 120 Q230 100 290 240 T470 370" />
                <path className={c("rg30-pulse")} d="M110 380 Q185 280 290 240 T455 118" />
                <circle cx="290" cy="240" r="5" fill="#f39865" />
                <circle cx="128" cy="120" r="3" fill="#cfa182" />
                <circle cx="455" cy="118" r="3" fill="#cfa182" />
              </svg>
              <Tile n="n1" icon="globe" />
              <Tile n="n2" icon="users" />
              <Tile n="n3" icon="message" />
              <Tile n="n4" icon="briefcase" />
              <div className={c("rg30-profile-shell")}>
                <div className={c("rg30-profile-float")}>
                  <div className={c("rg30-profile-face")}>
                    <div className={c("rg30-profile-top")}>
                      <span>{t.network.profileTop}</span>
                      <b>
                        <i />
                        <i />
                        <i />
                      </b>
                    </div>
                    <div className={c("rg30-profile-id")}>
                      <span className={c("mark")}>
                        <Image src="/images/repget-mark.png" alt="" width={48} height={48} loading="lazy" />
                      </span>
                      <span>
                        <strong>{t.network.profileName}</strong>
                        <small>{t.network.profileSub}</small>
                      </span>
                    </div>
                    <div className={c("rg30-profile-bars")}>
                      <i />
                      <i />
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <span className={c("rg30-art-label")}>{t.network.caption}</span>
          </ScrollProgress>
          <div className={c("rg30-copy")}>
            <div className={c("rg30-kicker")}>{t.network.kicker}</div>
            <h2 id="rg30-network-title">
              {t.network.title} <span>{t.network.accent}</span>
            </h2>
            {t.network.body.map((p) => (
              <p key={p}>{p}</p>
            ))}
            <a className={c("rg30-link")} href={href("/network")}>
              {t.network.link} <Ico name="arrow" />
            </a>
          </div>
        </article>

        <article className={c("rg30-row reverse rg30-bl")} id="backlink-exchange-showcase" aria-labelledby="rg30-backlinks-title">
          <div className={c("rg30-copy")}>
            <div className={c("rg30-kicker")}>{t.backlinks.kicker}</div>
            <h2 id="rg30-backlinks-title">
              {t.backlinks.title} <span>{t.backlinks.accent}</span>
            </h2>
            {t.backlinks.body.map((p) => (
              <p key={p}>{p}</p>
            ))}
            <a className={c("rg30-link")} href={href("/backlinks")}>
              {t.backlinks.link} <Ico name="arrow" />
            </a>
          </div>
          <ScrollProgress className={c("rg30-art rg30-link-art")} role="img" ariaLabel={t.backlinks.artLabel}>
            <div className={c("rg30-world")}>
              <div className={c("rg30-hub-shadow")} />
              <svg className={c("rg30-orbits")} viewBox="0 0 580 480" preserveAspectRatio="none" aria-hidden="true" focusable="false">
                <path className={c("rg30-line")} d="M129 132 C95 315 340 430 449 336" />
                <path className={c("rg30-line")} d="M129 132 C275 21 507 132 449 336" />
                <path className={c("rg30-pulse")} d="M129 132 C275 21 507 132 449 336" />
                <path className={c("rg30-pulse")} d="M449 336 C340 430 95 315 129 132" />
              </svg>
              <Site side="site-a" title={t.backlinks.yourSite} icon="file" />
              <Site side="site-b" title={t.backlinks.partnerSite} icon="globe" />
              <Chain />
            </div>
          </ScrollProgress>
        </article>
      </div>
    </section>
  );
}

/** The sculpted chain: a warm link and a graphite one, with the energy that runs round them (the design's svg, as drawn). */
function Chain() {
  return (
    <svg className={c("rg30-chain")} viewBox="0 0 350 220" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="rg30-metal-a" x1="0" y1="0" x2=".8" y2="1">
          <stop offset="0" stopColor="#fef6e7" />
          <stop offset=".23" stopColor="#ffd8ac" />
          <stop offset=".53" stopColor="#c27a42" />
          <stop offset=".75" stopColor="#f9c590" />
          <stop offset="1" stopColor="#a66038" />
        </linearGradient>
        <linearGradient id="rg30-metal-b" x1="0" y1="0" x2=".9" y2="1">
          <stop offset="0" stopColor="#858788" />
          <stop offset=".19" stopColor="#494a4b" />
          <stop offset=".43" stopColor="#181a1b" />
          <stop offset=".63" stopColor="#363839" />
          <stop offset=".79" stopColor="#747575" />
          <stop offset=".88" stopColor="#333536" />
          <stop offset="1" stopColor="#121415" />
        </linearGradient>
      </defs>
      <g transform="rotate(-34 175 110)" fill="none">
        <rect x="28" y="72" width="168" height="84" rx="41" stroke="#805032" strokeWidth="35" transform="translate(0 10)" />
        <rect x="152" y="72" width="168" height="84" rx="41" stroke="#111314" strokeWidth="35" transform="translate(0 10)" />
        <rect x="28" y="72" width="168" height="84" rx="41" stroke="url(#rg30-metal-a)" strokeWidth="30" />
        <rect x="28" y="72" width="168" height="84" rx="41" stroke="#fff4df" strokeWidth="2" opacity=".8" transform="translate(0 -8)" />
        <rect x="152" y="72" width="168" height="84" rx="41" stroke="url(#rg30-metal-b)" strokeWidth="30" />
        <rect x="152" y="72" width="168" height="84" rx="41" stroke="#d9d8d6" strokeWidth="2" opacity=".57" transform="translate(0 -8)" />
        <path d="M141 72h13a41 41 0 0 1 0 84h-13" stroke="#875233" strokeWidth="34" transform="translate(0 7)" />
        <path d="M141 72h13a41 41 0 0 1 0 84h-13" stroke="url(#rg30-metal-a)" strokeWidth="30" />
        <path d="M141 64h13a41 41 0 0 1 37 26" stroke="#fff6e5" strokeWidth="2" opacity=".88" />
        <path className={c("rg34-energy rg34-energy-warm")} pathLength={100} d="M70 72H154A42 42 0 0 1 154 156H70A42 42 0 0 1 70 72" />
        <path className={c("rg34-energy rg34-energy-dark")} pathLength={100} d="M194 72H278A42 42 0 0 1 278 156H194A42 42 0 0 1 194 72" />
        <path className={c("rg34-junction")} d="M141 72h13a41 41 0 0 1 0 84h-13" />
        <path className={c("rg34-junction-core")} d="M141 72h13a41 41 0 0 1 0 84h-13" />
      </g>
    </svg>
  );
}
