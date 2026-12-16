import "server-only";

import { headers } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";

import { foldedWords, readSearch, SCOPE_FILTERS, SEARCH_MAX, SEARCH_PAGE, searchHref, type SearchParams, type SearchScope } from "@/lib/club/network-search-rules";
import { searchEverything, type SearchFound, type SearchLabels } from "@/lib/club/network-search";
import { OPEN_TO_KEYS, OPPORTUNITY_CATEGORIES, type OpenToKey, type OpportunityCategory } from "@/lib/club/post-kinds";
import { opportunityPosts } from "@/lib/club/opportunities";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { savedIds } from "@/lib/club/saves";
import { takeSearch } from "@/lib/club/search-limit";
import { loadViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_SEARCH_COPY, type NetworkSearchCopy } from "@/lib/i18n/dec17-network-search";
import { formatNumber } from "@/lib/i18n/format";
import { visitorKey } from "@/lib/visitor-key";

import { DirectoryCards } from "./directory-cards";
import { OpportunityCards, ViewAndRespond } from "./opportunity-cards";
import { ScreenFrame } from "./screen-page";
import { ResultGroups, ResultsLine, SearchNotice } from "./search-results";
import { SearchWorkspace, type FilterOptions, type WorkspaceCopy } from "./search-workspace";
import { signInHref } from "./shell";

import "./network-search.css";

/**
 * /network/search?q=... - Search Network (16 Dec 2026 design, #search):
 * one search over businesses, posts, opportunities, growth stories, polls
 * and products & services (lib/club/network-search.ts). The address holds
 * the whole search (lib/club/network-search-rules.ts); the panel above the
 * results is search-workspace.tsx. Never indexed (lib/club/screen-index.ts).
 */
export type NetworkSearchParams = SearchParams;

/** The page's words a search also answers to, in the reader's language and in English. */
export function searchLabels(locale: Locale): SearchLabels {
  const [own, english] = [NETWORK_SEARCH_COPY[locale], NETWORK_SEARCH_COPY.en];
  const both = (pick: (copy: NetworkSearchCopy) => string) => `${pick(own)} ${pick(english)}`;
  return {
    kinds: {
      intro: both((copy) => copy.tags.intro),
      launch: both((copy) => copy.tags.launch),
      growth: both((copy) => copy.tags.growth),
      poll: both((copy) => copy.tags.poll),
      opportunity: both((copy) => copy.tabs.opportunities),
    },
    categories: Object.fromEntries(OPPORTUNITY_CATEGORIES.map((key) => [key, both((copy) => copy.categories[key])])) as Record<OpportunityCategory, string>,
    intents: Object.fromEntries(OPEN_TO_KEYS.map((key) => [key, both((copy) => copy.intents[key])])) as Record<OpenToKey, string>,
  };
}

function filterOptions(copy: NetworkSearchCopy, found: SearchFound | null): FilterOptions {
  const same = (values: string[] | undefined) => (values ?? []).map((value) => ({ value, label: value }));
  return {
    country: same(found?.options.countries),
    industry: same(found?.options.industries),
    intent: OPEN_TO_KEYS.map((key) => ({ value: key, label: copy.intents[key] })),
    category: OPPORTUNITY_CATEGORIES.map((key) => ({ value: key, label: copy.categories[key] })),
    author: (found?.options.authors ?? []).map((author) => ({ value: author.handle, label: author.name })),
    format: (["post", "intro", "launch"] as const).map((key) => ({ value: key, label: copy.formats[key] })),
  };
}

function workspaceCopy(copy: NetworkSearchCopy): WorkspaceCopy {
  const { panelLabel, placeholder, inputLabel, clear, submit, tabsLabel, tabs, matches, suggestionsLabel, suggestions, filters: f } = copy;
  return {
    panelLabel,
    placeholder,
    inputLabel,
    clear,
    submit,
    tabsLabel,
    tabs,
    matches,
    suggestionsLabel,
    suggestions,
    clearFilters: f.clear,
    filters: {
      country: { label: f.country, any: f.anyCountry },
      industry: { label: f.industry, any: f.anyIndustry },
      intent: { label: f.intent, any: f.anyIntent },
      category: { label: f.category, any: f.anyCategory },
      author: { label: f.author, any: f.anyAuthor },
      format: { label: f.format, any: f.anyFormat },
    },
  };
}

