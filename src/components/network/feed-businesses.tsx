import "server-only";

import Link from "next/link";

import { DIRECTORY_PAGE_SIZE } from "@/lib/club/config";
import { explorePath, feedPath } from "@/lib/club/links";
import { readListingType } from "@/lib/club/profile-look";
import { isMissingClubSchema, listDirectory, type ClubCard } from "@/lib/club/profiles";
import type { ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { DEC17_FEED_COPY } from "@/lib/i18n/dec17-network-feed";
import { plural } from "@/lib/i18n/format";

import { DirectoryCards, ListingFilters } from "./directory-cards";
import { Icon } from "./icon";
import { LiveSearch } from "./live-search";
import { withSponsoredProfiles } from "./pay/sponsored";
import { signInHref } from "./shell";

import "./network-feed17.css";

/**
 * The feed's "Explore businesses" (16 Dec 2026 design .feed-businesses):
 * what it is for, the search, the three lists, the first matching profiles
 * as the directory's own cards (directory-cards.tsx), and the way to the
 * whole directory. A profile with a running promotion keeps its "Sponsored"
 * label.
 */
export async function FeedBusinesses({ locale, viewer, q: words, type: list }: { locale: Locale; viewer: ClubViewer; q: string | undefined; type: string | undefined }) {
  const copy = DEC17_FEED_COPY[locale].businesses;
  const q = String(words ?? "").trim().slice(0, 80);
  const type = readListingType(list);
  const address = (next: { q?: string; type?: string }) => feedPath(locale, { filter: "businesses", type: next.type === "all" ? undefined : next.type, q: next.q || undefined });
  let entries: ClubCard[] = [];
  try {
    ({ entries } = await listDirectory({ q, type, limit: DIRECTORY_PAGE_SIZE }));
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  const placed = await withSponsoredProfiles(entries, false);
  const cards = placed.length > 0 ? await DirectoryCards({ locale, viewer, entries: placed, signIn: viewer.signedIn ? null : signInHref(address({ q, type })) }) : null;
  return (
    <section className="n17-feed-businesses" aria-label={DEC17_FEED_COPY[locale].filters.businesses}>
      <div className="panel n17-feed-businesses-head">
        <div>
          <h3>{copy.title}</h3>
          <p>{copy.text}</p>
        </div>
        <LiveSearch key={type} action={feedPath(locale)} q={q} hidden={{ filter: "businesses", type: type === "all" ? undefined : type }} placeholder={copy.search} label={copy.searchLabel} button={copy.searchButton} />
      </div>
      <ListingFilters locale={locale} current={type} href={(item) => address({ q, type: item })} />
      <p className="n17-count" role="status">
        {plural(copy.count, entries.length)}
      </p>
      {cards ?? <p className="panel n17-feed-businesses-none">{copy.none}</p>}
      <Link className="n17-view-all" href={explorePath(locale, { q: q || undefined })}>
        {copy.view} <Icon name="arrow" className="sm" />
      </Link>
    </section>
  );
}
