import { Fragment, Suspense, type ReactNode } from "react";

import type { ClubCard } from "@/lib/club/profiles";
import type { EngageSummary } from "@/lib/club/engage-data";
import type { NetworkScreen } from "@/lib/club/network-screens";
import { safeMemberRail, type MemberRail } from "@/lib/club/rail-data";
import { loadSideBoxes, NO_SIDE_BOXES, type SideBoxes } from "@/lib/club/rankings";
import type { ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";

import { GrowPanel, JoinPanel } from "./join-panel";
import { memberView } from "./member-view-state";
import { MenuRow, NetworkRightColumn, RightExtras, ShellFixtures, SIGN_UP_HREF, signInHref, type RailMode } from "./network-frame";
// The paid side (docs/network.md "Monetisation"): the website-click counter.
import { ClickBeacon } from "./pay/click-beacon";

import "./engage.css";
import "./network.css";
import "./network-dec12.css";
import "./network-dec16.css";
import "./network-dec17.css";

export { SIGN_UP_HREF, signInHref };

/**
 * The Network's frame on its public pages (repget-network-rewards-edition.html,
 * its visitor and member views) inside the site's own header and footer:
 * for a visitor the invitation and "Grow beyond the Network" on the left
 * (join-panel.tsx, 16 Dec 2026 design); the page in the middle; the Network
 * menu, the member's cards and the redesign's boxes on the right
 * (network-frame.tsx, side-boxes.tsx). A member has no left column
 * (the design's member layout) - their account is the menu's head.
 *
 * A signed-in member reaches these pages through the proxy's member view
 * (lib/club/member-view.ts): inside the dashboard, drawn like the app's
 * Network pages (network-app-frame.tsx: .rgn-in-app > .dashboard-main-area >
 * .member-layout), as the design's shell() does for a member.
 */

export type ActiveItem = NetworkScreen | "feed" | "explore" | "trending" | "profile" | "none" | "reputation" | "saved" | "notifications" | "verify" | "challenges" | "impact";

function railModeOf(active: ActiveItem): RailMode {
  if (active === "feed") return "feed";
  if (active === "trending") return "rail";
  return "screen";
}

type RightProps = { locale: Locale; viewer: ClubViewer; active: ActiveItem; here: string; topics: { topic: string; posts: number }[]; engage: EngageSummary | null; mode: RailMode };

/** The right column and the shell's fixtures, with or without the rail's data. */
function ShellRight({ locale, viewer, active, here, topics, engage, mode, rail, boxes, placeholder = false }: RightProps & { rail: MemberRail | null; boxes: SideBoxes; placeholder?: boolean }) {
  return (
    <>
      <NetworkRightColumn
        locale={locale}
        viewer={viewer}
        rail={rail}
        engage={engage}
        active={active}
        extras={<RightExtras locale={locale} viewer={viewer} rail={rail} mode={mode} engage={engage} topics={topics} boxes={boxes} />}
      />
      <ShellFixtures locale={locale} viewer={viewer} rail={rail} here={here} overlays={!placeholder} />
    </>
  );
}

/** The same, once the member's rail and the boxes are read; streamed after the page. */
async function LoadedShellRight(props: RightProps) {
  const [rail, boxes] = await Promise.all([
    props.viewer.signedIn ? safeMemberRail(props.viewer) : Promise.resolve(null),
    props.mode === "plain" ? Promise.resolve(NO_SIDE_BOXES) : loadSideBoxes(props.viewer.acting ? [props.viewer.acting.id] : []),
  ]);
  return <ShellRight {...props} rail={rail} boxes={boxes} />;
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
  /** No longer read: the right column's boxes read their own (lib/club/rankings.ts loadSideBoxes). */
  ranking?: ClubCard[];
  topics: { topic: string; posts: number }[];
  children: ReactNode;
  /** Network wave 2: the member's unread notifications and today's streak (lib/club/engage-data.ts). */
  engage?: EngageSummary | null;
  /** Which rail cards (network-frame.tsx RailMode); by default from `active` (a post's page passes "rail"). */
  rail?: RailMode;
}) {
  const visitor = !viewer.signedIn;
  const right: RightProps = { locale, viewer, active, here, topics, engage: engage ?? null, mode: mode ?? railModeOf(active) };
  const inApp = !visitor && memberView().inApp;
  const layout = (
    <div className={`layout ${visitor ? "visitor-layout" : "member-layout member-only"}`}>
      {visitor ? (
        <aside className="network-left" aria-label={DEC17_NETWORK_COPY[locale].menu.guestJoin}>
          <JoinPanel locale={locale} signUpHref={SIGN_UP_HREF} />
          <GrowPanel locale={locale} />
        </aside>
      ) : null}
      <main className="main" id="main" tabIndex={-1}>
        <MenuRow locale={locale} />
        {/* Every mark on the page is the acting profile's: after a switch the page starts afresh. */}
        <Fragment key={viewer.acting?.id ?? "none"}>{children}</Fragment>
      </main>
      <Suspense fallback={<ShellRight {...right} rail={null} boxes={NO_SIDE_BOXES} placeholder />}>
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
