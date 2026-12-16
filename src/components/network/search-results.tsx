import Link from "next/link";
import type { ReactNode } from "react";

import { profilePath } from "@/lib/club/links";
import { clip, matchParts, searchHref, type ResultScope, type SearchState } from "@/lib/club/network-search-rules";
import type { PostResult, SearchAuthor, SearchFound, ServiceResult } from "@/lib/club/network-search";
import { postPath } from "@/lib/club/post-rules";
import type { ClubCard } from "@/lib/club/profiles";
import { timeAgo } from "@/lib/club/time";
import type { Locale } from "@/lib/i18n/config";
import { counted, type Counted, type NetworkSearchCopy } from "@/lib/i18n/dec17-network-search";
import { format, formatNumber } from "@/lib/i18n/format";
import { NETWORK_COPY } from "@/lib/i18n/network";

import { Avatar } from "./avatar";
import { Icon } from "./icon";
import { SaveIconButton } from "./save-icon-button";
import { SCOPE_ICONS } from "./search-icons";
import { ShellIcon } from "./shell-icon";

/**
 * Search Network's results (16 Dec 2026 design, nsRow and
 * renderNetworkSearch): the line with their number, a group per kind with
 * "View all", the rows with the matched words marked, and the panel shown
 * when there is nothing. Members' words are drawn as text only.
 */

const RESULT_SCOPES: ResultScope[] = ["businesses", "posts", "opportunities", "growth", "polls", "services"];

export function Marked({ text, words }: { text: string; words: readonly string[] }) {
  return matchParts(text, words).map((part, index) =>
    part.match ? (
      <mark key={index} className="ns-match">
        {part.text}
      </mark>
    ) : (
      part.text
    ),
  );
}

/** "12 results for “photo”", or "Explore the Network · 40 items available" before a search. */
export function ResultsLine({ locale, copy, state, total }: { locale: Locale; copy: NetworkSearchCopy; state: SearchState; total: number }) {
  const count = (words: Counted) => format(counted(words, total, locale), { count: formatNumber(total, locale) });
  return (
    <p className="ns-results-top" role="status">
      {!state.q && state.scope === "all" ? (
        <>
          <strong>{copy.explore}</strong> · {count(copy.items)}
        </>
      ) : (
        <>
          <strong>{count(copy.results)}</strong>
          {state.q ? ` ${format(copy.forQuery, { query: state.q })}` : ""}
        </>
      )}
    </p>
  );
}

/** The panel instead of results: nothing found, too fast, or not available. */
export function SearchNotice({ title, body, children }: { title: string; body: string; children?: ReactNode }) {
  return (
    <section className="panel ns-empty">
      <div className="ns-empty-symbol">
        <Icon name="search" />
      </div>
      <h3>{title}</h3>
      <p>{body}</p>
      {children}
    </section>
  );
}

export type RowContext = { locale: Locale; copy: NetworkSearchCopy; words: readonly string[]; now: Date; saved: ReadonlySet<string>; signIn: string | null; /** "View & respond" of the opportunities the reader can answer, by post id. */ answers: ReadonlyMap<string, ReactNode> };

function Row({ author, context, meta, title, body, tags, side }: { author: SearchAuthor; context: RowContext; meta: ReactNode; title: ReactNode; body: string; tags: ReactNode; side: ReactNode }) {
  const { locale, copy, words } = context;
  return (
    <article className="ns-row">
      <Link className="ns-avatar" href={profilePath(locale, author.handle)} aria-label={format(copy.profileOf, { name: author.businessName })}>
        <Avatar name={author.businessName} handle={author.handle} logoUrl={author.logoUrl} />
      </Link>
      <div className="ns-row-main">
        <div className="ns-row-meta">{meta}</div>
        <h3 className="ns-row-title">{title}</h3>
        {body ? (
          <p>
            <Marked text={clip(body)} words={words} />
          </p>
        ) : null}
        {tags ? <div className="ns-row-tags">{tags}</div> : null}
      </div>
      <div className="ns-row-side">{side}</div>
    </article>
  );
}

function BusinessRow({ business, context }: { business: ClubCard; context: RowContext }) {
  const { locale, copy, words } = context;
  const href = profilePath(locale, business.handle);
  return (
    <Row
      author={business}
      context={context}
      meta={`@${business.handle}`}
      title={
        <Link href={href}>
          <Marked text={business.businessName} words={words} />
        </Link>
      }
      body={business.description ?? ""}
      tags={
        business.category || business.country ? (
          <>
            {business.category ? <span className="ns-tag">{business.category}</span> : null}
            {business.country ? <span className="ns-tag">{business.country}</span> : null}
          </>
        ) : null
      }
      side={
        <Link className="btn n17-dark" href={href}>
          {copy.actions.profile} <Icon name="arrow" />
        </Link>
      }
    />
  );
}

