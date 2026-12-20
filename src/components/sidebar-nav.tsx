"use client";

import { ChevronDown, Globe, Lock, Package } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { navEntries, type NavEntry, type NavGroup, type NavLink } from "@/lib/nav-items";
import type { Messages } from "@/lib/i18n/messages";
import { selectWebsite } from "@/lib/websites/actions";
import { cn } from "@/lib/utils";
import { LockedToolDialog, type LockedTools } from "@/components/locked-tools";
import { lockedToolHref, toolOfNavItem, type PlanLock } from "@/lib/plans/locked-tools";
import { websiteSwitchDestination } from "@/lib/websites/switch-destination";
import { sectionHref } from "@/lib/websites/sections";

/**
 * The main sidebar (client design, 2026-11-02; groups in lib/nav-items.ts).
 *
 * The per-website items resolve against the selected website, so they work
 * from any page — including /dashboard and /settings, which do not name a
 * site in their own URL.
 *
 * Groups open and close from their heading (Home: from its chevron; its name
 * opens the dashboard and the group) and REMEMBER it (in this browser), so someone who never uses Growth Audit can fold it away once. The
 * group holding the current page always opens, so the page you are on is
 * never hidden inside a closed group.
 */

/** The id from /websites/<id>/..., or null anywhere else. */
function websiteIdFrom(pathname: string): string | null {
  const match = /^\/websites\/([^/]+)/.exec(pathname);
  if (!match) return null;

  /**
   * "new" is the add-a-website route, not an id. Without this the per-site
   * links would point at /websites/new/content, which 404s.
   */
  return match[1] === "new" ? null : match[1];
}

/**
 * The count beside "Planned Articles": articles ready to publish or review on
 * one website (lib/articles/publishing-queue-count.ts), with the sentence a
 * screen reader hears for it.
 */
export type PlannedBadge = { websiteId: string; count: number; label: string };

/** One purchasable add-on, as the sidebar needs it. */
export type SidebarAddon = {
  id: string;
  name: string;
  /** Its own screen; without one, the panel on Billing. */
  href?: string;
  /** "1 new" beside it (Website improvements, lib/opportunities/nav.ts), with what a screen reader hears. */
  badge?: { text: string; label: string };
};

const STORAGE_KEY = "repget.sidebar.groups";

type OpenState = Partial<Record<NavGroup["id"], boolean>>;

/** The remembered state as stored (a string, so React can compare snapshots), read like any outside store. */
function storedSnapshot(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function subscribeStored(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

function parseStored(raw: string | null): OpenState {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === "object" ? (parsed as OpenState) : {};
  } catch {
    return {};
  }
}

function writeStored(state: OpenState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private windows and full storage: the menu still works, it just forgets.
  }
}

