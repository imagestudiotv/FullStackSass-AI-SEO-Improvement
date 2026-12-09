import "server-only";

import { redirect } from "next/navigation";

import { isAdmin } from "@/lib/admin/guard";
import { getSession } from "@/lib/auth-guard";
import { NETWORK_WEBSITE_STEP } from "@/lib/auth/new-user";
import { requireOrg } from "@/lib/tenant";
import { hasWebsiteProject } from "@/lib/website-projects/queries";
import { listAccessibleWebsites } from "@/lib/websites/accessible";
import { listPendingInvitations } from "@/lib/websites/pending-invitations";

/**
 * The Network is for websites and businesses (client, 2026-12-08: "Let's make
 * the registration only for people with websites, we skip the regular
 * users"). A signed-in member with no website is sent to the website step of
 * the Network funnel - which also offers "Don't have a website? We'll build
 * one for you" - before using it. Visitors still read the public Network.
 */

export type NetworkAccessFacts = {
  signedIn: boolean;
  admin: boolean;
  /** Websites they own or were given access to. */
  websites: number;
  /** A website RepGet is building for them (they asked: website_projects). */
  websiteProject: boolean;
  /** Invitations to someone's website, waiting for their address. */
  invitations: number;
};

/**
 * "open" or "website": the second sends them to add one first. Administrators
 * moderate the Network and an invited member works on somebody's website, so
 * neither is stopped.
 */
export function networkAccess(facts: NetworkAccessFacts): "open" | "website" {
  if (!facts.signedIn || facts.admin) return "open";
  if (facts.websites > 0 || facts.websiteProject || facts.invitations > 0) return "open";
  return "website";
}

/** Redirects a signed-in member without a website to the website step. Visitors pass. */
export async function requireNetworkWebsite(): Promise<void> {
  const session = await getSession();
  if (!session) return;
  if (await isAdmin()) return;
  const websites = (await listAccessibleWebsites()).length;
  if (websites > 0) return;
  const { orgId } = await requireOrg();
  const facts: NetworkAccessFacts = {
    signedIn: true,
    admin: false,
    websites,
    websiteProject: await hasWebsiteProject(orgId),
    invitations: (await listPendingInvitations()).length,
  };
  if (networkAccess(facts) === "website") redirect(NETWORK_WEBSITE_STEP);
}
