import "server-only";

import { Fragment, type ReactNode } from "react";

import { loadEngageSummary } from "@/lib/club/engage-data";
import { safeMemberRail } from "@/lib/club/rail-data";
import { NO_SIDE_BOXES } from "@/lib/club/rankings";
import { loadViewer } from "@/lib/club/viewer";
import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { DEFAULT_LOCALE } from "@/lib/i18n/config";

import { MenuRow, NetworkRightColumn, RightExtras, ShellFixtures } from "./network-frame";

/**
 * The Network's frame on the signed-in app pages (/network/messages,
 * notifications, saved, reputation, analytics, promote, verify, pro,
 * credits, challenges, link, showcase, profile), inside the dashboard: the
 * design's member view (shell: .dashboard-main-area > .member-layout) - the
 * page, and beside it the Network menu with the member's account button
 * and Network Pro panel, then "Your brand in the ranking", "Invite
 * friends", "Your visibility" and "Your reputation" (arrangeNetworkRails for
 * a page without its own right column); the phone's bottom bar, the
 * back-to-top button and the shell's modals (?offer=pro, ?invite=1, ?join=1).
 * The menu lights its item from the address.
 */
export async function NetworkAppFrame({ children }: { children: ReactNode }) {
  const viewer = await loadViewer();
  const [locale, rail, engage] = await Promise.all([
    viewer.userId ? resolveAppLocale(viewer.userId).catch(() => DEFAULT_LOCALE) : Promise.resolve(DEFAULT_LOCALE),
    safeMemberRail(viewer),
    loadEngageSummary(viewer),
  ]);
  return (
    <div className="rgn rgn-in-app" data-view="member">
      <div className="dashboard-main-area">
        <div className="layout member-layout">
          <main className="main" id="main" tabIndex={-1}>
            <MenuRow locale={locale} />
            {/* As in shell.tsx: after a switch of profile the page starts afresh. */}
            <Fragment key={viewer.acting?.id ?? "none"}>{children}</Fragment>
          </main>
          <NetworkRightColumn
            locale={locale}
            viewer={viewer}
            rail={rail}
            engage={engage}
            extras={<RightExtras locale={locale} viewer={viewer} rail={rail} mode="plain" engage={engage} topics={[]} boxes={NO_SIDE_BOXES} />}
          />
        </div>
      </div>
      <ShellFixtures locale={locale} viewer={viewer} rail={rail} here="/network" />
    </div>
  );
}
