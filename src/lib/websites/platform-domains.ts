/**
 * Domains that are never a customer's own website: the big platforms
 * themselves (google.com, facebook.com, shopify.com...) and the hosted
 * addresses those platforms hand out (<store>.myshopify.com,
 * <name>.wixsite.com...). Pure, so the add-website check, the automatic Free
 * start and the tests read one list.
 *
 * Two uses, two strictness levels:
 *
 *  - isNotOwnWebsite (NOT_OWN_WEBSITE_HOSTS and every subdomain) is refused
 *    when a website is added (lib/websites/url.ts normalizeWebsiteUrl):
 *    somebody pasting a Facebook address has misunderstood the field. Matched
 *    exactly until 2026-12-17, it let "vm.tiktok.com", the link TikTok's Share
 *    button gives, start a paid trial that no article could be written for.
 *  - isPlatformDomain (the hosts AND every subdomain, plus the platforms'
 *    hosted-site suffixes) keeps RepGet from starting Free BY ITSELF for one
 *    (lib/plans/auto-free.ts). Client, 2026-12-08: an article was written for
 *    shopify.com, a site the person who signed up cannot own. A real store on
 *    <store>.myshopify.com may still press "Start Free" after confirming its
 *    email: only the automatic start is refused.
 */

/**
 * Refused outright as "your website", with every subdomain (m.facebook.com).
 * Only hosts where nobody has a website of their own: a page on a builder or
 * a blog host (name.myshopify.com, name.substack.com) is somebody's site.
 */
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
  // The same networks' other names and share links
  "fb.com",
  "fb.me",
  "fb.watch",
  "instagr.am",
  "t.co",
  "lnkd.in",
  "youtu.be",
  "goo.gl",
  "g.page",
  "threads.net",
  "threads.com",
  "pinterest.com",
  "pin.it",
  "snapchat.com",
  "whatsapp.com",
  "wa.me",
  "t.me",
  // Chats, communities and video channels
  "telegram.org",
  "telegram.me",
  "messenger.com",
  "m.me",
  "discord.com",
  "discord.gg",
  "reddit.com",
  "twitch.tv",
  "vimeo.com",
  // Link shorteners, and pages that only list links (client, 2026-12-19)
  "bit.ly",
  "tinyurl.com",
  "linktr.ee",
  "linkin.bio",
  "lnk.bio",
  "beacons.ai",
]);

/** Hosted websites on a refused host: somebody's own site, so they stay allowed. */
export const HOSTED_ON_REFUSED: readonly string[] = ["sites.google.com"];

/**
 * Platforms (and their hosted-site suffixes): never started on Free by
 * RepGet itself. Matched as the domain or any subdomain of it.
 */
const PLATFORM_DOMAINS: readonly string[] = [
  ...NOT_OWN_WEBSITE_HOSTS,
  // Publishing and questions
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

const onHost = (host: string, parent: string) => host === parent || host.endsWith(`.${parent}`);

/** True for a social profile, a share link or another address that is never somebody's own website. */
export function isNotOwnWebsite(domain: string | null | undefined): boolean {
  const host = bareHost(domain);
  if (!host || HOSTED_ON_REFUSED.some((hosted) => onHost(host, hosted))) return false;
  return [...NOT_OWN_WEBSITE_HOSTS].some((refused) => onHost(host, refused));
}

/** True for a platform's own domain or an address it hosts (see above). */
export function isPlatformDomain(domain: string | null | undefined): boolean {
  const host = bareHost(domain);
  if (!host) return false;
  if (PLATFORM_DOMAINS.some((platform) => onHost(host, platform))) return true;
  const labels = host.split(".");
  for (let i = 0; i < labels.length - 1; i++) {
    if (PLATFORM_BRANDS.includes(labels[i]!) && COUNTRY_ENDING.test(labels.slice(i + 1).join("."))) return true;
  }
  return false;
}
