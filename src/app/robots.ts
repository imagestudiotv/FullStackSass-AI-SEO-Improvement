import type { MetadataRoute } from "next";
import { siteUrl as canonicalSiteUrl } from "@/lib/site-url";

/**
 * robots.txt.
 *
 * Signed-in and API routes are disallowed. They are already behind auth, so
 * this is not a security measure — it stops crawlers spending their budget on
 * pages that only ever redirect, and keeps /audit's crawl endpoint from being
 * hit with arbitrary query strings.
 */

function baseUrl(): string {
  return canonicalSiteUrl();
}

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/dashboard",
        "/tasks",
        "/websites",
        "/billing",
        "/website-projects",
        "/settings",
        "/admin",
        // The partner portal (the public page is /partners, which stays indexable).
        "/partner/",
        // Partner link clicks (repget.com/?ref=<name> redirects here): a crawler
        // following partners' links must not count as their visitors.
        "/go/",
        // The results page fetches a third-party site per request; crawling it
        // with arbitrary domains would turn our crawler into someone else's
        // traffic. The form itself stays indexable.
        "/audit?",
        /*
          The sign-in and sign-up pages with a query (?next=..., from every
          "sign in to ..." link): noindexed already (app/(site)/(auth)/
          layout.tsx), but crawled by the hundred - Ahrefs, 2026-12-08: 859
          noindex warnings. The pages themselves (/sign-in, /sign-up, no
          query) stay crawlable: robots rules are prefixes, and these two
          only match an address that goes on past the "?".
        */
        "/sign-in?",
        "/sign-up?",
      ],
    },
    // The main sitemap, and the blog's last two days for Google News (app/news-sitemap.xml, 2026-12-02).
    sitemap: [`${baseUrl()}/sitemap.xml`, `${baseUrl()}/news-sitemap.xml`],
  };
}
