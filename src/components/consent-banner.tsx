"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { adsenseConfig } from "@/lib/ads/adsense-config";
import { onConsentChange, onConsentSettingsOpen, openConsentSettings, readAnswer, readConsent, saveConsent, setConsentRegion, type Consent } from "@/lib/consent";
import { CONSENT_REGION_STORAGE_KEY, consentNoticeRegionOnly, noticeVisible, type NoticeRegion } from "@/lib/consent-region";
import {
  cleanReferrer,
  consentMode,
  forgetGoogleAnalytics,
  googleTags,
  pauseGoogleAnalytics,
  startGoogleTags,
  tagsAllowed,
  trackGooglePage,
} from "@/lib/google-analytics";
import type { SiteFrameWords } from "@/lib/i18n/frame/site-frame";
import { splitLocale, type Locale } from "@/lib/i18n/config";
import type { Messages } from "@/lib/i18n/messages";
import { forgetMetaPixel, metaPixelId, trackMetaPage } from "@/lib/meta-pixel";
import { cn } from "@/lib/utils";

const TAGS = googleTags();
const GA_ID = TAGS.ga;
const META_ID = metaPixelId();
/**
 * The blog's AdSense units (components/ads/article-ads.tsx), which load only
 * after Accept: the banner then says so (Daniel, 2026-11-20). Spelled out, so
 * the NEXT_PUBLIC_ values are inlined in the browser bundle.
 */
const ADS = adsenseConfig({ NEXT_PUBLIC_ADSENSE_CLIENT: process.env.NEXT_PUBLIC_ADSENSE_CLIENT }).client !== null;
/** Whether there is anything to ask about: GA, a Tag Manager container, the Meta Pixel, the blog's ads. Without any, "Cookie settings" says so. */
const ASKS = Boolean(TAGS.ga || TAGS.gtm || META_ID || ADS);
const MODE = consentMode();
/** Only in the EU, the EEA, the UK and Switzerland (lib/consent-region.ts); off unless NEXT_PUBLIC_CONSENT_NOTICE_REGION=eu. */
const REGION_ONLY = consentNoticeRegionOnly(process.env.NEXT_PUBLIC_CONSENT_NOTICE_REGION);

/** The question and answers (messages.ts `consent`), and the compact bar's one-sentence first layer when the caller has it. */
type Copy = Messages["consent"] & Partial<SiteFrameWords["cookies"]>;

/** Whether this visitor is asked, once per visit: from the session, else /api/consent-region. Any failure asks. */
async function lookUpRegion(): Promise<"ask" | "skip"> {
  try {
    const saved = window.sessionStorage.getItem(CONSENT_REGION_STORAGE_KEY);
    if (saved === "ask" || saved === "skip") return saved;
  } catch {
    // Storage refused: ask the server.
  }
  try {
    const response = await fetch("/api/consent-region", { cache: "no-store" });
    const body: unknown = response.ok ? await response.json() : null;
    const region: "ask" | "skip" = body && typeof body === "object" && (body as { ask?: unknown }).ask === false ? "skip" : "ask";
    try {
      window.sessionStorage.setItem(CONSENT_REGION_STORAGE_KEY, region);
    } catch {
      // Asked again on the next page.
    }
    return region;
  } catch {
    return "ask";
  }
}

/** The server cannot know the answer; "unknown" until the browser has read it. */
const UNKNOWN = "unknown" as const;
const serverSnapshot = () => UNKNOWN;

