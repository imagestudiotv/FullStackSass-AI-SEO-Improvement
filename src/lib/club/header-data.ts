import "server-only";

import type { NetworkAccount } from "@/components/user-menu";
import type { Locale } from "@/lib/i18n/config";
import { ENGAGE_COPY } from "@/lib/i18n/network";
import { SHELL_COPY } from "@/lib/i18n/network-shell";

import { ENGAGE_PATHS } from "./engage-config";
import { EDIT_PROFILE_PATH, profilePath } from "./links";
import { unreadNotificationCount } from "./notifications";
import { ownedProfiles } from "./ownership";
import { CREDITS_PATH } from "./pay-config";
import { isMissingClubSchema } from "./profiles";

/**
 * The dashboard header's Network parts (design dashboardHeader and
 * account-menu): the Network's unread notifications for the bell on Network
 * pages, and the account menu's Network items for the member's acting
 * profile. Never fails the layout: nothing Network-specific on an error.
 */
export async function networkHeaderData(userId: string, locale: Locale): Promise<{ unread: number; bellLabel: string; account: NetworkAccount | null }> {
  const bellLabel = ENGAGE_COPY[locale].notifications.title;
  try {
    const owned = await ownedProfiles(userId);
    const acting = owned.find((profile) => profile.visibility === "visible") ?? owned[0] ?? null;
    const unread = await unreadNotificationCount(owned.map((profile) => profile.id));
    const labels = SHELL_COPY[locale].menu;
    return {
      unread,
      bellLabel,
      account: acting
        ? {
            name: acting.businessName,
            handle: acting.handle,
            profileHref: profilePath(locale, acting.handle),
            editHref: EDIT_PROFILE_PATH,
            creditsHref: CREDITS_PATH,
            reputationHref: ENGAGE_PATHS.reputation,
            labels: { myProfile: labels.myProfile, editProfile: labels.editProfile, credits: labels.credits, myReputation: labels.myReputation, lightMode: labels.lightMode, darkMode: labels.darkMode },
          }
        : null,
    };
  } catch (error) {
    if (!isMissingClubSchema(error)) console.error("[club] the header's Network data could not be read", error);
    return { unread: 0, bellLabel, account: null };
  }
}
