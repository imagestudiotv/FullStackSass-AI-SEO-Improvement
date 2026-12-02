import { sql, type AnyColumn, type SQL } from "drizzle-orm";

import { PUBLISHING_KINDS } from "@/lib/publishing/kinds";

/**
 * Whether a website's CMS is connected, for Admin -> Websites (Daniel,
 * 2026-12-02: "I don't see anymore if the website is CMS connected on the
 * admin dashboard"). The list never had it: the badge he remembers is the
 * Partner Network's "Delivery" column (CMS connected / WordPress plugin / Not
 * connected), which shows only for websites in the network and only on wide
 * screens. Read the same way (lib/publishing/website-connection.ts), with the
 * two half-way states an operator needs to tell apart:
 *
 *   cms:<kind>      a publishing integration is connected (wordpress, shopify...)
 *   plugin          the RepGet WordPress plugin checks in with a live key
 *   plugin_waiting  a plugin key was made, the plugin never checked in
 *   broken:<kind>   a publishing integration exists but is not connected
 *   none            nothing
 */
export function cmsConnectionSql(websiteId: AnyColumn | SQL): SQL<string> {
  const id = sql`${websiteId}`;
  const kinds = sql.join(PUBLISHING_KINDS.map((kind) => sql`${kind}`), sql`, `);
  return sql<string>`coalesce(
    (select 'cms:' || i.kind from integrations i where i.website_id = ${id} and i.status = 'connected' and i.kind in (${kinds}) order by i.updated_at desc limit 1),
    (select 'plugin' from integration_keys k where k.website_id = ${id} and k.revoked_at is null and k.last_used_at is not null limit 1),
    (select 'plugin_waiting' from integration_keys k where k.website_id = ${id} and k.revoked_at is null limit 1),
    (select 'broken:' || i.kind from integrations i where i.website_id = ${id} and i.kind in (${kinds}) order by i.updated_at desc limit 1),
    'none'
  )`;
}

/** When the plugin last checked in (null: never, or no plugin). */
export function pluginSeenSql(websiteId: AnyColumn | SQL): SQL<string | null> {
  const id = sql`${websiteId}`;
  return sql<string | null>`(select to_char(max(k.last_used_at), 'YYYY-MM-DD"T"HH24:MI:SS"Z"') from integration_keys k where k.website_id = ${id} and k.revoked_at is null)`;
}

/** The connected states, for the list's filter. */
export function cmsConnectedFilterSql(websiteId: AnyColumn | SQL): SQL<boolean> {
  const value = cmsConnectionSql(websiteId);
  return sql<boolean>`(${value} like 'cms:%' or ${value} = 'plugin')`;
}

const KIND_NAME: Record<string, string> = {
  wordpress: "WordPress",
  ghost: "Ghost",
  shopify: "Shopify",
  webflow: "Webflow",
  wix: "Wix",
  webhook: "Webhook",
};

export type CmsBadge = { label: string; tone: "success" | "warning" | "pending" | "neutral"; title: string };

/** The badge for one value of cmsConnectionSql. */
export function cmsBadge(value: string | null | undefined, pluginSeenAt?: string | null): CmsBadge {
  const kindOf = (v: string) => KIND_NAME[v.slice(v.indexOf(":") + 1)] ?? v.slice(v.indexOf(":") + 1);
  if (value?.startsWith("cms:")) return { label: `${kindOf(value)} connected`, tone: "success", title: "Publishes through its connected CMS" };
  if (value === "plugin") {
    return { label: "WordPress plugin", tone: "success", title: pluginSeenAt ? `The RepGet plugin last checked in ${pluginSeenAt.slice(0, 16).replace("T", " ")} UTC` : "The RepGet plugin checks in" };
  }
  if (value === "plugin_waiting") return { label: "Plugin not checked in", tone: "pending", title: "A plugin key was made, but the plugin has never checked in with it" };
  if (value?.startsWith("broken:")) return { label: `${kindOf(value)} disconnected`, tone: "warning", title: "Its CMS connection exists but is not connected: articles cannot be sent" };
  return { label: "Not connected", tone: "neutral", title: "No CMS and no plugin: articles stay in RepGet" };
}
