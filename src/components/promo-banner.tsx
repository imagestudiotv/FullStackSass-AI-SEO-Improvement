"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type MouseEvent } from "react";

import { localePath, splitLocale } from "@/lib/i18n/config";
import { BANNER_WORDS, countdownParts, type BannerCopy, type BannerTone, type LiveBanner } from "@/lib/promo-banner/banner";
import { closePromo, promoClosedCss } from "@/lib/promo-banner/closed";

import styles from "./promo-banner.module.css";

/**
 * The bar above the public site's header (client, 2026-11-11, after
 * nxgntools.com's): the administrator's offer, a countdown when they set an
 * end, and a link to pricing. Written in Admin -> Site banner
 * (lib/promo-banner/banner.ts for the rules).
 *
 * The 2026-12-08 homepage design (repget-step-34-graphite-backlink.html): the
 * graphite colour (the "graphite" tone), "See pricing" on the homepage
 * scrolls to its pricing section instead of opening /pricing, and a × closes
 * the bar for good in this browser (lib/promo-banner/closed.ts) - until the
 * administrator saves a different offer.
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
      units={BANNER_WORDS[words.lang].units}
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

/** Where "See pricing" goes: the homepage's own pricing section there, the pricing page everywhere else. */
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
  units,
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
  units: readonly [string, string, string, string];
  /** null: a plain bar, not a link (the preview). A "#section" link scrolls on the same page. */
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

  /*
    Two groups - the offer, then the countdown and the link - so a bar too
    long for one line breaks between them, never inside the countdown, and no
    separator is left hanging at the end of a line (the one between the
    groups shows on wide screens only, phones show none;
    promo-banner.module.css). No countdown without an end date: the
    administrator's choice (the design has none).
  */
  const content = (
    <>
      <span className={styles.group}>
        {words.label ? <strong className={styles.label}>{words.label}</strong> : null}
        {words.label ? <Dot /> : null}
        <span>{words.message}</span>
      </span>
      <Dot between />
      <span className={`${styles.group} ${styles.action}`}>
        {end !== null ? (
          <>
            {/* Numbers that change every second are noise to a screen reader; the words say the offer. */}
            <span className={styles.count} aria-hidden="true">
              {units.map((unit, index) => {
                const value = left === null ? null : countdownParts(left)[index];
                return (
                  <Unit key={unit} value={value === null ? "--" : index === 0 ? String(value) : String(value).padStart(2, "0")} unit={unit} />
                );
              })}
            </span>
            <Dot />
          </>
        ) : null}
        <span className={styles.link}>{words.linkText}</span>
      </span>
    </>
  );

  const css = id ? promoClosedCss(id, "[data-promo-bar]") : "";
  return (
    <div className={styles.bar} data-tone={tone} data-promo-bar="" lang={lang}>
      {/* Hides this offer's bar on every page once closed, before React has started (lib/promo-banner/closed.ts). */}
      {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      {href === null ? (
        <div className={styles.inner}>{content}</div>
      ) : href.startsWith("#") ? (
        <a href={href} className={styles.inner} onClick={scrollToSection}>
          {content}
        </a>
      ) : (
        <Link prefetch={false} href={href} className={styles.inner}>
          {content}
        </Link>
      )}
      {onClose ? (
        <button type="button" className={styles.close} aria-label={closeLabel} onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      ) : null}
    </div>
  );
}

function Dot({ between = false }: { between?: boolean }) {
  return (
    <span className={between ? `${styles.dot} ${styles.between}` : styles.dot} aria-hidden="true">
      ·
    </span>
  );
}

function Unit({ value, unit }: { value: string; unit: string }) {
  return (
    <span className={styles.unit}>
      {value}
      <small>{unit}</small>
    </span>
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
