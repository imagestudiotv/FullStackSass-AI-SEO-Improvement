import "server-only";

import Link from "next/link";
import type { ReactNode } from "react";

import { networkFeedAd } from "@/components/ads/article-ads";
import type { FeedPost } from "@/lib/club/feed";
import { SPONSORED_SLOTS, type PromotionLabel } from "@/lib/club/pay-config";
import { anyPro } from "@/lib/club/pro";
import { isMissingClubSchema, type ClubCard } from "@/lib/club/profiles";
import { placeSponsored, type Placed } from "@/lib/club/promotion-rules";
import { profilePath } from "@/lib/club/links";
import { sponsoredPosts, sponsoredProfiles, visibilityPlusProfiles } from "@/lib/club/promotions";
import type { ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_COPY, NETWORK_PAY_COPY } from "@/lib/i18n/network";

import { Avatar } from "../avatar";
import { PayIcon } from "./pay-icon";

/**
 * The paid side's hooks into the public Network pages (feed, explore):
 *  - networkAdFor: the feed's AdSense unit, or nothing for a Network Pro
 *    member ("Ad-free Network experience");
 *  - withSponsoredProfiles / withSponsoredPosts: the organic list with the
 *    running promotions in their fixed, labelled slots (SPONSORED_SLOTS) -
 *    on the unfiltered first view only (no search, category or topic);
 *  - sponsoredProfilesFor / SponsoredProfileCard: Visibility Plus profiles
 *    for the feed's and the right rail's sponsored profile places;
 *  - SponsoredChip: the "Sponsored" / "Featured" label.
 * Each tolerates the tables not existing yet (migration 0110).
 */

export async function networkAdFor(locale: Locale, viewer: ClubViewer): Promise<ReactNode | null> {
  try {
    if (viewer.profiles.length > 0 && (await anyPro(viewer.profiles.map((profile) => profile.id)))) return null;
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  return networkFeedAd(locale);
}

export async function withSponsoredProfiles(entries: ClubCard[], unfiltered: boolean): Promise<Placed<ClubCard>[]> {
  if (!unfiltered) return entries.map((item) => ({ item, label: null }));
  let sponsored: { item: ClubCard; label: PromotionLabel }[] = [];
  try {
    sponsored = await sponsoredProfiles(SPONSORED_SLOTS.explore.length);
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  return placeSponsored(entries, sponsored, SPONSORED_SLOTS.explore, (item) => item.id);
}

export async function withSponsoredPosts(posts: FeedPost[], unfiltered: boolean): Promise<Placed<FeedPost>[]> {
  if (!unfiltered) return posts.map((item) => ({ item, label: null }));
  let sponsored: { item: FeedPost; label: PromotionLabel }[] = [];
  try {
    sponsored = await sponsoredPosts(SPONSORED_SLOTS.feed.length);
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
  }
  return placeSponsored(posts, sponsored, SPONSORED_SLOTS.feed, (item) => item.id);
}

/** The places besides Explore where Visibility Plus shows a sponsored profile. */
export type SponsoredPlacement = "feed" | "rail";

/** How many sponsored profiles each place shows at most. */
export const SPONSORED_PROFILE_PLACES: Record<SponsoredPlacement, number> = { feed: 1, rail: 1 };

/**
 * Visibility Plus profiles for the feed's or the right rail's sponsored
 * profile place (design: "across eligible Network placements"), labelled
 * "Sponsored", never one of `exclude` (pass the viewer's own profile ids).
 * Empty before migration 0110 or when no campaign runs.
 *
 * For the feed and shell streams: `const [entry] = await sponsoredProfilesFor("feed", { exclude: viewer.profiles.map((p) => p.id) });`
 * then `{entry ? <SponsoredProfileCard entry={entry} locale={locale} /> : null}`.
 */
export async function sponsoredProfilesFor(placement: SponsoredPlacement, options: { limit?: number; exclude?: string[] } = {}): Promise<{ item: ClubCard; label: PromotionLabel }[]> {
  try {
    return await visibilityPlusProfiles(options.limit ?? SPONSORED_PROFILE_PLACES[placement], options.exclude ?? []);
  } catch (error) {
    if (!isMissingClubSchema(error)) throw error;
    return [];
  }
}

/** A sponsored profile for the feed or the rail: its label, logo, name, description and "View profile". */
export function SponsoredProfileCard({ entry, locale }: { entry: { item: ClubCard; label: PromotionLabel }; locale: Locale }) {
  const { item } = entry;
  const href = profilePath(locale, item.handle);
  return (
    <section className="panel pad rgn-sponsored-profile" aria-label={NETWORK_PAY_COPY[locale].common.sponsored}>
      <div className="row between">
        <Link className="row" href={href}>
          <Avatar name={item.businessName} handle={item.handle} logoUrl={item.logoUrl} size="small" />
          <b>{item.businessName}</b>
        </Link>
        <SponsoredChip label={entry.label} locale={locale} />
      </div>
      {item.description ? <p className="muted small" style={{ marginTop: 8 }}>{item.description}</p> : null}
      <Link className="btn sm" style={{ marginTop: 10 }} href={href}>
        {NETWORK_COPY[locale].explore.viewProfile} <PayIcon name="arrow" className="sm" />
      </Link>
    </section>
  );
}

export function SponsoredChip({ label, locale }: { label: PromotionLabel | null; locale: Locale }) {
  if (!label) return null;
  const copy = NETWORK_PAY_COPY[locale].common;
  return <span className={`chip ${label === "featured" ? "purple" : "amber"} rgn-sponsored-chip`}>{label === "featured" ? copy.featured : copy.sponsored}</span>;
}
