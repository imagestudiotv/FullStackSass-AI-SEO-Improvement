import "server-only";

import type { Locale } from "@/lib/i18n/config";
import { improvementsCopy } from "@/lib/i18n/dec12-s4";
import { format, plural } from "@/lib/i18n/format";

import { countNewForWebsite } from "./service";
import { IMPROVEMENTS_PATH } from "./shared";

/**
 * The sidebar's "Website improvements" (Add-ons): its in-app page, and the
 * "1 new" badge for the selected website (app layout). Kept here so the
 * layout gains two lines, not a feature.
 */
export const improvementsNavEntry = {
  count: (websiteId: string, organizationId: string) => countNewForWebsite(websiteId, organizationId),
  addon(id: string, name: string, count: number, locale: Locale) {
    const nav = improvementsCopy(locale).nav;
    return {
      id,
      name,
      href: IMPROVEMENTS_PATH,
      ...(count > 0 ? { badge: { text: format(nav.badge, { count }), label: plural(nav.badgeLabel, count) } } : {}),
    };
  },
};
