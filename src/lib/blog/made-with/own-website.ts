import "server-only";

import { asc, eq, sql } from "drizzle-orm";

import { blogSiteHosts } from "@/lib/blog/site-hosts";
import { db } from "@/lib/db";
import { organization } from "@/lib/db/auth-tables";
import { websites } from "@/lib/db/schema";
import { OWN_SITE_WORKSPACE_DOMAIN } from "@/lib/websites/own-site-setup";

/**
 * RepGet's own website as a row in `websites`: the one whose domain is the
 * host this app is served from, with or without "www.". Anyone can type that
 * address into the product, so when several workspaces hold it, only the one
 * in the owner's workspace (own-site-setup.ts) is it; a tie is nobody's.
 */
export type OwnWebsite = {
  id: string;
  organizationId: string;
  workspace: string;
  domain: string;
  language: string | null;
};

/** The own host without "www.", as website domains are compared. */
export function ownHost(): string {
  return ([...blogSiteHosts()].map((host) => host.replace(/^www\./, ""))[0] ?? "").toLowerCase();
}

export async function ownWebsite(): Promise<OwnWebsite | null> {
  const bare = sql`regexp_replace(lower(${websites.domain}), '^www\\.', '')`;
  const rows = await db
    .select({
      id: websites.id,
      organizationId: websites.organizationId,
      workspace: organization.name,
      domain: websites.domain,
      language: websites.language,
      ownersWorkspace: sql<boolean>`exists (
        select 1 from websites held
        where held.organization_id = ${websites.organizationId}
          and regexp_replace(lower(held.domain), '^www\\.', '') = ${OWN_SITE_WORKSPACE_DOMAIN}
      )`,
    })
    .from(websites)
    .innerJoin(organization, eq(organization.id, websites.organizationId))
    .where(sql`${bare} = ${ownHost()}`)
    .orderBy(asc(websites.createdAt));
  const owners = rows.filter((row) => row.ownersWorkspace);
  const found = owners.length > 0 ? owners : rows;
  if (found.length !== 1) return null;
  const [{ id, organizationId, workspace, domain, language }] = found;
  return { id, organizationId, workspace, domain, language };
}
