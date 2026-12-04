import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import type { ClubCard } from "@/lib/club/profiles";
import { ENGAGE_PATHS } from "@/lib/club/engage-config";
import type { EngageSummary } from "@/lib/club/engage-data";
import { EDIT_PROFILE_PATH, explorePath, feedPath, MESSAGES_PATH, profilePath } from "@/lib/club/links";
import type { ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";
import { ENGAGE_COPY, NETWORK_COPY, type NetworkCopy } from "@/lib/i18n/network";

import { Avatar } from "./avatar";
import { Icon } from "./icon";
import { MenuTrigger, NetworkMenu, type MenuGroup } from "./menu";
// The paid side (docs/network.md "Monetisation"): its menu group and the website-click counter.
import { ClickBeacon } from "./pay/click-beacon";
import { payMenuItems } from "./pay/menu-group";
import { DailyProgressPanel } from "./rewards-panel";

import "./engage.css";
import "./network.css";

/**
 * The Network's frame (repget-network-rewards-edition.html, its visitor and
 * member views) inside the site's own header and footer: the join panel on
 * the left for visitors (the member's profile card for members), the page in
 * the middle, the Network menu and its cards on the right.
 */

export type ActiveItem = "feed" | "explore" | "profile" | "none" | "reputation" | "saved" | "notifications" | "verify" | "challenges";

export function signInHref(next: string): string {
  return `/sign-in?next=${encodeURIComponent(next)}`;
}

export const SIGN_UP_HREF = "/sign-up";

function RegistrationPanel({ copy, next }: { copy: NetworkCopy["join"]; next: string }) {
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
              <Icon name={index === 0 ? "globe" : index === 1 ? "users" : "badge"} className="sm" />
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
            <Icon name="badge" className="sm" />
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

/** The member's own card in place of the join panel. */
function MemberCard({ viewer, locale, copy }: { viewer: ClubViewer; locale: Locale; copy: NetworkCopy }) {
  const profile = viewer.acting;
  return (
    <section className="panel rightcard rgn-member-card">
      {profile ? (
        <>
          <div className="row">
            <Avatar name={profile.businessName} handle={profile.handle} logoUrl={profile.logoUrl} />
            <div className="grow">
              <b className="wrap">{profile.businessName}</b>
              <div className="muted small">@{profile.handle}</div>
            </div>
          </div>
          <Link className="btn primary full" href={profilePath(locale, profile.handle)}>
            <Icon name="user" /> {copy.menu.myProfile}
          </Link>
          <Link className="btn full" href={EDIT_PROFILE_PATH}>
            <Icon name="edit" /> {copy.menu.editProfile}
          </Link>
          <Link className="btn full" href={MESSAGES_PATH}>
            <Icon name="messages" /> {copy.menu.messages}
            {viewer.unread ? <span className="navcount">{viewer.unread}</span> : null}
          </Link>
        </>
      ) : (
        <>
          <b>{copy.edit.noProfileTitle}</b>
          <p className="muted small">{copy.edit.noProfileBody}</p>
          <Link className="btn primary full" href="/websites/new">
            <Icon name="plus" /> {copy.edit.addWebsite}
          </Link>
        </>
      )}
    </section>
  );
}

/** "Explore people & businesses": the most upvoted profiles. */
function ExplorePanel({ locale, copy, ranking }: { locale: Locale; copy: NetworkCopy; ranking: ClubCard[] }) {
  if (ranking.length === 0) return null;
  return (
    <section className="panel rightcard explore-people-panel">
      <div className="section-head">
        <h3>{copy.rail.exploreTitle}</h3>
      </div>
      <div className="mini-ranking-label">
        <Icon name="users" className="sm" /> {copy.rail.active}
      </div>
      <div className="mini-ranking-list">
        {ranking.map((profile, index) => (
          <div className="explore-mini-row" key={profile.id}>
            <span className="mini-position">{index + 1}</span>
            <Link className="mini-profile" href={profilePath(locale, profile.handle)}>
              <Avatar name={profile.businessName} handle={profile.handle} logoUrl={profile.logoUrl} size="small" />
              <span>{profile.businessName}</span>
            </Link>
            <span className="mini-votes" title={copy.rail.upvotesTitle}>
              <Icon name="up" className="sm" /> {formatNumber(profile.upvotes, locale)}
            </span>
          </div>
        ))}
      </div>
      <p className="muted small mini-explore-caption">{copy.rail.caption}</p>
      <Link className="btn primary full" href={explorePath(locale)}>
        <Icon name="compass" />
        {copy.rail.cta}
      </Link>
    </section>
  );
}

function TrendingPanel({ locale, copy, topics }: { locale: Locale; copy: NetworkCopy; topics: { topic: string; posts: number }[] }) {
  return (
    <div className="panel rightcard">
      <div className="section-head">
        <h3>{copy.rail.trending}</h3>
      </div>
      {topics.length === 0 ? <p className="muted small">{copy.rail.noTopics}</p> : null}
      {topics.map((topic, index) => (
        <Link className="topicline" key={topic.topic} href={feedPath(locale, { topic: topic.topic })}>
          <span className="rank">{String(index + 1).padStart(2, "0")}</span>
          <div className="grow">
            <b>#{topic.topic}</b>
            <small>{topic.posts === 1 ? copy.rail.discussionsOne : format(copy.rail.discussionsMany, { count: formatNumber(topic.posts, locale) })}</small>
          </div>
          <Icon name="trending" className="sm" />
        </Link>
      ))}
    </div>
  );
}

export function NetworkShell({
  locale,
  viewer,
  active,
  here,
  ranking,
  topics,
  children,
  engage,
}: {
  locale: Locale;
  viewer: ClubViewer;
  active: ActiveItem;
  /** This page's address, for "sign in and come back". */
  here: string;
  ranking: ClubCard[];
  topics: { topic: string; posts: number }[];
  children: ReactNode;
  /** Network wave 2: the member's unread notifications and today's streak (lib/club/engage-data.ts). */
  engage?: EngageSummary | null;
}) {
  const copy = NETWORK_COPY[locale];
  const engageCopy = ENGAGE_COPY[locale];
  const visitor = !viewer.signedIn;
  const locked = (href: string) => (visitor ? signInHref(href) : href);
  const acting = viewer.acting;
  const pay = payMenuItems(locale, locked, visitor);
  // The design's navigation (repget-network-rewards-edition.html navGroups): COMMUNITY, YOUR NETWORK,
  // GROW YOUR VISIBILITY. The two wave-2 branches meet in the last group: engagement (verify,
  // challenges) and monetisation (analytics, promote, credits, link, pro), each item once.
  const groups: MenuGroup[] = [
    {
      label: copy.menu.community,
      items: [
        { key: "search", label: copy.menu.search, href: `${explorePath(locale)}#network-search`, icon: "search" },
        { key: "feed", label: copy.menu.feed, href: feedPath(locale), icon: "home" },
        { key: "explore", label: copy.menu.explore, href: explorePath(locale), icon: "compass" },
      ],
    },
    {
      label: copy.menu.yours,
      items: [
        { key: "profile", label: copy.menu.myProfile, href: acting ? profilePath(locale, acting.handle) : locked(EDIT_PROFILE_PATH), icon: "user", locked: visitor },
        { key: "edit", label: copy.menu.editProfile, href: locked(EDIT_PROFILE_PATH), icon: "edit", locked: visitor },
        { key: "reputation", label: engageCopy.menu.reputation, href: locked(ENGAGE_PATHS.reputation), icon: "award", locked: visitor },
        { key: "saved", label: engageCopy.menu.saved, href: locked(ENGAGE_PATHS.saved), icon: "bookmark", locked: visitor },
        { key: "messages", label: copy.menu.messages, href: locked(MESSAGES_PATH), icon: "messages", locked: visitor, count: viewer.unread },
        { key: "notifications", label: engageCopy.menu.notifications, href: locked(ENGAGE_PATHS.notifications), icon: "bell", locked: visitor, count: engage?.notifications },
      ],
    },
    {
      label: engageCopy.menu.growth,
      items: [
        pay.analytics,
        pay.promote,
        { key: "verify", label: engageCopy.menu.verify, href: locked(ENGAGE_PATHS.verify), icon: "shield", locked: visitor },
        pay.credits,
        { key: "challenges", label: engageCopy.menu.challenges, href: locked(ENGAGE_PATHS.challenges), icon: "target", locked: visitor },
        pay.link,
        pay.pro,
      ],
    },
  ];
  return (
    <div className="rgn" data-view={visitor ? "visitor" : "member"}>
      <ClickBeacon />
      <div className={`layout ${visitor ? "visitor-layout" : "member-layout"}`}>
        <aside className="network-left" aria-label={visitor ? copy.join.kicker : copy.menu.myProfile}>
          {visitor ? <RegistrationPanel copy={copy.join} next={here} /> : <MemberCard viewer={viewer} locale={locale} copy={copy} />}
        </aside>
        <main className="main" id="main" tabIndex={-1}>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <MenuTrigger label={copy.menu.open} ariaLabel={copy.menu.openLabel} />
          </div>
          {children}
        </main>
        <div className="network-right">
          <NetworkMenu
            title={copy.menu.title}
            subtitle={copy.menu.subtitle}
            groups={groups}
            active={active}
            note={visitor ? copy.menu.guestNote : null}
            footer={copy.menu.footer}
            closeLabel={copy.menu.close}
            member={acting ? { name: acting.businessName, handle: acting.handle, logoUrl: acting.logoUrl, href: profilePath(locale, acting.handle) } : null}
          />
          <div className="network-right-extras">
            {engage?.streak ? <DailyProgressPanel streak={engage.streak} copy={engageCopy} href={`${ENGAGE_PATHS.reputation}#networkRewards`} /> : null}
            <ExplorePanel locale={locale} copy={copy} ranking={ranking} />
            <TrendingPanel locale={locale} copy={copy} topics={topics} />
          </div>
        </div>
      </div>
    </div>
  );
}
