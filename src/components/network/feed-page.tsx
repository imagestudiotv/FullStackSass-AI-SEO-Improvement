import "server-only";

import type { Metadata } from "next";
import Link from "next/link";

import { PointsCard } from "@/components/points/points-box";
import { isComposeFormat } from "@/lib/club/compose-fields";
import { FEED_MAX, FEED_PAGE_SIZE } from "@/lib/club/config";
import { loadEngageSummary, postExtras } from "@/lib/club/engage-data";
import { trendingTopics, type FeedPost, type FeedSort } from "@/lib/club/feed";
import { EDIT_PROFILE_PATH, explorePath, feedPath } from "@/lib/club/links";
import { readFeedFilter } from "@/lib/club/post-kinds";
import { isMissingClubSchema, miniRanking, type ClubCard } from "@/lib/club/profiles";
import type { PromotionLabel } from "@/lib/club/pay-config";
import { sponsoredPosts } from "@/lib/club/promotions";
import { timeAgo } from "@/lib/club/time";
import { loadViewer, viewerMarks, type ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_FEED_COPY } from "@/lib/i18n/dec17-network-feed";
import { format } from "@/lib/i18n/format";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { FEED_COPY } from "@/lib/i18n/network-feed";
import { pointsEnabled } from "@/lib/points/switch";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { ComposeLink } from "./compose-open";
import { Composer } from "./composer";
import { FeedBusinesses } from "./feed-businesses";
import { FeedFilters, OpportunitiesPanel } from "./feed-filters";
import { feedBatch, countImpressions } from "./feed-items";
import { FeedStream } from "./feed-stream";
import { Icon } from "./icon";
import { PostCard } from "./post-card";
import { PublishedBanner } from "./published-banner";
import { postEngageCopy, postEngageProps } from "./post-engage";
import { NetworkShell, SIGN_UP_HREF, signInHref } from "./shell";
import { SortSelect } from "./sort-select";
// The paid side (docs/network.md "Monetisation"): the labelled chip of a paid placement.
import { SponsoredChip } from "./pay/sponsored";

/**
 * /network - the Network's landing: the community feed (the design's
 * feedPage, visitor and member views), in every language: the composer, the
 * sponsored placement under it (Promote a Post), the feed's buttons (For
 * you, Explore businesses, Opportunities, Growth stories, Polls: ?filter=,
 * 16 Dec 2026), the sort, the stream with its infinite scroll and the end
 * of the feed, or the empty state. "Explore businesses" lists businesses
 * instead of posts (feed-businesses.tsx). The sponsored placement and the
 * businesses' carousel belong to the whole feed, not to a filtered one.
 */

export function feedMetadata(locale: Locale): Metadata {
  const copy = NETWORK_COPY[locale].feed;
  return { title: { absolute: copy.metaTitle }, description: copy.metaDescription, ...publicPageMetadata("/network", { locale }) };
}

export type FeedSearch = { sort?: string; topic?: string; limit?: string; compose?: string; published?: string; /** lib/club/post-kinds.ts FEED_FILTERS. */ filter?: string; /** "Explore businesses": the words and the list. */ q?: string; type?: string };

/** The rails' data, shared by every Network page; empty before migration 0110. */
export async function railData(): Promise<{ ranking: ClubCard[]; topics: { topic: string; posts: number }[] }> {
  try {
    const [ranking, topics] = await Promise.all([miniRanking(3), trendingTopics(5)]);
    return { ranking, topics };
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return { ranking: [], topics: [] };
  }
}

type SponsoredEntry = { item: FeedPost; label: PromotionLabel };

/** The running Promote a Post shown above the stream; null when there is none. */
async function sponsoredEntry(): Promise<SponsoredEntry | null> {
  try {
    const [entry] = await sponsoredPosts(1);
    return entry ?? null;
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return null;
  }
}

/** The design's sponsoredFeed: one running Promote a Post, in full, under "Sponsored placement". */
async function SponsoredSlot({ locale, viewer, here, entry }: { locale: Locale; viewer: ClubViewer; here: string; entry: SponsoredEntry }) {
  const post = entry.item;
  const [marks, extras] = await Promise.all([viewerMarks(viewer, { postIds: [post.id], profileIds: [post.author.id] }), postExtras([post], viewer)]);
  await countImpressions([post], viewer);
  const copy = NETWORK_COPY[locale].feed;
  const now = new Date();
  return (
    <div>
      <div className="adlabel" style={{ padding: "0 3px 6px" }}>
        {FEED_COPY[locale].feed.sponsoredPlacement}
      </div>
      <PostCard
        post={post}
        locale={locale}
        copy={copy}
        when={timeAgo(post.createdAt, now, copy)}
        upvoted={marks.upvotedPosts.has(post.id)}
        following={marks.following.has(post.author.id)}
        own={marks.own.has(post.author.id)}
        manage={marks.manage.has(post.author.id)}
        accountProfiles={marks.manage}
        signIn={viewer.signedIn ? null : signInHref(here)}
        badge={<SponsoredChip label={entry.label} locale={locale} />}
        sponsored
        engage={postEngageProps(post, extras, locale, now, postEngageCopy(locale))}
      />
    </div>
  );
}

