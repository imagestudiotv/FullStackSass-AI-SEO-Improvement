import type { Metadata } from "next";
import Link from "next/link";

import { loadPayContext, PayFrame, type PaySearch } from "@/components/network/pay/pay-frame";
import { PayIcon, type PayIconName } from "@/components/network/pay/pay-icon";
import { ViewsChart } from "@/components/network/pay/views-chart";
import { feedPath } from "@/lib/club/links";
import { ANALYTICS_PATH, ANALYTICS_RANGES, FREE_ANALYTICS_RANGE, PRO_PATH, type AnalyticsRange } from "@/lib/club/pay-config";
import { proState } from "@/lib/club/pro";
import { changePercent, profileAnalytics, topPosts } from "@/lib/club/stats";
import { format, formatDate, formatNumber } from "@/lib/i18n/format";

/**
 * /network/analytics - visibility analytics (the design's analyticsPage):
 * profile views, website clicks, upvotes and new followers for 7 days
 * (everyone), 30 and 90 days (Network Pro), the views chart, the share of
 * each kind of engagement and the profile's best posts. Measured, not the
 * design's sample numbers (lib/club/stats.ts).
 */
export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Analytics | RepGet Network" };

type Props = { searchParams: Promise<PaySearch> };

export default async function NetworkAnalyticsPage({ searchParams }: Props) {
  const search = await searchParams;
  const context = await loadPayContext(search);
  const { copy, locale, profile } = context;
  const state = profile ? await proState(profile.id) : null;
  const wanted = Number(search.range) as AnalyticsRange;
  const range: AnalyticsRange = state?.pro && ANALYTICS_RANGES.includes(wanted) ? wanted : FREE_ANALYTICS_RANGE;
  const [data, posts] = profile ? await Promise.all([profileAnalytics(profile.id, range), topPosts(profile.id)]) : [null, []];
  const stats: [string, number, number, PayIconName][] = data
    ? [
        [copy.analytics.views, data.totals.views, data.previous.views, "eye"],
        [copy.analytics.clicks, data.totals.clicks, data.previous.clicks, "external"],
        [copy.analytics.upvotes, data.totals.upvotes, data.previous.upvotes, "up"],
        [copy.analytics.followers, data.totals.followers, data.previous.followers, "users"],
      ]
    : [];
  const total = stats.reduce((sum, [, value]) => sum + value, 0);
  const labels = data ? [0, 1, 2, 3].map((part) => data.series[Math.round((part * (data.series.length - 1)) / 3)]?.day ?? "").map((day) => (day ? formatDate(`${day}T12:00:00Z`, locale, { day: "numeric", month: "short" }) : "")) : [];
  const rangeHref = (days: number) => `${ANALYTICS_PATH}?id=${profile?.id ?? ""}&range=${days}`;
  return (
    <PayFrame context={context} search={search} path={ANALYTICS_PATH} title={copy.analytics.title} subtitle={copy.analytics.subtitle}>
      {profile && data ? (
        <>
          <div className="row between flexwrap" style={{ marginBottom: 15 }}>
            <span className="strong">{profile.businessName}</span>
            <div className="pills">
              {ANALYTICS_RANGES.map((days) =>
                state?.pro || days === FREE_ANALYTICS_RANGE ? (
                  <Link key={days} className={`pill ${range === days ? "active" : ""}`} href={rangeHref(days)}>
                    {format(copy.analytics.days, { count: days })}
                  </Link>
                ) : (
                  <Link key={days} className="pill" href={`${PRO_PATH}?id=${profile.id}`} title={copy.analytics.unlock}>
                    <PayIcon name="lock" className="sm" /> {format(copy.analytics.days, { count: days })} · {copy.analytics.pro}
                  </Link>
                ),
              )}
            </div>
          </div>
          <div className="cards4">
            {stats.map(([label, value, before, icon]) => {
              const change = changePercent(value, before);
              return (
                <div className="panel statcard" key={label}>
                  <div className="stat-label">
                    {label}
                    <PayIcon name={icon} />
                  </div>
                  <div className="metric">{formatNumber(value, locale)}</div>
                  <div className="stat-note">
                    {change === null ? (
                      value === 0 ? copy.analytics.noActivity : " "
                    ) : (
                      <>{format(copy.analytics.vsPrevious, { change: `${change >= 0 ? "+" : ""}${change}%` })}</>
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
                <span className="chip purple">{format(copy.analytics.days, { count: range })}</span>
              </div>
              <ViewsChart values={data.series.map((point) => point.views)} labels={labels} ariaLabel={copy.analytics.viewsOverTime} />
            </div>
            <div className="panel pad">
              <div className="section-head">
                <h3>{copy.analytics.engagement}</h3>
                {state?.pro ? null : <span className="chip purple">{copy.analytics.pro}</span>}
              </div>
              {stats.map(([label, value]) => {
                const share = total > 0 ? Math.round((value / total) * 100) : 0;
                return (
                  <div className="barline" key={label}>
                    <span>{label}</span>
                    <div className="progress">
                      <span style={{ width: `${share}%` }} />
                    </div>
                    <b>{share}%</b>
                  </div>
                );
              })}
              {state?.pro ? null : (
                <div style={{ marginTop: 11 }}>
                  <Link className="btn soft full" href={`${PRO_PATH}?id=${profile.id}`}>
                    <PayIcon name="lock" /> {copy.analytics.unlock}
                  </Link>
                </div>
              )}
            </div>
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
                    <th>{copy.analytics.upvotesCol}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {posts.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="muted">
                        {copy.analytics.noPosts}
                      </td>
                    </tr>
                  ) : (
                    posts.map((post) => (
                      <tr key={post.id}>
                        <td className="strong">{post.body.replace(/\s+/g, " ").slice(0, 70)}</td>
                        <td>{formatNumber(Number(post.upvotes), locale)}</td>
                        <td>
                          <Link className="textlink" href={feedPath(locale)}>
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
