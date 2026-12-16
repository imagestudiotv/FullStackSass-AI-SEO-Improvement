import "server-only";

import type { Metadata } from "next";
import type { ReactNode } from "react";

import { loadEngageSummary } from "@/lib/club/engage-data";
import type { NetworkScreen } from "@/lib/club/network-screens";
import { screenIndexable } from "@/lib/club/screen-index";
import type { ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_SCREEN_COPY } from "@/lib/i18n/dec17-network-screens";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { NetworkShell } from "./shell";

/**
 * What the redesign's public screens share (16 Dec 2026 ticket): their
 * metadata in every language, and the frame with the page's head. A screen
 * that is not finished or has nothing on it yet says noindex
 * (lib/club/screen-index.ts; the sitemap reads the same rule).
 */

export async function screenMetadata(locale: Locale, screen: NetworkScreen): Promise<Metadata> {
  const copy = NETWORK_SCREEN_COPY[locale][screen];
  return {
    title: { absolute: copy.metaTitle },
    description: copy.metaDescription,
    ...publicPageMetadata(`/network/${screen}`, { locale }),
    ...((await screenIndexable(screen)) ? {} : { robots: { index: false, follow: true } }),
  };
}

export async function ScreenFrame({
  locale,
  screen,
  viewer,
  here,
  action,
  head = true,
  children,
}: {
  locale: Locale;
  screen: NetworkScreen;
  viewer: ClubViewer;
  /** This page's address with its query, for "sign in and come back". */
  here: string;
  /** Beside the heading ("Join the Network", "Post an opportunity"). */
  action?: ReactNode;
  /** False: the page draws its own heading. */
  head?: boolean;
  children: ReactNode;
}) {
  const copy = NETWORK_SCREEN_COPY[locale][screen];
  const engage = await loadEngageSummary(viewer);
  return (
    <NetworkShell locale={locale} viewer={viewer} active={screen} here={here} topics={[]} engage={engage}>
      {head ? (
        <div className="page-head n17-head">
          <div>
            <div className="eyebrow">{NETWORK_COPY[locale].network}</div>
            <h1>{copy.title}</h1>
            <p>{copy.subtitle}</p>
          </div>
          {action ?? null}
        </div>
      ) : null}
      {children}
    </NetworkShell>
  );
}