export async function FeedPage({ locale, search }: { locale: Locale; search: FeedSearch }) {
  const copy = NETWORK_COPY[locale];
  const feedCopy = FEED_COPY[locale];
  const words = DEC17_FEED_COPY[locale];
  const sort: FeedSort = search.sort === "latest" ? "latest" : "recommended";
  const filter = readFeedFilter(search.filter);
  const businesses = filter === "businesses";
  const topic = businesses ? "" : String(search.topic ?? "").replace(/^#/, "").slice(0, 30);
  const limit = Math.min(FEED_MAX, Math.max(FEED_PAGE_SIZE, Number.parseInt(search.limit ?? "", 10) || FEED_PAGE_SIZE));
  const viewer = await loadViewer();
  const query = { sort: sort === "latest" ? "latest" : undefined, topic: topic || undefined, filter: filter === "all" ? undefined : filter };
  const here = feedPath(locale, query);
  // Read first: the stream leaves out the post it shows (no post twice on the page).
  const promoted = topic || filter !== "all" ? null : await sponsoredEntry();
  const [batch, rails, engage, sponsored, pointsOn] = await Promise.all([
    businesses ? Promise.resolve(null) : feedBatch({ locale, viewer, sort, topic: topic || null, filter, skip: promoted?.item.id, offset: 0, limit, here }),
    railData(),
    loadEngageSummary(viewer),
    promoted ? SponsoredSlot({ locale, viewer, here, entry: promoted }) : Promise.resolve(null),
    viewer.signedIn ? pointsEnabled() : Promise.resolve(false),
  ]);
  // A visitor who writes and joins comes back here with ?compose=1 and the draft.
  const back = feedPath(locale, { compose: 1 });
  const acting = viewer.acting;
  return (
    <NetworkShell locale={locale} viewer={viewer} active="feed" here={here} ranking={rails.ranking} topics={rails.topics} engage={engage}>
      <div className="content-grid">
        <section className="feed-main">
          {/* Back from the funnel's "Approve & publish" (?published=1). */}
          {acting && search.published === "1" ? <PublishedBanner locale={locale} profile={acting} /> : null}
          {/* The points at a glance; it opens the whole box, which is further down the side column. */}
          {pointsOn ? (
            <div className="points-above">
              <PointsCard locale={locale} />
            </div>
          ) : null}
          <Composer
            locale={locale}
            author={acting ? { id: acting.id, name: acting.businessName, handle: acting.handle, logoUrl: acting.logoUrl } : null}
            visitor={!viewer.signedIn}
            autoOpen={search.compose === "1"}
            openFormat={isComposeFormat(search.compose) ? search.compose : null}
            join={{ signUp: `${SIGN_UP_HREF}&next=${encodeURIComponent(back)}`, signIn: signInHref(back) }}
            hidden={acting && acting.visibility !== "visible" ? { text: feedCopy.composer.errors.hidden, action: copy.edit.show, href: `${EDIT_PROFILE_PATH}?id=${acting.id}` } : null}
          />
          {sponsored}
          {topic ? (
            <div className="directory-query row between">
              <span>
                <b>{format(copy.feed.topicTitle, { topic })}</b>
              </span>
              <Link className="textlink" href={feedPath(locale, { sort: query.sort, filter: query.filter })}>
                <Icon name="close" className="sm" /> {copy.feed.allPosts}
              </Link>
            </div>
          ) : null}
          {/* On phones the order stands beside the heading, above the buttons (19 Dec 2026). */}
          <div className={`rgn-feed-top${batch === null ? "" : " with-sort"}`}>
            <FeedFilters locale={locale} current={filter} sort={query.sort} topic={query.topic} />
            {filter === "opportunity" ? <OpportunitiesPanel locale={locale} /> : null}
            {batch === null ? null : (
              <SortSelect
                value={sort}
                label={copy.feed.sortLabel}
                options={[
                  { value: "recommended", label: copy.feed.recommended },
                  { value: "latest", label: copy.feed.latest },
                ]}
                hrefs={{ recommended: feedPath(locale, { topic: query.topic, filter: query.filter }), latest: feedPath(locale, { sort: "latest", topic: query.topic, filter: query.filter }) }}
              />
            )}
          </div>
          {batch === null ? (
            <FeedBusinesses locale={locale} viewer={viewer} q={search.q} type={search.type} />
          ) : (
            <>
              {batch.count > 0 ? (
                // A filter or the other order starts its own stream.
                <FeedStream key={here} locale={locale} sort={sort} topic={topic} filter={filter} skip={promoted?.item.id} offset={batch.count} more={batch.more} fallbackHref={feedPath(locale, { ...query, limit: limit + FEED_PAGE_SIZE })}>
                  {batch.nodes}
                </FeedStream>
              ) : filter === "opportunity" || filter === "growth" || filter === "poll" ? (
                <div className="panel n17-empty">
                  <Icon name="message" />
                  <h3>{words.empty[filter].title}</h3>
                  <p>{words.empty[filter].text}</p>
                  <div className="n17-actions">
                    <ComposeLink className="btn n17-dark" format={filter} href={feedPath(locale, { filter, compose: filter })}>
                      <Icon name="plus" /> {words.empty[filter].action}
                    </ComposeLink>
                  </div>
                </div>
              ) : (
                <div className="panel empty">
                  <Icon name="message" />
                  <h3>{feedCopy.feed.emptyTitle}</h3>
                  <p>{feedCopy.feed.emptyBody}</p>
                  <Link className="btn primary" href={explorePath(locale)}>
                    {feedCopy.feed.exploreProfiles}
                  </Link>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </NetworkShell>
  );
}
