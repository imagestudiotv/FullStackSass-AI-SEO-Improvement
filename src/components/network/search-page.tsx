import "server-only";

import Link from "next/link";

import { networkSearchPath } from "@/lib/club/links";
import { postPath } from "@/lib/club/post-rules";
import { isMissingClubSchema } from "@/lib/club/profiles";
import { searchNetwork, type SearchResults } from "@/lib/club/search";
import { SEARCH_QUERY_MAX } from "@/lib/club/shell-rules";
import { loadViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { SHELL_COPY } from "@/lib/i18n/network-shell";

import { Avatar } from "./avatar";
import { BusinessRows } from "./business-rows";
import { Icon } from "./icon";
import { ScreenFrame } from "./screen-page";

/**
 * /network/search?q=... - Search Network: businesses and posts holding every
 * word (lib/club/search.ts). Not finished (network-screens.ts): the design's
 * tabs, filters and suggestions are PART 4 of the redesign; until then the
 * menu opens the search window.
 */
export type NetworkSearchParams = { q?: string };

export async function SearchPage({ locale, search }: { locale: Locale; search: NetworkSearchParams }) {
  const copy = SHELL_COPY[locale].menu;
  const q = String(search.q ?? "").trim().slice(0, SEARCH_QUERY_MAX);
  const viewer = await loadViewer();
  let results: SearchResults = { profiles: [], posts: [] };
  try {
    if (q) results = await searchNetwork(q);
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  return (
    <ScreenFrame locale={locale} screen="search" viewer={viewer} here={networkSearchPath(locale, { q: q || undefined })}>
      <form className="panel pad n17-search" role="search" method="get">
        <Icon name="search" />
        <input type="search" name="q" defaultValue={q} maxLength={SEARCH_QUERY_MAX} placeholder={copy.searchPlaceholder} aria-label={copy.search} autoComplete="off" />
        <button type="submit" className="btn sm n17-dark">
          {copy.search}
        </button>
      </form>
      {q && results.profiles.length === 0 && results.posts.length === 0 ? <p className="panel pad muted">{copy.noResults}</p> : null}
      {results.profiles.length > 0 ? (
        <>
          <h2 className="n17-h2">{copy.people}</h2>
          <BusinessRows locale={locale} rows={results.profiles.map((profile) => ({ id: profile.handle, ...profile, line: profile.category }))} />
        </>
      ) : null}
      {results.posts.length > 0 ? (
        <>
          <h2 className="n17-h2">{copy.posts}</h2>
          <ol className="panel n17-rows">
            {results.posts.map((post) => (
              <li key={post.id}>
                <Link href={postPath(locale, post.id)}>
                  <Avatar name={post.author.businessName} handle={post.author.handle} logoUrl={post.author.logoUrl} />
                  <span>
                    <strong>{post.title}</strong>
                    <small>{post.author.businessName}</small>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </>
      ) : null}
    </ScreenFrame>
  );
}
