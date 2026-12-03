/**
 * Setup instructions for each publishing integration.
 *
 * The brief: "There is also an instruction page for each integration
 * separately". These sit on the marketing site rather than behind the login,
 * because the question they answer — "where do I get an application password"
 * — is usually asked by whoever administers the CMS, who may not be the person
 * with an account.
 *
 * Written per provider rather than generated from the field list. A field
 * labelled "Application password" tells someone what to type; it does not tell
 * them that WordPress hides that screen until they scroll past Profile, or that
 * the spaces in the generated value are safe to include. Those details are the
 * whole reason the page exists.
 *
 * In five languages: English here, the others in ./docs-i18n, picked by
 * integrationDocs(locale). The steps and claims are the same in every
 * language - change one, change all five.
 */

import type { Locale } from "@/lib/i18n/config";

import { de } from "./docs-i18n/de";
import { es } from "./docs-i18n/es";
import { fr } from "./docs-i18n/fr";
import { it } from "./docs-i18n/it";
import { ro } from "./docs-i18n/ro";

export type IntegrationDoc = {
  /** Matches the provider id, so the URL and the connect form agree. */
  slug: string;
  name: string;
  /** One line for the index card. */
  summary: string;
  /** What the customer needs before they start. */
  requirements: string[];
  steps: { title: string; body: string }[];
  /** Things that go wrong, and what they mean. */
  troubleshooting: { problem: string; fix: string }[];
  /** The platform's own documentation. */
  officialUrl?: string;
  /** Shown above the steps: in a translation, that the platform's menus are named in English. */
  note?: string;
};

/** The words around the guides: the index page, and each guide's headings. */
export type DocsUi = {
  metaTitle: string;
  metaDescription: string;
  home: string;
  breadcrumb: string;
  title: string;
  intro: string;
  /** "Using something else? The [webhook integration] sends ..." - the link is otherLink. */
  otherBefore: string;
  otherLink: string;
  otherAfter: string;
  /** Takes {name}. */
  connectTitle: string;
  notFound: string;
  before: string;
  setup: string;
  wrong: string;
  /** Takes {name}. */
  official: string;
  readHere: string;
  ready: string;
  /** Takes {name} and {button} (publishTest, emphasised). */
  readyBody: string;
  publishTest: string;
  goToWebsites: string;
  /** Takes {name}: the platform's menus are named as its English interface shows them. */
  englishUi: string;
};

/** One guide's words in another language; slug and officialUrl come from the English guide. */
export type DocText = Pick<IntegrationDoc, "name" | "summary" | "requirements" | "steps" | "troubleshooting">;

export type DocsTranslation = { ui: DocsUi; docs: Record<string, DocText> };

export const DOCS_UI_EN: DocsUi = {
  metaTitle: "Integration guides",
  metaDescription: "How to connect WordPress, Ghost, Shopify or your own endpoint so articles publish automatically.",
  home: "Home",
  breadcrumb: "Integration guides",
  title: "Connect your website",
  intro:
    "Connect once and every article we write publishes to your site on its own. Pick your platform below for the exact steps, including where each value lives in that platform's admin.",
  otherBefore: "Using something else? The",
  otherLink: "webhook integration",
  otherAfter: "sends finished articles to any endpoint you control.",
  connectTitle: "Connect {name}",
  notFound: "Guide not found",
  before: "Before you start",
  setup: "Setup",
  wrong: "If something goes wrong",
  official: "{name}'s own documentation:",
  readHere: "read it here",
  ready: "Ready to connect?",
  readyBody:
    "Open your website in the app, go to Settings → Integrations, and choose {name}. Then press {button} — we create a real draft on your site so you can confirm the whole path works before anything is scheduled.",
  publishTest: "Publish test article",
  goToWebsites: "Go to my websites",
  englishUi: "{name}'s menus and buttons are named as its English interface shows them.",
};

