import type { Metadata } from "next";
import Link from "next/link";

import { Avatar } from "@/components/network/avatar";
import { AnalyticsExportButton } from "@/components/network/pay/analytics-export";
import { loadPayContext, PayFrame, type PaySearch } from "@/components/network/pay/pay-frame";
import { PayIcon, type PayIconName } from "@/components/network/pay/pay-icon";
import { ViewsChart } from "@/components/network/pay/views-chart";
import { ANALYTICS_PATH } from "@/lib/club/pay-config";
import { proState } from "@/lib/club/pro";
import { changePercent, profileAnalytics, referralAnalytics, topPosts } from "@/lib/club/stats";
import { ANALYTICS_RANGE_KEYS, labelPositions, parseAnalyticsRange, sourceShares, VIEW_SOURCES, type AnalyticsRangeKey } from "@/lib/club/stats-rules";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";
import { GROWTH_COPY } from "@/lib/i18n/network-growth";

/**
 * /network/analytics - visibility analytics (the design's analyticsPage):
 * the "Export CSV" button (Network Pro; the locked dialog for Free), the
 * avatar and name, the ranges 7 / 30 / 90 days and All time (none locked,
 * as in the design), four cards (profile views, website clicks, followers
 * with the change, content impressions), the views chart, the discovery
 * sources, referral analytics (Pro), and the top-performing content with
 * impressions, upvotes and comments, each linking to its post. Measured,
 * not the design's sample numbers (lib/club/stats.ts).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Analytics | RepGet Network" };

type Props = { searchParams: Promise<PaySearch> };

/** The feed's post page (the feed stream's /post/[id] route). */
const postHref = (id: string) => `/post/${id}`;

