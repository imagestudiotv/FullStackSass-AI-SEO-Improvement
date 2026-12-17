import "server-only";

import { postExtras } from "@/lib/club/engage-data";
import type { FeedPost } from "@/lib/club/feed";
import { timeAgo } from "@/lib/club/time";
import { viewerMarks, type ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_COPY } from "@/lib/i18n/network";

import { countImpressions } from "./feed-items";
import { RespondButton } from "./opportunity-respond";
import { OpportunityOf, PostCard } from "./post-card";
import { postEngageCopy, postEngageProps } from "./post-engage";
import { PostText } from "./post-text";
import { signInHref } from "./shell";

import "./network-opportunities.css";

/** Opportunities as the feed's cards (16 Dec 2026 design oppCard): Business Opportunities, and Search Network's tab. */
export async function OpportunityCards({ locale, viewer, posts, here }: { locale: Locale; viewer: ClubViewer; posts: FeedPost[]; here: string }) {
  const [marks, extras] = await Promise.all([
    viewerMarks(viewer, { postIds: posts.map((post) => post.id), profileIds: [...new Set(posts.map((post) => post.author.id))] }),
    postExtras(posts, viewer),
  ]);
  await countImpressions(posts, viewer);
  const copy = NETWORK_COPY[locale].feed;
  const engageCopy = postEngageCopy(locale);
  const now = new Date();
  return (
    <div className="paged-feed">
      {posts.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          locale={locale}
          copy={copy}
          when={timeAgo(post.createdAt, now, copy)}
          upvoted={marks.upvotedPosts.has(post.id)}
          following={marks.following.has(post.author.id)}
          own={marks.own.has(post.author.id)}
        manage={marks.manage.has(post.author.id)}
          signIn={viewer.signedIn ? null : signInHref(here)}
          engage={postEngageProps(post, extras, locale, now, engageCopy)}
        />
      ))}
    </div>
  );
}

/** A search result's "View & respond": the whole opportunity and the answer, in one dialog. */
export function ViewAndRespond({ post, locale, signIn, label }: { post: FeedPost; locale: Locale; /** Null when signed in. */ signIn: string | null; label: string }) {
  return (
    <RespondButton postId={post.id} author={{ handle: post.author.handle, name: post.author.businessName }} signIn={signIn} locale={locale} trigger={label}>
      <OpportunityOf post={post} locale={locale} text={<PostText text={post.body} locale={locale} full />} />
    </RespondButton>
  );
}
