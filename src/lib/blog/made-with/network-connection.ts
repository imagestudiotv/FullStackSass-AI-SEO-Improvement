import { sql, type AnyColumn, type SQL } from "drizzle-orm";

import { blogSiteHosts } from "@/lib/blog/site-hosts";

import { MADE_WITH_SLUG } from "./category";

/**
 * RepGet's OWN website in the Partner Network (client, 17 Dec 2026). It has no
 * CMS connection and no plugin: its articles go out by being posted to the
 * blog's "Made with RepGet" category, so that counts as its connection
 * (lib/publishing/website-connection.ts).
 *
 * For this one website only. ALL of these must hold:
 *   - an administrator switched it on for this exact website
 *     (Admin -> Blog -> From RepGet's own website; off until then);
 *   - its domain is the host this app runs on, with or without "www.";
 *   - at least one post is published in the category.
 * Any other website is never connected by this, whatever its domain says: the
 * switch holds the website's id.
 */
export const OWN_BLOG_NETWORK_KEY = "own_blog_network:";

export const ownBlogNetworkKey = (websiteId: string) => `${OWN_BLOG_NETWORK_KEY}${websiteId}`;

/** True in SQL for the own website while its switch is on and the category has a post. */
export function ownBlogConnectedSql(websiteId: AnyColumn | SQL): SQL<boolean> {
  const id = sql`${websiteId}`;
  const host = [...blogSiteHosts()][0].replace(/^www\./, "");
  return sql<boolean>`exists (
    select 1 from websites own
    join platform_controls ctl on ctl.key = ${OWN_BLOG_NETWORK_KEY}::text || own.id::text and ctl.enabled
    where own.id = ${id}
      and regexp_replace(lower(own.domain), '^www\\.', '') = ${host}
      and exists (
        select 1 from blog_posts post
        join blog_categories cat on cat.name = post.category
        where cat.slug = ${MADE_WITH_SLUG} and post.status = 'published'
      )
  )`;
}
