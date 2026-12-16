import Link from "next/link";
import type { ReactNode } from "react";

import { WEBSITE_CREATION_PATH } from "@/lib/config/site";
import { finalCtaCopy } from "@/lib/i18n/home/final-cta";
import { heroCopy, type HeroCopy } from "@/lib/i18n/home/hero";
import { TOOL_ANCHORS } from "@/lib/marketing/product-tools";
import { HeroForm } from "../hero-form";
import { HeroMotion } from "../hero-motion";
import type { SectionProps } from "../types";
import { HeroTitle } from "./hero-title";
import styles from "./hero.module.css";

/** The design's class names, hyphens and all, mapped to the module's. */
const c = (names: string) =>
  names
    .split(" ")
    .map((n) => styles[n] ?? n)
    .join(" ");

const TITLE_ID = "home-hero-title";

/** Where the summary's links go (the design's pages; "social posts" to that tool on /features). */
const SUMMARY_PATHS: Record<keyof HeroCopy["hero"]["summaryLinks"], string> = {
  aiVisibility: "/rank-on-chatgpt",
  keywords: "/ai-blog-writer",
  seoContent: "/ai-blog-writer",
  socialPosts: `/features#${TOOL_ANCHORS.social}`,
  backlinks: "/backlinks",
};

/** The summary, each {name} in it as a link to that tool's page. */
function summaryWithLinks({ summary, summaryLinks }: HeroCopy["hero"], href: SectionProps["href"]): ReactNode[] {
  return summary.split(/\{(\w+)\}/).map((part, i) => {
    if (i % 2 === 0) return part;
    const name = part as keyof typeof SUMMARY_PATHS;
    return (
      <Link key={name} prefetch={false} href={href(SUMMARY_PATHS[name])}>
        {summaryLinks[name]}
      </Link>
    );
  });
}

/**
 * The hero, step-34 design (client 2026-12-08,
 * repget-step-34-graphite-backlink.html, ticket points 3 and 5): a small
 * positioning line, the title (ONE heading, hero-title.tsx) and the summary
 * above the website field; the title and the summary are the client's of
 * 2026-12-16 (homepage-hero.html). The field and everything under it are the 2026-11-03
 * design's (`rgx-hero`) and behave as before.
 *
 * The channel tiles (_home/hero-motion.tsx): the hero and the platform ribbon
 * under it (`children`) pin together while six 3D tiles fly in and dock
 * beside the field, then hold still with the field ringed in orange. The
 * scene (`data-hero-scene`) gives the scroll its length; without motion it
 * is just the hero and the ribbon.
 *
 * "Meet RepGet." is after the ribbon (meet.tsx). "Join with Google" starts
 * Google's sign-in from here (_home/join-with-google.tsx).
 */
export function Hero({ locale, href, children }: SectionProps & { children?: ReactNode }) {
  const t = heroCopy(locale).hero;
  const { emptyWebsite, emptyEmail } = finalCtaCopy(locale).form;

  return (
    <div className={c("rgx-hero-track")} data-hero-scene="">
      <div className={c("rgx-hero-pinned")}>
        <section className={c("rgx-hero")} aria-labelledby={TITLE_ID}>
          <div className={c("rgx-hero-grid")} aria-hidden="true" />
          <HeroMotion />

          <div className={c("rgx-hero-content")} data-hero-content="">
            <p className={c("rgx-positioning")}>{t.positioning}</p>
            <HeroTitle id={TITLE_ID} copy={t.title} />
            <p className={c("rgx-description")}>
              {summaryWithLinks(t, href)} <span className={c("rgx-description-end")}>{t.summaryEnd}</span>
            </p>

            <HeroForm
              strings={{
                websiteLabel: t.websiteLabel,
                emailLabel: t.emailLabel,
                websitePlaceholder: t.websitePlaceholder,
                emailPlaceholder: t.emailPlaceholder,
                startTrial: t.startTrial,
                useEmail: t.useEmail,
                useWebsite: t.useWebsite,
                invalidWebsite: t.invalidWebsite,
                socialWebsite: t.socialWebsite,
                invalidEmail: t.invalidEmail,
                moreWays: t.moreWays,
                noWebsite: t.noWebsite,
                buildOne: t.buildOne,
                emptyWebsite,
                emptyEmail,
              }}
              signUpPath={href("/sign-up")}
              onboardingPath={href("/onboarding/website")}
              planPath={href("/growth-plan")}
              buildPath={href(WEBSITE_CREATION_PATH)}
              googleLabel={t.joinGoogle}
              googleIcon={
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285f4" d="M21.3 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.2c-.2 1.1-.9 2.1-1.9 2.9v2.5h3.2c1.8-1.7 2.8-4.2 2.8-7.2z" />
                  <path fill="#34a853" d="M12 21.5c2.6 0 4.9-.9 6.5-2.4l-3.2-2.4c-.9.6-2 .9-3.3.9-2.6 0-4.8-1.8-5.6-4.1H3.2V16A9.8 9.8 0 0 0 12 21.5z" />
                  <path fill="#fbbc05" d="M6.4 13.5a6 6 0 0 1 0-4V7H3.2a9.8 9.8 0 0 0 0 9z" />
                  <path fill="#ea4335" d="M12 5.9c1.4 0 2.7.5 3.7 1.5l2.9-2.9A9.5 9.5 0 0 0 12 2a9.9 9.9 0 0 0-8.8 5l3.2 2.5C7.2 7.2 9.4 5.9 12 5.9z" />
                </svg>
              }
              benefits={
                <ul className={c("rgx-benefits")}>
                  {t.benefits.map((item) => (
                    <li key={item}>
                      <i aria-hidden="true">✓</i>
                      {item}
                    </li>
                  ))}
                </ul>
              }
              watch={
                /* Scrolls to the walkthrough; the video starts from its own section, never from here. */
                <a className={c("rgx-watch")} href="#repget-demo-video">
                  <span className={c("rgx-play-icon")} aria-hidden="true">
                    <svg viewBox="0 0 20 20" fill="currentColor">
                      <path d="M7 4.5v11l8-5.5-8-5.5Z" />
                    </svg>
                  </span>
                  <span>{t.seeHow}</span>
                </a>
              }
            />
            {/* The design's "scroll" button: to the end of the tiles' flight, then to Meet RepGet (hero-motion.tsx). */}
            <a className={c("rgx-scroll-hint")} href="#preview-workspace" data-hero-hint="">
              <span aria-hidden="true">↓&nbsp;&nbsp;</span>
              {t.scrollHint}
            </a>
          </div>
        </section>
        {children}
      </div>
    </div>
  );
}
