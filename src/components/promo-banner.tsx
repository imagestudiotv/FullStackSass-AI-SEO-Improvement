"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";

import { localePath, splitLocale } from "@/lib/i18n/config";
import {
  BANNER_ONE_LINE,
  BANNER_WORDS,
  countdownParts,
  splitPrices,
  type BannerCopy,
  type BannerTone,
  type BannerWords,
  type LiveBanner,
} from "@/lib/promo-banner/banner";
import { closePromo, promoClosedCss } from "@/lib/promo-banner/closed";

import styles from "./promo-banner.module.css";

/**
 * The bar under the public site's menu: the administrator's offer, a
 * countdown when they set an end, and a button to pricing. Written in
 * Admin -> Site banner (lib/promo-banner/banner.ts for the rules).
 *
 * The 2026-12-16 homepage design (repget-homepage-hero-only.html, its
 * `.rg-promo`): below the menu instead of above it, the label in an orange
 * pill, prices in bold, the countdown in four boxes, a white button - the only
 * link of the bar - and a ×. The button scrolls to the pricing section on the
 * homepage and opens /pricing elsewhere; the × closes the bar for good in this
 * browser (lib/promo-banner/closed.ts), until the administrator saves a
 * different offer (2026-12-08).
 *
 * A client component for the same reason as the header: only the address
 * says which language the visitor reads (marketing-nav.tsx). The server sends
 * every language's words, already resolved.
 *
 * The countdown's numbers show "--" until the browser takes over, so the
 * prebuilt HTML (made hours earlier) never disagrees with the visitor's clock
 * and the bar keeps its size. When it reaches zero the bar goes away; the
 * server stops sending it once the end has passed.
 */
export function PromoBanner({ banner }: { banner: LiveBanner | null }) {
  const { locale, path } = splitLocale(usePathname());
  const [closed, setClosed] = useState(false);
  if (!banner || closed) return null;
  const words = banner.copy[locale];
  return (
    <PromoBannerView
      id={banner.id}
      tone={banner.tone}
      endsAt={banner.endsAt}
      words={words}
      own={BANNER_WORDS[words.lang]}
      name={BANNER_WORDS[locale].region}
      href={promoHref(locale, path)}
      closeLabel={BANNER_WORDS[locale].close}
      onClose={() => {
        closePromo(banner.id);
        setClosed(true);
      }}
      // English words on a /de page are read as English.
      lang={words.lang === locale ? undefined : words.lang}
    />
  );
}

/** Where the button goes: the homepage's own pricing section there, the pricing page everywhere else. */
export function promoHref(locale: Parameters<typeof localePath>[0], path: string): string {
  return path === "/" ? PRICING_SECTION : localePath(locale, "/pricing");
}

/** The homepage's pricing section (app/(marketing)/_home/sections/pricing.tsx). */
export const PRICING_SECTION = "#pricing";

/** Scrolls to the section in place, smoothly unless the visitor asked for less motion; the address gets the section's hash. */
function scrollToSection(event: MouseEvent<HTMLAnchorElement>) {
  const target = document.getElementById(PRICING_SECTION.slice(1));
  if (!target || event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
  event.preventDefault();
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  window.history.pushState(window.history.state, "", PRICING_SECTION);
}

/** The bar itself; also the admin form's preview, which passes no link and no ×, and keeps it at zero. */
export function PromoBannerView({
  id,
  tone,
  endsAt,
  words,
  own,
  name,
  href,
  hideWhenOver = true,
  lang,
  closeLabel,
  onClose,
}: {
  /** The offer's id (LiveBanner.id): hides the bar before the first paint once closed. */
  id?: string;
  tone: BannerTone;
  endsAt: string | null;
  words: BannerCopy;
  /** The bar's own words ("Ends in", the countdown's units), in the language of `words`. */
  own: Pick<BannerWords, "ends" | "units">;
  /** The bar's name for screen readers, in the page's language. */
  name?: string;
  /** null: no link (the preview). A "#section" link scrolls on the same page. */
  href: string | null;
  hideWhenOver?: boolean;
  /** The words' language, when it is not the page's. */
  lang?: string;
  /** The ×'s name for screen readers; no × without onClose. */
  closeLabel?: string;
  onClose?: () => void;
}) {
  const parsed = endsAt ? Date.parse(endsAt) : NaN;
  const end = Number.isNaN(parsed) ? null : parsed;
  const now = useNow(end !== null);
  const left = end !== null && now !== null ? end - now : null;
  if (hideWhenOver && left !== null && left <= 0) return null;

  const button = (
    <>
      {words.linkText}
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M5 12h14m-6-6 6 6-6 6" />
      </svg>
    </>
  );
  const css = id ? promoClosedCss(id, "[data-promo-bar]") : "";
  return (
    <aside className={styles.bar} data-tone={tone} data-promo-bar="" aria-label={name}>
      {/* Hides this offer's bar on every page once closed, before React has started (lib/promo-banner/closed.ts). */}
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      <div
        className={styles.inner}
        data-timer={end !== null ? "" : undefined}
        data-long={words.label.length + words.message.length > BANNER_ONE_LINE ? "" : undefined}
      >
        <div className={styles.offer} lang={lang}>
          {words.label ? <span className={styles.label}>{words.label}</span> : null}
          <span className={styles.price}>{splitPrices(words.message).map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part))}</span>
        </div>
        {end !== null ? (
          // Numbers that change every second are noise to a screen reader; the words say the offer.
          <div className={styles.timer} lang={lang} aria-hidden="true">
            <span className={styles.ends}>{own.ends}</span>
            {own.units.map((unit, index) => (
              <span key={unit} className={styles.unit}>
                <b>{left === null ? "--" : String(countdownParts(left)[index]).padStart(2, "0")}</b>
                <small>{unit}</small>
              </span>
            ))}
          </div>
        ) : null}
        <div className={styles.actions}>
          {href === null ? (
            <span className={styles.cta} lang={lang}>
              {button}
            </span>
          ) : href.startsWith("#") ? (
            <a href={href} className={styles.cta} lang={lang} onClick={scrollToSection}>
              {button}
            </a>
          ) : (
            <Link prefetch={false} href={href} className={styles.cta} lang={lang}>
              {button}
            </Link>
          )}
          {onClose ? (
            <button type="button" className={styles.close} aria-label={closeLabel} onClick={onClose}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                <path d="m6 6 12 12M18 6 6 18" />
              </svg>
            </button>
          ) : null}
        </div>
      </div>
    </aside>
  );
}

/** The time, every second, once in the browser; null on the server and before the first tick. */
function useNow(active: boolean): number | null {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(Date.now());
    const first = setTimeout(tick, 0);
    const timer = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [active]);
  return active ? now : null;
}
