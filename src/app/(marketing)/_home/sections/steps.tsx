import type { CSSProperties, ReactNode } from "react";

import { storyCopy } from "@/lib/i18n/home/story";

import { StepsMotion } from "../steps-motion";
import type { SectionProps } from "../types";

import styles from "./steps.module.css";

/** Maps the design's class names to this module's, so the markup reads like the design. */
const c = (names: string) =>
  names
    .split(" ")
    .map((n) => styles[n] ?? n)
    .join(" ");

/** The design's 20px line icons (`.ico`). */
const Icon = ({ d, children }: { d?: string; children?: ReactNode }) => (
  <svg className={c("ico")} viewBox="0 0 24 24" aria-hidden="true">
    {d ? <path d={d} /> : children}
  </svg>
);

/**
 * "Be ready before your next coffee." - the three steps to start, step-34
 * design (repget-step-34-graphite-backlink.html, `rg-setup-scene`, client
 * 2026-12-08: "it stops for grabbing attention ... like zoho.com/mail").
 *
 * On a desktop wider than 800px that has the room, the section pins under the
 * header while a rail fills and the active step moves 1 -> 2 -> 3, one step
 * per wheel gesture; narrower, a vertical rail follows the scroll. All of it
 * is _home/steps-motion.tsx with the rules in _home/steps-scroll.ts (never
 * stuck: the ends release, keyboard and touch scroll natively). The server
 * draws step 1 highlighted, which is also what a visitor without JavaScript
 * sees. Reduced motion: nothing pins, every step is shown complete.
 *
 * The id is the one the header's "How it works" links to (/#how-it-works).
 */
export function Steps({ locale, href }: SectionProps) {
  const t = storyCopy(locale).steps;
  const drawings = [<Website key="site" t={t} />, <Plan key="plan" t={t} />, <Connect key="connect" t={t} />];

  return (
    <section id="how-it-works" className={c("rg-setup-scene")} aria-labelledby="rg-setup-title" data-setup-scene="">
      <div className={c("rg-setup-stage")} data-setup-stage="">
        <div className={c("rg-setup-wrap")}>
          <header className={c("rg-setup-head")}>
            <div className={c("rg-setup-kicker")}>{t.kicker}</div>
            <h2 id="rg-setup-title">
              {t.title} <span>{t.titleAccent}</span>
            </h2>
            <p>{t.sub}</p>
          </header>
          <div className={c("rg-setup-flow")} data-setup-flow="">
            <div className={c("rg-setup-rail")} aria-hidden="true" data-setup-rail="">
              <div className={c("rg-setup-rail-fill")} />
            </div>
            {t.items.map((step, i) => (
              <article
                key={step.title}
                className={c("rg-setup-step")}
                data-setup-step=""
                {...(i === 0 ? { "data-active": "", "aria-current": "step" as const } : {})}
              >
                <div className={c("rg-setup-number")} aria-hidden="true" data-setup-number="">
                  {i + 1}
                </div>
                <div className={c("rg-setup-art")} aria-hidden="true">
                  {drawings[i]}
                </div>
                <h3>
                  <span className={c("sr-only")}>
                    {t.step} {i + 1}:{" "}
                  </span>
                  {step.title}
                </h3>
                <p>{step.body}</p>
              </article>
            ))}
          </div>
          <div className={c("rg-setup-cta")}>
            <a href={href("/sign-up")}>
              {t.cta} <Icon d="M7 17 17 7M7 7h10v10" />
            </a>
            <span>{t.footnote}</span>
          </div>
        </div>
      </div>
      <StepsMotion />
    </section>
  );
}

type Copy = ReturnType<typeof storyCopy>["steps"];

function Website({ t }: { t: Copy }) {
  return (
    <div className={c("rg-setup-mini")} style={{ "--setup-tilt": "-2.3deg" } as CSSProperties}>
      <div className={c("rg-setup-dots")}>
        <i />
        <i />
        <i />
      </div>
      <div className={c("rg-setup-field")}>
        <Icon>
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a15 15 0 0 1 0 18m0-18a15 15 0 0 0 0 18" />
        </Icon>
        <span>{t.url}</span>
        <i className={c("rg-setup-caret")} />
      </div>
      <div className={c("rg-setup-email")}>
        <Icon>
          <rect x="3" y="5" width="18" height="14" rx="3" />
          <path d="m4 7 8 6 8-6" />
        </Icon>
        {t.emailInstead}
      </div>
    </div>
  );
}

function Plan({ t }: { t: Copy }) {
  return (
    <div className={c("rg-setup-mini")} style={{ "--setup-tilt": "1.8deg" } as CSSProperties}>
      <div className={c("rg-setup-label")}>{t.planLabel}</div>
      {t.plans.map((plan, i) => (
        <div key={plan.name} className={c(i === 1 ? "rg-setup-plan chosen" : "rg-setup-plan")}>
          <span className={c("rg-setup-radio")}>{i === 1 ? "✓" : null}</span>
          {plan.name}
          <small>{plan.tag}</small>
        </div>
      ))}
    </div>
  );
}

function Connect({ t }: { t: Copy }) {
  return (
    <div className={c("rg-setup-mini")} style={{ "--setup-tilt": "-1.6deg" } as CSSProperties}>
      <span className={c("rg-setup-connected")}>✓ {t.connected}</span>
      <div className={c("rg-setup-label")}>{t.setupLabel}</div>
      <div className={c("rg-setup-connection")}>
        <span className={c("rg-setup-connection-icon")}>
          <Icon d="M10 13.5l4-3m-6 7H6a4 4 0 0 1 0-8h4m4-3h4a4 4 0 0 1 0 8h-4" />
        </span>
        <div>
          <strong>{t.yourWebsite}</strong>
          <small>{t.connectReview}</small>
        </div>
      </div>
      <div className={c("rg-setup-status")}>{t.ready}</div>
    </div>
  );
}