export async function SearchPage({ locale, search }: { locale: Locale; search: NetworkSearchParams }) {
  const copy = NETWORK_SEARCH_COPY[locale];
  const state = readSearch(search);
  const here = searchHref(locale, state);
  const viewer = await loadViewer();
  const signIn = viewer.signedIn ? null : signInHref(here);

  let found: SearchFound | null = null;
  let problem: "slow" | "failed" | null = null;
  if (takeSearch(viewer.userId ?? visitorKey(await headers()))) {
    try {
      found = await searchEverything(state, searchLabels(locale));
    } catch (error) {
      if (!isMissingClubSchema(error)) console.error("[club] Search Network failed", error);
      problem = "failed";
    }
  } else problem = "slow";

  const saved =
    found?.opportunities.length && state.scope === "all"
      ? await savedIds(
          viewer.userId,
          "post",
          found.opportunities.map((post) => post.id),
        ).catch(() => new Set<string>())
      : new Set<string>();
  const words = foldedWords(state.q);
  // On its own tab a business is Explore's card (the design's directoryCard), without sponsored
  // ones or ads among results, and an opportunity is Business Opportunities' (its oppCard).
  let cards: ReactNode = null;
  const answers = new Map<string, ReactNode>();
  const opportunities = found?.opportunities.length ? await opportunityPosts(found.opportunities.map((post) => post.id)) : [];
  if (found && state.scope === "businesses" && found.businesses.length) {
    cards = await DirectoryCards({ locale, viewer, entries: found.businesses.map((item) => ({ item, label: null })), signIn, words });
  } else if (state.scope === "opportunities" && opportunities.length) {
    cards = await OpportunityCards({ locale, viewer, posts: opportunities, here });
  } else {
    // A row's "View & respond"; one's own opens its page instead.
    const own = new Set(viewer.profiles.map((profile) => profile.id));
    for (const post of opportunities) if (!own.has(post.author.id)) answers.set(post.id, <ViewAndRespond post={post} locale={locale} signIn={signIn} label={copy.actions.respond} />);
  }
  const filtered = SCOPE_FILTERS[state.scope].some((name) => state.filters[name]);
  const counts = found && state.q ? (Object.fromEntries(Object.entries(found.counts).map(([scope, count]) => [scope, formatNumber(count, locale)])) as Record<SearchScope, string>) : null;
  const shown = state.scope === "all" ? 0 : state.limit;

  return (
    <ScreenFrame locale={locale} screen="search" viewer={viewer} here={here} head={false}>
      <div className="network-search-page">
        <header className="ns-heading">
          <div className="eyebrow">{copy.eyebrow}</div>
          <h1>{copy.title}</h1>
          <p>{copy.subtitle}</p>
        </header>
        <SearchWorkspace locale={locale} copy={workspaceCopy(copy)} state={state} counts={counts} options={filterOptions(copy, found)}>
          {found ? (
            <>
              <ResultsLine locale={locale} copy={copy} state={state} total={found.total} />
              {found.total === 0 ? (
                <SearchNotice title={copy.empty.title} body={filtered ? copy.empty.bodyFiltered : copy.empty.body}>
                  <Link className="btn n17-dark" href={searchHref(locale, {})}>
                    {copy.empty.clear}
                  </Link>
                </SearchNotice>
              ) : (
                <ResultGroups
                  found={found}
                  state={state}
                  context={{ locale, copy, words, now: new Date(), saved, signIn, answers }}
                  cards={cards}
                />
              )}
              {shown > 0 && found.total > shown && shown < SEARCH_MAX ? (
                <div className="ns-more">
                  <Link className="btn" href={searchHref(locale, { ...state, limit: state.limit + SEARCH_PAGE })} prefetch={false} scroll={false}>
                    {copy.showMore}
                  </Link>
                </div>
              ) : null}
            </>
          ) : (
            <div role="alert">
              <SearchNotice title={problem === "slow" ? copy.slow.title : copy.failed.title} body={problem === "slow" ? copy.slow.body : copy.failed.body}>
                <a className="btn n17-dark" href={here}>
                  {copy.failed.retry}
                </a>
              </SearchNotice>
            </div>
          )}
        </SearchWorkspace>
      </div>
    </ScreenFrame>
  );
}
