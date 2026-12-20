"use client";

import { Menu } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback, useState, type ReactNode } from "react";

import { BrandLogo } from "@/components/brand-logo";
import { WebsiteSwitcher, type SwitcherWebsite } from "@/components/dashboard/website-switcher";
import type { LockedTools } from "@/components/locked-tools";
import type { PlanLock } from "@/lib/plans/locked-tools";
import { SidebarNav, type PlannedBadge, type SidebarAddon } from "@/components/sidebar-nav";
import { useOpenMobileMenuRequest } from "@/components/mobile-menu-events";
import { showsAppBottomNav } from "@/lib/app-bottom-nav";
import type { Messages } from "@/lib/i18n/messages";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

export function MobileNav({
  onboardingComplete = false,
  setupProgress = null,
  selectedWebsiteId = null,
  defaultWebsiteId = null,
  addons = [],
  hideAddons = false,
  hideCredits = false,
  showImpact = false,
  plannedBadge = null,
  locked = null,
  planLock = null,
  websites = [],
  currentWebsite,
  switcherText,
  closeLabel,
  footer,
  tools,
  toolsLabel,
  t,
}: {
  /**
   * The header's tools the phone header leaves out at 720px and narrower
   * (Daniel's design, 13 Dec 2026: logo, credits, "Unlock the full power" and
   * the avatar only) - feedback, dark mode, notifications - at the top of the
   * drawer there, so none is lost. Hidden above 720px, where the header has them.
   */
  tools?: ReactNode;
  /** The tools row's name for a screen reader. */
  toolsLabel?: string;
  /** "Earn Credits" and the daily check-in, as at the bottom of the desktop sidebar. */
  footer?: ReactNode;
  onboardingComplete?: boolean;
  websites?: SwitcherWebsite[];
  currentWebsite?: SwitcherWebsite | null;
  switcherText?: Messages["app"]["dash"];
  closeLabel?: string;
  /**
   * Forwarded to SidebarNav, so a phone hides Add-ons in the same cases the
   * desktop sidebar does - otherwise an invitee could buy from the phone menu
   * what the desktop never offered them.
   */
  hideAddons?: boolean;
  /** Forwarded to SidebarNav, like hideAddons. */
  hideCredits?: boolean;
  showImpact?: boolean;
  /** Forwarded to SidebarNav: the phone menu shows the same count beside Planned Articles. */
  plannedBadge?: PlannedBadge | null;
  /** Forwarded to SidebarNav: website-project mode's locked tools on the phone too. */
  locked?: LockedTools | null;
  /** Forwarded to SidebarNav: the tools of a website in the Network without a plan. */
  planLock?: PlanLock | null;
  /** Forwarded to SidebarNav: the phone menu shows the same labels. */
  t: Messages["app"]["nav"];
  /** Forwarded to SidebarNav, so the phone menu shows the same progress. */
  setupProgress?: { done: number; total: number } | null;
  /** Forwarded to SidebarNav, so a phone gets the same Add-ons menu. */
  addons?: SidebarAddon[];
  /**
   * Forwarded to SidebarNav. Without it the per-website items are hidden on
   * every page that does not name a site in its URL, so a phone showed a
   * two-item menu on the dashboard.
   */
  selectedWebsiteId?: string | null;
  /** Forwarded to SidebarNav. */
  defaultWebsiteId?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname() ?? "";
  /*
    "More" in the phone's bottom bar opens this drawer (components/app-bottom-nav.tsx).
    While the bar is there (720px and narrower, not on the Network's pages) it
    is the way in, and the header's menu button goes, as in the design.
  */
  useOpenMobileMenuRequest(useCallback(() => setOpen(true), []));
  const barShown = showsAppBottomNav(pathname);
  /*
    A page change closes the drawer, whatever caused it: a notification opened
    from the drawer's bell left the menu covering the new page (15 Dec 2026).
    Reset while rendering, React's pattern for state that follows a prop.
  */
  const [shownPath, setShownPath] = useState(pathname);
  if (shownPath !== pathname) {
    setShownPath(pathname);
    if (open) setOpen(false);
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={barShown ? "md:hidden max-[720px]:hidden" : "md:hidden"}
          aria-label={t.main}
        >
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-80 overflow-y-auto overscroll-contain p-0" closeLabel={closeLabel}>
        <SheetHeader className="border-b p-4">
          <SheetTitle className="text-left">
            <span aria-hidden="true"><BrandLogo height={20} /></span>
            <span className="sr-only">{t.main}</span>
          </SheetTitle>
        </SheetHeader>
        {tools ? (
          <div role="group" aria-label={toolsLabel} data-drawer-tools="" className="flex items-center gap-1 border-b px-3 py-2 min-[721px]:hidden">
            {tools}
          </div>
        ) : null}
        {currentWebsite ? (
          <div className="border-b p-3">
            <WebsiteSwitcher websites={websites} current={currentWebsite} t={switcherText} inMenu onNavigate={() => setOpen(false)} />
          </div>
        ) : null}
        <SidebarNav
          onNavigate={() => setOpen(false)}
          onboardingComplete={onboardingComplete}
          setupProgress={setupProgress}
          selectedWebsiteId={selectedWebsiteId}
          defaultWebsiteId={defaultWebsiteId}
          addons={addons}
          hideAddons={hideAddons}
          hideCredits={hideCredits}
          showImpact={showImpact}
          plannedBadge={plannedBadge}
          locked={locked}
          planLock={planLock}
          t={t}
        />
        {footer ? <div className="mt-4">{footer}</div> : null}
      </SheetContent>
    </Sheet>
  );
}
