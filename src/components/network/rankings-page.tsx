import "server-only";

import Link from "next/link";

import { feedPath, profilePath, rankingsPath } from "@/lib/club/links";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { listingsAfterRanking, reputationRanking, type RankedBusiness, type RankingPeriod, type WebsiteListing } from "@/lib/club/rankings";
import { loadViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_NETWORK_COPY } from "@/lib/i18n/dec17-network";
import { NETWORK_MEET_COPY } from "@/lib/i18n/dec17-network-meet";
import { RANKINGS_COPY } from "@/lib/i18n/dec17-network-rankings";
import { format, formatNumber } from "@/lib/i18n/format";

import { Avatar } from "./avatar";
import { Icon } from "./icon";
import { NavSelect } from "./nav-select";
import { ScreenFrame } from "./screen-page";
import { SIGN_UP_HREF } from "./shell";

import "./network-rankings.css";

/**
 * /network/rankings - Business Rankings (16 Dec 2026 design, #rankings):
 * "Top contributors" by the reputation earned this month or in all
 * (?period=all), "Trending" (?tab=trending) by what was earned in the last 7
 * days or the last 30 (?period=30); a podium for the first three and the
 * leaderboard. Real reputation only, exact (lib/club/rankings.ts); with one
 * or two ranked businesses there are one or two steps, never an empty one.
 * The podium and the positions are for Network businesses; after them come the
 * website listings by their points, "—" instead of a position (design
 * .rk-website).
 */
export type RankingsSearch = { period?: string; tab?: string; limit?: string };

const PAGE = 25;
const MAX = 100;
const STEPS = ["rk-first", "rk-second", "rk-third"] as const;

