/**
 * The Network's paid side (docs/network.md, "Monetisation"): every price,
 * duration, allowance and slot count in one place. Pure and browser-safe -
 * the pages, the checkout, the webhooks and the tests all read these, so a
 * price or a rule is a one-line change here. Daniel's defaults (2026-12-04
 * decisions): Pro EUR 9/month or EUR 79/year, included with Grow/Scale;
 * 5 promo credits a month for Pro; the promotions' prices and durations;
 * promo credits at EUR 1 each in packs of 5/10/25; dofollow EUR 4.99/year or
 * EUR 24.99 forever.
 *
 * Money comes from the Stripe price ids in the environment (stripeEnv): a
 * product whose price id is not set cannot be bought by card or PayPal - its
 * buy button is hidden and the page says "coming soon" - so nothing breaks
 * before the owner creates the live products (docs/network.md, "Owner setup").
 */

export type ClubProductKind = "dofollow" | "pro" | "showcase" | "credits" | "promotion" | "request";

export type ClubProductId =
  | "dofollow_year"
  | "dofollow_forever"
  | "pro_month"
  | "pro_year"
  | "showcase"
  | "credits_5"
  | "credits_10"
  | "credits_25"
  | "quick_boost"
  | "featured_profile"
  | "visibility_plus"
  | "promote_post"
  | "sponsored_article"
  | "newsletter_spotlight";

export type PromotionLabel = "sponsored" | "featured";

export type ClubProduct = {
  id: ClubProductId;
  kind: ClubProductKind;
  /** The price in euro cents (what PayPal is asked for, and what the page shows). */
  cents: number;
  /** Renews by card every interval (a Stripe subscription); PayPal pays one interval up front, no renewal. */
  interval?: "month" | "year";
  /** The env var holding its Stripe price id (docs/network.md, "Owner setup"). */
  stripeEnv: string;
  /** Promo credits a pack adds. */
  credits?: number;
  /** A promotion's length in days, its label, and what it promotes. */
  days?: number;
  label?: PromotionLabel;
  target?: "profile" | "post";
  /** May be paid with promo credits (price rounded up to whole credits). */
  payableWithCredits?: boolean;
};

const product = (value: ClubProduct) => value;

export const CLUB_PRODUCTS: Record<ClubProductId, ClubProduct> = {
  dofollow_year: product({ id: "dofollow_year", kind: "dofollow", cents: 499, interval: "year", stripeEnv: "STRIPE_PRICE_NETWORK_DOFOLLOW_YEARLY" }),
  dofollow_forever: product({ id: "dofollow_forever", kind: "dofollow", cents: 2499, stripeEnv: "STRIPE_PRICE_NETWORK_DOFOLLOW_FOREVER" }),
  pro_month: product({ id: "pro_month", kind: "pro", cents: 900, interval: "month", stripeEnv: "STRIPE_PRICE_NETWORK_PRO_MONTHLY" }),
  pro_year: product({ id: "pro_year", kind: "pro", cents: 7900, interval: "year", stripeEnv: "STRIPE_PRICE_NETWORK_PRO_YEARLY" }),
  showcase: product({ id: "showcase", kind: "showcase", cents: 499, stripeEnv: "STRIPE_PRICE_NETWORK_SHOWCASE" }),
  credits_5: product({ id: "credits_5", kind: "credits", cents: 500, credits: 5, stripeEnv: "STRIPE_PRICE_NETWORK_CREDITS_5" }),
  credits_10: product({ id: "credits_10", kind: "credits", cents: 1000, credits: 10, stripeEnv: "STRIPE_PRICE_NETWORK_CREDITS_10" }),
  credits_25: product({ id: "credits_25", kind: "credits", cents: 2500, credits: 25, stripeEnv: "STRIPE_PRICE_NETWORK_CREDITS_25" }),
  quick_boost: product({ id: "quick_boost", kind: "promotion", cents: 299, days: 1, label: "sponsored", target: "profile", payableWithCredits: true, stripeEnv: "STRIPE_PRICE_NETWORK_QUICK_BOOST" }),
  featured_profile: product({ id: "featured_profile", kind: "promotion", cents: 999, days: 7, label: "featured", target: "profile", payableWithCredits: true, stripeEnv: "STRIPE_PRICE_NETWORK_FEATURED_PROFILE" }),
  visibility_plus: product({ id: "visibility_plus", kind: "promotion", cents: 2499, days: 30, label: "sponsored", target: "profile", payableWithCredits: true, stripeEnv: "STRIPE_PRICE_NETWORK_VISIBILITY_PLUS" }),
  promote_post: product({ id: "promote_post", kind: "promotion", cents: 499, days: 3, label: "sponsored", target: "post", payableWithCredits: true, stripeEnv: "STRIPE_PRICE_NETWORK_PROMOTE_POST" }),
  // The design: the blog feature is "One-time purchase"; the newsletter "Or 19 promotional credits".
  sponsored_article: product({ id: "sponsored_article", kind: "request", cents: 9900, stripeEnv: "STRIPE_PRICE_NETWORK_SPONSORED_ARTICLE" }),
  newsletter_spotlight: product({ id: "newsletter_spotlight", kind: "request", cents: 1900, payableWithCredits: true, stripeEnv: "STRIPE_PRICE_NETWORK_NEWSLETTER" }),
};