/**
 * The cookie notice, and the Google tags it controls (lib/google-analytics.ts):
 * Google Analytics, and the Tag Manager container for Google Ads when the
 * deployment has one, under Consent Mode v2.
 *
 * Mounted on the public pages and on sign-in/sign-up only - the marketing
 * shell and the auth layout - and that is the whole of where GA counts:
 * leaving those pages unmounts this and silences GA, so the signed-in app
 * (whose page titles name customers' articles) and the admin area are never
 * sent to Google, even by a visitor who accepted.
 *
 * Asks nothing, and loads nothing, without NEXT_PUBLIC_GA4_MEASUREMENT_ID or
 * NEXT_PUBLIC_GTM_ID; "Cookie settings" then opens the same panel, saying there
 * is nothing to choose, and no answer is stored that could later be read as
 * consent to tags nobody was asked about. It renders nothing before the browser
 * has read the stored answer, so the server's HTML and the first paint never
 * include it. Accept and Decline carry equal weight; either one closes the
 * banner, and "Cookie settings" (footer, privacy page) opens it again. In
 * advanced consent mode the tags also run, cookieless, while the banner waits
 * for an answer.
 *
 * A compact bar along the bottom of the screen since 2026-12-08 (client: "the
 * big cookie box gone"): one sentence on who sets cookies and why, the
 * privacy policy, Decline and Accept. It cannot go altogether - Google
 * Analytics, Google Ads, the Meta Pixel and AdSense need the question first in
 * the EU. With NEXT_PUBLIC_CONSENT_NOTICE_REGION=eu it shows only to visitors
 * in the EU/EEA, the UK and Switzerland (lib/consent-region.ts); elsewhere it
 * is not shown and consent is granted by default (owner's "option B",
 * 2026-12-09): the tags, the pixel and the ads run as after Accept, Consent
 * Mode is told "granted", and no answer is stored. "Cookie settings" still
 * opens it there, and a Decline then is stored and wins. An unknown country
 * is asked, as everywhere with the flag off.
 *
 * The words come from the server as props (`copy`) - never import
 * messages.ts here (lib/i18n/site-chrome.ts explains why). The public pages
 * pass every language and the address picks one; sign-in passes the one it
 * chose from the browser's languages, with `locale`.
 */