export async function RankingsPage({ locale, search }: { locale: Locale; search: RankingsSearch }) {
  const copy = RANKINGS_COPY[locale];
  const trending = search.tab === "trending";
  const period: RankingPeriod = trending ? (search.period === "30" ? "days30" : "week") : search.period === "all" ? "all" : "month";
  const limit = Math.min(MAX, Math.max(PAGE, Number.parseInt(String(search.limit ?? ""), 10) || PAGE));
  const query = trending ? { tab: "trending", period: period === "days30" ? "30" : undefined } : period === "all" ? { period: "all" } : undefined;
  const here = rankingsPath(locale, query);
  const viewer = await loadViewer();
  let total = 0;
  let entries: RankedBusiness[] = [];
  let listings: WebsiteListing[] = [];
  try {
    ({ total, entries } = await reputationRanking({ period, limit }));
    const after = await listingsAfterRanking({ period, limit: limit - entries.length });
    listings = after.entries;
    total += after.total;
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  const reputation = (points: number) => format(copy.reputation, { points: formatNumber(points, locale) });
  const rule = `${copy.rules[period]} ${copy.positions}`;
  const shown = entries.length + listings.length;
  const podium = entries.slice(0, 3);
  const { filters, viewListing } = NETWORK_MEET_COPY[locale];
  return (
    <ScreenFrame locale={locale} screen="rankings" viewer={viewer} here={here} head={false}>
      <div className="rk-head">
        <div>
          <h1>{copy.title}</h1>
          <p>{copy.subtitle}</p>
        </div>
        <NavSelect
          className="rk-period"
          label={copy.periodLabel}
          value={period}
          options={
            trending
              ? [
                  { value: "week", label: copy.week, href: rankingsPath(locale, { tab: "trending" }) },
                  { value: "days30", label: copy.days30, href: rankingsPath(locale, { tab: "trending", period: "30" }) },
                ]
              : [
                  { value: "month", label: copy.month, href: rankingsPath(locale) },
                  { value: "all", label: copy.all, href: rankingsPath(locale, { period: "all" }) },
                ]
          }
        />
      </div>
      <nav className="rk-tabs" aria-label={copy.tabsLabel}>
        <Link href={rankingsPath(locale)} aria-current={trending ? undefined : "page"} scroll={false}>
          {copy.top}
        </Link>
        <Link href={rankingsPath(locale, { tab: "trending" })} aria-current={trending ? "page" : undefined} scroll={false}>
          {copy.trending}
        </Link>
      </nav>
      {entries.length === 0 ? (
        <section className="panel n17-empty">
          <Icon name="award" />
          <h3>{copy.empty[period]}</h3>
          <p>{copy.emptyBody}</p>
          <p className="rk-rule">{rule}</p>
          <div className="n17-actions">
            <Link className="btn n17-dark" href={feedPath(locale)}>
              {copy.emptyCta}
            </Link>
          </div>
        </section>
      ) : (
        <section className="rk-hero" aria-labelledby="rk-hero-title">
          <div className="rk-kicker">
            {copy.kicker} / {copy[period]}
          </div>
          <h2 id="rk-hero-title">{copy.heroTitle}</h2>
          <p>{podium.length < 3 ? copy.heroFew : copy.heroBody}</p>
          <ol className={podium.length === 1 ? "rk-podium one" : podium.length === 2 ? "rk-podium two" : "rk-podium"}>
            {podium.map((entry, index) => (
              <li key={entry.id} className={STEPS[index]}>
                <Link className="rk-person" href={profilePath(locale, entry.handle)}>
                  <Avatar name={entry.businessName} handle={entry.handle} logoUrl={entry.logoUrl} size="large" />
                  <strong>{entry.businessName}</strong>
                  <small>{reputation(entry.points)}</small>
                  <span className="rk-step">{entry.position}</span>
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}
      {shown > 0 ? (
        <section className="panel rk-list" aria-labelledby="rk-list-title">
          <h3 id="rk-list-title">{entries.length === 0 ? filters.web : trending ? copy.boardTrending : copy.boardTop}</h3>
          {entries.length > 0 ? <p className="rk-rule">{rule}</p> : null}
          {entries.length > 0 ? (
            <ol>
              {entries.map((entry) => (
                <li key={entry.id}>
                  <Link className="rk-row" href={profilePath(locale, entry.handle)}>
                    <strong>{String(entry.position).padStart(2, "0")}</strong>
                    <Avatar name={entry.businessName} handle={entry.handle} logoUrl={entry.logoUrl} />
                    <span className="rk-name">
                      <strong>{entry.businessName}</strong>
                      <small>{entry.category || `@${entry.handle}`}</small>
                    </span>
                    <span className="rk-points">{reputation(entry.points)}</span>
                    <span className="rk-btn">{copy.viewProfile}</span>
                  </Link>
                </li>
              ))}
            </ol>
          ) : null}
          {listings.length > 0 ? (
            <ul aria-label={filters.web}>
              {listings.map((entry) => (
                <li key={entry.id}>
                  <Link className="rk-row rk-website" href={profilePath(locale, entry.handle)}>
                    <strong aria-hidden="true">—</strong>
                    <Avatar name={entry.businessName} handle={entry.handle} logoUrl={entry.logoUrl} />
                    <span className="rk-name">
                      <strong>{entry.businessName}</strong>
                      <small>{entry.category || `@${entry.handle}`}</small>
                    </span>
                    <span className="rk-points">{reputation(entry.points)}</span>
                    <span className="rk-btn">{viewListing}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
          {total > shown && limit < MAX ? (
            <div className="rk-more">
              <Link className="btn sm" href={rankingsPath(locale, { ...query, limit: limit + PAGE })} scroll={false}>
                {copy.showMore}
              </Link>
            </div>
          ) : null}
        </section>
      ) : null}
      {viewer.signedIn ? null : (
        <div className="rk-join">
          <a className="btn n17-dark" href={SIGN_UP_HREF}>
            {DEC17_NETWORK_COPY[locale].menu.guestJoin} <span aria-hidden="true">↗</span>
          </a>
        </div>
      )}
    </ScreenFrame>
  );
}
