import { sql, type Column, type SQL } from "drizzle-orm";

import { isPlatformHost, PLATFORM_HOSTS } from "@/lib/club/handles";
import { bareHost, HOSTED_ON_REFUSED, isNotOwnWebsite, NOT_OWN_WEBSITE_HOSTS } from "@/lib/websites/platform-domains";

/**
 * Whether RepGet can look for improvements on an address at all (client,
 * 19 Dec 2026: a "vm.tiktok.com" share link was listed as a business,
 * scanned and emailed: "we spent money for it without sense").
 *
 * Adding such an address is refused today (lib/websites/url.ts), but older
 * rows exist. Left out: what that check refuses, and the Network's wider list
 * of platforms (an Etsy or GitHub page: nobody can add a section there). A
 * site somebody really owns on a host (sites.google.com, name.myshopify.com)
 * stays.
 *
 * The rule, and the same rule for queries; own-website.test.ts keeps the two
 * in step.
 */
export function isScannableWebsite(domain: string | null | undefined): boolean {
  const host = bareHost(domain);
  if (!host) return false;
  if (HOSTED_ON_REFUSED.some((hosted) => host === hosted || host.endsWith(`.${hosted}`))) return true;
  return !isNotOwnWebsite(host) && !isPlatformHost(host);
}

/** A Postgres regular expression for an address on one of the hosts or a subdomain of it, with or without a scheme or path. */
const onHosts = (hosts: Iterable<string>) => `^([a-z][a-z0-9+.-]*://)?([^/?#:]*\\.)?(${[...new Set(hosts)].map((host) => host.replace(/\./g, "\\.")).join("|")})\\.*([/?#:].*)?$`;

export const NOT_A_WEBSITE_PATTERN = onHosts([...NOT_OWN_WEBSITE_HOSTS, ...PLATFORM_HOSTS]);
export const HOSTED_WEBSITE_PATTERN = onHosts(HOSTED_ON_REFUSED);

/** isScannableWebsite as a condition on a websites.domain column. */
export function ownWebsiteSql(domain: Column | SQL): SQL<boolean> {
  return sql<boolean>`(lower(trim(${domain})) !~ ${NOT_A_WEBSITE_PATTERN} or lower(trim(${domain})) ~ ${HOSTED_WEBSITE_PATTERN})`;
}

/** The same for a query on website_opportunities alone. The table is named: drizzle drops it in a single-table select. */
export const onOwnWebsiteSql: SQL<boolean> = sql<boolean>`exists (select 1 from websites own where own.id = "website_opportunities"."website_id" and ${ownWebsiteSql(sql.raw("own.domain"))})`;
