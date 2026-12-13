import { eq } from "drizzle-orm";

import { db } from "@/lib/db";
import { websites } from "@/lib/db/schema";
import type { Locale } from "@/lib/i18n/config";
import { improvementsCopy } from "@/lib/i18n/dec12-s4";
import { heroForWebsite } from "@/lib/opportunities/service";

import { HeroCardView } from "./hero-card-view";

/**
 * The website improvement card on the dashboard and on the website's own
 * overview (12 Dec ticket). The owner's only: the caller renders it for an
 * owner, and the read names the website's own workspace. Nothing while the
 * feature is switched off or there is nothing open; a failure hides it and
 * never takes the page down.
 */
export async function OpportunityHeroCard({ websiteId, locale }: { websiteId: string; locale: Locale }) {
  const found = await loadHero(websiteId);
  if (!found) return null;
  return <HeroCardView opportunity={found.opportunity} domain={found.domain} copy={improvementsCopy(locale)} />;
}

async function loadHero(websiteId: string) {
  try {
    const [site] = await db.select({ organizationId: websites.organizationId, domain: websites.domain }).from(websites).where(eq(websites.id, websiteId)).limit(1);
    if (!site) return null;
    const opportunity = await heroForWebsite(websiteId, site.organizationId);
    return opportunity ? { opportunity, domain: site.domain } : null;
  } catch (error) {
    console.error("dashboard: website improvement card failed", error);
    return null;
  }
}
