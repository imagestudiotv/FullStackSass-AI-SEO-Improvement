import { desc, eq } from "drizzle-orm";

import type { LockedTools } from "@/components/locked-tools";
import { isEntitled } from "@/lib/billing-shared";
import { db } from "@/lib/db";
import { websiteProjects } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/config";
import { WORKSPACE_UI_COPY } from "@/lib/i18n/website-workspace-ui";

import { WEBSITE_PROJECTS_PATH } from "./shared";
import { trackOf, type ProjectTrack } from "./workspace-shared";

/**
 * Website-project mode (Dec 8 ticket, the client's workspace mockups: "This
 * account is currently in Website Project mode"): someone who came for a
 * website project - they have projects, no website of their own and no growth
 * plan - sees the growth tools locked in the sidebar, with an upgrade popup to
 * /pricing, instead of tools that would only ask them to add a website.
 *
 * Anyone with a website (on any plan, Free included) or an entitled plan
 * keeps the normal sidebar: the lock never hides a tool someone can use.
 * Someone here only for another workspace's website is never in this mode.
 */
export function isWebsiteProjectMode(input: { ownWebsites: number; sharedWorkOnly: boolean; subscriptionStatus: string | null | undefined; latestProjectKind: string | null }): boolean {
  if (input.sharedWorkOnly || input.ownWebsites > 0) return false;
  if (isEntitled(input.subscriptionStatus)) return false;
  return input.latestProjectKind !== null;
}

/** The kind of the workspace's most recently active project, or null when it has none. */
export async function latestProjectKind(organizationId: string): Promise<string | null> {
  const [row] = await db
    .select({ kind: websiteProjects.kind })
    .from(websiteProjects)
    .where(eq(websiteProjects.organizationId, organizationId))
    .orderBy(desc(websiteProjects.lastMessageAt))
    .limit(1);
  return row?.kind ?? null;
}

/** The sidebar's words for the mode, in the reader's language and for the latest project's track. */
export function lockedToolsFor(locale: Locale, kind: string | null, pricingHref = "/pricing"): LockedTools {
  const t = WORKSPACE_UI_COPY[locale];
  const track: ProjectTrack = kind ? trackOf(kind) : "creation";
  return {
    title: t.locked.title,
    body: t.locked.body[track],
    back: t.locked.back,
    cta: t.locked.cta,
    pricingHref,
    sectionLabel: t.locked.studio,
    projectsLabel: t.title[track],
    projectsHref: WEBSITE_PROJECTS_PATH,
    noteTitle: t.locked.sideTitle[track],
    noteBody: t.locked.sideBody[track],
  };
}
