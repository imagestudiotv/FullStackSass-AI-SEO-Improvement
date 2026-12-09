/**
 * Domains that are never a customer's own website: the big platforms
 * themselves (google.com, facebook.com, shopify.com...) and the hosted
 * addresses those platforms hand out (<store>.myshopify.com,
 * <name>.wixsite.com...). Pure, so the add-website check, the automatic Free
 * start and the tests read one list.
 *
 * Two uses, two strictness levels:
 *
 *  - NOT_OWN_WEBSITE_HOSTS (exact match) is refused when a website is added
 *    (lib/websites/url.ts normalizeWebsiteUrl): somebody pasting a Facebook
 *    address has misunderstood the field.
 *  - isPlatformDomain (the hosts AND every subdomain, plus the platforms'
 *    hosted-site suffixes) keeps RepGet from starting Free BY ITSELF for one
 *    (lib/plans/auto-free.ts). Client, 2026-12-08: an article was written for
 *    shopify.com, a site the person who signed up cannot own. A real store on
 *    <store>.myshopify.com may still press "Start Free" after confirming its
 *    email: only the automatic start is refused.
 */

/** Hosts refused outright as "your website" (add-website form). */
export const NOT_OWN_WEBSITE_HOSTS: ReadonlySet<string> = new Set([
  "google.com",
  "facebook.com",
  "instagram.com",
  "twitter.com",
  "x.com",
  "linkedin.com",
  "youtube.com",
  "tiktok.com",
  "amazon.com",
  "wikipedia.org",
]);

/**
 * Platforms (and their hosted-site suffixes): never started on Free by
 * RepGet itself. Matched as the domain or any subdomain of it.
 */
const PLATFORM_DOMAINS: readonly string[] = [
  ...NOT_OWN_WEBSITE_HOSTS,
  // Social and video
  "fb.com",
  "threads.net",
  "pinterest.com",
  "reddit.com",
  "snapchat.com",
  "youtu.be",
  "vimeo.com",
  "twitch.tv",
  "whatsapp.com",
  "telegram.org",
  "t.me",
  "medium.com",
  "substack.com",
  "tumblr.com",
  "quora.com",
  // Search, marketplaces and big brands
  "bing.com",
  "yahoo.com",
  "apple.com",
  "microsoft.com",
  "ebay.com",
  "etsy.com",
  "aliexpress.com",
  "alibaba.com",
  "booking.com",
  "airbnb.com",
  "tripadvisor.com",
  "yelp.com",
  "trustpilot.com",
  "github.com",
  "github.io",
  "openai.com",
  "chatgpt.com",
  // Website builders and their hosted addresses
  "shopify.com",
  "myshopify.com",
  "wix.com",
  "wixsite.com",
  "editorx.io",
  "squarespace.com",
  "webflow.com",
  "webflow.io",
  "wordpress.com",
  "wordpress.org",
  "wpengine.com",
  "blogger.com",
  "blogspot.com",
  "weebly.com",
  "godaddy.com",
  "godaddysites.com",
  "jimdo.com",
  "jimdosite.com",
  "carrd.co",
  "framer.com",
  "framer.website",
  "notion.site",
  "bigcommerce.com",
  "mybigcommerce.com",
  "hostinger.com",
  "vercel.app",
  "netlify.app",
  "pages.dev",
  "sites.google.com",
  "linktr.ee",
];

/**
 * Brands with a site in many countries (amazon.de, google.it, ebay.co.uk):
 * matched on the registrable name before the country ending.
 */
const PLATFORM_BRANDS: readonly string[] = ["amazon", "google", "ebay", "facebook", "shopify", "wix", "squarespace", "booking"];
const COUNTRY_ENDING = /^(?:[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/;

/** "https://WWW.Shop.MyShopify.com/x" -> "shop.myshopify.com"; "" when there is no host. */
export function bareHost(domain: string | null | undefined): string {
  return String(domain ?? "")
    .trim()
    .toLowerCase()
    .replace(/^[a-z][a-z0-9+.-]*:\/\//, "")
    .split(/[/?#:\s]/)[0]!
    .replace(/\.+$/, "")
    .replace(/^www\./, "");
}

/** True for a platform's own domain or an address it hosts (see above). */
export function isPlatformDomain(domain: string | null | undefined): boolean {
  const host = bareHost(domain);
  if (!host) return false;
  if (PLATFORM_DOMAINS.some((platform) => host === platform || host.endsWith(`.${platform}`))) return true;
  const labels = host.split(".");
  for (let i = 0; i < labels.length - 1; i++) {
    if (PLATFORM_BRANDS.includes(labels[i]!) && COUNTRY_ENDING.test(labels.slice(i + 1).join("."))) return true;
  }
  return false;
}
