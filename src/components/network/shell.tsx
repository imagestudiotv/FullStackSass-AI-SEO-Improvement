import Image from "next/image";
import { Suspense, type ReactNode } from "react";

import type { ClubCard } from "@/lib/club/profiles";
import type { EngageSummary } from "@/lib/club/engage-data";
import { explorePeopleRanking, safeMemberRail, type MemberRail } from "@/lib/club/rail-data";
import type { ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_COPY, type NetworkCopy } from "@/lib/i18n/network";

import { EngageIcon } from "./engage-icon";
import { Icon } from "./icon";
import { memberView } from "./member-view-state";
import { MenuRow, NetworkRightColumn, RightExtras, ShellFixtures, SIGN_UP_HREF, signInHref, type RailMode } from "./network-frame";
// The paid side (docs/network.md "Monetisation"): the website-click counter.
import { ClickBeacon } from "./pay/click-beacon";

import "./engage.css";
import "./network.css";

export { SIGN_UP_HREF, signInHref };

/**
 * The Network's frame on its public pages (repget-network-rewards-edition.html,
 * its visitor and member views) inside the site's own header and footer:
 * for a visitor the join panel on the left; the page in the middle; the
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

function RegistrationPanel({ copy, next }: { copy: NetworkCopy["join"]; next: string }) {
  const icons = ["globe", "handshake", "award"] as const;
  return (
    <section className="registration-panel" aria-labelledby="join-network-heading">
      <div className="registration-copy">
        <div className="join-kicker">
          <span className="join-dot" /> {copy.kicker}
        </div>
        <h2 id="join-network-heading">
          <span className="join-line">{copy.titleLine}</span> <em>{copy.titleEm}</em>
        </h2>
        <p>{copy.body}</p>
        <div className="join-actions">
          <a className="join-primary" href={SIGN_UP_HREF}>
            {copy.cta} <Icon name="arrow" className="sm" />
          </a>
          <div className="join-free-note">
            <Icon name="checkcircle" className="sm" /> {copy.free}
          </div>
          <a className="join-secondary" href={signInHref(next)}>
            {copy.member} <b>{copy.signIn}</b>
          </a>
        </div>
      </div>
      <div className="join-benefits">
        {copy.benefits.map((benefit, index) => (
          <div key={benefit.title}>
            <span className="join-benefit-icon">
              <EngageIcon name={icons[index] ?? "award"} className="sm" />
            </span>
            <span>
              <b>{benefit.title}</b>
              <small>{benefit.text}</small>
            </span>
          </div>
        ))}
      </div>
      <div className="join-art refined-join-art">
        <div className="join-profile-preview">
          <span className="join-profile-avatar">
            <Icon name="user" className="sm" />
          </span>
          <span>
            <b>{copy.previewTitle}</b>
            <small>
              <span className="join-domain">repget.com/</span>
              {copy.previewHandle}
            </small>
          </span>
          <span className="join-profile-star">
            <EngageIcon name="sparkle" className="sm" />
          </span>
        </div>
        <div className="join-mascots" aria-label={copy.mascots}>
          <Image src="/images/network/gecko.webp" alt={copy.gecko} width={142} height={142} />
          <Image src="/images/network/owl.webp" alt={copy.owl} width={112} height={112} />
        </div>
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
          <RegistrationPanel copy={copy.join} next={here} />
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
