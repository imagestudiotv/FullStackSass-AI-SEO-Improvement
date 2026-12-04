import "server-only";

import type { ReactNode } from "react";

import { networkFeedAd } from "@/components/ads/article-ads";
import type { FeedPost } from "@/lib/club/feed";
import { SPONSORED_SLOTS, type PromotionLabel } from "@/lib/club/pay-config";
import { anyPro } from "@/lib/club/pro";
import { isMissingClubSchema, type ClubCard } from "@/lib/club/profiles";
import { placeSponsored, type Placed } from "@/lib/club/promotion-rules";
import { sponsoredPosts, sponsoredProfiles } from "@/lib/club/promotions";
import type { ClubViewer } from "@/lib/club/viewer";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_PAY_COPY } from "@/lib/i18n/network";

/**
 * The paid side's hooks into the public Network pages (feed, explore):
 *  - networkAdFor: the feed's AdSense unit, or nothing for a Network Pro
 *    member ("Ad-free Network experience");
 *  - withSponsoredProfiles / withSponsoredPosts: the organic list with the
 *    running promotions in their fixed, labelled slots (SPONSORED_SLOTS) -
 *    on the unfiltered first view only (no search, category or topic);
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

export function SponsoredChip({ label, locale }: { label: PromotionLabel | null; locale: Locale }) {
  if (!label) return null;
  const copy = NETWORK_PAY_COPY[locale].common;
  return <span className={`chip ${label === "featured" ? "purple" : "amber"} rgn-sponsored-chip`}>{label === "featured" ? copy.featured : copy.sponsored}</span>;
}
