import "server-only";

import { eq } from "drizzle-orm";

import { siteScope } from "@/lib/articles/link-guard";
import type { SellerContext } from "@/lib/articles/guard-types";
import { db } from "@/lib/db";
import { competitors, type websites } from "@/lib/db/schema";
import type { BusinessSheet } from "@/lib/quality/facts";

type Site = Pick<typeof websites.$inferSelect, "id" | "url" | "domain" | "brandName" | "industry" | "services" | "country" | "language">;

const fold = (text: string) => text.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** A stored competitor address ("rival.example", "https://www.rival.example/x") as a bare host, or null. */
export function competitorHost(value: string | null): string | null {
  if (!value?.trim()) return null;
  try {
    const host = new URL(`https://${value.trim().replace(/^[a-z][a-z0-9+.-]*:\/\//i, "")}`).hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
    return host.includes(".") ? host : null;
  } catch {
    return null;
  }
}

/**
 * Who the customer is and who its competitors are, from both stores: the
 * `competitors` table (domains the analysis or the customer listed) and the
 * facts sheet (names from Google's view). Pure; sellerContextFor reads them.
 *
 * `instructions` is what the customer typed for THIS article. A competitor is
 * allowed only when its name or address stands there.
 */
export function buildSellerContext(site: Site, sheet: BusinessSheet, domains: string[], instructions: string | null): SellerContext {
  const scope = siteScope({ url: site.url, domain: site.domain });
  const ownHosts = [...scope.hosts];
  const isOwn = (host: string) => scope.hosts.has(host);
  const bareName = site.domain.replace(/^www\./, "").split(".")[0] ?? "";
  const ownNames = [...new Set([site.brandName?.trim() ?? "", bareName].filter((name) => name.length > 1))];
  const own = new Set(ownNames.map(fold));

  const found: SellerContext["competitors"] = [];
  for (const rival of sheet.competitors) {
    const host = competitorHost(rival.url);
    if (own.has(fold(rival.name)) || (host && isOwn(host))) continue;
    found.push({ name: rival.name, host });
  }
  for (const domain of domains) {
    const host = competitorHost(domain);
    if (!host || isOwn(host) || found.some((rival) => rival.host === host)) continue;
    found.push({ name: null, host });
  }

  const typed = instructions ? fold(instructions) : "";
  const allowedCompetitors = typed
    ? found.flatMap((rival) => {
        const named = rival.name && fold(rival.name).length > 2 && typed.includes(fold(rival.name));
        const addressed = rival.host && typed.includes(rival.host);
        return named || addressed ? [rival.name ?? rival.host!] : [];
      })
    : [];

  return {
    ownNames, ownHosts,
    industry: site.industry,
    services: Array.isArray(site.services) ? (site.services as unknown[]).filter((s): s is string => typeof s === "string").slice(0, 20) : [],
    country: site.country ?? sheet.market?.country ?? null,
    language: site.language ?? sheet.market?.language ?? null,
    area: sheet.market?.area ?? null,
    places: sheet.facts.filter((fact) => fact.kind === "location").map((fact) => fact.text.slice(0, 200)).slice(0, 8),
    servesWidely: sheet.market?.servesWidely ?? false,
    competitors: found.slice(0, 40),
    allowedCompetitors,
  };
}

export async function sellerContextFor(site: Site, sheet: BusinessSheet, instructions: string | null): Promise<SellerContext> {
  const rows = await db.select({ domain: competitors.domain }).from(competitors).where(eq(competitors.websiteId, site.id)).limit(60);
  return buildSellerContext(site, sheet, rows.map((row) => row.domain), instructions);
}
