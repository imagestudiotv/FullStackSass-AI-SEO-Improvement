import "server-only";

import Link from "next/link";

import { DIRECTORY_PAGE_SIZE } from "@/lib/club/config";
import { FEED_BUSINESS_TYPES, feedBusinesses, readFeedBusinessType } from "@/lib/club/feed-businesses";
import { explorePath, feedPath } from "@/lib/club/links";
import { isMissingClubSchema, type ClubCard } from "@/lib/club/profiles";
import type { ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_FEED_COPY } from "@/lib/i18n/dec17-network-feed";
import { plural } from "@/lib/i18n/format";

import { FeedBusinessCards } from "./feed-business-cards";
import { Icon } from "./icon";
import { LiveSearch } from "./live-search";
import { withSponsoredProfiles } from "./pay/sponsored";
import { signInHref } from "./shell";

import "./network-feed17.css";

/**
 * The feed's "Explore businesses" (16 Dec 2026 design .feed-businesses):
 * what it is for, the search, the three lists, the first matching profiles
 * as the directory's cards, and the way to the whole directory. A profile with a running promotion keeps its "Sponsored" label.
 */
export async function FeedBusinesses({ locale, viewer, q: words, type: list }: { locale: Locale; viewer: ClubViewer; q: string | undefined; type: string | undefined }) {
  const copy = DEC17_FEED_COPY[locale].businesses;
  const q = String(words ?? "").trim().slice(0, 80);
  const type = readFeedBusinessType(list);
  const address = (next: { q?: string; type?: string }) => feedPath(locale, { filter: "businesses", type: next.type === "all" ? undefined : next.type, q: next.q || undefined });
  let entries: ClubCard[] = [];
  try {
    entries = await feedBusinesses({ q, type, limit: DIRECTORY_PAGE_SIZE });
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  const placed = await withSponsoredProfiles(entries, false);
  return (
    <section className="n17-feed-businesses" aria-label={DEC17_FEED_COPY[locale].filters.businesses}>
      <div className="panel n17-feed-businesses-head">
        <div>
          <h3>{copy.title}</h3>
          <p>{copy.text}</p>
        </div>
        <LiveSearch key={type} action={feedPath(locale)} q={q} hidden={{ filter: "businesses", type: type === "all" ? undefined : type }} placeholder={copy.search} label={copy.searchLabel} button={copy.searchButton} />
      </div>
      <nav className="n17-filters" aria-label={copy.scope}>
        {FEED_BUSINESS_TYPES.map((item) => (
          <Link key={item} className="n17-filter" href={address({ q, type: item })} aria-current={item === type ? "true" : undefined} scroll={false}>
            {copy[item]}
          </Link>
        ))}
      </nav>
      <p className="n17-count" role="status">
        {plural(copy.count, entries.length)}
      </p>
      {placed.length > 0 ? <FeedBusinessCards locale={locale} viewer={viewer} entries={placed} signIn={viewer.signedIn ? null : signInHref(address({ q, type }))} /> : <p className="panel n17-feed-businesses-none">{copy.none}</p>}
      <Link className="n17-view-all" href={explorePath(locale, { q: q || undefined })}>
        {copy.view} <Icon name="arrow" className="sm" />
      </Link>
    </section>
  );
}
