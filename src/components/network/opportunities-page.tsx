import "server-only";

import Link from "next/link";

import { isComposeFormat } from "@/lib/club/compose-fields";
import { postExtras } from "@/lib/club/engage-data";
import type { FeedPost } from "@/lib/club/feed";
import { EDIT_PROFILE_PATH, opportunitiesPath } from "@/lib/club/links";
import { listOpportunities, openCategories, OPPORTUNITIES_MAX, OPPORTUNITIES_PAGE, type OpportunityList } from "@/lib/club/opportunities";
import { isOpportunityCategory, OPPORTUNITY_CATEGORIES, OPPORTUNITY_CHIPS, type OpportunityCategory } from "@/lib/club/post-kinds";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { timeAgo } from "@/lib/club/time";
import { loadViewer, viewerMarks, type ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_OPPORTUNITIES_COPY } from "@/lib/i18n/dec17-network-opportunities";
import { format, plural } from "@/lib/i18n/format";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { FEED_COPY } from "@/lib/i18n/network-feed";

import { ComposeLink } from "./compose-open";
import { Composer } from "./composer";
import { EngageIcon } from "./engage-icon";
import { countImpressions } from "./feed-items";
import { Icon } from "./icon";
import { LiveSearch } from "./live-search";
import { PostCard } from "./post-card";
import { postEngageCopy, postEngageProps } from "./post-engage";
import { ScreenFrame } from "./screen-page";
import { SIGN_UP_HREF, signInHref } from "./shell";

import "./network-opportunities.css";

/**
 * /network/opportunities - Business Opportunities (16 Dec 2026 design
 * #opportunities): the categories, the search, and the open opportunities
 * as the feed's cards. "For You" puts what fits the member's profile first
 * (lib/club/opportunities.ts has the rule). A member also has the ones they
 * saved and their own, closed ones included. Category, words and list are in
 * the address, so every view can be shared. "Post an opportunity" opens the
 * post window here with only that format.
 */
export type OpportunitiesSearch = { category?: string; q?: string; view?: string; limit?: string; compose?: string };

type Found = Awaited<ReturnType<typeof listOpportunities>>;

async function find(query: Parameters<typeof listOpportunities>[0]): Promise<{ found: Found; used: OpportunityCategory[] }> {
  try {
    const [found, used] = await Promise.all([listOpportunities(query), openCategories()]);
    return { found, used };
  } catch (error) {
    // Before the migration: an empty page.
    if (!isMissingClubSchema(error)) throw error;
    return { found: { total: 0, posts: [], matched: false }, used: [] };
  }
}

