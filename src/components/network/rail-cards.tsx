import Link from "next/link";

import { ENGAGE_PATHS } from "@/lib/club/engage-config";
import { rpLevel } from "@/lib/club/engage-rules";
import { explorePath, profilePath } from "@/lib/club/links";
import { ANALYTICS_PATH, CLUB_PRODUCTS, formatEuro, LINK_BOOST_PATH, PROMOTE_PATH } from "@/lib/club/pay-config";
import type { ClubCard } from "@/lib/club/profiles";
import type { MemberRail } from "@/lib/club/rail-data";
import type { Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";
import type { ShellCopy } from "@/lib/i18n/network-shell";

import { AchievementGrid } from "./achievements";
import { Avatar } from "./avatar";
import { Icon } from "./icon";
import { RankEmblem, RpProgress } from "./rank";
import { ShellIcon } from "./shell-icon";
import { OpenModalButton } from "./shell-widgets";

/**
 * The right rail's cards (design rightSidebar, rpSummary,
 * brandRankingPanel, explorePeoplePanel, the "Trending now" card and the
 * .right-note), server-rendered from lib/club/rail-data.ts. The shell
 * (network-frame.tsx) decides which go where and in what order.
 */

/** "Your visibility" (design rightSidebar's first card). */
export function YourVisibilityCard({ locale, rail, copy }: { locale: Locale; rail: MemberRail; copy: ShellCopy }) {
  const v = copy.visibility;
  const p = rail.profile;
  const strength = rail.visibility.strength;
  return (
    <div className="panel rightcard">
      <div className="section-head">
        <h3>{v.title}</h3>
        <Link className="textlink" href={ANALYTICS_PATH}>
          {v.viewAnalytics}
        </Link>
      </div>
      <div className="right-profile">
        <Avatar name={p.businessName} handle={p.handle} logoUrl={p.logoUrl} />
        <div className="grow">
          <div className="strong">
            {p.businessName}{" "}
            {p.verified ? (
              <span className="verified" title={copy.menu.verified}>
                <Icon name="badge" className="sm" />
              </span>
            ) : null}
          </div>
          <span className="muted small">@{p.handle}</span>
        </div>
        <span className="chip green">{rail.visibility.pro ? v.pro : v.free}</span>
      </div>
      <div className="mini-metrics">
        <div>
          <b>{formatNumber(rail.visibility.views, locale)}</b>
          <span>{v.views}</span>
        </div>
        <div>
          <b>{formatNumber(rail.visibility.clicks, locale)}</b>
          <span>{v.clicks}</span>
        </div>
        <div>
          <b>{formatNumber(rail.visibility.followers, locale)}</b>
          <span>{v.followers}</span>
        </div>
      </div>
      {strength !== null ? (
        <>
          <div className="row between small">
            <span className="muted">{v.strength}</span>
            <b>{strength}%</b>
          </div>
          <div className="progress" style={{ margin: "8px 0 12px" }}>
            <span style={{ width: `${strength}%` }} />
          </div>
        </>
      ) : null}
      <Link className="btn soft full" href={PROMOTE_PATH}>
        <ShellIcon name="rocket" /> {v.boost}
      </Link>
    </div>
  );
}

/** "Your reputation" (design rpSummary(p, true)): emblem, total, level, progress, achievements. */
export function RpSummaryCard({ locale, rail }: { locale: Locale; rail: MemberRail }) {
  const copy = ENGAGE_COPY[locale];
  const state = rpLevel(rail.rp.total);
  const p = rail.profile;
  return (
    <div className="panel rightcard rp-summary">
      <div className="section-head">
        <h3>{copy.rp.yourReputation}</h3>
        <Link className="textlink" href={ENGAGE_PATHS.reputation}>
          {copy.rp.viewProgress}
        </Link>
      </div>
      <div className="rp-summary-main">
        <span className="rp-emblem" style={{ ["--rank" as string]: state.level.color }}>
          <RankEmblem level={state.level} />
        </span>
        <div className="grow">
          <div className="rp-number">{formatNumber(state.total, locale)}</div>
          <div className="rp-level-name">{format(copy.rp.levelLine, { level: state.index + 1, name: copy.levels[state.level.key].name })}</div>
        </div>
      </div>
      <RpProgress total={rail.rp.total} locale={locale} copy={copy} />
      {rail.rp.achievements.length ? (
        <>
          <div className="divider" />
          <AchievementGrid
            owner={{ name: p.businessName, handle: p.handle, logoUrl: p.logoUrl }}
            items={rail.rp.achievements}
            copy={{ ...copy.achievements, close: copy.common.close }}
            locale={locale}
            showOpener
            mini
          />
        </>
      ) : null}
    </div>
  );
}

/** "Your brand in the ranking" (design brandRankingPanel). */
export function BrandRankingCard({ locale, rail, copy }: { locale: Locale; rail: MemberRail; copy: ShellCopy }) {
  const r = copy.ranking;
  if (rail.ranking.length === 0) return null;
  return (
    <section className="panel rightcard brand-ranking-panel">
      <div className="section-head">
        <h3>{r.title}</h3>
      </div>
      <div className="brand-rank-kicker">
        <ShellIcon name="trophy" className="sm" /> {r.kicker}
      </div>
      <div className="brand-ranking-list">
        {rail.ranking.map(({ brand, position, mine }) => (
          <div className={`brand-rank-row ${mine ? "mine" : ""}`.trim()} key={brand.id}>
            <span className="brand-rank-position">{position ?? "–"}</span>
            <Link className="brand-rank-name" href={profilePath(locale, brand.handle)}>
              <Avatar name={brand.businessName} handle={brand.handle} logoUrl={brand.logoUrl} size="small" />
              <span>{brand.businessName}</span>
            </Link>
            <span className="brand-rank-score" title={r.score}>
              {formatNumber(brand.rp, locale)}
            </span>
          </div>
        ))}
      </div>
      {/* Not while the link is already dofollow (15 Dec 2026: the offer sat next to a "dofollow" box). */}
      {rail.profile.linkFollowed ? null : (
        <Link className="ranking-link-offer" href={LINK_BOOST_PATH}>
          <span className="ranking-link-icon">
            <Icon name="link" />
          </span>
          <span>
            <b>{r.offerTitle}</b>
            <small>{format(r.offerSub, { price: formatEuro(CLUB_PRODUCTS.dofollow_year.cents, locale) })}</small>
          </span>
        </Link>
      )}
      <div className="rank-explore-link">
        <Link className="textlink" href={explorePath(locale)}>
          <Icon name="arrow" className="sm" /> {r.explore}
        </Link>
      </div>
    </section>
  );
}

/** "Trending now" (design rightSidebar): five topics, each to the trending page, and "See all". */
export function TrendingCard({ locale, copy, topics, trendingHref }: { locale: Locale; copy: ShellCopy; topics: { topic: string; posts: number }[]; trendingHref: (topic?: string) => string }) {
  const rail = NETWORK_COPY[locale].rail;
  return (
    <div className="panel rightcard">
      <div className="section-head">
        <h3>{rail.trending}</h3>
        <Link className="textlink" href={trendingHref()}>
          {copy.rail.seeAll}
        </Link>
      </div>
      {topics.length === 0 ? <p className="muted small">{rail.noTopics}</p> : null}
      {topics.map((topic, index) => (
        <Link className="topicline" key={topic.topic} href={trendingHref(topic.topic)}>
          <span className="rank">{String(index + 1).padStart(2, "0")}</span>
          <div className="grow">
            <b>#{topic.topic}</b>
            <small>{topic.posts === 1 ? rail.discussionsOne : format(rail.discussionsMany, { count: formatNumber(topic.posts, locale) })}</small>
          </div>
          <Icon name="trending" className="sm" />
        </Link>
      ))}
    </div>
  );
}

/** "Explore people & businesses" for visitors (design explorePeoplePanel): upvotes received on posts. */
export function ExplorePeopleCard({ locale, copy, ranking }: { locale: Locale; copy: ShellCopy; ranking: ClubCard[] }) {
  const rail = NETWORK_COPY[locale].rail;
  if (ranking.length === 0) return null;
  return (
    <section className="panel rightcard explore-people-panel">
      <div className="section-head">
        <h3>{rail.exploreTitle}</h3>
      </div>
      <div className="mini-ranking-label">
        <Icon name="users" className="sm" /> {rail.active}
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
      <p className="muted small mini-explore-caption">{rail.caption}</p>
      <Link className="btn primary full" href={explorePath(locale)}>
        <Icon name="compass" />
        {rail.cta}
      </Link>
    </section>
  );
}

/** The rail's footer note (design .right-note): "Community guidelines" opens the policy. */
export function RightNote({ copy }: { copy: ShellCopy }) {
  return (
    <div className="right-note">
      <OpenModalButton modal="policy">{copy.policy.note}</OpenModalButton>
      <br />© RepGet
    </div>
  );
}
