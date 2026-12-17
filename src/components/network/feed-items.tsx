import "server-only";

import { headers } from "next/headers";
import { after } from "next/server";
import { Fragment, type ReactNode } from "react";

import { AD_EVERY, AD_FIRST, FEED_MAX, TOP_POSTS_ON_FEED } from "@/lib/club/config";
import { countryLabel } from "@/lib/club/countries";
import { postExtras } from "@/lib/club/engage-data";
import { listFeed, type FeedPost, type FeedSort } from "@/lib/club/feed";
import { businessesYouMightLike, type BusinessCard } from "@/lib/club/businesses";
import { explorePath, profilePath } from "@/lib/club/links";
import type { PostKind } from "@/lib/club/post-kinds";
import { BUSINESSES_AFTER, feedSlots } from "@/lib/club/post-rules";
import { profileColor } from "@/lib/club/profile-look";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { isBotAgent } from "@/lib/club/stats";
import { topPostIds } from "@/lib/club/top-posts";
import { timeAgo } from "@/lib/club/time";
import { viewerMarks, type ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { NETWORK_DEC8_COPY } from "@/lib/i18n/network-dec8";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";

import { BusinessesCarousel } from "./businesses-carousel";

import { networkAdFor } from "./pay/sponsored";

import "./network-dec8.css";
import { PostCard } from "./post-card";
import { postEngageCopy, postEngageProps } from "./post-engage";
import { signInHref } from "./shell";

/**
 * A batch of the feed (design renderFeedStream): the post cards with the
 * AdSense unit after every 5th post - never after the very last one - and
 * "Businesses you might like" after the 5th (Daniel, 2026-12-08; the unit
 * that would sit there moves one post down: lib/club/post-rules.ts
 * feedSlots), and their impressions counted after the response. The feed page renders the
 * first batch; the infinite scroll asks for the next ones
 * (feed-load.ts loadFeedAction) with the same code.
 */

/**
 * Counts impressions after the response: not for a bot, not for the
 * viewer's own posts. Never fails the page (outside a request - a test -
 * there is nothing to schedule).
 */
export async function countImpressions(posts: { id: string; author: { id: string } }[], viewer: ClubViewer): Promise<void> {
  const own = new Set(viewer.profiles.map((profile) => profile.id));
  const ids = posts.filter((post) => !own.has(post.author.id)).map((post) => post.id);
  if (ids.length === 0) return;
  try {
    const agent = (await headers()).get("user-agent");
    if (isBotAgent(agent)) return;
    after(async () => {
      try {
        const { recordPostImpressions } = await import("@/lib/club/post-stats");
        await recordPostImpressions(ids);
      } catch (error) {
        if (!isMissingClubSchema(error)) console.error("[club] post impressions not counted", error);
      }
    });
  } catch {
    // No request scope: nothing to count.
  }
}

export type FeedBatch = { nodes: ReactNode; count: number; more: boolean; posts: FeedPost[] };

export async function feedBatch(input: { locale: Locale; viewer: ClubViewer; sort: FeedSort; topic: string | null; /** Only this kind of post (the feed's buttons); "all" or left out: every kind. */ filter?: "all" | PostKind; /** A post the page already shows (the sponsored placement): left out of the stream. */ skip?: string | null; offset: number; limit: number; here: string }): Promise<FeedBatch> {
  const { locale, viewer, sort, topic, offset } = input;
  const kind = input.filter && input.filter !== "all" ? input.filter : null;
  const limit = Math.max(1, Math.min(input.limit, FEED_MAX - offset));
  // The administrator's top posts open the whole feed in its recommended order, not a filtered or a "latest" one.
  const first = TOP_POSTS_ON_FEED && sort === "recommended" && !topic && !kind ? await topPostIds() : [];
  let posts: FeedPost[] = [];
  if (offset < FEED_MAX) {
    try {
      posts = await listFeed({ sort, limit: limit + 1, offset, topic, hiddenFor: viewer.userId, ...(kind ? { kind } : {}), ...(first.length ? { first } : {}), ...(input.skip ? { without: [input.skip] } : {}) });
    } catch (error) {
      // Before the migrations (0110, and 0111_network_gaps.sql's columns and tables): an empty feed.
      if (!isMissingClubSchema(error)) throw error;
    }
  }
  const more = posts.length > limit && offset + limit < FEED_MAX;
  posts = posts.slice(0, limit);
  // The carousel's place is in this batch (the 5th post of the whole feed, unfiltered feed only).
  const carouselHere = !topic && !kind && offset < BUSINESSES_AFTER && offset + posts.length >= BUSINESSES_AFTER;
  const [marks, ad, extras, businesses] = await Promise.all([
    viewerMarks(viewer, { postIds: posts.map((post) => post.id), profileIds: [...new Set(posts.map((post) => post.author.id))] }),
    networkAdFor(locale, viewer),
    postExtras(posts, viewer),
    carouselHere ? suggestedBusinesses(viewer) : Promise.resolve([] as BusinessCard[]),
  ]);
  await countImpressions(posts, viewer);
  const copy = NETWORK_COPY[locale].feed;
  const engageCopy = postEngageCopy(locale);
  const signIn = viewer.signedIn ? null : signInHref(input.here);
  const now = new Date();
  const total = offset + posts.length;
  const pcopy = PROFILE_COPY[locale];
  const carousel =
    businesses.length > 0 ? (
      <BusinessesCarousel
        items={businesses.map((item) => ({
          id: item.id,
          name: item.businessName,
          handle: item.handle,
          href: profilePath(locale, item.handle),
          description: item.description || pcopy.fallback.cardBio,
          logoUrl: item.logoUrl,
          coverUrl: item.coverUrl,
          color: profileColor(item.handle),
          category: item.category,
          country: countryLabel(item.country, pcopy.fallback.country),
        }))}
        exploreHref={explorePath(locale)}
        copy={NETWORK_DEC8_COPY[locale].businesses}
        follow={{ follow: copy.follow, following: copy.following, on: pcopy.header.followingToast, off: pcopy.header.unfollowedToast }}
        signInHref={signIn}
      />
    ) : null;
  const nodes = posts.map((post, index) => {
    const slots = feedSlots(offset + index, total, more, AD_EVERY, carousel !== null, AD_FIRST);
    return (
    <Fragment key={post.id}>
      <PostCard
        post={post}
        locale={locale}
        copy={copy}
        when={timeAgo(post.createdAt, now, copy)}
        upvoted={marks.upvotedPosts.has(post.id)}
        following={marks.following.has(post.author.id)}
        own={marks.own.has(post.author.id)}
        manage={marks.manage.has(post.author.id)}
        signIn={signIn}
        engage={postEngageProps(post, extras, locale, now, engageCopy)}
      />
      {slots.businesses ? carousel : null}
      {ad && slots.ad ? <div className="rgn-ad">{ad}</div> : null}
    </Fragment>
    );
  });
  return { nodes, count: posts.length, more, posts };
}

/** The carousel's businesses for this viewer; never fails the feed. */
async function suggestedBusinesses(viewer: ClubViewer): Promise<BusinessCard[]> {
  try {
    return await businessesYouMightLike({ ownIds: viewer.profiles.map((profile) => profile.id), actingId: viewer.acting?.id ?? null });
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error("[club] businesses you might like could not be read", error);
    return [];
  }
}
