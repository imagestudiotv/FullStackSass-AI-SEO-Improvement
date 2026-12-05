import "server-only";

import { headers } from "next/headers";
import { after } from "next/server";
import { Fragment, type ReactNode } from "react";

import { AD_EVERY, FEED_MAX } from "@/lib/club/config";
import { postExtras } from "@/lib/club/engage-data";
import { listFeed, type FeedPost, type FeedSort } from "@/lib/club/feed";
import { adAfter } from "@/lib/club/post-rules";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { isBotAgent } from "@/lib/club/stats";
import { timeAgo } from "@/lib/club/time";
import { viewerMarks, type ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_COPY } from "@/lib/i18n/network";

import { networkAdFor } from "./pay/sponsored";
import { PostCard } from "./post-card";
import { postEngageCopy, postEngageProps } from "./post-engage";
import { signInHref } from "./shell";

/**
 * A batch of the feed (design renderFeedStream): the post cards with the
 * AdSense unit after every 5th post - never after the very last one - and
 * their impressions counted after the response. The feed page renders the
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

export async function feedBatch(input: { locale: Locale; viewer: ClubViewer; sort: FeedSort; topic: string | null; offset: number; limit: number; here: string }): Promise<FeedBatch> {
  const { locale, viewer, sort, topic, offset } = input;
  const limit = Math.max(1, Math.min(input.limit, FEED_MAX - offset));
  let posts: FeedPost[] = [];
  if (offset < FEED_MAX) {
    try {
      posts = await listFeed({ sort, limit: limit + 1, offset, topic, hiddenFor: viewer.userId });
    } catch (error) {
      // Before the migrations (0110, and drizzle/pending/feed.sql's columns and tables): an empty feed.
      if (!isMissingClubSchema(error)) throw error;
    }
  }
  const more = posts.length > limit && offset + limit < FEED_MAX;
  posts = posts.slice(0, limit);
  const [marks, ad, extras] = await Promise.all([
    viewerMarks(viewer, { postIds: posts.map((post) => post.id), profileIds: [...new Set(posts.map((post) => post.author.id))] }),
    networkAdFor(locale, viewer),
    postExtras(posts, viewer),
  ]);
  await countImpressions(posts, viewer);
  const copy = NETWORK_COPY[locale].feed;
  const engageCopy = postEngageCopy(locale);
  const signIn = viewer.signedIn ? null : signInHref(input.here);
  const now = new Date();
  const total = offset + posts.length;
  const nodes = posts.map((post, index) => (
    <Fragment key={post.id}>
      <PostCard
        post={post}
        locale={locale}
        copy={copy}
        when={timeAgo(post.createdAt, now, copy)}
        upvoted={marks.upvotedPosts.has(post.id)}
        following={marks.following.has(post.author.id)}
        own={marks.own.has(post.author.id)}
        signIn={signIn}
        engage={postEngageProps(post, extras, locale, now, engageCopy)}
      />
      {ad && adAfter(offset + index, total, more, AD_EVERY) ? <div className="rgn-ad">{ad}</div> : null}
    </Fragment>
  ));
  return { nodes, count: posts.length, more, posts };
}
