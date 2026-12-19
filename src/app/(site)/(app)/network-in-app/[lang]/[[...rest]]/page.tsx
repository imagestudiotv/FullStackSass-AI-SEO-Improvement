import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { DiscoveryPage, type DiscoverySearch } from "@/components/network/discovery-page";
import { ExplorePage, exploreMetadata, type ExploreSearch } from "@/components/network/explore-page";
import { FeedPage, feedMetadata, type FeedSearch } from "@/components/network/feed-page";
import { MeetPage, type MeetSearch } from "@/components/network/meet-page";
import { memberView } from "@/components/network/member-view-state";
import { OpportunitiesPage, type OpportunitiesSearch } from "@/components/network/opportunities-page";
import { PostPage, postPageMetadata } from "@/components/network/post-page";
import { ProfilePage, profilePageMetadata } from "@/components/network/profile-page";
import { RankingsPage, type RankingsSearch } from "@/components/network/rankings-page";
import { screenMetadata } from "@/components/network/screen-page";
import { SearchPage, type NetworkSearchParams } from "@/components/network/search-page";
import { TrendingPage, trendingMetadata, type TrendingSearch } from "@/components/network/trending-page";
import { parseMemberView } from "@/lib/club/member-view";
// RepGet Impact's public reports (docs/impact.md).
import { ImpactListPage, impactListMetadata } from "@/components/impact/list-page";

/**
 * The design's member view of the public Network pages (lib/club/member-view.ts):
 * the feed, Explore, Trending, a profile, a discussion and the redesign's
 * screens (lib/club/network-screens.ts), inside the
 * dashboard (this layout: the app's sidebar, header and bell). Reached only
 * through the proxy's rewrite of the public address for a request with a
 * session cookie, so the address bar keeps /network, /@handle, ...
 */
export const dynamic = "force-dynamic";

type Search = FeedSearch & ExploreSearch & TrendingSearch & MeetSearch & OpportunitiesSearch & NetworkSearchParams & RankingsSearch & DiscoverySearch & { tab?: string; paid?: string };
type Props = { params: Promise<{ lang: string; rest?: string[] }>; searchParams: Promise<Search> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, rest } = await params;
  const route = parseMemberView(lang, rest);
  if (!route) return {};
  if (route.kind === "feed") return feedMetadata(route.locale);
  if (route.kind === "explore") return exploreMetadata(route.locale);
  if (route.kind === "trending") return trendingMetadata(route.locale);
  if (route.kind === "impact") return impactListMetadata(route.locale);
  if (route.kind === "profile") return profilePageMetadata(route.locale, route.handle);
  if (route.kind === "post") return postPageMetadata(route.locale, route.id);
  return screenMetadata(route.locale, route.kind);
}

export default async function NetworkMemberViewPage({ params, searchParams }: Props) {
  const [{ lang, rest }, search] = await Promise.all([params, searchParams]);
  const route = parseMemberView(lang, rest);
  if (!route) notFound();
  // NetworkShell draws the dashboard variant for the rest of this render.
  memberView().inApp = true;
  if (route.kind === "feed") return <FeedPage locale={route.locale} search={search} />;
  if (route.kind === "explore") return <ExplorePage locale={route.locale} search={search} />;
  if (route.kind === "trending") return <TrendingPage locale={route.locale} search={search} />;
  if (route.kind === "impact") return <ImpactListPage locale={route.locale} search={search as { page?: string }} />;
  if (route.kind === "profile") return <ProfilePage locale={route.locale} handle={route.handle} tab={search.tab} paid={search.paid} />;
  if (route.kind === "post") return <PostPage locale={route.locale} id={route.id} />;
  if (route.kind === "meet") return <MeetPage locale={route.locale} search={search} />;
  if (route.kind === "opportunities") return <OpportunitiesPage locale={route.locale} search={search} />;
  if (route.kind === "search") return <SearchPage locale={route.locale} search={search} />;
  if (route.kind === "rankings") return <RankingsPage locale={route.locale} search={search} />;
  return <DiscoveryPage locale={route.locale} search={search} />;
}
