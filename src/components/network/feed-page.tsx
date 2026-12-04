import "server-only";

import type { Metadata } from "next";
import Link from "next/link";
import { Fragment } from "react";

import { AD_EVERY, FEED_MAX, FEED_PAGE_SIZE } from "@/lib/club/config";
import { listFeed, trendingTopics, type FeedPost, type FeedSort } from "@/lib/club/feed";
import { feedPath } from "@/lib/club/links";
import { isMissingClubSchema, miniRanking, type ClubCard } from "@/lib/club/profiles";
import { timeAgo } from "@/lib/club/time";
import { loadViewer, viewerMarks } from "@/lib/club/viewer";
import { loadEngageSummary, postExtras } from "@/lib/club/engage-data";
import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { Composer } from "./composer";
import { Icon } from "./icon";
import { PostCard } from "./post-card";
import { postEngageCopy, postEngageProps } from "./post-engage";
import { NetworkShell, signInHref } from "./shell";
import { SortSelect } from "./sort-select";
// The paid side (docs/network.md "Monetisation"): no ads for Pro, labelled sponsored slots.
import { networkAdFor, SponsoredChip, withSponsoredPosts } from "./pay/sponsored";

/**
 * /network - the Network's landing: the community feed (the design's
 * feedPage, visitor and member views), in every language.
 */

export function feedMetadata(locale: Locale): Metadata {
  const copy = NETWORK_COPY[locale].feed;
  return { title: { absolute: copy.metaTitle }, description: copy.metaDescription, ...publicPageMetadata("/network", { locale }) };
}

export type FeedSearch = { sort?: string; topic?: string; limit?: string };

/** The rails' data, shared by every Network page; empty before migration 0109. */
export async function railData(): Promise<{ ranking: ClubCard[]; topics: { topic: string; posts: number }[] }> {
  try {
    const [ranking, topics] = await Promise.all([miniRanking(3), trendingTopics(5)]);
    return { ranking, topics };
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return { ranking: [], topics: [] };
  }
}

export async function FeedPage({ locale, search }: { locale: Locale; search: FeedSearch }) {
  const copy = NETWORK_COPY[locale];
  const sort: FeedSort = search.sort === "latest" ? "latest" : "recommended";
  const topic = String(search.topic ?? "").replace(/^#/, "").slice(0, 30);
  const limit = Math.min(FEED_MAX, Math.max(FEED_PAGE_SIZE, Number.parseInt(search.limit ?? "", 10) || FEED_PAGE_SIZE));
  const viewer = await loadViewer();
  let posts: FeedPost[] = [];
  try {
    posts = await listFeed({ sort, limit: limit + 1, topic: topic || null });
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  const more = posts.length > limit;
  posts = posts.slice(0, limit);
  const placed = await withSponsoredPosts(posts, sort === "recommended" && !topic);
  const placedPosts = placed.map(({ item }) => item);
  const [rails, marks, ad, extras, engage] = await Promise.all([
    railData(),
    viewerMarks(viewer, { postIds: placedPosts.map((post) => post.id), profileIds: [...new Set(placedPosts.map((post) => post.author.id))] }),
    networkAdFor(locale, viewer),
    postExtras(placedPosts, viewer),
    loadEngageSummary(viewer),
  ]);
  const engageCopy = postEngageCopy(locale);
  const pollCopy = { ...ENGAGE_COPY[locale].polls, errors: { ...ENGAGE_COPY[locale].polls.errors, generic: ENGAGE_COPY[locale].common.generic } };
  const query = { sort: sort === "latest" ? "latest" : undefined, topic: topic || undefined };
  const here = feedPath(locale, query);
  const signIn = viewer.signedIn ? null : signInHref(here);
  const now = new Date();
  return (
    <NetworkShell locale={locale} viewer={viewer} active="feed" here={here} ranking={rails.ranking} topics={rails.topics} engage={engage}>
      <div className="content-grid">
        <section className="feed-main">
          <Composer
            copy={{ ...copy.feed, errors: copy.feed.errors }}
            author={viewer.acting ? { name: viewer.acting.businessName, handle: viewer.acting.handle, logoUrl: viewer.acting.logoUrl } : null}
            signInHref={signIn}
            poll={pollCopy}
          />
          {topic ? (
            <div className="directory-query row between">
              <span>
                <b>{format(copy.feed.topicTitle, { topic })}</b>
              </span>
              <Link className="textlink" href={feedPath(locale, { sort: query.sort })}>
                <Icon name="close" className="sm" /> {copy.feed.allPosts}
              </Link>
            </div>
          ) : null}
          <SortSelect
            value={sort}
            label={copy.feed.sortLabel}
            options={[
              { value: "recommended", label: copy.feed.recommended },
              { value: "latest", label: copy.feed.latest },
            ]}
            hrefs={{ recommended: feedPath(locale, { topic: query.topic }), latest: feedPath(locale, { sort: "latest", topic: query.topic }) }}
          />
          <div id="feedStream" className="paged-feed">
            {placed.length === 0 ? (
              <div className="panel empty">
                <Icon name="message" />
                <h3>{copy.feed.emptyTitle}</h3>
                <p>{copy.feed.emptyBody}</p>
              </div>
            ) : null}
            {placed.map(({ item: post, label }, index) => (
              <Fragment key={post.id}>
                <PostCard
                  post={post}
                  locale={locale}
                  copy={copy.feed}
                  when={timeAgo(post.createdAt, now, copy.feed)}
                  upvoted={marks.upvotedPosts.has(post.id)}
                  following={marks.following.has(post.author.id)}
                  own={marks.own.has(post.author.id)}
                  signIn={signIn}
                  badge={label ? <SponsoredChip label={label} locale={locale} /> : null}
                  engage={postEngageProps(post, extras, locale, now, engageCopy)}
                />
                {ad && (index + 1) % AD_EVERY === 0 ? <div className="rgn-ad">{ad}</div> : null}
              </Fragment>
            ))}
          </div>
          {more ? (
            <div className="feed-pagination">
              <Link className="btn feed-load-button" href={feedPath(locale, { ...query, limit: limit + FEED_PAGE_SIZE })} scroll={false}>
                <Icon name="plus" className="sm" /> {copy.feed.loadMore}
              </Link>
            </div>
          ) : null}
        </section>
      </div>
    </NetworkShell>
  );
}
