"use client";

import "./app-bottom-nav.css";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

import { LockedToolDialog, type LockedTools } from "@/components/locked-tools";
import { openMobileMenu } from "@/components/mobile-menu-events";
import { bottomNavItems, showsAppBottomNav, type BottomNavKey } from "@/lib/app-bottom-nav";
import type { AppNavCopy } from "@/lib/i18n/dec12-app-nav";
import type { PlanLock } from "@/lib/plans/locked-tools";

/**
 * The phone's bottom menu bar of the signed-in dashboard (Daniel's design,
 * repget-planned-articles-v3.html `.mobile-nav`, 13 Dec 2026): Home,
 * Network, Articles, Growth and More, shown at 720px and narrower
 * (app-bottom-nav.css). Where each item leads and when it is lit:
 * lib/app-bottom-nav.ts. More opens the menu drawer (components/mobile-nav.tsx),
 * which keeps every other item of the menu and the header's tools.
 *
 * Not on the Network's pages, which draw their own phone bar.
 */

const ICONS: Record<BottomNavKey | "more", ReactNode> = {
  home: (
    <>
      <path d="m3 10 9-7 9 7v10H3z" />
      <path d="M9 20v-7h6v7" />
    </>
  ),
  network: (
    <>
      <rect x="9" y="3" width="6" height="6" rx="1" />
      <rect x="3" y="15" width="6" height="6" rx="1" />
      <rect x="15" y="15" width="6" height="6" rx="1" />
      <path d="M12 9v3M6 15v-3h12v3" />
    </>
  ),
  articles: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18M8 14h2m4 0h2m-8 3h2" />
    </>
  ),
  growth: <path d="M4 3v17h17M8 16l4-5 4 2 5-7" />,
  more: (
    <>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </>
  ),
};

function Icon({ name }: { name: BottomNavKey | "more" }) {
  return (
    <svg viewBox="0 0 24 24" className="ico" aria-hidden="true" focusable="false">
      {ICONS[name]}
    </svg>
  );
}

export function AppBottomNav({
  copy,
  selectedWebsiteId = null,
  defaultWebsiteId = null,
  locked = null,
  planLock = null,
}: {
  copy: AppNavCopy;
  /** The layout's selected website, as handed to the sidebar. */
  selectedWebsiteId?: string | null;
  /** The website a bare /dashboard opens, as handed to the sidebar. */
  defaultWebsiteId?: string | null;
  /** Website-project mode's locked tools, as in the sidebar: a locked item opens the upgrade popup. */
  locked?: LockedTools | null;
  /** A website in the Network without a plan: Articles and Growth lead to their locked views, as in the sidebar. */
  planLock?: PlanLock | null;
}) {
  const pathname = usePathname() ?? "";
  const [lockedTool, setLockedTool] = useState<string | null>(null);
  if (!showsAppBottomNav(pathname)) return null;
  const items = bottomNavItems({ pathname, selectedWebsiteId, defaultWebsiteId, locked: Boolean(locked), planLockedId: planLock?.websiteId ?? null });

  return (
    <nav className="rg-app-nav" aria-label={copy.label} data-app-bottom-nav="">
      {items.map((item) => {
        const className = item.active ? "rg-app-nav-item active" : "rg-app-nav-item";
        if (item.locked || !item.href) {
          return (
            <button key={item.key} type="button" className={className} data-locked-tool="" aria-haspopup="dialog" onClick={() => setLockedTool(copy[item.key])}>
              <Icon name={item.key} />
              {copy[item.key]}
            </button>
          );
        }
        return (
          <Link key={item.key} href={item.href} className={className} aria-current={item.active ? "page" : undefined}>
            <Icon name={item.key} />
            {copy[item.key]}
          </Link>
        );
      })}
      <button type="button" className="rg-app-nav-item" aria-label={copy.moreAria} aria-haspopup="dialog" onClick={openMobileMenu}>
        <Icon name="more" />
        {copy.more}
      </button>
      {locked ? <LockedToolDialog locked={locked} tool={lockedTool} onClose={() => setLockedTool(null)} /> : null}
    </nav>
  );
}
