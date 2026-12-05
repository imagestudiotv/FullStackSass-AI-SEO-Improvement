import { ANALYTICS_PATH, CREDITS_PATH, LINK_BOOST_PATH, PRO_PATH, PROMOTE_PATH } from "@/lib/club/pay-config";
import type { Locale } from "@/lib/i18n/config";
import { NETWORK_PAY_COPY } from "@/lib/i18n/network";

import type { MenuGroup } from "../menu";

type MenuItem = MenuGroup["items"][number];

/**
 * The paid side's items for the Network menu's "GROW YOUR VISIBILITY" group
 * (the design's navigation: Analytics, Promote (megaphone), Verification & badge,
 * Credits & referrals; plus the website-link upgrade and Network Pro). The
 * shell (../shell.tsx) puts them in the design's order next to the
 * engagement wave's items. Locked for visitors like "YOUR NETWORK". Icons
 * from ../icon.tsx's set so the shared menu needs no change.
 */
export function payMenuItems(locale: Locale, locked: (href: string) => string, visitor: boolean) {
  const copy = NETWORK_PAY_COPY[locale].menu;
  return {
    analytics: { key: "analytics", label: copy.analytics, href: locked(ANALYTICS_PATH), icon: "chart", locked: visitor },
    promote: { key: "promote", label: copy.promote, href: locked(PROMOTE_PATH), icon: "megaphone", locked: visitor },
    link: { key: "link", label: copy.link, href: locked(LINK_BOOST_PATH), icon: "link", locked: visitor },
    credits: { key: "credits", label: copy.credits, href: locked(CREDITS_PATH), icon: "wallet", locked: visitor },
    pro: { key: "pro", label: copy.pro, href: locked(PRO_PATH), icon: "badge", locked: visitor },
  } satisfies Record<string, MenuItem>;
}
