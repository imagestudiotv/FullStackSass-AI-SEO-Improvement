import Link from "next/link";

import type { PostExtras } from "@/lib/club/engage-data";
import { ENGAGE_PATHS } from "@/lib/club/engage-config";
import type { FeedPost } from "@/lib/club/feed";
import { explorePath, profilePath } from "@/lib/club/links";
import type { SavedProfile } from "@/lib/club/saves";
import { timeAgo } from "@/lib/club/time";
import type { Locale } from "@/lib/i18n/config";
import { formatNumber } from "@/lib/i18n/format";
import { ENGAGE_COPY, NETWORK_COPY } from "@/lib/i18n/network";

import { AppFrame } from "./app-frame";
import { Avatar } from "./avatar";
import { SaveButton } from "./engage-buttons";
import { EngageIcon } from "./engage-icon";
import { PostCard } from "./post-card";
import { postEngageCopy, postEngageProps } from "./post-engage";

/**
 * /network/saved (design savedPage): the member's saved posts (as full
 * post cards) and saved profiles, with the empty state that sends them to
 * Explore.
 */
export function SavedView({
  locale,
  tab,
  posts,
  profiles,
  extras,
  ownProfileIds,
  manageProfileIds = ownProfileIds,
  upvotedIds = [],
  followingIds = [],
  now = new Date(),
}: {
  locale: Locale;
  tab: "posts" | "profiles";
  posts: FeedPost[];
  profiles: SavedProfile[];
  extras: PostExtras | null;
  /** The profile the member acts as. */
  ownProfileIds: string[];
  /** Every profile of their account (edit and delete). */
  manageProfileIds?: string[];
  upvotedIds?: string[];
  /** Authors the acting profile follows (their cards say Following). */
  followingIds?: string[];
  now?: Date;
}) {
  const copy = ENGAGE_COPY[locale];
  const s = copy.saved;
  const network = NETWORK_COPY[locale];
  const cardCopy = postEngageCopy(locale);
  const own = new Set(ownProfileIds);
  const manage = new Set(manageProfileIds);
  const upvoted = new Set(upvotedIds);
  const followed = new Set(followingIds);
  const empty = tab === "posts" ? posts.length === 0 : profiles.length === 0;
  return (
    <AppFrame eyebrow={network.network} title={s.title} subtitle={s.subtitle}>
      <div className="panel" style={{ padding: "0 18px", marginBottom: 16 }}>
        <div className="tabs">
          <Link className={tab === "posts" ? "active" : ""} href={ENGAGE_PATHS.saved}>
            {s.posts}
          </Link>
          <Link className={tab === "profiles" ? "active" : ""} href={`${ENGAGE_PATHS.saved}?tab=profiles`}>
            {s.profiles}
          </Link>
        </div>
      </div>
      {empty ? (
        <div className="panel empty">
          <EngageIcon name="bookmark" />
          <h3>{s.emptyTitle}</h3>
          <p>{s.emptyBody}</p>
          <Link className="btn primary" href={explorePath(locale)}>
            {s.explore}
          </Link>
        </div>
      ) : tab === "posts" ? (
        <div className="stack">
          {posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              locale={locale}
              copy={network.feed}
              when={timeAgo(post.createdAt, now, network.feed)}
              upvoted={upvoted.has(post.id)}
              following={followed.has(post.author.id)}
              own={own.has(post.author.id)}
              manage={manage.has(post.author.id)}
              signIn={null}
              engage={extras ? { ...postEngageProps(post, extras, locale, now, cardCopy), saved: true } : null}
            />
          ))}
        </div>
      ) : (
        <div className="explore-list">
          {profiles.map((profile) => (
            <article className="panel explore-list-card" key={profile.id}>
              <Link href={profilePath(locale, profile.handle)} aria-label={profile.businessName}>
                <Avatar name={profile.businessName} handle={profile.handle} logoUrl={profile.logoUrl} />
              </Link>
              <div className="explore-list-info grow">
                <Link href={profilePath(locale, profile.handle)}>
                  <b>{profile.businessName}</b>
                </Link>
                <div className="muted small">
                  @{profile.handle}
                  {profile.category ? ` · ${profile.category}` : ""}
                </div>
                {profile.description ? <p className="sub small">{profile.description}</p> : null}
              </div>
              <div className="explore-list-side">
                <span className="mini-votes">
                  <EngageIcon name="up" className="sm" /> {formatNumber(profile.upvotes, locale)}
                </span>
                <SaveButton targetType="profile" targetId={profile.id} initialOn labels={cardCopy.save} signInHref={null} className="btn sm" />
              </div>
            </article>
          ))}
        </div>
      )}
    </AppFrame>
  );
}
