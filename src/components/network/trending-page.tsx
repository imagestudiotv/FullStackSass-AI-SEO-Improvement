import "server-only";

import type { Metadata } from "next";
import Link from "next/link";

import { FEED_MAX } from "@/lib/club/config";
import { loadEngageSummary, postExtras } from "@/lib/club/engage-data";
import type { FeedPost } from "@/lib/club/feed";
import { feedPath } from "@/lib/club/links";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { cleanTopic } from "@/lib/club/shell-rules";
import { timeAgo } from "@/lib/club/time";
import { allTopics, topDiscussions } from "@/lib/club/trending";
import { loadViewer, viewerMarks } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { SHELL_COPY } from "@/lib/i18n/network-shell";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { EngageIcon } from "./engage-icon";
import { countImpressions } from "./feed-items";
import { trendingPath } from "./network-frame";
import { PostCard } from "./post-card";
import { postEngageCopy, postEngageProps } from "./post-engage";
import { NetworkShell, signInHref } from "./shell";

/**
 * /network/trending (design trendingPage), in every language: "Explore
 * topics" with every hashtag in use, then the posts ranked by upvotes - all
 * of them ("Top discussions") or one topic's (?topic=), with the rail.
 */

export function trendingMetadata(locale: Locale): Metadata {
  const copy = SHELL_COPY[locale].trending;
  return { title: { absolute: copy.metaTitle }, description: copy.metaDescription, ...publicPageMetadata("/network/trending", { locale }) };
}

export type TrendingSearch = { topic?: string };

const SHOWN = Math.min(FEED_MAX, 50);

export async function TrendingPage({ locale, search }: { locale: Locale; search: TrendingSearch }) {
  const copy = SHELL_COPY[locale].trending;
  const feedCopy = NETWORK_COPY[locale].feed;
  const topic = cleanTopic(search.topic);
  const viewer = await loadViewer();
  let posts: FeedPost[] = [];
  let topics: { topic: string; posts: number }[] = [];
  try {
    [posts, topics] = await Promise.all([topDiscussions({ topic: topic || null, limit: SHOWN }), allTopics()]);
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  const [marks, extras, engage] = await Promise.all([
    viewerMarks(viewer, { postIds: posts.map((post) => post.id), profileIds: [...new Set(posts.map((post) => post.author.id))] }),
    postExtras(posts, viewer),
    loadEngageSummary(viewer),
  ]);
  await countImpressions(posts, viewer);
  const here = trendingPath(locale, topic || undefined);
  const signIn = viewer.signedIn ? null : signInHref(here);
  const engageCopy = postEngageCopy(locale);
  const now = new Date();
  const current = topics.find((item) => item.topic.toLowerCase() === topic.toLowerCase())?.topic ?? topic;
  return (
    <NetworkShell locale={locale} viewer={viewer} active="trending" here={here} topics={topics.slice(0, 5)} engage={engage}>
      <div className="content-grid">
        <section className="feed-main">
          <div className="page-head">
            <div>
              <div className="eyebrow">{copy.crumb}</div>
              <h1>{copy.title}</h1>
              <p>{copy.desc}</p>
            </div>
          </div>
          <div className="panel pad">
            <div className="section-head">
              <h3>{copy.topics}</h3>
              {topic ? (
                <Link className="textlink" href={trendingPath(locale)}>
                  {copy.clear}
                </Link>
              ) : null}
            </div>
            <div className="pills">
              <Link className={`pill ${topic ? "" : "active"}`.trim()} href={trendingPath(locale)}>
                {copy.all}
              </Link>
              {topics.map((item) => (
                <Link key={item.topic} className={`pill ${item.topic.toLowerCase() === topic.toLowerCase() ? "active" : ""}`.trim()} href={trendingPath(locale, item.topic)}>
                  #{item.topic}
                </Link>
              ))}
            </div>
          </div>
          <div className="row between">
            <h3>{topic ? `#${current}` : copy.top}</h3>
            <span className="muted small">{copy.ranked}</span>
          </div>
          {posts.length ? (
            posts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                locale={locale}
                copy={feedCopy}
                when={timeAgo(post.createdAt, now, feedCopy)}
                upvoted={marks.upvotedPosts.has(post.id)}
                following={marks.following.has(post.author.id)}
                own={marks.own.has(post.author.id)}
        manage={marks.manage.has(post.author.id)}
        accountProfiles={marks.manage}
                signIn={signIn}
                badge={null}
                engage={postEngageProps(post, extras, locale, now, engageCopy)}
              />
            ))
          ) : (
            <div className="panel empty">
              <EngageIcon name="trending" />
              <h3>{copy.emptyTitle}</h3>
              <p>{copy.emptyBody}</p>
              <Link className="btn primary" href={feedPath(locale, { compose: 1 })}>
                {copy.create}
              </Link>
            </div>
          )}
        </section>
      </div>
    </NetworkShell>
  );
}
