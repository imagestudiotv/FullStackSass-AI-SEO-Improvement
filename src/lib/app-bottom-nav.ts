import { navEntries, type NavEntry, type NavGroup, type NavLink } from "@/lib/nav-items";
import { lockedToolHref, type LockedTool } from "@/lib/plans/locked-tools";
import { sectionHref } from "@/lib/websites/sections";
import { websiteSwitchDestination } from "@/lib/websites/switch-destination";

/**
 * The phone's bottom menu bar of the signed-in dashboard (Daniel's design,
 * repget-planned-articles-v3.html `.mobile-nav`, 13 Dec 2026), as pure
 * rules: where each item leads and when it is lit, decided exactly as the
 * sidebar decides it (lib/nav-items.ts, components/sidebar-nav.tsx).
 *
 *  - Home:     the dashboard of the selected website; lit on the Home group
 *              (the dashboard, Growth Copilot, Tasks).
 *  - Network:  /network; lit as the sidebar's Network item is.
 *  - Articles: the selected website's Planned Articles; lit there and on its
 *              articles (an article page belongs to Planned Articles, as the
 *              website switcher already treats it).
 *  - Growth:   the selected website's Website Health; lit on the whole Growth
 *              Audit group (Website Health, Google, AI Visibility, Losing
 *              Traffic).
 *  - More:     the menu drawer (components/app-bottom-nav.tsx), never lit.
 *
 * The bar is left off the Network's pages: they draw their own phone bar
 * (components/network/shell-widgets.tsx MobileNav), and two would stack.
 */

export type BottomNavKey = "home" | "network" | "articles" | "growth";

export type BottomNavItem = {
  key: BottomNavKey;
  /** Where it leads; null while locked (website-project mode), which opens the upgrade popup instead. */
  href: string | null;
  active: boolean;
  locked: boolean;
};

/** The id from /websites/<id>/..., or null anywhere else ("new" is the add-a-website route) - as the sidebar reads it. */
export function websiteIdFromPath(pathname: string): string | null {
  const match = /^\/websites\/([^/]+)/.exec(pathname);
  if (!match) return null;
  return match[1] === "new" ? null : match[1];
}

function navLink(title: NavLink["title"]): NavLink {
  const entry = navEntries.find((item): item is NavEntry & { kind: "link" } => item.kind === "link" && item.title === title);
  if (!entry) throw new Error(`nav-items has no ${title} link`);
  return entry;
}

function navGroup(id: NavGroup["id"]): NavLink[] {
  const entry = navEntries.find((item): item is NavEntry & { kind: "group" } => item.kind === "group" && item.id === id);
  if (!entry || entry.children === "addons") throw new Error(`nav-items has no ${id} group`);
  return entry.children;
}

/** The sidebar's isActive: the website index and /dashboard exactly, every other route with its children. */
function linkActive(item: NavLink, websiteId: string | null, pathname: string): boolean {
  if (item.alsoActive?.(pathname)) return true;
  const href = item.segment !== undefined ? (websiteId ? sectionHref(websiteId, item.segment) : null) : (item.href ?? null);
  if (!href) return false;
  const path = href.split("#")[0];
  const exact = item.segment === "" || item.href === "/dashboard";
  return exact ? pathname === path : pathname === path || pathname.startsWith(`${path}/`);
}

/** The Network's pages, in any language (they carry their own phone bar). */
export function isNetworkPath(pathname: string): boolean {
  return linkActive(navLink("network"), null, pathname);
}

/** Whether the dashboard's bottom bar is drawn on this page. */
export function showsAppBottomNav(pathname: string): boolean {
  return !isNetworkPath(pathname);
}

export function bottomNavItems({
  pathname,
  selectedWebsiteId = null,
  defaultWebsiteId = null,
  locked = false,
  planLockedId = null,
}: {
  pathname: string;
  /** The layout's selected website, for pages whose address names none (the URL wins, as in the sidebar). */
  selectedWebsiteId?: string | null;
  /** The website a bare /dashboard opens, so Home names the selected one only when it is another. */
  defaultWebsiteId?: string | null;
  /** Website-project mode: the growth tools show locked, as in the sidebar. */
  locked?: boolean;
  /** The website that has no plan (lib/plans/locked-dashboard.ts): its tools lead to their locked views. */
  planLockedId?: string | null;
}): BottomNavItem[] {
  const websiteId = websiteIdFromPath(pathname) ?? selectedWebsiteId;
  const homeChildren = navGroup("home");
  const audit = navGroup("audit");
  const health = audit.find((item) => item.segment === "") ?? audit[0];
  const planned = navLink("plannedArticles");
  const toolHref = (tool: LockedTool, href: string) => (websiteId && websiteId === planLockedId ? lockedToolHref(tool, websiteId) : href);

  const items: BottomNavItem[] = [
    {
      key: "home",
      href: locked ? null : websiteId && defaultWebsiteId ? websiteSwitchDestination("/dashboard", websiteId, defaultWebsiteId) : "/dashboard",
      active: pathname === "/dashboard" || homeChildren.some((item) => linkActive(item, websiteId, pathname)),
      locked,
    },
    {
      key: "network",
      href: navLink("network").href ?? "/network",
      active: isNetworkPath(pathname),
      locked: false,
    },
    {
      key: "articles",
      href: locked || !websiteId ? null : toolHref("articles", sectionHref(websiteId, planned.segment ?? "content")),
      active: pathname === "/locked/articles" || linkActive(planned, websiteId, pathname) || /^\/websites\/[^/]+\/articles(\/|$)/.test(pathname),
      locked,
    },
    {
      key: "growth",
      href: locked || !websiteId ? null : toolHref("health", sectionHref(websiteId, health.segment ?? "")),
      active: /^\/locked\/(health|google|ai-visibility|traffic)$/.test(pathname) || audit.some((item) => linkActive(item, websiteId, pathname)),
      locked,
    },
  ];
  // No website yet: the per-website items would 404, so they go, as in the sidebar.
  return items.filter((item) => item.href !== null || item.locked);
}
