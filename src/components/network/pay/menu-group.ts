import { ANALYTICS_PATH, CREDITS_PATH, LINK_BOOST_PATH, PRO_PATH, PROMOTE_PATH } from "@/lib/club/pay-config";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_PAY_COPY } from "@/lib/i18n/network";

import type { MenuGroup } from "../menu";

/**
 * The Network menu's "VISIBILITY" group (the design's navigation: Analytics,
 * Promote, ... Credits; plus the website-link upgrade and Network Pro).
 * Locked for visitors like "YOUR NETWORK". Icons from ../icon.tsx's set so
 * the shared menu needs no change.
 */
export function payMenuGroup(locale: Locale, locked: (href: string) => string, visitor: boolean): MenuGroup {
  const copy = NETWORK_PAY_COPY[locale].menu;
  return {
    label: copy.visibility,
    items: [
      { key: "analytics", label: copy.analytics, href: locked(ANALYTICS_PATH), icon: "eye", locked: visitor },
      { key: "promote", label: copy.promote, href: locked(PROMOTE_PATH), icon: "trending", locked: visitor },
      { key: "link", label: copy.link, href: locked(LINK_BOOST_PATH), icon: "link", locked: visitor },
      { key: "credits", label: copy.credits, href: locked(CREDITS_PATH), icon: "bookmark", locked: visitor },
      { key: "pro", label: copy.pro, href: locked(PRO_PATH), icon: "badge", locked: visitor },
    ],
  };
}