export function ConsentBanner({
  copy,
  locale,
  clearOfForm = false,
}: {
  copy: Partial<Record<Locale, Copy>>;
  locale?: Locale;
  /** On sign-in and sign-up: at the right on wide screens, where the form is not (the form's column keeps room for it below). */
  clearOfForm?: boolean;
}) {
  const pathname = usePathname();
  const t = copy[locale ?? splitLocale(pathname).locale] ?? copy.en;
  // The visitor's own answer decides whether to ask; what the tags follow may also be the region default (lib/consent.ts).
  const answer = useSyncExternalStore(onConsentChange, readAnswer, serverSnapshot);
  const consent = useSyncExternalStore(onConsentChange, readConsent, serverSnapshot);
  const [reopened, setReopened] = useState(false);
  const [region, setRegion] = useState<NoticeRegion>(REGION_ONLY ? "pending" : "ask");
  const visible = noticeVisible({ hasWords: Boolean(t), reopened, asks: ASKS, consent: answer, region });

  // Where the visitor is, only while it matters: the region rule is on and there is no answer yet.
  const needsRegion = REGION_ONLY && ASKS && answer === null && region === "pending";
  useEffect(() => {
    if (!needsRegion) return;
    let cancelled = false;
    void lookUpRegion().then((found) => {
      // Outside the countries asked this grants the default, for every listener on the page (not stored as an answer).
      setConsentRegion(found);
      if (!cancelled) setRegion(found);
    });
    return () => {
      cancelled = true;
    };
  }, [needsRegion]);

  const panel = useRef<HTMLElement>(null);
  /** Where focus was when "Cookie settings" was pressed, to return it there. */
  const opener = useRef<HTMLElement | null>(null);
  const focusOnOpen = useRef(false);
  /** Accepted on this page: load GA now rather than when the browser is idle. */
  const justAccepted = useRef(false);
  /** The last page reported, as the next one's referrer. */
  const previous = useRef<string | null>(null);

  useEffect(
    () =>
      onConsentSettingsOpen(() => {
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        focusOnOpen.current = true;
        setReopened(true);
      }),
    [],
  );

  useEffect(() => {
    if (!visible) return;
    if (focusOnOpen.current) {
      focusOnOpen.current = false;
      panel.current?.querySelector("button")?.focus();
    }
    // Phones: the chat bubble would sit on the buttons (globals.css).
    document.documentElement.setAttribute("data-consent-open", "");
    return () => document.documentElement.removeAttribute("data-consent-open");
  }, [visible]);

  // The tags follow the answer, page by page, and GA falls silent when this unmounts.
  useEffect(() => {
    if (consent === UNKNOWN || !tagsAllowed(consent, MODE)) return;
    startGoogleTags(TAGS, { granted: consent === "granted", soon: justAccepted.current });
    if (!GA_ID) return;
    // After the commit, so document.title is the new page's.
    const timer = window.setTimeout(() => {
      const referrer = previous.current ?? cleanReferrer(document.referrer, window.location.origin);
      previous.current = trackGooglePage(GA_ID, { href: window.location.href, referrer, title: document.title }) ?? previous.current;
    }, 0);
    return () => {
      window.clearTimeout(timer);
      pauseGoogleAnalytics(GA_ID, true);
    };
  }, [consent, pathname]);

  // The Meta Pixel: after Accept only, whatever the consent mode, and only on a page safe to report (lib/meta-pixel.ts).
  useEffect(() => {
    if (!META_ID || consent !== "granted") return;
    const timer = window.setTimeout(() => {
      trackMetaPage(META_ID, { href: window.location.href, referrer: document.referrer }, { soon: justAccepted.current });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [consent, pathname]);

  if (!visible || !t) return null;

  const close = () => {
    setReopened(false);
    opener.current?.focus();
    opener.current = null;
  };

  const choose = (value: Consent) => {
    if (value === "granted") justAccepted.current = true;
    else {
      forgetGoogleAnalytics(GA_ID);
      forgetMetaPixel();
    }
    setReopened(false);
    saveConsent(value);
    opener.current?.focus();
    opener.current = null;
  };

  const message = ASKS ? (META_ID ? (t.shortWithMeta ?? t.messageWithMeta) : (t.short ?? t.message)) : t.nothingToChoose;
  const ads = ADS ? (t.adsShort ?? t.ads) : null;

  return (
    <section
      ref={panel}
      aria-label={t.label}
      className={cn(
        "fixed inset-x-0 bottom-0 z-50 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] text-[13px] leading-snug text-foreground shadow-[0_-6px_24px_rgba(20,16,10,0.07)] backdrop-blur",
        clearOfForm && "lg:left-1/2",
      )}
    >
      {/* Room at the right on wider screens for the support button (components/support-panel.tsx); phones hide it while this is open. */}
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:gap-4 sm:pr-24">
        <p className="min-w-0 flex-1 text-muted-foreground">
          {message}
          {ads ? ` ${ads}` : null}{" "}
          <Link prefetch={false} href="/privacy" className="font-medium text-foreground underline underline-offset-4 hover:no-underline">
            {t.privacy}
          </Link>
        </p>
        {ASKS ? (
          /* Same size and style, so neither answer is the easier one to give. */
          <div className="grid shrink-0 grid-cols-2 gap-2">
            <Button type="button" variant="outline" size="sm" className="h-9 px-4" onClick={() => choose("denied")}>
              {t.decline}
            </Button>
            <Button type="button" variant="outline" size="sm" className="h-9 px-4" onClick={() => choose("granted")}>
              {t.accept}
            </Button>
          </div>
        ) : (
          <Button type="button" variant="outline" size="sm" className="h-9 shrink-0 px-4" onClick={close}>
            {t.close}
          </Button>
        )}
      </div>
    </section>
  );
}

/** Opens the banner again, or, with no Google tag configured, the panel saying there is nothing to choose. */
export function CookieSettingsButton({ label, className }: { label: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={openConsentSettings}
      className={cn("rounded text-left outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}
    >
      {label}
    </button>
  );
}
