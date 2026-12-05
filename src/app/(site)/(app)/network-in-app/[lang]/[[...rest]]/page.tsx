import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ExplorePage, exploreMetadata, type ExploreSearch } from "@/components/network/explore-page";
import { FeedPage, feedMetadata, type FeedSearch } from "@/components/network/feed-page";
import { memberView } from "@/components/network/member-view-state";
import { PostPage, postPageMetadata } from "@/components/network/post-page";
import { ProfilePage, profilePageMetadata } from "@/components/network/profile-page";
import { TrendingPage, trendingMetadata, type TrendingSearch } from "@/components/network/trending-page";
import { parseMemberView } from "@/lib/club/member-view";

/**
 * The design's member view of the public Network pages (lib/club/member-view.ts):
 * the feed, Explore, Trending, a profile and a discussion, inside the
 * dashboard (this layout: the app's sidebar, header and bell). Reached only
 * through the proxy's rewrite of the public address for a request with a
 * session cookie, so the address bar keeps /network, /@handle, ...
 */
export const dynamic = "force-dynamic";

type Search = FeedSearch & ExploreSearch & TrendingSearch & { tab?: string; paid?: string };
type Props = { params: Promise<{ lang: string; rest?: string[] }>; searchParams: Promise<Search> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, rest } = await params;
  const route = parseMemberView(lang, rest);
  if (!route) return {};
  if (route.kind === "feed") return feedMetadata(route.locale);
  if (route.kind === "explore") return exploreMetadata(route.locale);
  if (route.kind === "trending") return trendingMetadata(route.locale);
  if (route.kind === "profile") return profilePageMetadata(route.locale, route.handle);
  return postPageMetadata(route.locale, route.id);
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
  if (route.kind === "profile") return <ProfilePage locale={route.locale} handle={route.handle} tab={search.tab} paid={search.paid} />;
  return <PostPage locale={route.locale} id={route.id} />;
}