export default async function NetworkAnalyticsPage({ searchParams }: Props) {
  const search = await searchParams;
  const context = await loadPayContext(search);
  const { copy, locale, profile } = context;
  const g = GROWTH_COPY[locale].analytics;
  const range: AnalyticsRangeKey = parseAnalyticsRange(search.range);
  const state = profile ? await proState(profile.id) : null;
  const pro = Boolean(state?.pro);
  const [data, posts, referrals] = profile ? await Promise.all([profileAnalytics(profile.id, range), topPosts(profile.id), pro ? referralAnalytics(profile.id) : null]) : [null, [], null];
  const all = range === "all";
  const stats: [string, number, number | null, PayIconName][] = data
    ? [
        [copy.analytics.views, data.totals.views, data.previous?.views ?? null, "eye"],
        [copy.analytics.clicks, data.totals.clicks, data.previous?.clicks ?? null, "external"],
        [g.followers, data.followersTotal, all ? null : data.followersBefore, "users"],
        [g.impressions, data.impressions, data.impressionsBefore, "chart"],
      ]
    : [];
  const positions = data ? labelPositions(data.series.length) : [];
  const labels = data
    ? positions.map((at, index) => {
        if (all) return index === 0 ? g.firstMonth : index === 3 ? g.latest : format(g.monthN, { n: at + 1 });
        const day = data.series[at]?.day;
        return day ? formatDate(`${day}T12:00:00Z`, locale, { day: "numeric", month: "short" }) : "";
      })
    : [];
  const rangeLabel = (key: AnalyticsRangeKey) => (key === "all" ? g.allTime : format(copy.analytics.days, { count: Number(key) }));
  const query = (extra: Record<string, string>) => new URLSearchParams({ ...(profile ? { id: profile.id } : {}), ...extra }).toString();
  const offerHref = `${ANALYTICS_PATH}?${query({ range, offer: "pro" })}`;
  const shares = data ? sourceShares(data.sources) : null;
  return (
    <PayFrame
      context={context}
      search={search}
      path={ANALYTICS_PATH}
      title={copy.analytics.title}
      subtitle={copy.analytics.subtitle}
      action={
        profile ? (
          <AnalyticsExportButton
            pro={pro}
            href={`/api/network/analytics/export?${query({ range })}`}
            offerHref={offerHref}
            copy={{ exportCsv: g.exportCsv, exportTitle: g.exportTitle, exportBody: g.exportBody, explorePro: g.explorePro, close: copy.common.close }}
          />
        ) : null
      }
    >
      {profile && data && shares ? (
        <>
          <div className="row between flexwrap" style={{ marginBottom: 15 }}>
            <div className="row">
              <Avatar name={profile.businessName} handle={profile.handle} logoUrl={profile.logoUrl} size="small" />
              <span className="strong">{profile.businessName}</span>
            </div>
            <div className="pills">
              {ANALYTICS_RANGE_KEYS.map((key) => (
                <Link key={key} className={`pill ${range === key ? "active" : ""}`} href={`${ANALYTICS_PATH}?${query({ range: key })}`}>
                  {rangeLabel(key)}
                </Link>
              ))}
            </div>
          </div>
          <div className="cards4">
            {stats.map(([label, value, before, icon]) => {
              const change = before === null ? null : changePercent(value, before);
              return (
                <div className="panel statcard" key={label}>
                  <div className="stat-label">
                    {label}
                    <PayIcon name={icon} />
                  </div>
                  <div className="metric">{formatNumber(value, locale)}</div>
                  <div className="stat-note">
                    {all ? (
                      g.lifetime
                    ) : change === null ? (
                      value === 0 ? (
                        copy.analytics.noActivity
                      ) : (
                        " "
                      )
                    ) : (
                      // The design colours the change: "<span class=green>+24%</span> vs previous period".
                      copy.analytics.vsPrevious.split("{change}").map((part, index) => (
                        <span key={index}>
                          {index > 0 ? <span className={change >= 0 ? "green" : ""}>{`${change >= 0 ? "+" : ""}${change}%`}</span> : null}
                          {part}
                        </span>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="dash-grid">
            <div className="panel pad">
              <div className="section-head">
                <h3>{copy.analytics.viewsOverTime}</h3>
                <span className="chip purple">{rangeLabel(range)}</span>
              </div>
              <ViewsChart values={data.series.map((point) => point.views)} labels={labels} ariaLabel={copy.analytics.viewsOverTime} />
            </div>
            <div className="panel pad">
              <div className="section-head">
                <h3>{g.sourcesTitle}</h3>
                {pro ? null : <span className="chip purple">{g.proPreview}</span>}
              </div>
              {VIEW_SOURCES.map((source) => (
                <div className="barline" key={source}>
                  <span>{g.sources[source]}</span>
                  <div className="progress">
                    <span style={{ width: `${shares[source]}%` }} />
                  </div>
                  <b>{shares[source]}%</b>
                </div>
              ))}
              <div className="divider" />
              <p className="muted small">{g.sourcesNote}</p>
              {pro ? null : (
                <div style={{ marginTop: 11 }}>
                  <Link className="btn soft full" href={offerHref}>
                    <PayIcon name="lock" /> {copy.analytics.unlock}
                  </Link>
                </div>
              )}
            </div>
          </div>
          <div className="panel pad" style={{ marginTop: 15 }}>
            <div className="section-head">
              <h3>{g.referralTitle}</h3>
              <span className="chip purple">{copy.analytics.pro}</span>
            </div>
            {referrals ? (
              <div className="cards4" style={{ marginBottom: 0 }}>
                {(
                  [
                    [g.referralSignups, referrals.signups, `${g.referralPending}: ${formatNumber(referrals.pending, locale)}`],
                    [g.referralValidated, referrals.validated, " "],
                    [g.referralCredits, referrals.credits, " "],
                    [g.referralRp, referrals.reputation, " "],
                  ] as const
                ).map(([label, value, note]) => (
                  <div className="panel statcard" key={label}>
                    <div className="stat-label">{label}</div>
                    <div className="metric">{formatNumber(value, locale)}</div>
                    <div className="stat-note">{note}</div>
                  </div>
                ))}
              </div>
            ) : (
              <>
                <p className="muted small">{g.referralLocked}</p>
                <div className="row flexwrap" style={{ marginTop: 11 }}>
                  <Link className="btn soft" href={offerHref}>
                    <PayIcon name="lock" /> {copy.analytics.unlock}
                  </Link>
                  <Link className="btn" href={`${ANALYTICS_PATH}?${query({ range, invite: "1" })}`}>
                    <PayIcon name="users" /> {g.referralInvite}
                  </Link>
                </div>
              </>
            )}
          </div>
          <div className="panel pad" style={{ marginTop: 15 }}>
            <div className="section-head">
              <h3>{copy.analytics.topContent}</h3>
            </div>
            <div className="table-wrap">
              <table className="datatable">
                <thead>
                  <tr>
                    <th>{copy.analytics.postCol}</th>
                    <th>{g.impressionsCol}</th>
                    <th>{copy.analytics.upvotesCol}</th>
                    <th>{g.commentsCol}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {posts.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="muted">
                        {copy.analytics.noPosts}
                      </td>
                    </tr>
                  ) : (
                    posts.map((post) => (
                      <tr key={post.id}>
                        <td className="strong">{post.body.replace(/\s+/g, " ").slice(0, 70)}</td>
                        <td>{formatNumber(post.impressions, locale)}</td>
                        <td>{formatNumber(post.upvotes, locale)}</td>
                        <td>{formatNumber(post.comments, locale)}</td>
                        <td>
                          <Link className="textlink" href={postHref(post.id)}>
                            {copy.analytics.view}
                          </Link>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <div className="notice" style={{ marginTop: 15 }}>
            <PayIcon name="chart" />
            <span>{copy.analytics.notice}</span>
          </div>
        </>
      ) : null}
    </PayFrame>
  );
}