export const INTEGRATION_DOCS: IntegrationDoc[] = [
  {
    /**
     * The plugin, listed FIRST and before the application-password route.
     *
     * Both connect a WordPress site and a customer only needs one, so the
     * order is a recommendation. The plugin is the one that works when the
     * other does not: a host that blocks the REST API, a site behind a
     * firewall, a security plugin that has locked things down - exactly the
     * cases where application passwords fail, and fail confusingly.
     *
     * It also means we never hold a credential for their site. The plugin
     * PULLS; nothing is pushed in from outside.
     *
     * This guide existed only as CONNECT-GUIDE.txt at the root of the repo -
     * complete, carefully written, and reachable by nobody. A customer
     * installing the plugin had the download button and no instructions.
     */
    slug: "wordpress-plugin",
    name: "WordPress plugin",
    summary:
      "Publish to WordPress with our plugin. Works when the REST API is blocked, and we never hold a password to your site.",
    requirements: [
      "A WordPress site where you can install plugins: self-hosted (wordpress.org), or a WordPress.com plan that allows plugins (Business or higher)",
      "WordPress 5.6 or newer, and PHP 7.4 or newer",
      "An administrator account on the WordPress site - editors and authors cannot install plugins or see the RepGet screen",
      "An active plan for this website in RepGet",
      "Your website address in RepGet (Settings → Business) matching your WordPress address, so the buttons below open the right site",
    ],
    steps: [
      {
        title: "Download the plugin from RepGet",
        body: "In RepGet, pick your website in the switcher at the top, then open Settings → Integrations and find the WordPress plugin panel. Press Download the plugin. This saves repget-connector.zip, about 35 KB. LEAVE IT ZIPPED - do not unpack it or open it first. Some browsers (Safari on a Mac, for one) unpack a zip automatically, which is the most common reason the install then fails.",
      },
      {
        title: "Install it in WordPress",
        body: "Press Open my WordPress in the same panel. It opens Plugins → Add New Plugin → Upload Plugin on your own site (you can also go there yourself). Press Choose File, pick repget-connector.zip exactly as it downloaded, press Install Now, then Activate Plugin.",
      },
      {
        title: "WordPress opens the RepGet screen",
        body: "Activating the plugin takes you straight to its screen. Later you will find it as RepGet in the left-hand menu of your WordPress admin, between Comments and Appearance, and through the Settings link under the plugin on the Plugins page. Only administrators can see it, because the key controls what gets published to your site.",
      },
      {
        title: "Connect - Option A: start in RepGet (recommended)",
        body: "Go back to the RepGet tab (Settings → Integrations → WordPress plugin). The card says which RepGet workspace you are connecting - check it is the right one. Press Connect WordPress: it opens the RepGet screen in your WordPress, showing Finish connecting to RepGet. Press it. Your browser visits RepGet for a moment and comes straight back: WordPress is given its key directly by RepGet, and it never appears on screen - nothing to copy. If WordPress asks you to log in first, log in, then press Open WordPress again in RepGet. With plugin 1.6, the Integration Key field is filled in instead - press Save and connect. If your browser blocked the new tab, RepGet shows the key with Copy key: paste it under Advanced: use an Integration Key (plugin 1.7) or into the Integration Key field (1.6), then press Save and connect.",
      },
      {
        title: "Connect - Option B: start in WordPress",
        body: "Instead of Option A, with plugin 1.7 or later: on the RepGet screen in WordPress, press Connect to RepGet. Sign in to RepGet if asked - with the account that should publish to this site. The page Connect yourdomain to RepGet? lists your websites with this domain and the workspace each belongs to; press Connect yourdomain on the right one. You come straight back to WordPress. If the domain is in none of your websites, RepGet says so: add the website first, or press Use a different account.",
      },
      {
        title: "If the site was connected to another account",
        body: "Either option asks first when this WordPress site is connected to a different RepGet account or website: the button then reads Move yourdomain to the workspace you chose. The old account's key stops working only once the new connection works, and that account is told. Reconnecting the same website does not ask.",
      },
      {
        title: "Check it says Connected - and the right account",
        body: "The screen says Connected to, followed by the RepGet workspace and your domain. Back in RepGet you do not need to refresh: within a few seconds the card turns green and Connect your site is ticked. If it names a DIFFERENT account or website, press Connect to a different RepGet account in WordPress (plugin 1.7) - or Connect WordPress in the account you want - and finish again; the connection WordPress holds decides which account publishes there.",
      },
      {
        title: "How articles arrive",
        body: "Your first article is published live as soon as it is written. After that, RepGet sends articles according to Settings → Article Settings → When an article is finished: kept in RepGet for you to review, sent as a draft on its planned day, or published live on its planned day. Pressing Publish on an article in RepGet publishes it straight away - RepGet asks the plugin to check immediately (plugin 1.4 or later). The plugin also checks by itself every hour, and Check for articles now on the RepGet screen in WordPress fetches anything due at once.",
      },
      {
        title: "Find your published articles",
        body: "In RepGet, open the article: a published one has a View on your website button under its title, and its history lists the link. In WordPress, go to Posts → All Posts - RepGet articles are ordinary posts you can edit, unpublish or delete. On your live site they appear at their own address (for example yoursite.com/article-title/, depending on Settings → Permalinks) and in your blog listing, which is the page chosen under Settings → Reading → Posts page.",
      },
    ],
    troubleshooting: [
      {
        problem: "\"The package could not be installed\"",
        fix: "The zip was unpacked and re-zipped somewhere along the way, which some browsers do automatically on download. Download it again and upload the file exactly as it arrives, without opening it first.",
      },
      {
        problem: "There is no Upload Plugin button",
        fix: "Your account is not an administrator, or the site is on a WordPress.com plan that does not allow plugins.",
      },
      {
        problem: "\"The key was rejected. Check it was copied in full.\"",
        fix: "One message covers every cause deliberately, so that somebody guessing at keys learns nothing from the reply. Check three things in order: was the key copied IN FULL (a partial copy is by far the most common cause); is it still ACTIVE, or was it revoked in RepGet; and is it the key for THIS website rather than another site in your workspace. The quickest fix: press Connect WordPress in RepGet, then finish in the WordPress tab it opens.",
      },
      {
        problem: "Open my WordPress opens the wrong site",
        fix: "The website address saved in RepGet is not your WordPress address. Correct it under Settings → Business, then press the button again.",
      },
      {
        problem: "I cannot see RepGet in the WordPress menu",
        fix: "You need an administrator account. Editors and authors cannot see it, because the key controls what gets published.",
      },
      {
        problem: "Connected, but no articles appear",
        fix: "Nothing is sent until an article is due. Check, in order: is auto-publish on in RepGet; has the article's planned date arrived; is the article actually written (Planned or Writing means not yet). To send one now regardless, open the article in RepGet and press Publish, then press Check for articles now in WordPress.",
      },
      {
        problem: "The article is cut off, or looks like a portfolio or project page",
        fix: "Your theme shows ordinary WordPress Posts in a different layout from your blog - often a portfolio or project page with a short text panel - so a full article does not fit. On the RepGet screen in WordPress, set Publish articles as to the content type your existing blog articles use (for example Editorial), then press Save (Save and connect before plugin 1.7). The articles RepGet already created are moved there too, and RepGet is told their new addresses. Needs plugin 1.5 or later.",
      },
      {
        problem: "Articles arrive as drafts instead of live posts",
        fix: "Settings → Article Settings → When an article is finished is set to Send it to my site as a draft, which is doing its job. Choose Publish it live on its planned day for future articles; drafts already created can be published from the Posts screen in WordPress.",
      },
      {
        problem: "Pressing Publish in RepGet says the article is queued",
        fix: "Your site did not answer when RepGet asked the plugin to check, so the article waits for the plugin's hourly check. Most often the plugin is older than 1.4.0 - download it again from RepGet and upload it the same way (WordPress offers Replace current with uploaded; your key is kept). From plugin 1.7, WordPress offers new versions itself under Plugins, like any other plugin. Otherwise a security plugin or firewall may be blocking requests to wp-admin/admin-ajax.php from outside; allow requests with action=repget_sync.",
      },
      {
        problem: "Articles arrive later than an hour after they are due",
        fix: "The plugin checks hourly by itself, but WordPress's scheduler only runs when somebody visits your site - so on a quiet site the check happens late. That is how WordPress works rather than a fault. Press Check for articles now to fetch immediately, or ask your host to set up a real cron job if the timing matters to you.",
      },
      {
        problem: "WordPress says Connected, but RepGet is still waiting",
        fix: "WordPress is connected with a different key - often from another RepGet account for the same site, or an earlier test. In the RepGet account you want to use, press Connect WordPress, then finish in the WordPress tab it opens. The connection WordPress holds decides which account publishes to the site. You do not need to find or copy any old key.",
      },
      {
        problem: "RepGet says my site isn't in this account yet",
        fix: "You are signed in to a RepGet account that has no website with this WordPress address. Press Use a different account and sign in to the account that has it, or add the website first and press Connect to RepGet in WordPress again. The website address in RepGet must be the WordPress address (www. or not does not matter). If WordPress deliberately runs at a different address (for example blog.example.com for example.com), connect it with a key instead: in RepGet open Keys (advanced) and press New key, then in WordPress paste it under Advanced: use an Integration Key and press Save and connect.",
      },
      {
        problem: "\"This connection was opened somewhere else\"",
        fix: "A connection can be finished only in the browser that first opened it, so a link copied to another browser or person approves nothing. Go back to WordPress and press Connect to RepGet again, in the browser where you are signed in to RepGet.",
      },
      {
        problem: "I lost my key",
        fix: "You never need an old key again: press Connect WordPress in RepGet and finish in WordPress. Unused keys are tidied up automatically once WordPress connects. To stop a site publishing, press Disconnect in WordPress (plugin 1.7), or open Keys (advanced) in RepGet and press Revoke - the site is told straight away.",
      },
    ],
  },
  {
    slug: "wordpress",
    name: "WordPress",
    summary:
      "Publish straight to a self-hosted WordPress site with an application password. No plugin to install - see the plugin guide if your host blocks the REST API.",
    requirements: [
      "A self-hosted WordPress site (wordpress.org, not a free wordpress.com plan)",
      "An account on it with the Editor or Administrator role",
      "WordPress 5.6 or newer, which is when application passwords arrived",
    ],
    steps: [
      {
        title: "Open your WordPress profile",
        body: "Sign in to WordPress and go to Users → Profile. If you administer several accounts, use the one you want articles published under - the author shown on each post is this account.",
      },
      {
        title: "Create an application password",
        body: "Scroll to the bottom of that page, to Application Passwords. Type a name you will recognise later, such as RepGet, and press Add New Application Password.",
      },
      {
        title: "Copy the password exactly",
        body: "WordPress shows it once, in groups separated by spaces. Copy the whole thing including the spaces - it is not your login password, and your login password will not work here.",
      },
      {
        title: "Connect it here",
        body: "In RepGet, open Settings → Integrations and choose WordPress. Enter your site address, your WordPress username, and the application password you just copied.",
      },
      {
        title: "Publish a test article",
        body: "Press Publish test article. We create a real draft on your site and hand back a link to it. If that works, scheduled articles will too - and the draft is safe to delete.",
      },
    ],
    troubleshooting: [
      {
        problem: "Application Passwords is missing from the profile page",
        fix: "The section is hidden when WordPress is not served over HTTPS, and on some managed hosts that disable it. Check the site loads on https:// first, then ask your host whether the REST API is enabled.",
      },
      {
        problem: '"Sorry, you are not allowed to create posts"',
        fix: "The account authenticates but cannot publish. Give it the Editor or Administrator role - Author is not enough for everything we do.",
      },
      {
        problem: "A security plugin blocks the connection",
        fix: "Wordfence, iThemes and similar plugins can block REST API requests. Allow /wp-json/wp/v2/ for authenticated requests, or allow our requests specifically.",
      },
    ],
    officialUrl:
      "https://developer.wordpress.org/advanced-administration/security/application-passwords/",
  },
  {
    slug: "ghost",
    name: "Ghost",
    summary: "Publish to a Ghost blog, self-hosted or Ghost(Pro), using an Admin API key from a custom integration you add in Ghost admin.",
    requirements: [
      "A Ghost site you administer, self-hosted or Ghost(Pro)",
      "Ghost 4.0 or newer",
    ],
    steps: [
      {
        title: "Open your integrations settings",
        body: "In Ghost admin, go to Settings → Advanced → Integrations.",
      },
      {
        title: "Add a custom integration",
        body: "Choose Add custom integration and name it RepGet. Ghost then shows a Content API key and an Admin API key.",
      },
      {
        title: "Copy the ADMIN API key",
        body: "Take the Admin API key, not the Content API key. It looks like two values joined by a colon - copy the whole string including the colon. The Content key can only read, so it fails at the first publish.",
      },
      {
        title: "Connect it here",
        body: "In RepGet, open Settings → Integrations, choose Ghost, and enter your Ghost site address along with the Admin API key.",
      },
      {
        title: "Publish a test article",
        body: "Press Publish test article. We create a draft in Ghost and return a link to it.",
      },
    ],
    troubleshooting: [
      {
        problem: '"Invalid token" or 401 on connecting',
        fix: "Almost always the Content API key rather than the Admin one. The Admin key contains a colon; the Content key does not.",
      },
      {
        problem: "The site address is rejected",
        fix: "Use the address of your Ghost admin, without a trailing path - https://example.com, not https://example.com/ghost.",
      },
    ],
    officialUrl: "https://ghost.org/docs/admin-api/#token-authentication",
  },
  {
    slug: "shopify",
    name: "Shopify",
    summary: "Publish articles to a blog on your Shopify store through a custom app and its Admin API access token.",
    requirements: [
      "A Shopify store you own or staff-administer",
      "Permission to create a custom app in that store",
      "At least one blog created under Online Store → Blog posts",
    ],
    steps: [
      {
        title: "Allow custom app development",
        body: "In Shopify admin, go to Settings → Apps and sales channels → Develop apps. If it is your first time, press Allow custom app development and confirm.",
      },
      {
        title: "Create the app",
        body: "Press Create an app, name it RepGet, then open Configuration → Admin API integration.",
      },
      {
        title: "Grant blog permissions",
        body: "Enable write_content and read_content. Those two cover creating and updating blog articles; nothing else is needed, and granting more than necessary is worth avoiding.",
      },
      {
        title: "Install and copy the token",
        body: "Press Install app, then reveal the Admin API access token. Shopify shows it once. It begins with shpat_.",
      },
      {
        title: "Connect it here",
        body: "In RepGet, open Settings → Integrations, choose Shopify, and enter your store address (example.myshopify.com), the access token, and pick which blog to publish to.",
      },
    ],
    troubleshooting: [
      {
        problem: "No blogs appear in the list",
        fix: "Shopify stores start without one. Create a blog under Online Store → Blog posts → Manage blogs, then reconnect.",
      },
      {
        problem: '"Access denied" when publishing',
        fix: "The token is missing write_content. Reopen the app configuration, add it, and reinstall - changing scopes issues a new token.",
      },
    ],
    officialUrl:
      "https://help.shopify.com/en/manual/apps/app-types/custom-apps",
  },
  {
    slug: "webflow",
    name: "Webflow",
    summary:
      "Publish into a CMS collection on your Webflow site using a Site API token.",
    requirements: [
      "A Webflow site on a paid plan - the CMS API is not available on the free tier",
      "A CMS collection for your blog, with a rich text field for the body",
      "Permission to create API tokens on that site",
    ],
    steps: [
      {
        title: "Create a Site API token",
        body: "In Webflow, open Site settings → Apps & integrations → API access, then Generate API token. Give it CMS read and write - a read-only token connects fine and then fails at the first publish.",
      },
      {
        title: "Copy the token",
        body: "Webflow shows it once. Copy the whole value before closing the dialog.",
      },
      {
        title: "Find your blog collection ID",
        body: "Open the collection in the Designer. The id is the last part of the URL, a long string of letters and numbers.",
      },
      {
        title: "Connect it here",
        body: "In RepGet, open Settings → Integrations, choose Webflow, and enter the token and collection id. We check the collection has somewhere to put an article body before accepting it.",
      },
      {
        title: "Publish a test article",
        body: "Press Publish test article. We create a real item in the collection so you can confirm it lands where you expect.",
      },
    ],
    troubleshooting: [
      {
        problem: '"That collection has no rich text field"',
        fix: "Webflow collections are whatever the designer built, and an article needs somewhere to put its body. Add a Rich Text field to the collection, or point us at your blog collection rather than another one.",
      },
      {
        problem: "The article does not appear on the live site",
        fix: "Webflow items created through the API only go live once the site is published. Press Publish in the Designer, or turn on auto-publishing for the collection.",
      },
      {
        problem: '"That token cannot write to the CMS"',
        fix: "The token was created without cms:write. Tokens cannot be edited after creation - generate a new one with both CMS scopes.",
      },
    ],
    officialUrl:
      "https://developers.webflow.com/data/reference/authentication/site-token",
  },
  {
    slug: "wix",
    name: "Wix",
    summary: "Publish to the blog on your Wix site using an API key with blog permissions and your Site ID.",
    requirements: [
      "A Wix site with the Blog app installed",
      "Owner or admin access, so you can create API keys",
    ],
    steps: [
      {
        title: "Open the API keys page",
        body: "In the Wix dashboard, go to Settings → API keys, then Generate API key.",
      },
      {
        title: "Give it blog permissions",
        body: "Assign a role that includes Blog - without it the key authenticates but cannot create posts.",
      },
      {
        title: "Copy the key and the Site ID",
        body: "The key is shown once. The Site ID is listed beside the site on the same screen. Both are needed: one Wix account can own several sites, so the key alone does not say which.",
      },
      {
        title: "Connect it here",
        body: "In RepGet, open Settings → Integrations, choose Wix, and enter both values. We list your existing posts to confirm the key can reach the blog.",
      },
    ],
    troubleshooting: [
      {
        problem: '"Wix could not find that site, or the site has no blog"',
        fix: "Either the Site ID belongs to a different site, or the Blog app is not installed. Add Blog from the Wix App Market and try again.",
      },
      {
        problem: "The article body shows as one block in the editor",
        fix: "Expected. Wix stores rich content in its own format; we send the article as a single HTML block, which renders correctly on the published page but appears as one embedded element while editing.",
      },
    ],
    officialUrl: "https://dev.wix.com/docs/rest/articles/get-started/api-keys",
  },
  {
    slug: "webhook",
    name: "Custom (webhook)",
    summary:
      "Send finished articles to any endpoint you control, for platforms we do not support directly.",
    requirements: [
      "An HTTPS endpoint that accepts a POST with a JSON body",
      "Somewhere to store the signing secret so you can verify requests",
    ],
    steps: [
      {
        title: "Build an endpoint",
        body: "Accept POST with a JSON body carrying the title, HTML body, slug, excerpt and status. Reply 2xx once you have stored it; anything else is treated as a failure and retried.",
      },
      {
        title: "Connect it here",
        body: "In RepGet, open Settings → Integrations, choose Custom (webhook), and enter the endpoint URL and a signing secret you generate.",
      },
      {
        title: "Verify the signature",
        body: "Every request carries an HMAC-SHA256 of the raw body, keyed with your signing secret. Compare it before trusting the payload - an endpoint that skips this will accept anything anyone posts to it.",
      },
      {
        title: "Publish a test article",
        body: "Press Publish test article to send one real payload, so you can confirm your handler parses it before any scheduled article arrives.",
      },
    ],
    troubleshooting: [
      {
        problem: "Requests are being retried",
        fix: "We treat any non-2xx response as a failure. Return 200 as soon as the payload is stored, and do slower work afterwards.",
      },
      {
        problem: "Signature never matches",
        fix: "Compute the HMAC over the RAW request body, before any JSON parsing. Re-serialising the object changes the bytes and the signature will never agree.",
      },
    ],
  },
];

const TRANSLATIONS: Record<Exclude<Locale, "en">, DocsTranslation> = { es, fr, it, de, ro };

/** Platforms whose admin the guides name in English in every language (their own interfaces, not ours or WordPress's). */
const ENGLISH_ADMIN = new Set(["ghost", "shopify", "webflow", "wix"]);

export function docsUi(locale: Locale): DocsUi {
  return locale === "en" ? DOCS_UI_EN : TRANSLATIONS[locale].ui;
}

/** Every guide, in a language. */
export function integrationDocs(locale: Locale): IntegrationDoc[] {
  if (locale === "en") return INTEGRATION_DOCS;
  const { ui, docs } = TRANSLATIONS[locale];
  return INTEGRATION_DOCS.map((doc) => {
    const text = docs[doc.slug];
    if (!text) return doc;
    return {
      ...doc,
      ...text,
      ...(ENGLISH_ADMIN.has(doc.slug) ? { note: ui.englishUi.replace("{name}", text.name) } : {}),
    };
  });
}

export function getIntegrationDoc(slug: string, locale: Locale = "en"): IntegrationDoc | null {
  return integrationDocs(locale).find((doc) => doc.slug === slug) ?? null;
}
