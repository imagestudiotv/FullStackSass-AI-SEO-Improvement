import "server-only";

import type { Locale } from "@/lib/i18n/config";
import { improvementsCopy } from "@/lib/i18n/dec12-s4";
import { format, plural } from "@/lib/i18n/format";

import { newForWebsite, readOpportunitySettings } from "./service";
import { improvementsHref, IMPROVEMENTS_PATH } from "./shared";

/** `latest`: the biggest one nobody has opened, for the bubble by the "Set up" icon. */
export type ImprovementsNavState = { enabled: boolean; count: number; latest: { id: string; href: string } | null };

export const IMPROVEMENTS_NAV_OFF: ImprovementsNavState = { enabled: false, count: 0, latest: null };

/** Whether "Website improvements" leads to the in-app page: only while Admin -> Website opportunities is on. */
export async function improvementsInApp(): Promise<boolean> {
  return (await readOpportunitySettings()).enabled;
}

/** Whether RepGet looks at websites by itself: the feature and its automatic part are on. */
export async function improvementsAutomatic(): Promise<boolean> {
  const { enabled, automatic } = await readOpportunitySettings();
  return enabled && automatic;
}

/**
 * The sidebar's "Website improvements" (Add-ons): its in-app page, and the
 * "1 new" badge for the selected website (app layout). Kept here so the
 * layout gains two lines, not a feature. Switched OFF, nothing changes: the
 * add-on keeps its old link and no badge.
 */
export const improvementsNavEntry = {
  async state(websiteId: string | null, organizationId: string): Promise<ImprovementsNavState> {
    if (!(await improvementsInApp())) return IMPROVEMENTS_NAV_OFF;
    if (!websiteId) return { enabled: true, count: 0, latest: null };
    const { count, latestId } = await newForWebsite(websiteId, organizationId);
    return { enabled: true, count, latest: latestId ? { id: latestId, href: improvementsHref(websiteId, latestId) } : null };
  },
  addon(id: string, name: string, state: ImprovementsNavState, locale: Locale, offHref: string) {
    if (!state.enabled) return { id, name, href: offHref };
    const nav = improvementsCopy(locale).nav;
    const count = state.count;
    return {
      id,
      name,
      href: IMPROVEMENTS_PATH,
      ...(count > 0 ? { badge: { text: format(nav.badge, { count }), label: plural(nav.badgeLabel, count) } } : {}),
    };
  },
};
