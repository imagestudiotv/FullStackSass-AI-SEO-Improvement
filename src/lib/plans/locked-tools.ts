import type { NavLink } from "@/lib/nav-items";

/**
 * The tools a website without a plan sees locked (19 December 2026 ticket,
 * docs/network.md "The dashboard without a plan"): which they are, and the
 * address of each one's locked view. Pure. Who sees them: locked-dashboard.ts.
 * What refuses to work without a plan is the server behind each tool
 * (lib/billing/entitled.ts), never this list.
 */
export const LOCKED_TOOLS = ["copilot", "tasks", "articles", "backlinks", "social", "videos", "health", "google", "ai-visibility", "traffic"] as const;
export type LockedTool = (typeof LOCKED_TOOLS)[number];

/** The page under /websites/<id>/ -> its tool. Pages that only serve the articles (publishing, the business profile) are the articles'. */
const SEGMENTS: Record<string, LockedTool> = {
  "": "health",
  copilot: "copilot",
  content: "articles",
  articles: "articles",
  publishing: "articles",
  integrations: "articles",
  profile: "articles",
  backlinks: "backlinks",
  social: "social",
  videos: "videos",
  google: "google",
  "ai-visibility": "ai-visibility",
  traffic: "traffic",
};

export function isLockedTool(value: unknown): value is LockedTool {
  return (LOCKED_TOOLS as readonly unknown[]).includes(value);
}

export function lockedToolHref(tool: LockedTool, websiteId: string): string {
  return `/locked/${tool}?site=${encodeURIComponent(websiteId)}`;
}

/** The tool a page belongs to ("/websites/<id>/google?range=7" -> "google"); null for a page that is none. */
export function toolOfPath(path: string | null | undefined): LockedTool | null {
  const pathname = String(path ?? "").split(/[?#]/)[0].replace(/\/+$/, "");
  if (pathname === "/tasks") return "tasks";
  const match = /^\/websites\/[^/]+(?:\/([^/]+))?/.exec(pathname);
  return match && !pathname.startsWith("/websites/new") ? (SEGMENTS[match[1] ?? ""] ?? null) : null;
}

/** The menu item's tool; null for one that stays open. */
export function toolOfNavItem(item: Pick<NavLink, "segment" | "href">): LockedTool | null {
  if (item.segment !== undefined) return SEGMENTS[item.segment.split("/")[0]] ?? null;
  return item.href === "/tasks" ? "tasks" : null;
}

/** The real page of a tool, for a website that has a plan (again). */
export function toolHref(tool: LockedTool, websiteId: string): string {
  if (tool === "tasks") return "/tasks";
  const segment = tool === "health" ? "" : tool === "articles" ? "/content" : `/${tool}`;
  return `/websites/${encodeURIComponent(websiteId)}${segment}`;
}

/** What the menu needs to show a website's tools locked. */
export type PlanLock = {
  websiteId: string;
  /** "Needs a plan", for a screen reader beside the lock. */
  label: string;
};
