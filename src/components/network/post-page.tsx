import "server-only";

import type { Metadata } from "next";
import Link from "next/link";
import { cache } from "react";

import { DISCUSSION_COMMENTS } from "@/lib/club/engage-config";
import { loadEngageSummary, postExtras } from "@/lib/club/engage-data";
import { getPost, type FeedPost } from "@/lib/club/feed";
import { feedPath } from "@/lib/club/links";
import { mentionsToPlain } from "@/lib/club/mention-rules";
import { postPath } from "@/lib/club/post-rules";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { timeAgo } from "@/lib/club/time";
import { loadViewer, viewerMarks } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { FEED_COPY } from "@/lib/i18n/network-feed";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { EngageIcon } from "./engage-icon";
import { railData } from "./feed-page";
import { countImpressions } from "./feed-items";
import { Icon } from "./icon";
import { PostCard } from "./post-card";
import { postEngageCopy, postEngageProps } from "./post-engage";
import { networkAdFor } from "./pay/sponsored";
import { NetworkShell, signInHref } from "./shell";

/**
 * /post/<id> - a post's discussion (design render() for /post/:id): "Back to
 * feed", the post in full with its discussion open, and the rails; or "Post
 * not found" when it was removed or deleted. Comments, shares and
 * notifications point here (lib/club/post-rules.ts postPath).
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Read once per request (the metadata and the page both ask). */
const findPost = cache(async (id: string): Promise<FeedPost | null> => {
  if (!UUID.test(id)) return null;
  try {
    return await getPost(id);
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return null;
  }
});

export async function postPageMetadata(locale: Locale, id: string): Promise<Metadata> {
  const copy = FEED_COPY[locale].post;
  const post = await findPost(id);
  if (!post) return { title: { absolute: copy.metaTitle }, robots: { index: false, follow: true } };
  // An introduction, an opportunity, a launch and a growth story have a headline.
  const excerpt = `${post.title ? `${post.title}. ` : ""}${mentionsToPlain(post.body)}`.replace(/\s+/g, " ").trim().slice(0, 155);
  return {
    title: { absolute: copy.metaTitle },
    description: excerpt ? `${post.author.businessName}: ${excerpt}` : copy.metaDescription,
    ...publicPageMetadata(postPath("en", post.id), { locale: "en" }),
  };
}

export async function PostPage({ locale, id }: { locale: Locale; id: string }) {
  const copy = NETWORK_COPY[locale];
  const feedCopy = FEED_COPY[locale];
  const viewer = await loadViewer();
  const here = postPath(locale, id);
  const [post, rails, engage] = await Promise.all([findPost(id), railData(), loadEngageSummary(viewer)]);
  let content;
  if (!post) {
    content = (
      <div className="panel empty">
        <EngageIcon name="file" />
        <h3>{feedCopy.post.notFoundTitle}</h3>
        <p>{feedCopy.post.notFoundBody}</p>
        <Link className="btn primary" href={feedPath(locale)}>
          {feedCopy.post.back}
        </Link>
      </div>
    );
  } else {
    const [marks, extras, ad] = await Promise.all([
      viewerMarks(viewer, { postIds: [post.id], profileIds: [post.author.id] }),
      postExtras([post], viewer, { commentsPerPost: DISCUSSION_COMMENTS }),
      // The feed's AdSense unit under the discussion (Daniel, 2026-12-08); none for Pro, as in the feed.
      networkAdFor(locale, viewer),
    ]);
    await countImpressions([post], viewer);
    const now = new Date();
    content = (
      <div className="content-grid">
        <section className="feed-main">
          <Link className="btn ghost sm" href={feedPath(locale)}>
            <Icon name="arrowleft" /> {feedCopy.post.back}
          </Link>
          <PostCard
            post={post}
            locale={locale}
            copy={copy.feed}
            when={timeAgo(post.createdAt, now, copy.feed)}
            upvoted={marks.upvotedPosts.has(post.id)}
            following={marks.following.has(post.author.id)}
            own={marks.own.has(post.author.id)}
        manage={marks.manage.has(post.author.id)}
        accountProfiles={marks.manage}
            signIn={viewer.signedIn ? null : signInHref(here)}
            engage={postEngageProps(post, extras, locale, now, postEngageCopy(locale), true)}
          />
          {ad ? <div className="rgn-ad">{ad}</div> : null}
        </section>
      </div>
    );
  }
  return (
    <NetworkShell locale={locale} viewer={viewer} active="feed" rail="rail" here={here} ranking={rails.ranking} topics={rails.topics} engage={engage}>
      {content}
    </NetworkShell>
  );
}
