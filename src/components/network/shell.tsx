import { Suspense, type ReactNode } from "react";

import type { ClubCard } from "@/lib/club/profiles";
import type { EngageSummary } from "@/lib/club/engage-data";
import { explorePeopleRanking, safeMemberRail, type MemberRail } from "@/lib/club/rail-data";
import type { ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { DEC12_NETWORK_COPY, type Dec12NetworkCopy } from "@/lib/i18n/dec12-s3";
import { NETWORK_COPY } from "@/lib/i18n/network";

import { memberView } from "./member-view-state";
import { MenuRow, NetworkRightColumn, RightExtras, ShellFixtures, SIGN_UP_HREF, signInHref, type RailMode } from "./network-frame";
// The paid side (docs/network.md "Monetisation"): the website-click counter.
import { ClickBeacon } from "./pay/click-beacon";

import "./engage.css";
import "./network.css";
import "./network-dec12.css";
import "./network-dec16.css";

export { SIGN_UP_HREF, signInHref };

/**
 * The Network's frame on its public pages (repget-network-rewards-edition.html,
 * its visitor and member views) inside the site's own header and footer:
 * for a visitor the join card on the left (12 Dec 2026: .rg-join); the page in the middle; the
 * Network menu and the rail's cards on the right (network-frame.tsx), in
 * the design's order (arrangeNetworkRails). A member has no left column
 * (the design's member layout) - their account is the menu's head.
 *
 * A signed-in member reaches these pages through the proxy's member view
 * (lib/club/member-view.ts): inside the dashboard, drawn like the app's
 * Network pages (network-app-frame.tsx: .rgn-in-app > .dashboard-main-area >
 * .member-layout), as the design's shell() does for a member.
 */

export type ActiveItem = "feed" | "explore" | "trending" | "profile" | "none" | "reputation" | "saved" | "notifications" | "verify" | "challenges";

/**
 * The visitor's join card in the left column (Daniel, 12 Dec 2026:
 * repget-network-sidebar-redesign-v3.html's .rg-join, 1:1; light and dark,
 * sticky on desktop, hidden on phones where the bottom bar has "Join free").
 */
export function JoinCard({ copy, next, titleId = "rg-join-title" }: { copy: Dec12NetworkCopy["join"]; next: string; titleId?: string }) {
  return (
    <section className="rg-join" aria-labelledby={titleId}>
      <div className="rg-join__top">
        <span className="rg-join__icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M19 8v6m-3-3h6" />
          </svg>
        </span>
        <span className="rg-join__eyebrow">{copy.eyebrow}</span>
      </div>
      <h2 id={titleId}>{copy.title}</h2>
      <p>{copy.body}</p>
      <div className="rg-join__url">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18" />
        </svg>
        <span>
          {copy.urlDomain}
          <strong>{copy.urlHandle}</strong>
        </span>
      </div>
      <a className="rg-join__cta" href={SIGN_UP_HREF}>
        {copy.cta}{" "}
        <span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 12h15m-6-6 6 6-6 6" />
          </svg>
        </span>
      </a>
      <div className="rg-join__assurance">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="m8 12 2.5 2.5L16 9" />
        </svg>
        <span>{copy.free}</span>
      </div>
      <div className="rg-join__signin">
        {copy.member} <a href={signInHref(next)}>{copy.signIn}</a>
      </div>
    </section>
  );
}

function railModeOf(active: ActiveItem): RailMode {
  if (active === "feed") return "feed";
  if (active === "trending") return "rail";
  return "plain";
}

type RightProps = { locale: Locale; viewer: ClubViewer; active: ActiveItem; here: string; topics: { topic: string; posts: number }[]; engage: EngageSummary | null; mode: RailMode };

/** The right column and the shell's fixtures, with or without the rail's data. */
function ShellRight({ locale, viewer, active, here, topics, engage, mode, rail, explore, placeholder = false }: RightProps & { rail: MemberRail | null; explore: ClubCard[]; placeholder?: boolean }) {
  return (
    <>
      <NetworkRightColumn
        locale={locale}
        viewer={viewer}
        rail={rail}
        engage={engage}
        active={active}
        extras={<RightExtras locale={locale} viewer={viewer} rail={rail} mode={mode} engage={engage} topics={topics} explore={explore} />}
      />
      <ShellFixtures locale={locale} viewer={viewer} rail={rail} here={here} overlays={!placeholder} />
    </>
  );
}

/** The same, once the member's rail (or the visitors' ranking) is read; streamed after the page. */
async function LoadedShellRight(props: RightProps) {
  const visitor = !props.viewer.signedIn;
  const [rail, explore] = await Promise.all([
    visitor ? Promise.resolve(null) : safeMemberRail(props.viewer),
    visitor && props.mode !== "plain" ? explorePeopleRanking(3) : Promise.resolve([] as ClubCard[]),
  ]);
  return <ShellRight {...props} rail={rail} explore={explore} />;
}

export function NetworkShell({
  locale,
  viewer,
  active,
  here,
  topics,
  children,
  engage,
  rail: mode,
}: {
  locale: Locale;
  viewer: ClubViewer;
  active: ActiveItem;
  /** This page's address, for "sign in and come back". */
  here: string;
  /** No longer read: the visitors' "Explore people" ranks by upvotes received on posts (lib/club/rail-data.ts). */
  ranking?: ClubCard[];
  topics: { topic: string; posts: number }[];
  children: ReactNode;
  /** Network wave 2: the member's unread notifications and today's streak (lib/club/engage-data.ts). */
  engage?: EngageSummary | null;
  /** Which rail cards (network-frame.tsx RailMode); by default from `active` (a post's page passes "rail"). */
  rail?: RailMode;
}) {
  const copy = NETWORK_COPY[locale];
  const visitor = !viewer.signedIn;
  const right: RightProps = { locale, viewer, active, here, topics, engage: engage ?? null, mode: mode ?? railModeOf(active) };
  const inApp = !visitor && memberView().inApp;
  const layout = (
    <div className={`layout ${visitor ? "visitor-layout" : "member-layout member-only"}`}>
      {visitor ? (
        <aside className="network-left" aria-label={copy.join.kicker}>
          <JoinCard copy={DEC12_NETWORK_COPY[locale].join} next={here} />
        </aside>
      ) : null}
      <main className="main" id="main" tabIndex={-1}>
        <MenuRow locale={locale} />
        {children}
      </main>
      <Suspense fallback={<ShellRight {...right} rail={null} explore={[]} placeholder />}>
        <LoadedShellRight {...right} />
      </Suspense>
    </div>
  );
  return (
    <div className={inApp ? "rgn rgn-in-app" : "rgn"} data-view={visitor ? "visitor" : "member"}>
      <ClickBeacon />
      {inApp ? <div className="dashboard-main-area">{layout}</div> : layout}
    </div>
  );
}