const POST_ACTION = { post: "post", intro: "post", launch: "post", growth: "story", poll: "poll", opportunity: "post" } as const;

function PostRow({ post, context }: { post: PostResult; context: RowContext }) {
  const { locale, copy, words, now, saved, signIn } = context;
  const href = postPath(locale, post.id);
  const opportunity = post.kind === "opportunity";
  const tag = post.kind === "intro" ? copy.tags.intro : post.kind === "launch" ? copy.tags.launch : post.kind === "growth" ? copy.tags.growth : post.kind === "poll" ? copy.tags.poll : null;
  return (
    <Row
      author={post.author}
      context={context}
      meta={
        <>
          <Link href={profilePath(locale, post.author.handle)}>{post.author.businessName}</Link>
          <span aria-hidden="true">·</span> {opportunity ? `@${post.author.handle}` : timeAgo(post.createdAt, now, NETWORK_COPY[locale].feed)}
        </>
      }
      title={
        <Link href={href}>
          <Marked text={clip(post.title, 110)} words={words} />
        </Link>
      }
      body={post.body}
      tags={
        opportunity ? (
          <>
            {post.category ? <span className="ns-tag opportunity">{copy.categories[post.category]}</span> : null}
            {post.location ? <span className="ns-tag">{post.location}</span> : null}
          </>
        ) : tag ? (
          <span className={post.kind === "growth" ? "ns-tag growth" : "ns-tag"}>{tag}</span>
        ) : null
      }
      side={
        <>
          {context.answers.get(post.id) ?? (
            <Link className={opportunity ? "btn n17-dark" : "btn"} href={href}>
              {copy.actions[POST_ACTION[post.kind]]} <Icon name="arrow" />
            </Link>
          )}
          {opportunity ? <SaveIconButton profileId={post.id} target="post" initialOn={saved.has(post.id)} labels={{ save: copy.actions.save, saved: copy.actions.saved }} signInHref={signIn} /> : null}
        </>
      }
    />
  );
}

function ServiceRow({ service, context }: { service: ServiceResult; context: RowContext }) {
  const { locale, copy, words } = context;
  const href = `${profilePath(locale, service.author.handle)}?tab=services`;
  return (
    <Row
      author={service.author}
      context={context}
      meta={<Link href={profilePath(locale, service.author.handle)}>{service.author.businessName}</Link>}
      title={
        <Link href={href}>
          <Marked text={service.title} words={words} />
        </Link>
      }
      body={service.description ?? ""}
      tags={<span className="ns-tag">{copy.tags.service}</span>}
      side={
        <Link className="btn" href={href}>
          {copy.actions.service} <Icon name="arrow" />
        </Link>
      }
    />
  );
}

function rowsOf(scope: ResultScope, found: SearchFound, context: RowContext): ReactNode[] {
  if (scope === "businesses") return found.businesses.map((business) => <BusinessRow key={business.id} business={business} context={context} />);
  if (scope === "services") return found.services.map((service) => <ServiceRow key={service.id} service={service} context={context} />);
  return found[scope].map((post) => <PostRow key={post.id} post={post} context={context} />);
}

/** The groups of "All", or the one of the tab (whose businesses and opportunities are `cards`, as on Explore and on Business Opportunities). */
export function ResultGroups({ found, state, context, cards }: { found: SearchFound; state: SearchState; context: RowContext; cards: ReactNode }) {
  const { locale, copy } = context;
  const all = state.scope === "all";
  const groups = all ? RESULT_SCOPES.filter((scope) => found.counts[scope] > 0) : [state.scope as ResultScope];
  return (
    <div className="ns-results">
      {groups.map((scope) => {
        const count = all ? found.counts[scope] : found.total;
        return (
          <section key={scope} className="ns-group" aria-labelledby={`ns-${scope}`}>
            <div className="ns-group-head">
              <h2 id={`ns-${scope}`}>
                <ShellIcon name={SCOPE_ICONS[scope]} />
                {copy.tabs[scope]} <small>({formatNumber(count, locale)})</small>
              </h2>
              {all && count > 2 ? (
                <Link className="ns-text-link" href={searchHref(locale, { scope, q: state.q })} prefetch={false} scroll={false} aria-label={format(copy.viewAllOf, { group: copy.tabs[scope] })}>
                  {copy.viewAll} <Icon name="arrow" />
                </Link>
              ) : null}
            </div>
            {cards ?? <div className="panel ns-list">{rowsOf(scope, found, context)}</div>}
          </section>
        );
      })}
    </div>
  );
}
