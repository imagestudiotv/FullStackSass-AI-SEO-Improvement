import type { ConnectionMark } from "@/lib/club/connection-rules";
import type { PostExtras } from "@/lib/club/engage-data";
import { rpLevel } from "@/lib/club/engage-rules";
import { profilePath } from "@/lib/club/links";
import type { PollView } from "@/lib/club/polls";
import { timeAgo } from "@/lib/club/time";
import type { Locale } from "@/lib/i18n/config";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";
import { NETWORK_DEC8_COPY } from "@/lib/i18n/network-dec8";

import type { CommentItem, CommentsCopy, CommentWriters } from "./comments";
import type { PollCopy } from "./poll";
import { rankCopy, type RankCopy } from "./rank-copy";

/**
 * What a post card shows in the engagement wave (docs/network.md, "Wave 2"),
 * from the page's PostExtras (lib/club/engage-data.ts): its comments with
 * their times and authors' levels, its poll, its author's reputation and
 * whether the viewer saved it, plus the words the client parts need.
 */

export type PostEngageCopy = { comments: CommentsCopy; polls: PollCopy; rank: RankCopy; save: { save: string; saved: string } };

/** `open`: the post's discussion page (the thread shows, the text is whole); `views`: its impressions. */
export type PostEngageProps = { comments: CommentItem[]; poll: PollView | null; rp: number; saved: boolean; open: boolean; views: number; /** How the viewer's business stands to the author (an introduction's Connect). */ connection?: ConnectionMark | null; /** Who the viewer may comment as ("Commenting as"). */ writers?: CommentWriters | null; copy: PostEngageCopy };

export function postEngageCopy(locale: Locale): PostEngageCopy {
  const copy = ENGAGE_COPY[locale];
  return {
    comments: { ...copy.comments, generic: copy.common.generic, signin: copy.common.signin, thread: NETWORK_DEC8_COPY[locale].thread },
    polls: { ...copy.polls, generic: copy.common.generic },
    rank: rankCopy(copy),
    save: { save: copy.saved.save, saved: copy.saved.saved },
  };
}

export function postEngageProps(post: { id: string; author: { id: string } }, extras: PostExtras, locale: Locale, now: Date, copy: PostEngageCopy, open = false): PostEngageProps {
  const feed = NETWORK_COPY[locale].feed;
  const comments: CommentItem[] = (extras.comments.get(post.id) ?? []).map((comment) => ({
    id: comment.id,
    parentId: comment.parentId,
    body: comment.body,
    when: timeAgo(comment.createdAt, now, feed),
    upvotes: comment.upvotes,
    upvoted: comment.upvoted,
    own: comment.own,
    manage: comment.manage ?? comment.own,
    level: rpLevel(extras.rp.get(comment.author.id) ?? 0).index,
    rp: extras.rp.get(comment.author.id) ?? 0,
    author: { handle: comment.author.handle, businessName: comment.author.businessName, logoUrl: comment.author.logoUrl, href: profilePath(locale, comment.author.handle) },
  }));
  return {
    comments,
    poll: extras.polls.get(post.id) ?? null,
    rp: extras.rp.get(post.author.id) ?? 0,
    saved: extras.saved.has(post.id),
    open,
    views: extras.views?.get(post.id) ?? 0,
    connection: extras.connections?.get(post.author.id) ?? null,
    writers: extras.writers ?? null,
    copy,
  };
}
