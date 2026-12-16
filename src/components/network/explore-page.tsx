import "server-only";

import type { Metadata } from "next";
import Link from "next/link";

import { isAdmin } from "@/lib/admin/guard";
import { DIRECTORY_MAX, DIRECTORY_PAGE_SIZE } from "@/lib/club/config";
import { loadEngageSummary } from "@/lib/club/engage-data";
import { explorePath } from "@/lib/club/links";
import { readListingType, type ListingType } from "@/lib/club/profile-look";
import { isMissingClubSchema, listDirectory, type ClubCard } from "@/lib/club/profiles";
import { loadViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_MEET_COPY } from "@/lib/i18n/dec17-network-meet";
import { formatNumber } from "@/lib/i18n/format";
import { NETWORK_COPY } from "@/lib/i18n/network";
import { PROFILE_COPY } from "@/lib/i18n/network-profile";
import { publicPageMetadata } from "@/lib/seo/page-metadata";

import { DirectoryCards, DirectorySearch, ListingFilters } from "./directory-cards";
import { railData } from "./feed-page";
import { Icon } from "./icon";
import { NetworkShell, SIGN_UP_HREF, signInHref } from "./shell";
// The paid side (docs/network.md "Monetisation"): no ads for Pro, labelled sponsored slots.
import { networkAdFor, withSponsoredProfiles } from "./pay/sponsored";

import "./profile.css";
import "./network-dec8.css";

/**
 * /network/explore - the directory (the design's explorePage,
 * exploreListCard, directoryResults; it replaced /discover): paid plans
 * first (Daniel), then reputation, upvotes and name (lib/club/profiles.ts
 * listDirectory), 9 at a time, with search, the All / Network businesses /
 * Website listings filter (?type=, 16 Dec 2026 design) and a category filter,
 * and the feed's AdSense unit between rows (directory-cards.tsx).
 */

export function exploreMetadata(locale: Locale): Metadata {
  const copy = NETWORK_COPY[locale].explore;
  return { title: { absolute: copy.metaTitle }, description: copy.metaDescription, ...publicPageMetadata("/network/explore", { locale }) };
}

export type ExploreSearch = { q?: string; category?: string; type?: string; limit?: string };

export async function ExplorePage({ locale, search }: { locale: Locale; search: ExploreSearch }) {
  const copy = NETWORK_COPY[locale];
  const pcopy = PROFILE_COPY[locale];
  const meet = NETWORK_MEET_COPY[locale].explore;
  const q = String(search.q ?? "").trim().slice(0, 80);
  const category = String(search.category ?? "").trim().slice(0, 60);
  const type = readListingType(search.type);
  const typeQuery = (value: ListingType) => (value === "all" ? undefined : value);
  const limit = Math.min(DIRECTORY_MAX, Math.max(DIRECTORY_PAGE_SIZE, Number.parseInt(search.limit ?? "", 10) || DIRECTORY_PAGE_SIZE));
  const viewer = await loadViewer();
  let total = 0;
  let entries: ClubCard[] = [];
  try {
    ({ total, entries } = await listDirectory({ q, category: category || undefined, type, limit }));
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  const placed = await withSponsoredProfiles(entries, !q && !category && type === "all");
  const [rails, ad, engage, admin] = await Promise.all([
    railData(),
    networkAdFor(locale, viewer),
    loadEngageSummary(viewer),
    viewer.signedIn ? isAdmin().catch(() => false) : Promise.resolve(false),
  ]);
  const here = explorePath(locale, { q: q || undefined, category: category || undefined, type: typeQuery(type) });
  const signIn = viewer.signedIn ? null : signInHref(here);
  // Awaited here, so the cards are part of the page's own HTML.
  const cards = placed.length > 0 ? await DirectoryCards({ locale, viewer, entries: placed, signIn, ad, admin }) : null;
  return (
    <NetworkShell locale={locale} viewer={viewer} active="explore" here={here} ranking={rails.ranking} topics={rails.topics} engage={engage}>
      <div className="page-head n17-head">
        <div>
          <div className="eyebrow">{copy.explore.eyebrow}</div>
          <h1>{meet.title}</h1>
          <p>{copy.explore.subtitle}</p>
        </div>
        {viewer.signedIn ? null : (
          <a className="btn primary" href={SIGN_UP_HREF}>
            <Icon name="plus" />
            {copy.explore.joinNetwork}
          </a>
        )}
      </div>
      {/* Daniel, 2026-12-12: the "Invite a business" banner is gone from Explore (inviting stays in the menu's Credits & referrals and /network/join/<handle>). */}
      <DirectorySearch locale={locale} action={explorePath(locale)} q={q} hidden={{ category: category || undefined, type: typeQuery(type) }} />
      <ListingFilters locale={locale} current={type} href={(value) => explorePath(locale, { q: q || undefined, category: category || undefined, type: typeQuery(value) })} />
      {q || category ? (
        <div className="directory-query row between">
          <span>
            {copy.explore.resultsFor} <b>{[q, category].filter(Boolean).join(" · ")}</b>
          </span>
          <Link className="textlink" href={explorePath(locale, { type: typeQuery(type) })}>
            <Icon name="close" className="sm" /> {copy.explore.clear}
          </Link>
        </div>
      ) : null}
      <div id="directoryResults">
        <div className="results-line">
          <span>
            <b style={{ color: "var(--ink)" }}>{formatNumber(total, locale)}</b> {total === 1 ? pcopy.explore.profilesOne : pcopy.explore.profilesMany} · {copy.explore.members}
          </span>
        </div>
        {!cards ? (
          <div className="panel empty">
            <Icon name="search" />
            <h3>{pcopy.explore.noneTitle}</h3>
            <p>{pcopy.explore.noneBody}</p>
            <Link className="btn" href={explorePath(locale)}>
              {pcopy.explore.clearFilters}
            </Link>
          </div>
        ) : (
          cards
        )}
        {total > entries.length ? (
          <div className="feed-pagination">
            <Link className="btn feed-load-button" href={explorePath(locale, { q: q || undefined, category: category || undefined, type: typeQuery(type), limit: limit + DIRECTORY_PAGE_SIZE })} scroll={false}>
              <Icon name="plus" className="sm" /> {copy.explore.loadMore}
            </Link>
          </div>
        ) : null}
      </div>
    </NetworkShell>
  );
}
