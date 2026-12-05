import { NextResponse, type NextRequest } from "next/server";

import { getSession } from "@/lib/auth-guard";
import { canActAs } from "@/lib/club/ownership";
import { proState } from "@/lib/club/pro";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { profileAnalytics } from "@/lib/club/stats";
import { analyticsCsv, parseAnalyticsRange, VIEW_SOURCES } from "@/lib/club/stats-rules";
import { resolveAppLocale } from "@/lib/i18n/app-locale";
import { format } from "@/lib/i18n/format";
import { NETWORK_PAY_COPY } from "@/lib/i18n/network";
import { GROWTH_COPY } from "@/lib/i18n/network-growth";

/**
 * The analytics page's "Export CSV" (design export-analytics; Network Pro):
 * repget-network-analytics.csv with Metric,Period,Value - the range's
 * totals (profile views, website clicks, followers, content impressions,
 * upvotes), the discovery sources, then each day's (or, for All time, each
 * month's) views and clicks. Only for a member who may act as the profile
 * and only while it has Pro; the words are in the member's language.
 */

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "signin" }, { status: 401 });
  const id = request.nextUrl.searchParams.get("id") ?? "";
  if (!UUID.test(id)) return NextResponse.json({ error: "no_profile" }, { status: 400 });
  const range = parseAnalyticsRange(request.nextUrl.searchParams.get("range"));
  try {
    if (!(await canActAs(session.user.id, id))) return NextResponse.json({ error: "no_profile" }, { status: 403 });
    if (!(await proState(id)).pro) return NextResponse.json({ error: "needs_pro" }, { status: 403 });
    const locale = await resolveAppLocale(session.user.id);
    const pay = NETWORK_PAY_COPY[locale].analytics;
    const g = GROWTH_COPY[locale].analytics;
    const data = await profileAnalytics(id, range);
    const period = range === "all" ? g.allTime : format(pay.days, { count: Number(range) });
    const rows: [string, string, number][] = [
      [pay.views, period, data.totals.views],
      [pay.clicks, period, data.totals.clicks],
      [g.followers, period, data.followersTotal],
      [g.impressions, period, data.impressions],
      [pay.upvotes, period, data.totals.upvotes],
      ...VIEW_SOURCES.map((source): [string, string, number] => [`${g.sourcesTitle}: ${g.sources[source]}`, period, data.sources[source]]),
      ...data.series.flatMap((point): [string, string, number][] => [
        [pay.views, point.day, point.views],
        [pay.clicks, point.day, point.clicks],
      ]),
    ];
    const body = analyticsCsv([g.csvMetric, g.csvPeriod, g.csvValue], rows);
    return new NextResponse(`﻿${body}`, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="repget-network-analytics.csv"',
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    if (isMissingClubSchema(error)) return NextResponse.json({ error: "unavailable" }, { status: 503 });
    throw error;
  }
}