export const CLUB_PRODUCT_IDS = Object.keys(CLUB_PRODUCTS) as ClubProductId[];

export function isClubProductId(value: unknown): value is ClubProductId {
  return typeof value === "string" && (CLUB_PRODUCT_IDS as string[]).includes(value);
}

/** The order of the promote page's six offers (the design's `offers`). */
export const PROMOTE_OFFERS: readonly ClubProductId[] = ["quick_boost", "featured_profile", "visibility_plus", "promote_post", "sponsored_article", "newsletter_spotlight"];

/** The credit packs, smallest first. */
export const CREDIT_PACKS: readonly ClubProductId[] = ["credits_5", "credits_10", "credits_25"];

/** What a product costs in promo credits: its price rounded up to whole euros (the design: 2.99 -> 3). */
export function creditsPrice(id: ClubProductId): number {
  return Math.ceil(CLUB_PRODUCTS[id].cents / 100);
}

/**
 * Plan tiers that include Network Pro (decision default: "Grow/Scale users
 * get Network Pro included", Grow + Visibility being a Grow). A paid plan of
 * another tier (an old Launch, a legacy row) still gets the paid plan's
 * dofollow and 30 messages, not Pro. Add or remove a tier here. Starter
 * joined on 21 December 2026 (Daniel: "Let’s include also in Starter").
 */
export const PRO_INCLUDED_TIERS: readonly string[] = ["starter", "grow", "scale", "grow_visibility"];

/** Pro's monthly promo credits (decision default: 5), granted once per UTC calendar month while Pro. */
export const PRO_MONTHLY_CREDITS = 5;

/** A Pro or dofollow subscription stays on this long past its period end, so a late renewal webhook does not flip it. */
export const MEMBERSHIP_GRACE_DAYS = 3;

/**
 * Sponsored places (docs/network.md): never more than this many on one page,
 * at these positions (0 = first), separate from the organic order and
 * always labelled. Only the unfiltered first view gets them (no search,
 * category or topic).
 */
export const SPONSORED_SLOTS = {
  explore: [0, 6],
  feed: [0, 8],
} as const;

/** The three-item showcase (EUR 4.99 once, any plan; the design's productModal limits). */
export const SHOWCASE_ITEMS = 3;
export const SHOWCASE_TITLE_MAX = 80;
export const SHOWCASE_TEXT_MAX = 400;
/** The designed artwork's symbols (the design's "Artwork style" select). */
export const SHOWCASE_ICONS = ["box", "image", "sparkle", "briefcase", "globe", "file", "video", "chart", "users", "link"] as const;
export type ShowcaseIcon = (typeof SHOWCASE_ICONS)[number];

/** Most promo credits one call may grant or one administrator adjustment may move. */
export const PROMO_GRANT_MAX = 1000;

/** The request form (sponsored article, newsletter spotlight). */
export const REQUEST_MESSAGE_MAX = 1500;

/** Analytics ranges in days (and "All time": lib/club/stats-rules.ts ANALYTICS_RANGE_KEYS). The design locks none of them to Pro; the default is the first. */
export const ANALYTICS_RANGES = [7, 30, 90] as const;
export type AnalyticsRange = (typeof ANALYTICS_RANGES)[number];
export const FREE_ANALYTICS_RANGE: AnalyticsRange = 7;

/** Request statuses an administrator moves a paid sponsored article / newsletter request through. */
export const REQUEST_STATUSES = ["new", "in_progress", "done", "declined"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

/** The signed-in pages of the paid side (the dashboard shell, like /network/messages). */
export const PRO_PATH = "/network/pro";
export const PROMOTE_PATH = "/network/promote";
export const CREDITS_PATH = "/network/credits";
export const ANALYTICS_PATH = "/network/analytics";
export const LINK_BOOST_PATH = "/network/link";
export const SHOWCASE_PATH = "/network/showcase";

/**
 * "Explore RepGet plans" on /network/pro (Daniel, 2026-12-08: it "should
 * redirect to the billing page, where users can get a paid plan"): Billing,
 * opened on the profile's website when it has one.
 */
export function proBillingHref(websiteId: string | null | undefined): string {
  return websiteId ? `/billing?site=${encodeURIComponent(websiteId)}` : "/billing";
}

/** "4.99 €" / "€4.99" in the page's language. */
export function formatEuro(cents: number, locale: string): string {
  return new Intl.NumberFormat(locale === "en" ? "en-IE" : locale, { style: "currency", currency: "EUR", minimumFractionDigits: cents % 100 === 0 ? 0 : 2 }).format(cents / 100);
}
