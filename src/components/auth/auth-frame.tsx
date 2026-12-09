"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useSearchParams, useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

import { isNetworkSource } from "@/lib/auth/new-user";

import styles from "./sign-in-compact.module.css";

/**
 * The frame of sign-in and sign-up: which page decides the layout, and where
 * the visitor came from decides the panel.
 *
 * - Sign-in: the compact design (2026-12-08, repget-sign-in-compact.html):
 *   "Back to RepGet", the form at 44%, the cream poster at 56%, a strip under
 *   the form below 900px.
 * - Sign-up: the form and the gecko-and-owl panel (2026-11-15), as before.
 * - Either one from the Network (?source=network): the same scene with the
 *   Network's words (repget-network-step1-signup.html), shown under the form
 *   on a phone.
 *
 * Asked here rather than in the layout because the layout does not re-render
 * when moving between the two pages, and a server component cannot see which
 * one is open. Every panel arrives already rendered, so switching draws
 * nothing late and the form beside it does not move.
 */
export function AuthFrame({
  lang,
  consent,
  logo,
  compactLogo,
  brandHome,
  back,
  signInLabel,
  poster,
  strip,
  signUpPanel,
  networkPanel,
  children,
}: {
  lang: string;
  consent: ReactNode;
  logo: ReactNode;
  compactLogo: ReactNode;
  brandHome: string;
  back: string;
  signInLabel: string;
  poster: ReactNode;
  strip: ReactNode;
  signUpPanel: ReactNode;
  networkPanel: ReactNode;
  children: ReactNode;
}) {
  const segment = useSelectedLayoutSegment();
  const network = isNetworkSource(useSearchParams().get("source"));

  if (segment === "sign-in") {
    return (
      <div lang={lang} className={styles.page}>
        {consent}
        <section className={styles.auth} aria-label={signInLabel}>
          <Link className={styles.homeLink} href="/">
            <ArrowLeft size={15} strokeWidth={1.7} aria-hidden="true" />
            {back}
          </Link>
          <div className={styles.authInner}>
            {/* The mark links home: a logo that goes nowhere is a dead end on a page with no nav. */}
            <Link href="/" aria-label={brandHome} className={styles.logo}>
              {compactLogo}
            </Link>
            {children}
            {network ? null : strip}
          </div>
        </section>
        {network ? networkPanel : poster}
      </div>
    );
  }

  return (
    // That language declared for the page (its root layout's <html> says "en": the address cannot say).
    <div lang={lang} className="grid min-h-svh lg:grid-cols-2">
      {/*
        The analytics cookie banner: sign-in and sign-up count as public pages
        (components/consent-banner.tsx). First, so it is read before the form.
      */}
      {consent}
      {/*
        Form side.

        NOT `justify-center`: centred flex content that overflows is pushed
        out past the container's START edge, where it cannot be scrolled back
        to (the logo sat at -25px on a 700px laptop). `my-auto` on the inner
        block centres it the safe way.

        Not its own scroll container either: Next scrolls the WINDOW to the
        top on navigation, and a column scrolling by itself kept the logo and
        heading scrolled off when moving between sign-in and sign-up.
      */}
      <div
        id="auth-form-column"
        // Below lg the cookie banner lies over the foot of this column: room to scroll "Create account" clear of it.
        className="flex flex-col px-6 py-12 in-data-consent-open:max-lg:pb-64 sm:px-12 lg:px-16"
      >
        <div className="mx-auto my-auto w-full max-w-sm">
          {/* The mark links home: a logo that goes nowhere is a dead end on a page with no nav. */}
          <Link href="/" aria-label={brandHome} className="mb-10 inline-flex">
            {logo}
          </Link>

          {children}
        </div>
      </div>

      {network ? networkPanel : signUpPanel}
    </div>
  );
}