export function SidebarNav({
  onNavigate,
  locked = null,
  onboardingComplete = false,
  selectedWebsiteId = null,
  defaultWebsiteId = null,
  addons = [],
  hideAddons = false,
  hideCredits = false,
  showImpact = false,
  setupProgress = null,
  plannedBadge = null,
  planLock = null,
  t,
}: {
  /**
   * A website in the Network without a plan (19 Dec 2026): its tools keep
   * their place in the menu with a lock and lead to their locked views
   * (lib/plans/locked-tools.ts). Only for that website; another one the
   * address names keeps its own links.
   */
  planLock?: PlanLock | null;
  /**
   * The orange count beside "Planned Articles" (client design, 2026-12-04).
   * Counted on the server for the layout's selected website, so shown only
   * while that is the website the menu points at - never one site's number
   * beside another's link. Null or 0 shows nothing.
   */
  plannedBadge?: PlannedBadge | null;
  /**
   * Website-project mode (Dec 8 ticket, the client's workspace mockups): a
   * workspace with website projects, no website of its own and no growth
   * plan sees the growth tools with a lock, each opening an upgrade popup,
   * and a link to its projects (lib/website-projects/project-mode.ts). Null
   * otherwise.
   */
  locked?: LockedTools | null;
  /**
   * Hides the Add-ons group whatever the catalogue holds.
   *
   * Set by the layout for someone who owns no website, and while the selected
   * website is one shared with them. Add-ons are bought by - and credited to
   * - the buyer's own workspace, so offering them beside somebody else's site
   * sells credits that can never be spent there.
   */
  hideAddons?: boolean;
  /**
   * Hides the Credits item for someone who owns no website: the websites
   * shared with them spend their owner's credits, and their own workspace has
   * nothing to spend credits on.
   */
  hideCredits?: boolean;
  /** Shows the Impact item: its switch is on, or this is an administrator (lib/impact/switch.ts). */
  showImpact?: boolean;
  /** "2/7" beside the Set up item. Null when there is nothing to report. */
  setupProgress?: { done: number; total: number } | null;
  onNavigate?: () => void;
  /** The sidebar's labels, already in the reader's language. */
  t: Messages["app"]["nav"];
  /**
   * What can be bought, for the Add-ons group to list. Passed in: the
   * catalogue is rows in a table the server already reads for the layout.
   * Empty hides the group — a deployment with no add-ons should not show an
   * empty menu.
   */
  addons?: SidebarAddon[];
  /**
   * The website the per-site links point at when the URL does not name one.
   * Resolved on the server from the address, then the remembered choice, then
   * the customer's first website.
   */
  selectedWebsiteId?: string | null;
  /**
   * The website a bare /dashboard opens (the first in the switcher's list), so
   * Home names the selected one only when it is another.
   */
  defaultWebsiteId?: string | null;
  /** Hides "Set up" once every required launch step is done. */
  onboardingComplete?: boolean;
}) {
  const pathname = usePathname();
  const fromPath = websiteIdFrom(pathname);
  // The URL still wins: someone on /websites/abc/google is looking at abc
  // whatever they last chose in the switcher.
  const websiteId = fromPath ?? selectedWebsiteId;
  const rememberedRoute = useRef<string | null | undefined>(undefined);
  const [lockedTool, setLockedTool] = useState<string | null>(null);
  /** In website-project mode the growth tools show, locked: the per-site ones, the overview and the tasks. */
  const isLocked = (item: { segment?: string; href?: string }) => Boolean(locked) && (item.segment !== undefined || item.href === "/tasks" || item.href === "/dashboard");

  /**
   * Record the website when the address names one.
   *
   * Done here rather than in the website layout because Next only allows
   * cookies to be written from a server action, and a layout is not one.
   * Skipped when it already matches, so ordinary navigation inside one
   * website does not post on every page change.
   */
  useEffect(() => {
    // A switch updates the cookie before navigation completes. Remember each
    // route once so this effect cannot write the old site back in that gap.
    if (rememberedRoute.current === fromPath) return;
    rememberedRoute.current = fromPath;
    if (!fromPath || fromPath === selectedWebsiteId) return;
    void selectWebsite(fromPath).catch(() => {
      // The current route still works; let a later route visit retry.
    });
  }, [fromPath, selectedWebsiteId]);

  /** The locked view of an item's tool, when this website has no plan for it. */
  function lockedHref(item: NavLink): string | null {
    const tool = planLock && websiteId === planLock.websiteId ? toolOfNavItem(item) : null;
    return tool ? lockedToolHref(tool, websiteId!) : null;
  }

  function hrefOf(item: NavLink): string | null {
    const lock = lockedHref(item);
    if (lock) return lock;
    if (item.segment !== undefined) return websiteId ? sectionHref(websiteId, item.segment) : null;
    return item.href ?? null;
  }

  /**
   * The website index ("" segment) and /dashboard match exactly; every other
   * route also matches its own children, so an article page keeps Planned
   * Articles lit. usePathname() never carries a hash, so "/credits/buy#services"
   * is compared on its path alone.
   */
  function isActive(item: NavLink): boolean {
    if (item.alsoActive?.(pathname)) return true;
    const href = hrefOf(item);
    if (!href) return false;
    const path = href.split(/[?#]/)[0];
    const exact = item.segment === "" || item.href === "/dashboard";
    return exact ? pathname === path : pathname === path || pathname.startsWith(`${path}/`);
  }

  /** A group heading's own page. The dashboard shows the selected website, like the switcher. */
  function headingHref(href: string): string {
    return href === "/dashboard" && websiteId && defaultWebsiteId ? websiteSwitchDestination("/dashboard", websiteId, defaultWebsiteId) : href;
  }

  function visible(item: NavLink): boolean {
    /* "Set up" goes once every REQUIRED launch step is done. */
    if (item.href === "/setup" && onboardingComplete) return false;
    if (isLocked(item)) return true;
    /* No website yet, so every per-site link would 404. */
    if (item.segment !== undefined && !websiteId) return false;
    if (item.href === "/credits" && hideCredits) return false;
    if (item.href === "/dashboard/impact" && !showImpact) return false;
    return true;
  }

  function childrenOf(group: NavGroup): NavLink[] | SidebarAddon[] {
    if (group.children === "addons") return hideAddons ? [] : addons;
    return group.children.filter(visible);
  }

  const activeGroup = navEntries.find(
    (entry): entry is NavEntry & { kind: "group" } =>
      entry.kind === "group" && entry.children !== "addons" && entry.children.some((child) => visible(child) && isActive(child)),
  )?.id;

  /**
   * Open or closed per group: the defaults on the server and the first paint
   * (so the markup matches), then what this browser remembered.
   */
  const storedRaw = useSyncExternalStore(subscribeStored, storedSnapshot, () => null);
  const stored = useMemo(() => parseStored(storedRaw), [storedRaw]);
  const [changed, setChanged] = useState<OpenState>({});
  const open: OpenState = { ...stored, ...changed };

  function toggle(id: NavGroup["id"], isOpen: boolean) {
    const next = { ...open, [id]: !isOpen };
    setChanged(next);
    writeStored(next);
  }

  /** Opens the group and remembers it, also when only the page being left was holding it open. */
  function expand(id: NavGroup["id"]) {
    if (open[id] !== true) toggle(id, false);
  }

  /*
    A label wraps onto a second line rather than being cut ("Social
    Distributi...", "Google Search & ..." - outside review, 2026-11-27), and
    the row's title gives the full name on hover should even two lines not do.
  */
  const labelClass = "min-w-0 flex-1 line-clamp-2 leading-snug wrap-break-word";

  const linkClass = (active: boolean, child: boolean) =>
    cn(
      "flex items-center gap-3 rounded-md px-3 text-sm transition-colors",
      child ? "py-1.5 pl-9" : "py-2",
      active
        ? "bg-accent font-medium text-accent-foreground"
        : "text-muted-foreground hover:bg-accent/60 hover:text-accent-foreground",
    );

  function renderLink(item: NavLink, child: boolean) {
    if (isLocked(item)) {
      const Icon = item.icon;
      return (
        <button key={item.title} type="button" data-locked-tool title={t[item.title]} onClick={() => setLockedTool(t[item.title])} className={cn(linkClass(false, child), "w-full text-left")}>
          <Icon className={cn("shrink-0", child ? "size-3.5" : "size-4")} aria-hidden="true" />
          <span className={labelClass}>{t[item.title]}</span>
          <Lock className="ml-auto size-3.5 shrink-0 opacity-70" aria-hidden="true" />
        </button>
      );
    }
    const href = hrefOf(item);
    if (!href) return null;
    const active = isActive(item);
    const Icon = item.icon;
    return (
      <Link key={item.title} href={href} onClick={onNavigate} aria-current={active ? "page" : undefined} title={t[item.title]} className={linkClass(active, child)}>
        <Icon className={cn("shrink-0", child ? "size-3.5" : "size-4", active && "text-primary")} aria-hidden="true" />
        <span className={labelClass}>{t[item.title]}</span>
        {lockedHref(item) ? (
          <span data-plan-lock className="ml-auto shrink-0">
            <Lock className="size-3.5 opacity-70" aria-hidden="true" />
            <span className="sr-only">{planLock!.label}</span>
          </span>
        ) : null}
        {item.title === "plannedArticles" && plannedBadge && plannedBadge.count > 0 && plannedBadge.websiteId === websiteId ? (
          <span data-planned-count className="ml-auto min-w-[22px] shrink-0 rounded-full bg-orange-100 px-1.5 py-0.5 text-center text-[11px] font-bold text-primary tabular-nums dark:bg-primary/15">
            <span aria-hidden="true">{plannedBadge.count}</span>
            <span className="sr-only">{plannedBadge.label}</span>
          </span>
        ) : null}
        {/* The Network's active dot (design dashboardSidebar .admin-active-dot). */}
        {item.title === "network" && active ? <span data-network-dot className="ml-auto size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" /> : null}
        {/* Progress beside "Set up", only while there is progress to report. */}
        {item.href === "/setup" && setupProgress ? (
          <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary tabular-nums">
            {setupProgress.done}/{setupProgress.total}
          </span>
        ) : null}
      </Link>
    );
  }

  /** Website-project mode: the "Website studio" heading and the projects link, above Credits (the client's mockup). */
  const studio = locked ? (
    <div key="website-studio" className="mt-2">
      <p className="px-3 pt-1 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">{locked.sectionLabel}</p>
      <Link
        href={locked.projectsHref}
        onClick={onNavigate}
        aria-current={pathname === locked.projectsHref ? "page" : undefined}
        className={linkClass(pathname === locked.projectsHref, false)}
      >
        <Globe className={cn("size-4 shrink-0", pathname === locked.projectsHref && "text-primary")} aria-hidden="true" />
        <span className={labelClass}>{locked.projectsLabel}</span>
      </Link>
    </div>
  ) : null;

  return (
    <nav className="flex flex-col gap-0.5 px-3" aria-label={t.main}>
      {navEntries.map((entry) => {
        if (entry.kind === "link") {
          if (!visible(entry)) return null;
          return (
            <div key={entry.title}>
              {entry.title === "credits" ? studio : null}
              {entry.separatorBefore ? <div className="my-2 border-t" role="presentation" /> : null}
              {renderLink(entry, false)}
            </div>
          );
        }

        const children = childrenOf(entry);
        if (children.length === 0) return null;
        const isOpen = entry.id === activeGroup || (open[entry.id] ?? entry.defaultOpen);
        const listId = `sidebar-group-${entry.id}`;
        const Icon = entry.icon;
        const headingActive = entry.href !== undefined && pathname === entry.href;

        return (
          <div key={entry.id} className="mt-1 first:mt-0">
            {entry.href && isLocked({ href: entry.href }) ? (
              <div className="flex items-center rounded-md text-sm text-foreground transition-colors hover:bg-accent/60">
                <button type="button" data-locked-tool title={t[entry.title]} onClick={() => setLockedTool(t[entry.title])} className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-3 py-2 text-left font-semibold">
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span className={labelClass}>{t[entry.title]}</span>
                  <Lock className="ml-auto size-3.5 shrink-0 opacity-70" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => toggle(entry.id, isOpen)}
                  aria-expanded={isOpen}
                  aria-controls={listId}
                  aria-label={t[entry.title]}
                  className="grid size-9 shrink-0 place-items-center rounded-md hover:bg-accent"
                >
                  <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", !isOpen && "-rotate-90")} aria-hidden="true" />
                </button>
              </div>
            ) : entry.href ? (
              <div
                className={cn(
                  "flex items-center rounded-md text-sm transition-colors",
                  headingActive ? "bg-accent text-accent-foreground" : "text-foreground hover:bg-accent/60",
                )}
              >
                <Link
                  href={headingHref(entry.href)}
                  onClick={() => {
                    expand(entry.id);
                    onNavigate?.();
                  }}
                  aria-current={headingActive ? "page" : undefined}
                  title={t[entry.title]}
                  className="flex min-w-0 flex-1 items-center gap-3 rounded-md px-3 py-2 font-semibold"
                >
                  <Icon className={cn("size-4 shrink-0", headingActive && "text-primary")} aria-hidden="true" />
                  <span className={labelClass}>{t[entry.title]}</span>
                </Link>
                {/* The same name as the link; a reader hears it as expanded or collapsed. */}
                <button
                  type="button"
                  onClick={() => toggle(entry.id, isOpen)}
                  aria-expanded={isOpen}
                  aria-controls={listId}
                  aria-label={t[entry.title]}
                  className="grid size-9 shrink-0 place-items-center rounded-md hover:bg-accent"
                >
                  <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", !isOpen && "-rotate-90")} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => toggle(entry.id, isOpen)}
                aria-expanded={isOpen}
                aria-controls={listId}
                title={t[entry.title]}
                className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm font-semibold text-foreground transition-colors hover:bg-accent/60"
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className={labelClass}>{t[entry.title]}</span>
                {!isOpen && entry.children === "addons" && (children as SidebarAddon[]).some((addon) => addon.badge) ? (
                  <span data-addons-dot className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                ) : null}
                <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", !isOpen && "-rotate-90")} aria-hidden="true" />
              </button>
            )}
            {isOpen ? (
              <div id={listId} className="mt-0.5 mb-1 flex flex-col gap-0.5">
                {entry.children === "addons"
                  ? (children as SidebarAddon[]).map((addon) => (
                      /*
                        An add-on links to the Buy credits page, where it is
                        bought, unless it has a screen of its own (website
                        projects).
                      */
                      <Link
                        key={addon.id}
                        href={addon.href ?? "/credits/buy#services"}
                        onClick={onNavigate}
                        className="flex items-start gap-3 rounded-md py-1.5 pr-3 pl-9 text-sm text-muted-foreground transition-colors hover:bg-accent/60 hover:text-accent-foreground"
                      >
                        <Package className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                        <span className="min-w-0">{addon.name}</span>
                        {addon.badge ? (
                          <span data-addon-badge className="ml-auto shrink-0 rounded-full bg-primary px-1.5 py-0.5 text-[10px] leading-none font-bold whitespace-nowrap text-primary-foreground">
                            <span aria-hidden="true">{addon.badge.text}</span>
                            <span className="sr-only">{addon.badge.label}</span>
                          </span>
                        ) : null}
                      </Link>
                    ))
                  : (children as NavLink[]).map((child) => renderLink(child, true))}
              </div>
            ) : null}
          </div>
        );
      })}
      {locked ? (
        <div data-project-mode className="mx-1 mt-3 rounded-lg border bg-muted/40 p-3 text-xs text-muted-foreground">
          <b className="block text-foreground">{locked.noteTitle}</b>
          {locked.noteBody}
        </div>
      ) : null}
      {locked ? <LockedToolDialog locked={locked} tool={lockedTool} onClose={() => setLockedTool(null)} /> : null}
    </nav>
  );
}
