import Link from "next/link";
import type { ReactNode } from "react";

import { PointsBox } from "@/components/points/points-box";
import { ENGAGE_PATHS } from "@/lib/club/engage-config";
import type { EngageSummary } from "@/lib/club/engage-data";
import { EDIT_PROFILE_PATH, explorePath, feedPath, meetPath, MESSAGES_PATH, networkSearchPath, opportunitiesPath, profilePath, rankingsPath } from "@/lib/club/links";
import { screenReady } from "@/lib/club/network-screens";
import { CLUB_PRODUCTS, CREDITS_PATH, formatEuro, PRO_MONTHLY_CREDITS, PRO_PATH } from "@/lib/club/pay-config";
import type { MemberRail } from "@/lib/club/rail-data";
import type { SideBoxes } from "@/lib/club/rankings";
import { proPrices } from "@/lib/club/shell-rules";
import type { ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { DEC12_NETWORK_COPY } from "@/lib/i18n/dec12-s3";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";
import { format } from "@/lib/i18n/format";
import { ENGAGE_COPY, NETWORK_COPY, NETWORK_PAY_COPY } from "@/lib/i18n/network";
import { IMPACT_COPY } from "@/lib/i18n/impact";
import { NETWORK_DEC8_COPY } from "@/lib/i18n/network-dec8";
import { SHELL_COPY, type ShellCopy } from "@/lib/i18n/network-shell";
import { impactListPath } from "@/lib/impact/links";

import { Icon } from "./icon";
import { ShellIcon } from "./shell-icon";
import { MenuTrigger, NetworkMenu, type MenuGroup, type MenuMember } from "./menu";
import { payMenuItems } from "./pay/menu-group";
import { RankTag } from "./rank";
import { BrandRankingCard, RightNote, RpSummaryCard, TrendingCard, YourVisibilityCard } from "./rail-cards";
import { InviteFriendsPanel } from "./invite-panel";
import { NetworkOverlays, type OverlayProps } from "./shell-modals";
import { SideBoxesColumn } from "./side-boxes";
import { BackToTop, MobileNav, OpenModalButton, PhoneSearchLink } from "./shell-widgets";

import "./engage.css";
import "./network.css";
import "./pay/network-pay.css";
import "./profile.css";
import "./shell.css";
// After the others: the 12 Dec 2026 changes win on equal selectors.
import "./network-dec12.css";
import "./network-dec16.css";
import "./network-dec17.css";
// Phones only: the floors for tap areas and small words (phone check, 2026-12-17).
import "./network-phone.css";

/**
 * The Network's shell, shared by the public pages' frame (shell.tsx, inside
 * the site's header) and the dashboard's Network layout (NetworkAppFrame,
 * app/(site)/(app)/network/layout.tsx): the Network menu with the member's
 * account button and Network Pro panel (design shell, navGroups,
 * memberProPanel), the right rail's cards in the design's order
 * (arrangeNetworkRails), the phone's bottom bar, the back-to-top button and
 * the shell's modals.
 */

/** Sign-in from the Network: back to `next`, with the Network's panel (?source=network). */
export function signInHref(next: string): string {
  return `/sign-in?source=network&next=${encodeURIComponent(next)}`;
}

/** The Network's sign-up: its own words and panel, then the website step (lib/auth/new-user.ts). */
export const SIGN_UP_HREF = "/sign-up?source=network";

/** /network/trending in the page's language, optionally on one topic. */
export function trendingPath(locale: Locale, topic?: string): string {
  const base = `${feedPath(locale)}/trending`;
  return topic ? `${base}?topic=${encodeURIComponent(topic)}` : base;
}

/**
 * The design's navigation (redesign of 16 Dec 2026, .network-menu):
 * COMMUNITY (Community Feed, Explore Businesses, Meet Businesses,
 * Business Opportunities, Search Network, Business Rankings - each new screen once it
 * is finished, network-screens.ts), YOUR NETWORK (My profile, Edit my
 * profile - members only, Reputation, Saved, Messages, Notifications), GROW
 * YOUR VISIBILITY
 * (Analytics, Promote, Verification & badge, Credits & referrals). The
 * website-link upgrade and Network Pro are reached from the Pro panel and
 * the ranking card, Challenges from the reputation page.
 */
export function networkMenuGroups(locale: Locale, viewer: ClubViewer, notifications: number): MenuGroup[] {
  const copy = NETWORK_COPY[locale];
  const words = DEC17_NETWORK_COPY[locale].menu;
  const engage = ENGAGE_COPY[locale];
  const visitor = !viewer.signedIn;
  const locked = (href: string) => (visitor ? signInHref(href) : href);
  const pay = payMenuItems(locale, locked, visitor);
  const acting = viewer.acting;
  return [
    {
      label: copy.menu.community,
      items: [
        { key: "feed", label: words.feed, href: feedPath(locale), icon: "home" },
        { key: "explore", label: words.explore, href: explorePath(locale), icon: "compass" },
        ...(screenReady("meet") ? [{ key: "meet", label: words.meet, href: meetPath(locale), icon: "users" as const }] : []),
        ...(screenReady("opportunities") ? [{ key: "opportunities", label: words.opportunities, href: opportunitiesPath(locale), icon: "handshake" as const, accent: true }] : []),
        // The search page once it is finished; until then the search window.
        screenReady("search")
          ? { key: "search", label: words.search, href: networkSearchPath(locale), icon: "search" }
          : { key: "search", label: words.search, href: explorePath(locale), icon: "search", action: "search" },
        ...(screenReady("rankings") ? [{ key: "rankings", label: words.rankings, href: rankingsPath(locale), icon: "trophy" as const }] : []),
        ...(viewer.impact ? [{ key: "impact", label: IMPACT_COPY[locale].index.title, href: impactListPath(locale), icon: "text" as const }] : []),
      ],
    },
    {
      label: copy.menu.yours,
      items: [
        { key: "profile", label: copy.menu.myProfile, href: acting ? profilePath(locale, acting.handle) : locked(EDIT_PROFILE_PATH), icon: "user", locked: visitor },
        ...(visitor ? [] : [{ key: "edit", label: copy.menu.editProfile, href: EDIT_PROFILE_PATH, icon: "edit" as const }]),
        { key: "reputation", label: engage.menu.reputation, href: locked(ENGAGE_PATHS.reputation), icon: "award", locked: visitor },
        { key: "saved", label: engage.menu.saved, href: locked(ENGAGE_PATHS.saved), icon: "bookmark", locked: visitor },
        { key: "messages", label: copy.menu.messages, href: locked(MESSAGES_PATH), icon: "messages", locked: visitor, count: viewer.unread },
        { key: "notifications", label: engage.menu.notifications, href: locked(ENGAGE_PATHS.notifications), icon: "bell", locked: visitor, count: notifications },
      ],
    },
    {
      label: engage.menu.growth,
      items: [pay.analytics, pay.promote, { key: "verify", label: engage.menu.verify, href: locked(ENGAGE_PATHS.verify), icon: "shield", locked: visitor }, pay.credits],
    },
  ];
}

/** The member's account button's facts (design .side-profile). */
function menuMember(locale: Locale, viewer: ClubViewer, rail: MemberRail | null): MenuMember | null {
  const acting = viewer.acting;
  if (!acting) return null;
  return {
    name: acting.businessName,
    handle: acting.handle,
    logoUrl: acting.logoUrl,
    href: profilePath(locale, acting.handle),
    editHref: EDIT_PROFILE_PATH,
    creditsHref: CREDITS_PATH,
    reputationHref: ENGAGE_PATHS.reputation,
    verified: rail?.profile.verified ?? false,
    tag: rail ? <RankTag total={rail.rp.total} copy={ENGAGE_COPY[locale]} /> : null,
    actingId: acting.id,
    profiles: viewer.profiles.map((profile) => ({ id: profile.id, name: profile.businessName, handle: profile.handle, logoUrl: profile.logoUrl, hidden: profile.visibility !== "visible" })),
    switcher: NETWORK_DEC8_COPY[locale].switcher,
  };
}

/** The member's Network Pro panel (design memberProPanel). */
export function MemberProPanel({ locale, rail }: { locale: Locale; rail: MemberRail }) {
  const p = SHELL_COPY[locale].pro;
  const state = rail.pro;
  const paid = state.kind !== "free";
  const prices = proPrices();
  const line =
    state.kind === "reward"
      ? format(p.reward, { days: state.daysLeft })
      : state.kind === "membership"
        ? state.interval === "year"
          ? p.annual
          : p.monthly
        : state.kind === "plan"
          ? p.included
          : state.kind === "team"
            ? p.team
            : format(p.from, { month: formatEuro(prices.yearPerMonthCents, locale), year: formatEuro(prices.yearCents, locale) });
  return (
    <div className="member-pro-panel">
      <div className="member-pro-kicker">
        <ShellIcon name="crown" className="sm" /> {state.kind === "reward" ? p.kickerReward : paid ? p.kickerActive : p.kicker}
      </div>
      <h3>{paid ? p.headingPro : p.headingFree}</h3>
      <p>{paid ? p.bodyPro : p.bodyFree}</p>
      <div className="member-pro-benefits">
        {p.benefits.map((benefit) => (
          <span key={benefit}>
            <Icon name="check" className="sm" /> {benefit}
          </span>
        ))}
      </div>
      {paid ? (
        <Link className="btn member-pro-cta full" href={PRO_PATH}>
          <Icon name="arrow" /> {p.manage}
        </Link>
      ) : (
        <OpenModalButton modal="pro" className="btn member-pro-cta full">
          <Icon name="arrow" /> {p.unlock}
        </OpenModalButton>
      )}
      <small>{line}</small>
    </div>
  );
}

/** What the shell's modals need (shell-modals.tsx): the invitation link and the Pro offer. */
export function overlayProps(locale: Locale, viewer: ClubViewer, rail: MemberRail | null, here: string): OverlayProps {
  const shell = SHELL_COPY[locale];
  const engage = ENGAGE_COPY[locale];
  const prices = proPrices();
  const none = { card: false, paypal: false, credits: false };
  return {
    locale,
    copy: shell,
    closeLabel: NETWORK_COPY[locale].menu.close,
    signedIn: viewer.signedIn,
    signUpHref: SIGN_UP_HREF,
    signInHref: signInHref(here),
    invite: rail ? { link: rail.invite.link, reward: engage.invite.reward, shareText: engage.invite.shareText } : null,
    pro: viewer.signedIn
      ? {
          profileId: rail?.profile.id ?? null,
          methods: rail?.proMethods ?? { month: none, year: none },
          pay: NETWORK_PAY_COPY[locale].common,
          active: rail ? rail.pro.kind !== "free" : false,
          proHref: PRO_PATH,
          benefits: rail?.points ?? false,
          prices: {
            month: formatEuro(prices.monthCents, locale),
            year: formatEuro(prices.yearCents, locale),
            yearPerMonth: formatEuro(prices.yearPerMonthCents, locale),
            savePercent: prices.savePercent,
            save: formatEuro(prices.saveCents, locale),
            showcase: formatEuro(CLUB_PRODUCTS.showcase.cents, locale),
          },
          monthlyCredits: PRO_MONTHLY_CREDITS,
        }
      : null,
  };
}

/**
 * Which cards a page shows under the menu. The redesign's boxes (Discover
 * businesses, Network Pulse, Top businesses this month: side-boxes.tsx) are
 * on every public Network page:
 *  - "feed": the feed - Trending and the guidelines note last;
 *  - "rail": trending and a post: the same;
 *  - "screen": every other public page (Explore, Meet, a profile...): the member's cards and the boxes;
 *  - "plain": the member's own app pages (messages, saved...): the member's cards only.
 * A member's points come first on every one of them (components/points, docs/points.md; nothing
 * while they are switched off). The feed has the slim card too, and alone where the column is under the page.
 */
export type RailMode = "feed" | "rail" | "screen" | "plain";

export function RightExtras({
  locale,
  viewer,
  rail,
  mode,
  topics,
  boxes,
}: {
  locale: Locale;
  viewer: ClubViewer;
  rail: MemberRail | null;
  mode: RailMode;
  topics: { topic: string; posts: number }[];
  boxes: SideBoxes;
}) {
  const shell = SHELL_COPY[locale];
  const engageCopy = ENGAGE_COPY[locale];
  const withRail = mode === "feed" || mode === "rail";
  const side = mode === "plain" ? null : <SideBoxesColumn locale={locale} boxes={boxes} />;
  const trending = withRail ? <TrendingCard locale={locale} copy={shell} topics={topics} trendingHref={(topic) => trendingPath(locale, topic)} /> : null;
  const note = withRail ? <RightNote copy={shell} /> : null;
  if (!viewer.signedIn) {
    return (
      <>
        {side}
        {trending}
        {note}
      </>
    );
  }
  return (
    <>
      {rail?.points ? (
        <div className={mode === "feed" ? "points-beside" : undefined}>
          <PointsBox locale={locale} />
        </div>
      ) : null}
      {rail ? (
        <>
          <BrandRankingCard locale={locale} rail={rail} copy={shell} />
          <InviteFriendsPanel link={rail.invite.link} counts={rail.invite} copy={engageCopy} locale={locale} />
          <YourVisibilityCard locale={locale} rail={rail} copy={shell} />
          <RpSummaryCard locale={locale} rail={rail} />
        </>
      ) : null}
      {side}
      {trending}
      {note}
    </>
  );
}

/** The right column: the Network menu, then the rail's cards (design .network-right). */
export function NetworkRightColumn({
  locale,
  viewer,
  rail,
  engage,
  active,
  extras,
}: {
  locale: Locale;
  viewer: ClubViewer;
  rail: MemberRail | null;
  engage: EngageSummary | null;
  /** The lit item; omitted in the dashboard, where the menu reads the address. */
  active?: string;
  extras: ReactNode;
}) {
  const copy = NETWORK_COPY[locale];
  const visitor = !viewer.signedIn;
  return (
    <div className="network-right">
      <NetworkMenu
        title={DEC17_NETWORK_COPY[locale].menu.title}
        groups={networkMenuGroups(locale, viewer, engage?.notifications ?? 0)}
        active={active}
        guest={visitor ? { line: DEC17_NETWORK_COPY[locale].menu.guestLine, join: DEC17_NETWORK_COPY[locale].menu.guestJoin, href: SIGN_UP_HREF } : null}
        footer={copy.menu.footer}
        closeLabel={copy.menu.close}
        member={menuMember(locale, viewer, rail)}
        accountCopy={SHELL_COPY[locale].menu}
        proPanel={rail ? <MemberProPanel locale={locale} rail={rail} /> : null}
      />
      <div className="network-right-extras">{extras}</div>
    </div>
  );
}

/**
 * The phone bar, the back-to-top button and the modals, once per page
 * (inside .rgn). `overlays` false: the streamed shell's placeholder, which
 * must not handle ?offer=pro before the member's data is there.
 */
export function ShellFixtures({ locale, viewer, rail, here, overlays = true }: { locale: Locale; viewer: ClubViewer; rail: MemberRail | null; here: string; overlays?: boolean }) {
  const shell: ShellCopy = SHELL_COPY[locale];
  const acting = viewer.acting;
  return (
    <>
      <MobileNav
        copy={shell.mobile}
        hrefs={{
          feed: feedPath(locale),
          explore: explorePath(locale),
          compose: feedPath(locale, { compose: 1 }),
          reputation: viewer.signedIn ? ENGAGE_PATHS.reputation : signInHref(ENGAGE_PATHS.reputation),
          profile: acting ? profilePath(locale, acting.handle) : viewer.signedIn ? EDIT_PROFILE_PATH : signInHref(EDIT_PROFILE_PATH),
        }}
        ownHandle={acting?.handle ?? null}
        visitor={!viewer.signedIn}
        guest={{ copy: DEC12_NETWORK_COPY[locale].mobile, join: SIGN_UP_HREF, signIn: signInHref(here) }}
      />
      <BackToTop label={shell.backToTop} />
      {overlays ? <NetworkOverlays {...overlayProps(locale, viewer, rail, here)} /> : null}
    </>
  );
}

/** The "Menu" button above the page (the menu is a drawer at 1050px and narrower), the search before it. */
export function MenuRow({ locale }: { locale: Locale }) {
  const copy = NETWORK_COPY[locale];
  return (
    <div className="row rgn-menu-row" style={{ justifyContent: "flex-end" }}>
      {screenReady("search") ? <PhoneSearchLink href={networkSearchPath(locale)} label={DEC17_NETWORK_COPY[locale].menu.search} /> : null}
      <MenuTrigger label={copy.menu.open} ariaLabel={copy.menu.openLabel} />
    </div>
  );
}