export async function OpportunitiesPage({ locale, search }: { locale: Locale; search: OpportunitiesSearch }) {
  const copy = DEC17_OPPORTUNITIES_COPY[locale];
  const viewer = await loadViewer();
  const acting = viewer.acting;
  const category = isOpportunityCategory(search.category) ? search.category : null;
  const q = String(search.q ?? "").trim().slice(0, 80);
  const list: OpportunityList = viewer.signedIn && (search.view === "saved" || search.view === "mine") ? search.view : "all";
  const limit = Math.min(OPPORTUNITIES_MAX, Math.max(OPPORTUNITIES_PAGE, Number.parseInt(search.limit ?? "", 10) || OPPORTUNITIES_PAGE));
  const { found, used } = await find({
    list,
    category,
    q,
    labels: copy.categories,
    viewer: { userId: viewer.userId, actingId: acting?.id ?? null, profileIds: viewer.profiles.map((profile) => profile.id) },
    limit,
  });
  const query = { category: category ?? undefined, q: q || undefined, view: list === "all" ? undefined : list };
  const here = opportunitiesPath(locale, query);
  // A visitor who writes and joins comes back here with ?compose=1 and the draft.
  const back = opportunitiesPath(locale, { compose: 1 });
  const chips = OPPORTUNITY_CATEGORIES.filter((item) => !OPPORTUNITY_CHIPS.includes(item) && (used.includes(item) || item === category));
  const post = (
    <ComposeLink className="btn n17-dark" format="opportunity" href={opportunitiesPath(locale, { compose: "opportunity" })}>
      <Icon name="plus" /> {copy.page.post}
    </ComposeLink>
  );
  return (
    <ScreenFrame locale={locale} screen="opportunities" viewer={viewer} here={here} action={post}>
      <Composer
        locale={locale}
        author={acting ? { id: acting.id, name: acting.businessName, handle: acting.handle, logoUrl: acting.logoUrl } : null}
        visitor={!viewer.signedIn}
        autoOpen={search.compose === "1"}
        openFormat={isComposeFormat(search.compose) ? "opportunity" : null}
        join={{ signUp: `${SIGN_UP_HREF}&next=${encodeURIComponent(back)}`, signIn: signInHref(back) }}
        hidden={acting && acting.visibility !== "visible" ? { text: FEED_COPY[locale].composer.errors.hidden, action: NETWORK_COPY[locale].edit.show, href: `${EDIT_PROFILE_PATH}?id=${acting.id}` } : null}
        panel={false}
        afterHref={opportunitiesPath(locale, { view: "mine" })}
      />
      <section className="panel n17-opp-categories" aria-labelledby="opportunity-categories">
        <h2 id="opportunity-categories">{copy.page.categories}</h2>
        <nav className="n17-opp-chips" aria-labelledby="opportunity-categories">
          <Link className="n17-opp-chip" href={opportunitiesPath(locale)} aria-current={category === null && list === "all" ? "true" : undefined} scroll={false}>
            {copy.page.forYou}
          </Link>
          {[...OPPORTUNITY_CHIPS, ...chips].map((item) => (
            <Link key={item} className="n17-opp-chip" href={opportunitiesPath(locale, { category: item })} aria-current={item === category ? "true" : undefined} scroll={false}>
              {copy.categories[item]}
            </Link>
          ))}
        </nav>
      </section>
      <section className="panel n17-opp-find" aria-label={copy.page.find}>
        <LiveSearch
          key={`${category ?? ""}-${list}`}
          action={opportunitiesPath(locale)}
          q={q}
          hidden={{ category: query.category, view: query.view }}
          placeholder={copy.page.search}
          label={copy.page.searchLabel}
          button={copy.page.searchButton}
        />
        {viewer.signedIn ? (
          <nav className="n17-opp-lists" aria-label={copy.page.find}>
            {(["all", "saved", "mine"] as const).map((item) => (
              <Link key={item} href={opportunitiesPath(locale, { view: item === "all" ? undefined : item })} aria-current={item === list ? "true" : undefined} scroll={false}>
                {item === "all" ? copy.page.listed : copy.page[item]}
              </Link>
            ))}
          </nav>
        ) : null}
      </section>
      <div className="n17-opp-result">
        <strong aria-live="polite">{plural(copy.page.count, found.total)}</strong>
        <span className="n17-opp-note">
          {q || category || list !== "all" ? (
            <Link className="textlink" href={opportunitiesPath(locale)} scroll={false}>
              {copy.page.reset}
            </Link>
          ) : null}
          {found.posts.length > 1 ? <span>{found.matched ? copy.page.matched : copy.page.newest}</span> : null}
        </span>
      </div>
      {found.posts.length > 0 ? (
        <OpportunityCards locale={locale} viewer={viewer} posts={found.posts} here={here} />
      ) : (
        <NothingHere locale={locale} list={list} category={category} q={q} />
      )}
      {found.total > found.posts.length && limit < OPPORTUNITIES_MAX ? (
        <div className="feed-pagination">
          <Link className="btn feed-load-button" href={opportunitiesPath(locale, { ...query, limit: limit + OPPORTUNITIES_PAGE })} scroll={false}>
            <Icon name="plus" className="sm" /> {copy.page.more}
          </Link>
        </div>
      ) : null}
    </ScreenFrame>
  );
}

async function OpportunityCards({ locale, viewer, posts, here }: { locale: Locale; viewer: ClubViewer; posts: FeedPost[]; here: string }) {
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
          signIn={viewer.signedIn ? null : signInHref(here)}
          engage={postEngageProps(post, extras, locale, now, engageCopy)}
        />
      ))}
    </div>
  );
}

/** Why the list is empty, and what to do about it. */
function NothingHere({ locale, list, category, q }: { locale: Locale; list: OpportunityList; category: OpportunityCategory | null; q: string }) {
  const copy = DEC17_OPPORTUNITIES_COPY[locale];
  const page = copy.page;
  const name = category ? { category: copy.categories[category] } : null;
  const [title, text] = q
    ? [page.noneTitle, page.noneText]
    : list === "saved"
      ? [page.savedTitle, page.savedText]
      : list === "mine"
        ? [page.mineTitle, page.mineText]
        : name
          ? [format(page.categoryTitle, name), format(page.categoryText, name)]
          : [page.firstTitle, page.firstText];
  const browse = Boolean(q || category || list === "saved");
  return (
    <div className="panel n17-empty">
      <EngageIcon name="handshake" />
      <h3>{title}</h3>
      <p>{text}</p>
      <div className="n17-actions">
        {browse ? (
          <Link className="btn" href={opportunitiesPath(locale)} scroll={false}>
            {page.browse}
          </Link>
        ) : null}
        {list === "saved" ? null : (
          <ComposeLink className="btn n17-dark" format="opportunity" href={opportunitiesPath(locale, { compose: "opportunity" })}>
            <Icon name="plus" /> {page.post}
          </ComposeLink>
        )}
      </div>
    </div>
  );
}
