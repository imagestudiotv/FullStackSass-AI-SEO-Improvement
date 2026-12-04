import "server-only";

import { and, eq, isNull, lte, sql } from "drizzle-orm";

import { onFreeArticles } from "@/lib/billing/free-articles";
import { DEFAULT_MONTHLY_CAP } from "@/lib/backlinks/network-defaults";
import { db } from "@/lib/db";
import { freePlanAccounts, networkSites, subscriptions, websites } from "@/lib/db/schema";
import { onFreePlan } from "@/lib/plans/free-plan-server";
import { websiteConnectedSql } from "@/lib/publishing/website-connection";

/**
 * Enrols websites in the Partner Network on their third day
 * (inngest/functions/activate-exchange.ts, daily).
 *
 * The client asked for it: "We will automatically toogle this on from the
 * third day to start getting backlinks for our site."
 *
 * WHY A DELAY AND NOT AT CHECKOUT: the exchange is reciprocal. Joining means
 * agreeing to host other members' links, and a site with no published
 * articles has nowhere to put them - so a brand-new member would take links
 * and give none. Three days is roughly when the first articles have landed.
 *
 * WHO: a website with no network_sites row that is connected and
 *  - pays (subscription active or trialing, past its free articles), three
 *    days after the SUBSCRIPTION started - not the website's creation: a
 *    site added weeks before anyone paid for it has not been a member of
 *    anything; or
 *  - is on the Free plan, three days after it started Free (client,
 *    2026-12-04: the Backlink Exchange is on for Free websites too). Most
 *    already have a row - every website added since migration 0043 joins at
 *    creation (lib/websites/new-site-defaults.ts) - so this catches only the
 *    older ones.
 *
 * NEVER OVERRIDES A CHOICE. It inserts only where no network_sites row
 * exists. Someone who joined on day one already has one; someone who left has
 * one with acceptingLinks false, kept precisely so it cannot be silently
 * undone. A customer who opted out stays out. The Backlink Exchange switch is
 * not written: a website that never chose is ON (lib/backlinks/exchange-switch.ts).
 *
 * Returns the websites enrolled. Safe to run again: a second run finds rows.
 */
export async function enrolDueWebsites(now: Date = new Date(), limit = 200): Promise<string[]> {
  const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
  const columns = {
    websiteId: websites.id,
    industry: websites.industry,
    language: websites.language,
    country: websites.country,
  };

  const paying = await db
    .select(columns)
    .from(websites)
    .innerJoin(subscriptions, eq(subscriptions.websiteId, websites.id))
    .leftJoin(networkSites, eq(networkSites.websiteId, websites.id))
    .where(
      and(
        isNull(networkSites.id),
        lte(subscriptions.createdAt, threeDaysAgo),
        sql`${subscriptions.status} in ('active', 'trialing')`,
        // The Partner Network waits for the plan (lib/billing/free-articles.ts).
        sql`not ${onFreeArticles(websites.id)}`,
        // Connecting the website comes before joining (Daniel, 2026-11-24); it joins on the first run after it does.
        websiteConnectedSql(websites.id),
      ),
    )
    .limit(limit);

  const free = await db
    .select(columns)
    .from(websites)
    .innerJoin(freePlanAccounts, eq(freePlanAccounts.websiteId, websites.id))
    .leftJoin(networkSites, eq(networkSites.websiteId, websites.id))
    .where(
      and(
        isNull(networkSites.id),
        lte(freePlanAccounts.startedAt, threeDaysAgo),
        // Still on Free: a website that started paying is the paying query's.
        onFreePlan(websites.id),
        websiteConnectedSql(websites.id),
      ),
    )
    .limit(limit);

  const due = [...new Map([...paying, ...free].map((site) => [site.websiteId, site])).values()];
  if (due.length === 0) return [];

  /*
    The default cap, as every new website's row. Starting higher would hand a
    new member more inbound links than they have pages to carry.
  */
  const inserted = await db
    .insert(networkSites)
    .values(
      due.map((site) => ({
        websiteId: site.websiteId,
        acceptingLinks: true,
        niche: site.industry,
        language: site.language,
        country: site.country,
        monthlyCap: DEFAULT_MONTHLY_CAP,
      })),
    )
    /*
      A row created between the select and this insert wins. The customer
      joining by hand in that window chose their own settings, and this job
      has no business replacing them.
    */
    .onConflictDoNothing({ target: networkSites.websiteId })
    .returning({ websiteId: networkSites.websiteId });
  return inserted.map((row) => row.websiteId);
}
