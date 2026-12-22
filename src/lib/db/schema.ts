/**
 * Database schema.
 *
 * Auth tables live in ./auth-tables (Better Auth owns their shape). Everything
 * below is application schema, written in one pass so there is a single
 * migration rather than three.
 *
 * Conventions:
 *  - Application tables use uuid primary keys via pk().
 *  - Foreign keys to organization/user are TEXT (Better Auth uses text ids).
 *  - Column names are snake_case in SQL, camelCase in TypeScript.
 */

import { relations, sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  customType,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  vector,
} from "drizzle-orm/pg-core";

import type { ComparisonBrief } from "../blog/autopilot/comparison-brief";
import type { BannerCopyByLocale } from "../promo-banner/banner";
import type { LocalizedText, StoryFigure, UpdateFigure } from "../success-stories/image-studio-fields";
import type { CaseStudyCopyChanges } from "../success-stories/image-studio-copy";

// Every table gets Row Level Security - see ./table.ts.
import { pgTable } from "./table";

import { organization, user } from "./auth-tables";
import { organizationId, pk, timestamps, userId } from "./columns";

export * from "./auth-tables";
// The cash partner program (docs/partner-program.md).
export * from "./partner-tables";
// The live chat's onboarding welcome and support tracking (ticket 2026-11-19).
export * from "./support-tables";
// The Network's paid side: purchases, Pro, promotions, promo credits (docs/network.md "Monetisation").
export * from "./club-pay-tables";

/** FK to websites.id. Declared here because websites lives in this module. */
const websiteId = () =>
  uuid("website_id")
    .notNull()
    .references(() => websites.id, { onDelete: "cascade" });

/* ------------------------------------------------------------------------- */
/* Billing and plans                                                          */
/* ------------------------------------------------------------------------- */

/**
 * A plan is one purchasable price point: a tier at a billing interval. Monthly
 * and annual Growth are therefore two ROWS sharing a `tier`, not one row with
 * two prices — Stripe prices are immutable and per-interval, so this mirrors
 * the objects we create there and keeps the mapping one-to-one.
 *
 * `priceCents` is in `currency`. Do not mix currencies across rows: Stripe
 * prices are currency-locked at creation, so a change means new prices.
 */
export const plans = pgTable(
  "plans",
  {
    id: pk(),
    name: text("name").notNull(),
    /** Stable key shared by a tier's monthly and annual rows ("growth"). */
    tier: text("tier").notNull().default("legacy"),
    /** "month" | "year". */
    interval: text("interval").notNull().default("month"),
    /** ISO 4217, lowercase, as Stripe expects ("eur"). */
    currency: text("currency").notNull().default("eur"),
    stripePriceId: text("stripe_price_id"),
    paypalPlanId: text("paypal_plan_id"),
    /**
     * The same plan in PayPal with the free articles first (client,
     * 2026-10-22: PayPal "as same as the case of Stripe"): FREE_ARTICLES_DAYS
     * free, then this plan's price. A first-time workspace paying with
     * PayPal subscribes to this one; anyone else to paypal_plan_id. Created
     * by scripts/paypal-setup.mjs.
     */
    paypalTrialPlanId: text("paypal_trial_plan_id"),
    /**
     * The REPGET offer through PayPal (review P5): the same plan with one
     * intro cycle before the regular ones, priced like them by default. Only
     * a checkout carrying REPGET subscribes to it, and overrides that one
     * cycle's price on its own subscription (the fixed first-month
     * discount); renewals are the regular price. The trial variant has the
     * free days first, so they never use the discount up. Created by
     * scripts/paypal-setup.mjs.
     */
    paypalOfferPlanId: text("paypal_offer_plan_id"),
    paypalTrialOfferPlanId: text("paypal_trial_offer_plan_id"),
    priceCents: integer("price_cents").notNull(),
    articleLimit: integer("article_limit").notNull(),
    /**
     * Social posts a month the plan advertises (scripts/plan-catalog.mjs). Not
     * a meter: each post costs credits, and monthlyCredits covers this many.
     * 0 on a plan that never stated a number, which then states none.
     */
    socialPostLimit: integer("social_post_limit").default(0).notNull(),
    keywordLimit: integer("keyword_limit").notNull(),
    siteLimit: integer("site_limit").notNull(),
    monthlyCredits: integer("monthly_credits").notNull(),
    /** Ordering on the pricing page; lowest first. */
    sortOrder: integer("sort_order").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    /**
     * Which line-up this row belongs to (scripts/plan-catalog.mjs). A row is
     * never repriced: a new line-up gets new rows, so a subscriber's plan keeps
     * the price and limits they bought. Only one version is on sale at a time.
     */
    catalogVersion: integer("catalog_version").default(1).notNull(),
    ...timestamps,
  },
  (table) => [
    // One row per tier+interval in each catalog. Makes the seed script an
    // idempotent upsert keyed on meaning rather than on the display name,
    // which may change.
    uniqueIndex("plans_tier_interval_version_uidx").on(table.tier, table.interval, table.catalogVersion),
  ],
);

/**
 * EVERY PayPal plan id a plan row has ever had, by PayPal mode (review P3).
 *
 * plans.paypal_plan_id / paypal_trial_plan_id hold only the CURRENT ids. When
 * a PayPal plan is recreated (paypal-setup --switch-mode, or a new price), the
 * subscriptions still on the old one keep sending events for it. Without the
 * history such an event maps to no plan: the recorded plan is kept, but the
 * sync no longer knows the plan's interval or that it was a free-articles
 * plan, so a subscription in its free days was stored "active" - fully paid
 * access during the free articles. The history keeps every old id mapped to
 * its row, and says which kind it was.
 *
 * Written by scripts/paypal-setup.mjs whenever it stores an id, and backfilled
 * from today's plan rows (environment null: recorded before modes were kept;
 * matched in either mode). Never deleted: a subscription can outlive its
 * plan's retirement by years.
 */
export const paypalPlanVersions = pgTable(
  "paypal_plan_versions",
  {
    id: pk(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    /** "live" | "sandbox"; null for ids backfilled before the mode was recorded. */
    environment: text("environment"),
    /** "regular": paypal_plan_id; "trial": paypal_trial_plan_id (the free articles first). */
    kind: text("kind").notNull(),
    paypalPlanId: text("paypal_plan_id").notNull(),
    /** What the PayPal plan charges, as created (it may be repriced later: see pricing_updated_at). */
    priceCents: integer("price_cents").notNull(),
    currency: text("currency").notNull(),
    /** When it stopped being the row's current id; null while current. */
    retiredAt: timestamp("retired_at"),
    /** Last price update pushed to PayPal by scripts/paypal-pricing.mjs, if any. */
    pricingUpdatedAt: timestamp("pricing_updated_at"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("paypal_plan_versions_paypal_uidx").on(table.paypalPlanId),
    index("paypal_plan_versions_plan_idx").on(table.planId),
    check("paypal_plan_versions_kind_check", sql`${table.kind} in ('regular', 'trial', 'offer', 'trial_offer')`),
    check(
      "paypal_plan_versions_environment_check",
      sql`${table.environment} is null or ${table.environment} in ('live', 'sandbox')`,
    ),
  ],
);

/**
 * One subscription row per WEBSITE, enforced by the unique index on
 * website_id.
 *
 * It used to be one per organization. That changed in migration 0021 when
 * each site became separately billable — a workspace with three paid sites
 * has three rows here, all naming the same organization.
 *
 * The Stripe CUSTOMER is therefore not stored here: it belongs to the payer,
 * not to a site, and lives in `billing_customers`. See the note there for
 * what went wrong while it did live on this table.
 */
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: pk(),
    organizationId: organizationId(),
    /**
     * The website this subscription pays for.
     *
     * Each website is billed separately, so a workspace with three sites has
     * three subscriptions rather than one plan covering all of them. The
     * organization is kept alongside because Stripe customers, invoices and
     * the credit ledger still belong to the person paying, not to one site.
     *
     * Nullable only so existing rows survive the migration; a subscription
     * created from here on always names its website.
     *
     * SET NULL, not cascade: deleting a website must not delete the record of
     * what was billed for it. The provider ids on this row are what reconciles
     * a charge months later. Deletion refuses while the subscription could
     * still bill (lib/websites/deletion.ts), so a detached row has ended.
     */
    websiteId: uuid("website_id").references(() => websites.id, {
      onDelete: "set null",
    }),
    /** "stripe" | "paypal". Which processor owns this subscription. */
    provider: text("provider").default("stripe").notNull(),
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    /** PayPal has no customer object; only the subscription id is stored. */
    paypalSubscriptionId: text("paypal_subscription_id"),
    planId: uuid("plan_id").references(() => plans.id, { onDelete: "restrict" }),
    status: text("status").default("inactive").notNull(),
    /**
     * Read from the webhook, never derived. Deriving a period start by
     * subtracting a month from the end is what produced the date-overflow bug
     * in usage.ts; storing both ends removes the guesswork entirely.
     */
    currentPeriodStart: timestamp("current_period_start"),
    currentPeriodEnd: timestamp("current_period_end"),
    /**
     * True whenever the subscription is set to stop: at its period's end, or
     * on a scheduled date (cancelAt). Stripe says the second with cancel_at
     * alone - the newer customer portal does - so both set it.
     */
    cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false).notNull(),
    /**
     * When a scheduled cancellation takes effect, as the provider gives it
     * (Stripe cancel_at; PayPal the end of the paid period). Null when nothing
     * is scheduled. The date shown as "ends on", which is not always the
     * period's end: a cancellation can be set for a date before it.
     */
    cancelAt: timestamp("cancel_at"),
    /**
     * The website this subscription was bought for, per our checkout's
     * provider metadata. Kept when the row is DETACHED (website_id null) - a
     * duplicate, a superseded or a deleted site's subscription - so
     * reconciliation can say which site it concerns. No foreign key: the
     * site may be gone, and that is exactly when this matters.
     */
    claimedWebsiteId: uuid("claimed_website_id"),
    ...timestamps,
  },
  (table) => [
    /**
     * One subscription per WEBSITE, not per organization. The old unique index
     * on organization_id is what made a second paid site impossible.
     */
    uniqueIndex("subscriptions_website_id_uidx").on(table.websiteId),
    index("subscriptions_organization_id_idx").on(table.organizationId),
    // Webhooks arrive keyed by the processor's id, never by organization.
    index("subscriptions_stripe_subscription_id_idx").on(
      table.stripeSubscriptionId,
    ),
    index("subscriptions_paypal_subscription_id_idx").on(
      table.paypalSubscriptionId,
    ),
  ],
);

/**
 * The Stripe customer for an organization.
 *
 * WHY THIS IS NOT ON `subscriptions`: a Stripe CUSTOMER belongs to the person
 * paying, but a subscription row now belongs to one WEBSITE. Storing the
 * customer id there meant that someone who had not bought anything yet needed
 * a subscription row to hold it — a placeholder with a null website and
 * status "inactive". That was wrong twice over:
 *
 *   1. It was written with ON CONFLICT (organization_id), a unique index that
 *      migration 0021 dropped when billing moved per website. Postgres rejects
 *      an ON CONFLICT with no matching constraint, so the FIRST checkout any
 *      workspace attempted failed outright.
 *   2. getSubscription() takes one row for the org with no ordering, so even
 *      once inserted, that inactive placeholder could be returned instead of a
 *      real paid subscription — showing a paying customer as unpaid.
 *
 * One row per organization, created the first time they reach checkout.
 */
export const billingCustomers = pgTable("billing_customers", {
  organizationId: text("organization_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  /**
   * Stripe's customer id. Nullable-free: a row exists only once we have one.
   *
   * Not unique — test and live mode are separate datasets, and a workspace
   * that moves between them legitimately replaces this value.
   */
  stripeCustomerId: text("stripe_customer_id").notNull(),
  ...timestamps,
});

/**
 * Every checkout a customer was sent to, and what became of it.
 *
 * Written BEFORE the redirect to Stripe or PayPal, so website and workspace
 * deletion can see a checkout that is open but not yet paid, settle it with
 * the provider, and refuse while it can still be paid. Status is "open",
 * "completed", "expired", "abandoned" or "failed" - see
 * lib/billing/checkouts.ts.
 *
 * website_id is SET NULL so the record outlives a deleted site, like the
 * subscription it may have produced.
 */
export const billingCheckouts = pgTable(
  "billing_checkouts",
  {
    id: pk(),
    organizationId: organizationId(),
    websiteId: uuid("website_id").references(() => websites.id, {
      onDelete: "set null",
    }),
    /** "stripe" | "paypal". */
    provider: text("provider").notNull(),
    planId: uuid("plan_id").references(() => plans.id, { onDelete: "set null" }),
    stripeSessionId: text("stripe_session_id"),
    /** PayPal's id from creation; Stripe's once the checkout completes. */
    providerSubscriptionId: text("provider_subscription_id"),
    /**
     * "open" | "unresolved" | "abandoned" | "completed" | "failed" |
     * "expired" | "released" (a PayPal approval the buyer cancelled and
     * PayPal still reported pending: no longer blocks the website;
     * lib/billing/checkouts.ts).
     */
    status: text("status").default("open").notNull(),
    /**
     * When Stripe says the session stops accepting payment. A HINT for when
     * to ask again, never proof: a session completed a second before it
     * expired, whose webhook is late, is still a subscription.
     */
    expiresAt: timestamp("expires_at"),
    /** Where the customer was sent, so a repeated request can reuse it. */
    checkoutUrl: text("checkout_url"),
    /** Trial days this checkout offered; 0 when not eligible. */
    trialDays: integer("trial_days").default(0).notNull(),
    /**
     * "Start your plan now" (PayPal, 2026-10-22): the provider subscription
     * this checkout's subscription takes over from - the website's
     * free-articles PayPal subscription, cancelled once the new one is live
     * (lib/billing/subscription-sync.ts, "replaced_free_articles"). Null for
     * every other checkout.
     */
    replacesSubscriptionId: text("replaces_subscription_id"),
    /**
     * The provider idempotency key the create call used, and the exact
     * request, so a process that died before recording the provider's answer
     * can replay the same call and learn what was created.
     */
    idempotencyKey: text("idempotency_key"),
    requestParams: jsonb("request_params"),
    /** The provider's own word for the checkout when last asked. */
    providerState: text("provider_state"),
    lastCheckedAt: timestamp("last_checked_at"),
    /**
     * The payer's Google Analytics identity when they started paying, kept
     * ONLY for a visitor who had accepted the cookie banner
     * (lib/conversions/conversions.ts): { clientId, sessionId, capturedAt },
     * plus a first-party consentKey for revocation. purchaseSentAt is kept
     * for rollback compatibility only (set once the subscription has paid,
     * with legacyMarker "rollback_compat"): delivery now lives in
     * paid_acquisitions. Null for visitors without consent; withdrawal
     * clears both saved identities.
     */
    analytics: jsonb("analytics"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("billing_checkouts_stripe_session_uidx").on(table.stripeSessionId),
    index("billing_checkouts_website_status_idx").on(table.websiteId, table.status),
    index("billing_checkouts_org_status_idx").on(
      table.organizationId,
      table.status,
    ),
    index("billing_checkouts_provider_subscription_idx").on(
      table.providerSubscriptionId,
    ),
  ],
);

/**
 * Provider cancellations we owe, until the provider confirms them.
 *
 * A subscription that activates for a website or workspace that was deleted
 * must be cancelled at the provider. Doing that inline in the webhook and
 * logging a failure left the retry to "the next event", which may never
 * come. The obligation is written in the same transaction that records the
 * subscription, and lib/billing/cancellations.ts works it off with backoff -
 * straight after the webhook, and from the billing-maintenance job whether
 * or not another event ever arrives.
 *
 * One row per provider subscription: owing the same cancellation twice is
 * one obligation.
 */
export const providerCancellations = pgTable(
  "provider_cancellations",
  {
    id: pk(),
    provider: text("provider").notNull(),
    providerSubscriptionId: text("provider_subscription_id").notNull(),
    /** Why it is owed, e.g. "detached_deleted_website". */
    reason: text("reason").notNull(),
    /** pending | completed | abandoned */
    status: text("status").default("pending").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    nextAttemptAt: timestamp("next_attempt_at").defaultNow().notNull(),
    /** Held while one worker is calling the provider. */
    claimToken: uuid("claim_token"),
    claimedUntil: timestamp("claimed_until"),
    lastError: text("last_error"),
    completedAt: timestamp("completed_at"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("provider_cancellations_subscription_uidx").on(
      table.provider,
      table.providerSubscriptionId,
    ),
    index("provider_cancellations_due_idx").on(table.status, table.nextAttemptAt),
  ],
);

/**
 * Every webhook event we have seen, by the processor's own event id.
 *
 * Stripe and PayPal both retry on non-2xx and can deliver duplicates even on
 * success, so handlers MUST be idempotent.
 *
 * RECEIVING AN EVENT IS NOT THE SAME AS COMPLETING IT, and conflating the two
 * is what this table's `status` column exists to fix. The row used to be
 * inserted before the handler ran, with the insert itself acting as the lock:
 * a conflict meant "already done, skip". The handler's catch deleted the row so
 * a provider retry would work, which covers a thrown error and nothing else.
 *
 * It does not cover the process DYING - a function timeout, an out-of-memory
 * kill, an instance recycled mid-request. The row was then left behind with no
 * owner and no handler, every later retry of that event id hit the gate and was
 * acknowledged as a duplicate, and the event was never processed. Nothing
 * reported it: a permanently dropped subscription change or payment, indistin-
 * guishable from one handled correctly.
 *
 * So the lifecycle is explicit: claimed ("processing"), finished ("completed"),
 * or available again ("received"). A "processing" row whose lease has expired is
 * assumed abandoned and may be reclaimed by the next delivery, so a crash heals
 * itself on the provider's next retry rather than needing a database edit.
 *
 * FINANCIAL IDEMPOTENCY DOES NOT DEPEND ON THIS TABLE. It rests on the unique
 * indexes on payments (provider, external_id) and addon_purchases
 * (stripe_session_id), so even a genuinely double-processed event cannot take
 * money twice. This table stops work being LOST; those indexes stop it being
 * DOUBLED.
 */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    /** The processor's event id, e.g. Stripe "evt_...". */
    id: text("id").primaryKey(),
    provider: text("provider").notNull(),
    type: text("type").notNull(),
    payload: jsonb("payload"),
    /**
     * When the row was first written. Kept under its original name so existing
     * reads and the admin tooling are unaffected; `completedAt` is what now
     * says the work actually finished.
     */
    processedAt: timestamp("processed_at").defaultNow().notNull(),

    /**
     * "received" | "processing" | "completed".
     *
     * DEFAULTS TO "completed", which matters for the migration: every row
     * already in this table represents work that finished under the old
     * insert-is-the-lock scheme. Defaulting to "received" would present the
     * entire history as reclaimable and invite a replay of months of events.
     */
    status: text("status").default("completed").notNull(),
    /** When the current attempt took the row. Null once completed. */
    claimedAt: timestamp("claimed_at"),
    completedAt: timestamp("completed_at"),
    /**
     * Attempts so far. A row climbing this without completing is the signal
     * that an event fails every time rather than being merely slow.
     */
    attempts: integer("attempts").default(0).notNull(),
    /** Why the last attempt failed, truncated. Never a credential. */
    lastError: text("last_error"),
    /**
     * Identifies the attempt holding the claim. Completing or releasing
     * requires it, so a worker whose lease expired and was taken over cannot
     * finish or free the new owner's claim.
     */
    claimToken: uuid("claim_token"),
    /**
     * When the recovery job may next retry a released event. Recovery does
     * not wait for the provider to redeliver.
     */
    nextAttemptAt: timestamp("next_attempt_at"),
  },
  (table) => [
    /** The stale-claim sweep reads exactly these two columns. */
    index("webhook_events_status_claimed_idx").on(table.status, table.claimedAt),
  ],
);

export const usageEvents = pgTable(
  "usage_events",
  {
    id: pk(),
    organizationId: organizationId(),
    websiteId: uuid("website_id").references(() => websites.id, {
      onDelete: "set null",
    }),
    kind: text("kind").notNull(),
    provider: text("provider"),
    model: text("model"),
    quantity: integer("quantity").default(1).notNull(),
    costUsd: numeric("cost_usd", { precision: 10, scale: 6 }),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("usage_events_org_created_idx").on(
      table.organizationId,
      table.createdAt,
    ),
    /* A day's or a month's totals over every customer, and one article's cost (lib/spending). */
    index("usage_events_created_idx").on(table.createdAt),
    index("usage_events_article_idx")
      .on(sql`(${table.metadata} ->> 'articleId')`)
      .where(sql`${table.metadata} ->> 'articleId' is not null`),
  ],
);

/* ------------------------------------------------------------------------- */
/* Websites and analysis                                                      */
/* ------------------------------------------------------------------------- */

export const websites = pgTable("websites", {
  id: pk(),
  organizationId: organizationId(),
  url: text("url").notNull(),
  domain: text("domain").notNull(),
  brandName: text("brand_name"),
  industry: text("industry"),
  country: text("country"),
  language: text("language"),
  description: text("description"),
  services: jsonb("services"),
  targetAudience: text("target_audience"),
  status: text("status").default("pending").notNull(),
  /**
   * Whether a finished article goes out by itself (with publishAs, the
   * publishing mode - see lib/publishing/policy.ts).
   *
   * The COLUMN default stays off. New websites get "Publish live on the
   * planned day" (the client's decision) from the application, which writes
   * it explicitly when it creates a website - see
   * lib/websites/new-site-defaults.ts. A database default would also reach
   * websites created by an older build still running during a deploy or
   * after a rollback, which knows nothing of the review gate.
   */
  autoPublish: boolean("auto_publish").default(false).notNull(),
  /**
   * When this website's first article was sent to its site; null until then.
   *
   * The first article is published as soon as it is written whatever the
   * publishing setting says (lib/publishing/policy.ts), and this makes that
   * happen once. Set by every publishing path when a post is created.
   */
  firstArticleSentAt: timestamp("first_article_sent_at"),
  /**
   * Whether articles are written on a schedule or only when asked.
   *
   * "automatic" is the default for a new website: the product is sold as
   * autopilot, and a customer on a 30-article plan should not have to
   * remember to click thirty times a month.
   *
   * The migration sets existing rows to "manual" rather than taking the
   * default. Turning generation on for sites that were created before the
   * feature existed would start spending someone's plan without them asking.
   */
  generationMode: text("generation_mode").default("automatic").notNull(),
  /**
   * Weekdays articles may be generated on, 0 = Sunday. Null means every day.
   *
   * A B2B site usually does not want articles appearing on a Sunday, and a
   * schedule nobody can shape gets turned off entirely.
   */
  publishingDays: jsonb("publishing_days"),

  /* --- Article settings, from the client's design ------------------- */

  /**
   * Whether articles arrive live or as drafts.
   *
   * SEPARATE FROM autoPublish, which decides IF we publish at all. This
   * decides WHAT we publish as when we do. A customer can want articles
   * pushed automatically and still want to read them before the world does,
   * and collapsing the two would force that person to publish nothing
   * automatically.
   */
  publishAs: text("publish_as").default("live").notNull(),
  /**
   * Editorial register: "expert", "conversational", "friendly"…
   *
   * Free text rather than an enum, because the list is presentational and
   * the writer prompt reads it directly; a new style should be a line in the
   * UI, not a migration.
   */
  articleStyle: text("article_style").default("expert").notNull(),
  /** Internal links to aim for per article. */
  internalLinkTarget: integer("internal_link_target").default(3).notNull(),
  /**
   * Null means ADAPTIVE — the length is chosen per article type.
   *
   * A number forces one fixed length across every format, which is the
   * "Custom" branch of the design's toggle. Null rather than a sentinel like
   * 0 so the two states cannot be confused with "no words".
   */
  targetWordCount: integer("target_word_count"),

  /** Where the sitemap lives, for finding pages worth linking to. */
  sitemapUrl: text("sitemap_url"),
  /**
   * The site's own posts and pictures, read from its public WordPress REST
   * API (lib/sites/inventory.ts, site_posts and site_images): when last
   * read, and how it went - "ok", "not_wordpress" (no public API), or why
   * it failed.
   */
  inventoryCheckedAt: timestamp("inventory_checked_at"),
  inventoryStatus: text("inventory_status"),
  /** The languages the site publishes in, from its hreflang links ("en", "it", "es"); empty for one language. */
  siteLanguages: jsonb("site_languages").$type<string[]>().default([]).notNull(),
  /** The blog's own index, so new articles are filed alongside the others. */
  blogUrl: text("blog_url"),
  /** An article the customer is happy with, as a style reference. */
  exampleArticleUrl: text("example_article_url"),

  /** Hex, used in generated images. */
  brandColor: text("brand_color"),
  /** Preset id for images INSIDE the article body. */
  imageStyle: text("image_style").default("realistic").notNull(),
  /** Preset id for the cover image, chosen separately from the body style. */
  featuredImageStyle: text("featured_image_style").default("sketch").notNull(),
  /** How the brand should look in pictures, in the customer's own words. */
  imageBrief: text("image_brief"),
  /** Anything to avoid in images — "never show faces" and the like. */
  imageInstructions: text("image_instructions"),

  /**
   * Adds a contents list built from the article's headings. On for new
   * websites, written by the application (lib/websites/new-site-defaults.ts).
   */
  tableOfContents: boolean("table_of_contents").default(false).notNull(),
  /** Finds and embeds a relevant video. */
  youtubeVideo: boolean("youtube_video").default(false).notNull(),
  /** Writes in the first person, as somebody with a view. */
  authorPerspective: boolean("author_perspective").default(true).notNull(),
  /**
   * References comparable products and tools. On for new websites, written
   * by the application (lib/websites/new-site-defaults.ts).
   */
  mentionSimilarProducts: boolean("mention_similar_products")
    .default(false)
    .notNull(),
  /**
   * Writes one comparison table into each article - "Videography vs
   * Cinematography at a Glance" (client, 2026-10-02: important for reach).
   * Defaults ON in the database as well, so websites that existed before it
   * get it too; a build that predates it never writes tables, so the default
   * cannot change what an older build does.
   */
  comparisonTable: boolean("comparison_table").default(true).notNull(),
  /**
   * Pictures inside the article, besides the cover: 0 to 3 (client,
   * 2026-10-13: "3 more images for the article and not just the hero
   * image"). Each shows what its section is about, in imageStyle, and they are
   * spread through the text (lib/articles/body-images.ts). 3 by default, for
   * websites that existed before it too; values outside 0-3 are clamped where
   * read (bodyImageCount).
   */
  bodyImages: integer("body_images").default(3).notNull(),
  /**
   * Where articles' pictures come from (client, 2026-10-20, Image Studio:
   * "searching for images from our current images ... the same for feature
   * image ... and not generating new one"): "generate" (new ones, as always)
   * or "library" - chosen from the site's own media library
   * (lib/sites/pictures.ts, read by lib/sites/inventory.ts). With "library"
   * a cover is generated only when the library has nothing usable, and a
   * section gets a picture only when one fits.
   */
  pictureSource: text("picture_source").default("generate").notNull(),
  /**
   * The website's other languages its articles are also published in
   * (Article Settings, "Also publish in"): codes from its inventory's
   * site_languages ("it", "es"). Each article that goes live is translated
   * into each (lib/articles/translations.ts) - articles that went live from
   * extra_languages_since, so switching it on does not translate the past.
   */
  extraLanguages: jsonb("extra_languages").$type<string[]>().default([]).notNull(),
  extraLanguagesSince: timestamp("extra_languages_since"),
  /**
   * The site's WPML languages as its RepGet plugin (1.9.0+) reports them on
   * each check, default first - including one with no page of its own yet,
   * which the site's language links (site_languages) do not name: Image
   * Studio's Spanish. Read with site_languages for "Also publish in".
   */
  pluginLanguages: jsonb("plugin_languages").$type<string[]>().default([]).notNull(),
  /**
   * A "Frequently asked questions" section at the end of each article (client,
   * 2026-10-13). On by default, for existing websites too.
   */
  faqSection: boolean("faq_section").default(true).notNull(),
  /*
    Article enhancements from Daniel's benchmark article (2026-11-30,
    review-reports/2026-11-30/reference-article): each an on/off in Article
    Settings. TL;DR on by default (his words); sources and recommended off by
    default (his words); the rest off until tested on real sites. A block that
    needs facts the website does not have (no address for the map, no numbers
    for the graphic) is left out even when on.
  */
  /** A "TL;DR" of 4-5 short practical points after the intro. */
  articleTldr: boolean("article_tldr").default(true).notNull(),
  /** One branded graphic built from the business's own facts (prices, steps, key numbers). */
  articleGraphic: boolean("article_graphic").default(false).notNull(),
  /** A map card with the business's address and "Get directions"; only for a business with a physical address. */
  articleMap: boolean("article_map").default(false).notNull(),
  /** A contact card (name, email, phone) after the FAQ. */
  articleContactCard: boolean("article_contact_card").default(false).notNull(),
  /** A "Sources" list of the outside pages the article relies on. */
  articleSources: boolean("article_sources").default(false).notNull(),
  /** A "Recommended" list of the website's own related articles. */
  articleRecommended: boolean("article_recommended").default(false).notNull(),
  /*
    The article banners (owner, 2026-12-02; lib/articles/blocks/banner-html.ts):
    a header banner after the intro and a footer banner at the end of the
    body, promoting the business's own site. ON by default, for websites that
    existed before them too (migration 0106): their next articles get them;
    articles already written are not changed.
  */
  /** Both banners, on or off. */
  articleBanners: boolean("article_banners").default(true).notNull(),
  articleBannerHeader: boolean("article_banner_header").default(true).notNull(),
  articleBannerFooter: boolean("article_banner_footer").default(true).notNull(),
  /**
   * What the customer set (BannerCustom, read with readBannerCustom): the
   * button's words and page, the headline and line of each banner, and the
   * colours. Each unset value is written for the article or taken from the
   * website (its home page, brand colour).
   */
  articleBanner: jsonb("article_banner").$type<Record<string, string | null>>().default({}).notNull(),
  /**
   * The "Powered by RepGet" credit line.
   *
   * Defaults ON, and the client said so explicitly. Turning it off applies
   * only to articles not yet published — a line already live on someone
   * else's site is not ours to reach back and edit.
   */
  poweredByLink: boolean("powered_by_link").default(true).notNull(),

  /** Byline shown on the article, in the dashboard and on the live page. */
  authorName: text("author_name"),
  authorBio: text("author_bio"),
  authorAvatarUrl: text("author_avatar_url"),
  /**
   * When the customer last saved Article Settings.
   *
   * The launch checklist needs to know somebody LOOKED, which is not the same
   * as somebody changing something: keeping the defaults is a legitimate
   * choice, and the step used to require a brand_voice row that only appears
   * when a voice field is filled in. Written by saveArticleSettings whatever
   * the form contained.
   */
  articleSettingsReviewedAt: timestamp("article_settings_reviewed_at"),

  ...timestamps,
});

export const competitors = pgTable(
  "competitors",
  {
    id: pk(),
    websiteId: websiteId(),
    domain: text("domain").notNull(),
    source: text("source"),
    ...timestamps,
  },
  (table) => [
    // Analysis re-runs (a retry, or the user re-analysing) suggest the same
    // rivals again. Without this, onConflictDoNothing has no conflict target
    // to match and silently inserts a duplicate every time.
    uniqueIndex("competitors_website_domain_uidx").on(
      table.websiteId,
      table.domain,
    ),
  ],
);

export const crawls = pgTable("crawls", {
  id: pk(),
  websiteId: websiteId(),
  status: text("status").default("queued").notNull(),
  pagesFound: integer("pages_found").default(0).notNull(),
  pagesCrawled: integer("pages_crawled").default(0).notNull(),
  error: text("error"),
  startedAt: timestamp("started_at"),
  finishedAt: timestamp("finished_at"),
});

export const pages = pgTable(
  "pages",
  {
    id: pk(),
    websiteId: websiteId(),
    url: text("url").notNull(),
    title: text("title"),
    metaDescription: text("meta_description"),
    h1: text("h1"),
    headings: jsonb("headings"),
    wordCount: integer("word_count"),
    statusCode: integer("status_code"),
    internalLinks: jsonb("internal_links"),
    images: jsonb("images"),
    content: text("content"),
    /**
     * No vector index today: an HNSW index on an empty table is pointless and
     * slows inserts during crawling. Added on Day 12 when there are rows.
     */
    embedding: vector("embedding", { dimensions: 1536 }),
    crawledAt: timestamp("crawled_at"),
  },
  (table) => [
    index("pages_website_idx").on(table.websiteId),
    // One row per URL per site: a re-crawl must update the existing snapshot,
    // not append a second copy that later queries would double-count.
    uniqueIndex("pages_website_url_uidx").on(table.websiteId, table.url),
  ],
);

export const audits = pgTable("audits", {
  id: pk(),
  websiteId: websiteId(),
  score: integer("score"),
  summary: jsonb("summary"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const issues = pgTable("issues", {
  id: pk(),
  websiteId: websiteId(),
  auditId: uuid("audit_id").references(() => audits.id, {
    onDelete: "cascade",
  }),
  type: text("type").notNull(),
  severity: text("severity").default("info").notNull(),
  url: text("url"),
  detail: text("detail"),
});

/* ------------------------------------------------------------------------- */
/* Strategy and content                                                       */
/* ------------------------------------------------------------------------- */

export const clusters = pgTable("clusters", {
  id: pk(),
  websiteId: websiteId(),
  name: text("name").notNull(),
  pillarKeyword: text("pillar_keyword"),
  ...timestamps,
});

export const keywords = pgTable(
  "keywords",
  {
    id: pk(),
    websiteId: websiteId(),
    term: text("term").notNull(),
    volume: integer("volume"),
    difficulty: integer("difficulty"),
    cpc: numeric("cpc", { precision: 10, scale: 2 }),
    intent: text("intent"),
    clusterId: uuid("cluster_id").references(() => clusters.id, {
      onDelete: "set null",
    }),
    priorityScore: real("priority_score"),
    source: text("source"),
    ...timestamps,
  },
  (table) => [
    index("keywords_website_idx").on(table.websiteId),
    // Research re-runs return overlapping terms; without this the upsert has
    // no conflict target and every run duplicates the whole keyword set.
    uniqueIndex("keywords_website_term_uidx").on(table.websiteId, table.term),
  ],
);

export const calendarItems = pgTable("calendar_items", {
  id: pk(),
  websiteId: websiteId(),
  clusterId: uuid("cluster_id").references(() => clusters.id, {
    onDelete: "set null",
  }),
  title: text("title").notNull(),
  targetKeyword: text("target_keyword"),
  intent: text("intent"),
  scheduledFor: timestamp("scheduled_for"),
  status: text("status").default("planned").notNull(),
  customInstructions: text("custom_instructions"),
  ...timestamps,
});

export const articles = pgTable(
  "articles",
  {
    id: pk(),
    websiteId: websiteId(),
    calendarItemId: uuid("calendar_item_id").references(
      () => calendarItems.id,
      { onDelete: "set null" },
    ),
    title: text("title").notNull(),
    slug: text("slug"),
    bodyHtml: text("body_html"),
    metaDescription: text("meta_description"),
    targetKeyword: text("target_keyword"),
    wordCount: integer("word_count"),
    status: text("status").default("draft").notNull(),
    generationStep: text("generation_step"),
    /** Private evidence brief and quality result for the current generation. */
    research: jsonb("research"),
    researchReviewRequired: boolean("research_review_required").default(false).notNull(),
    researchApprovedHash: text("research_approved_hash"),
    researchApprovedBy: text("research_approved_by"),
    researchApprovedAt: timestamp("research_approved_at"),
    publishedUrl: text("published_url"),
    /**
     * When RepGet first saw this article LIVE on the customer's site (a
     * delivery the CMS stored as published). Not set by a draft delivery, an
     * edit or a republish. Null: not live yet, or live before this was
     * recorded and the date cannot be established (migration 0045).
     */
    firstLiveAt: timestamp("first_live_at"),
    /**
     * "publish" or "draft" when somebody pressed Publish on a website that is
     * connected only through the WordPress plugin; null otherwise.
     *
     * The plugin PULLS articles, so a Publish press cannot push anything - it
     * is recorded here and the plugin's next check collects it with this
     * status. Cleared when the plugin reports the post created.
     */
    publishRequested: text("publish_requested"),
    /**
     * Header image. Stored as the CMS's own URL after upload rather than the
     * provider's: provider links expire within hours, which would leave the
     * customer with a broken image on a live page.
     */
    imageUrl: text("image_url"),
    imageAlt: text("image_alt"),
    /**
     * How many times the customer has asked for a different picture.
     *
     * Each regeneration costs a few cents and earns nothing, so it is capped.
     * Counted per article rather than per workspace: someone with thirty
     * articles a month is not abusing anything by trying twice on each.
     */
    imageAttempts: integer("image_attempts").default(0).notNull(),
    error: text("error"),
    /**
     * The RepGet team's review, for articles written for a website in the
     * managed Partner Network (lib/articles/review.ts).
     *
     * null      not in the managed workflow - published by the ordinary rules.
     *           Every article written before this existed stays null.
     * pending   written, waiting for an administrator to prepare and approve
     *           it. Held by every publishing path.
     * approved  released for delivery, but ONLY while the article still
     *           hashes to reviewApprovedHash: an edit after approval holds it
     *           again, so no job can publish a revision nobody approved.
     */
    reviewStatus: text("review_status"),
    /** Bumped by every review change, so two administrators cannot overwrite each other. */
    reviewVersion: integer("review_version").default(0).notNull(),
    reviewApprovedAt: timestamp("review_approved_at"),
    /** The approving administrator's email (as admin_audit_log records actors). */
    reviewApprovedBy: text("review_approved_by"),
    /** SHA-256 of the approved title, body and image. See reviewHashSql. */
    reviewApprovedHash: text("review_approved_hash"),
    /**
     * The two-step flow: the revision customers read and every path sends while
     * a newer working copy waits for the team. See StoredRevision in
     * lib/articles/review.ts.
     */
    approvedRevision: jsonb("approved_revision"),
    /**
     * A translation (client, 2026-10-20, Image Studio: "we have other 2
     * additional languages: italian and spanish"): the live article this is
     * in another of the website's languages (websites.extra_languages), made
     * by lib/articles/translations.ts once the original is live. Delivered
     * only by the WordPress plugin (1.9.0+), which links it to the original
     * in WPML. It takes no article from the plan.
     */
    translationOf: uuid("translation_of").references((): AnyPgColumn => articles.id, { onDelete: "cascade" }),
    /** The translation's language, as the site's WPML names it ("it", "es"); null for an original. */
    languageCode: text("language_code"),
    /**
     * What the last generation's format check found (lib/articles/format-record.ts
     * ArticleFormatCheck): the format plan, the first verdict, the one
     * correction and its re-check, and the outcome; on the quality switch also
     * the business facts the writer was given and which of them the text
     * states. Shown in Admin. Null: written before migration 0101, or never
     * generated here.
     */
    formatCheck: jsonb("format_check"),
    /**
     * The automatic checks of exactly one saved text (lib/articles/guard-types.ts
     * ArticleAssessment): read it through readAssessment, never directly.
     * Holds private comparison data: never send it to the customer. Null:
     * written without the "Safer articles" switch, or before migration 0124.
     */
    assessment: jsonb("assessment"),
    /**
     * Team links (Daniel, 2026-12-03): links to other websites that a RepGet
     * administrator added by hand in the Partner Network review editor
     * (lib/backlinks/managed.ts editReviewedArticle). Sent followed, like a
     * placement (placementUrlsForArticle); no credits, no topic match. A
     * customer's own links are never recorded here and stay nofollow.
     */
    teamLinks: jsonb("team_links").$type<{ url: string; addedBy: string; addedAt: string }[]>().default([]).notNull(),
    ...timestamps,
  },
  (table) => [
    index("articles_website_status_idx").on(table.websiteId, table.status),
    uniqueIndex("articles_translation_uidx")
      .on(table.translationOf, table.languageCode)
      .where(sql`${table.translationOf} is not null`),
  ],
);

export const articleVersions = pgTable("article_versions", {
  id: pk(),
  articleId: uuid("article_id")
    .notNull()
    .references(() => articles.id, { onDelete: "cascade" }),
  bodyHtml: text("body_html"),
  createdBy: userId(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  /**
   * The generation run that saved this version (save-article), as its job id
   * (article-generate:<first reservation id>; generationRunOf). Null for every
   * other version: an edit, a snapshot, a run saved by an earlier build.
   */
  generationRun: text("generation_run"),
  /** That save's revision, as reviewHash: what a dispatch of it records as revision_hash. */
  revisionHash: text("revision_hash"),
  /** The version's other public fields, so it can be restored whole. Null: written before migration 0124. */
  fields: jsonb("fields").$type<{ title: string; slug: string | null; metaDescription: string | null; imageUrl: string | null; imageAlt: string | null }>(),
});

/**
 * A step that failed, was skipped or fell back while a website was read, its
 * topics were chosen or an article was written: a fixed code with counts,
 * never page text or customer data (lib/pipeline-events.ts). Migration 0124.
 */
export const pipelineEvents = pgTable(
  "pipeline_events",
  {
    id: pk(),
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "cascade" }),
    articleId: uuid("article_id").references(() => articles.id, { onDelete: "set null" }),
    stage: text("stage").notNull(),
    code: text("code").notNull(),
    level: text("level").notNull(),
    detail: jsonb("detail"),
    dedupeKey: text("dedupe_key"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("pipeline_events_dedupe_uidx").on(table.dedupeKey),
    index("pipeline_events_created_idx").on(table.createdAt),
    index("pipeline_events_website_idx").on(table.websiteId, table.createdAt),
    check("pipeline_events_level_check", sql`${table.level} in ('info', 'warning', 'error')`),
  ],
);

export const nextActionPreferences = pgTable("next_action_preferences", {
  websiteId: websiteId(),
  taskKey: text("task_key").notNull(),
  snoozedUntil: timestamp("snoozed_until").notNull(),
  actorId: text("actor_id").notNull(),
}, table => [uniqueIndex("next_action_preferences_key").on(table.websiteId, table.taskKey)]);

/** Only successful, untruncated page imports may produce traffic recommendations. */
export const searchImportCoverage = pgTable("search_import_coverage", {
  websiteId: websiteId(),
  startDate: text("start_date").notNull(),
  endDate: text("end_date").notNull(),
  completedAt: timestamp("completed_at").defaultNow().notNull(),
}, table => [uniqueIndex("search_import_coverage_site").on(table.websiteId)]);

/**
 * Asking Google to index a published article, through SpeedyIndex (client,
 * 2026-10-13: "index the generated articles ... Your article was indexed" in
 * the 7-day wins). lib/indexing/run.ts drives it; one row per article URL.
 *
 * status: queued (waiting to be sent: new, or held because the SpeedyIndex
 * balance ran out) -> submitted (in a SpeedyIndex task, taskId) -> indexed
 * (Google has it: indexedAt, the customer's win) | not_indexed (the task
 * finished without it, or no answer within ten days; error says why) |
 * failed (SpeedyIndex refused the URL, or it could not be sent at all).
 *
 * SpeedyIndex charges only for URLs that get indexed, and refunds the rest.
 */
export const articleIndexing = pgTable(
  "article_indexing",
  {
    id: pk(),
    articleId: uuid("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    websiteId: websiteId(),
    url: text("url").notNull(),
    status: text("status").default("queued").notNull(),
    taskId: text("task_id"),
    /** Send attempts that failed without an answer; given up after three. */
    attempts: integer("attempts").default(0).notNull(),
    submittedAt: timestamp("submitted_at"),
    checkedAt: timestamp("checked_at"),
    indexedAt: timestamp("indexed_at"),
    error: text("error"),
    ...timestamps,
  },
  (table) => [
    // A moved post (new address) is a new request; the same address never twice.
    uniqueIndex("article_indexing_article_url_uidx").on(table.articleId, table.url),
    index("article_indexing_status_idx").on(table.status),
    index("article_indexing_website_indexed_idx").on(table.websiteId, table.indexedAt),
  ],
);

export const brandVoice = pgTable("brand_voice", {
  id: pk(),
  websiteId: uuid("website_id")
    .notNull()
    .unique()
    .references(() => websites.id, { onDelete: "cascade" }),
  tone: text("tone"),
  vocabulary: text("vocabulary"),
  avoid: text("avoid"),
  usps: jsonb("usps"),
  facts: jsonb("facts"),
  socialLinks: jsonb("social_links"),
  /**
   * A standing instruction applied to every article for this site.
   *
   * Separate from calendar_items.custom_instructions, which steers ONE
   * article. The two answer different questions: "make this piece about X" is
   * per-article, "never mention a year in a title" is a rule, and retyping a
   * rule on every article is how it gets forgotten.
   */
  articleInstructions: text("article_instructions"),
  /**
   * Up to three of the customer's own articles they are happy with.
   *
   * Asked for instead of "describe your tone", which people answer with
   * adjectives that mean nothing to a model. Three real URLs are evidence,
   * and the generator reads them rather than guessing what "professional but
   * approachable" means.
   */
  exampleArticleUrls: jsonb("example_article_urls"),
  /**
   * What the site analysis filled in because the field was empty (quality
   * v2, lib/quality/voice-prefill.ts): { tone?: string, usps?: string[],
   * facts?: string[], at: ISO date }. The form marks a field "From your site,
   * please check" while it still holds exactly that value. Null when nothing
   * was ever prefilled; never consulted by the writer.
   */
  prefilled: jsonb("prefilled"),
  ...timestamps,
});

/* ------------------------------------------------------------------------- */
/* The business facts sheet (quality v2, lib/quality/facts.ts)                */
/* ------------------------------------------------------------------------- */

/**
 * One fact about the business: a service, a package, a price, the city, the
 * years in business, the team, a client, an award. Read from the customer's
 * own site by the analysis ("site", with the page it came from) or typed or
 * corrected by the customer ("customer"). A re-analysis replaces the "site"
 * facts and never touches the customer's.
 */
export const businessFacts = pgTable(
  "business_facts",
  {
    id: pk(),
    websiteId: websiteId(),
    /** BusinessFactKind; free text in SQL so a new kind needs no migration. */
    kind: text("kind").notNull(),
    text: text("text").notNull(),
    sourceUrl: text("source_url"),
    origin: text("origin").notNull(),
    /** Order on the sheet: the analysis's order, then the customer's additions. */
    position: integer("position").default(0).notNull(),
    ...timestamps,
  },
  (table) => [
    index("business_facts_website_idx").on(table.websiteId, table.position),
    check("business_facts_origin_check", sql`${table.origin} in ('site', 'customer')`),
  ],
);

/**
 * The rest of the sheet, one row per website: the market, real local
 * competitors and Google's view of the business, which pages were read, and
 * whether the two short questions were asked (lib/quality/questions.ts).
 */
export const businessSheets = pgTable(
  "business_sheets",
  {
    websiteId: uuid("website_id")
      .primaryKey()
      .references(() => websites.id, { onDelete: "cascade" }),
    /** BusinessMarket, or null when nothing was found. */
    market: jsonb("market"),
    /** [{ name, url }]: real local competitors from Google's view; [] without it. */
    competitors: jsonb("competitors").default(sql`'[]'::jsonb`).notNull(),
    /** Google's view (lib/quality/google-view.ts): listing, rating, review count, city. Null without it. */
    google: jsonb("google"),
    /** The URLs the analysis read, homepage first. */
    pagesRead: jsonb("pages_read").default(sql`'[]'::jsonb`).notNull(),
    /** The model that built the profile, e.g. claude-opus-5-5. */
    profileModel: text("profile_model"),
    /** null: never asked; "asked": waiting; "answered" or "skipped": done. */
    questionsStatus: text("questions_status"),
    questionsAskedAt: timestamp("questions_asked_at"),
    /** Texts of site facts the customer removed or changed (normalised): a re-read does not add them back. */
    dismissedFacts: jsonb("dismissed_facts").default(sql`'[]'::jsonb`).notNull(),
    ...timestamps,
  },
  (table) => [
    check(
      "business_sheets_questions_check",
      sql`${table.questionsStatus} is null or ${table.questionsStatus} in ('asked', 'answered', 'skipped')`,
    ),
  ],
);

/* ------------------------------------------------------------------------- */
/* Publishing and analytics                                                   */
/* ------------------------------------------------------------------------- */

export const integrations = pgTable("integrations", {
  id: pk(),
  websiteId: websiteId(),
  kind: text("kind").notNull(),
  credentials: jsonb("credentials"),
  status: text("status").default("disconnected").notNull(),
  verifiedAt: timestamp("verified_at"),
  meta: jsonb("meta"),
  ...timestamps,
});

/**
 * One pending OAuth authorization, for the Google Search Console/Analytics
 * connect flow.
 *
 * WHY A TABLE RATHER THAN A SIGNED STRING. The state parameter used to be an
 * HMAC over "<websiteId>.<nonce>.<origin>", which proved the link came from us
 * and nothing else. A signature is not a session and it is not single-use, so
 * that state was:
 *
 *  - REPLAYABLE for ever. It never expired, and nothing recorded that it had
 *    been used, so one captured callback URL could be redeemed repeatedly.
 *  - NOT BOUND TO THE PERSON WHO STARTED IT. Anybody holding the URL could
 *    complete a connection someone else initiated, attaching their own Google
 *    account to that website.
 *  - UNABLE TO CARRY A PKCE VERIFIER, which by definition must be kept server
 *    side and never travel through the browser.
 *
 * The nonce was `Math.random()` as well, which is not a CSPRNG.
 *
 * Rows are consumed exactly once by a conditional UPDATE (see
 * lib/analytics/oauth-state.ts), so a replay finds nothing to consume. Expired
 * and consumed rows are pruned by the same helper rather than a scheduled job:
 * the flow is low volume and a sweep on use keeps the table self-maintaining.
 */
export const oauthStates = pgTable(
  "oauth_states",
  {
    /**
     * The state value sent to the provider: 32 random bytes, base64url.
     *
     * The primary key, so two requests cannot share one and an insert is the
     * allocation. Not a uuid: this is a bearer value that travels through the
     * provider and back, and it wants full entropy rather than a version-4
     * layout.
     */
    state: text("state").primaryKey(),
    /** Which provider this belongs to; "google" today. */
    provider: text("provider").notNull(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    /**
     * Who started it. The callback refuses unless the same user completes it,
     * which is what stops a forwarded callback URL working.
     */
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /**
     * The session that started it, so signing out and back in — or another of
     * the same person's browsers — cannot finish somebody else's flow.
     */
    sessionId: text("session_id"),
    /** "app" | "onboarding": which screen to return to. Never a URL. */
    origin: text("origin").default("app").notNull(),
    /**
     * PKCE verifier, kept server side and sent only to the token endpoint.
     * Nullable so a row written before PKCE still verifies.
     */
    codeVerifier: text("code_verifier"),
    /** Short: a consent screen is completed in seconds, not hours. */
    expiresAt: timestamp("expires_at").notNull(),
    /** Set by the single-use consume; a second attempt finds it non-null. */
    consumedAt: timestamp("consumed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("oauth_states_expires_idx").on(table.expiresAt),
    index("oauth_states_website_idx").on(table.websiteId),
  ],
);

export const publishLogs = pgTable("publish_logs", {
  id: pk(),
  articleId: uuid("article_id")
    .notNull()
    .references(() => articles.id, { onDelete: "cascade" }),
  integrationId: uuid("integration_id").references(() => integrations.id, {
    onDelete: "set null",
  }),
  /**
   * "published" means DELIVERED to the CMS - not necessarily live. It keeps
   * that meaning because earlier builds find a post to update by it (and a
   * rolled-back build still does). What the CMS actually stored is
   * remoteStatus.
   */
  status: text("status").notNull(),
  remoteId: text("remote_id"),
  remoteUrl: text("remote_url"),
  /**
   * The post status the CMS reported ("publish", "draft", "future", ...).
   * Null on rows written before it was recorded: unknown, never assumed live.
   */
  remoteStatus: text("remote_status"),
  /** The dispatch this row records. One "published" row per dispatch, so a repeated report logs once. */
  dispatchId: uuid("dispatch_id").references(() => publicationDispatches.id, { onDelete: "set null" }),
  error: text("error"),
  /** A generation run's failure to request publication (its recovery, generate-article.ts): that run's job id. */
  generationRun: text("generation_run"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("publish_logs_dispatch_uidx").on(table.dispatchId).where(sql`${table.dispatchId} is not null and ${table.status} = 'published'`),
]);

export const gscMetrics = pgTable(
  "gsc_metrics",
  {
    id: pk(),
    websiteId: websiteId(),
    pageUrl: text("page_url"),
    query: text("query"),
    clicks: integer("clicks").default(0).notNull(),
    impressions: integer("impressions").default(0).notNull(),
    ctr: real("ctr"),
    position: real("position"),
    date: date("date").notNull(),
  },
  (table) => [
    index("gsc_metrics_website_date_idx").on(table.websiteId, table.date),
    /**
     * Imports re-fetch overlapping date ranges — Search Console revises the
     * last few days as data settles — so the same row arrives repeatedly.
     * Without this the upsert has no conflict target and every import
     * duplicates the window, silently inflating every total.
     */
    uniqueIndex("gsc_metrics_unique_idx").on(
      table.websiteId,
      table.date,
      table.pageUrl,
      table.query,
    ),
  ],
);

/**
 * Search Console clicks per page per day, from Google's PAGE report.
 *
 * gsc_metrics is broken down by page AND search term, and Google leaves rare
 * and private searches out of any report that includes the search term - so a
 * page's clicks added up from it came out far too low, and unevenly so. Losing
 * Traffic judged pages on those numbers. This is the same data grouped by page
 * only, which Google reports in full.
 */
export const gscPageMetrics = pgTable(
  "gsc_page_metrics",
  {
    id: pk(),
    websiteId: websiteId(),
    date: date("date").notNull(),
    pageUrl: text("page_url").notNull(),
    clicks: integer("clicks").default(0).notNull(),
    impressions: integer("impressions").default(0).notNull(),
    /** Google's impression-weighted average position for that page and day. */
    position: real("position"),
  },
  (table) => [
    uniqueIndex("gsc_page_metrics_unique_idx").on(
      table.websiteId,
      table.date,
      table.pageUrl,
    ),
  ],
);

export const gaMetrics = pgTable(
  "ga_metrics",
  {
    id: pk(),
    websiteId: websiteId(),
    pageUrl: text("page_url"),
    sessions: integer("sessions").default(0).notNull(),
    users: integer("users").default(0).notNull(),
    engagementRate: real("engagement_rate"),
    conversions: integer("conversions").default(0).notNull(),
    date: date("date").notNull(),
  },
  (table) => [
    index("ga_metrics_website_date_idx").on(table.websiteId, table.date),
    // Same reasoning as gsc_metrics: re-imported ranges must update in place.
    uniqueIndex("ga_metrics_unique_idx").on(
      table.websiteId,
      table.date,
      table.pageUrl,
    ),
  ],
);

/**
 * A question we ask an AI assistant on the customer's behalf.
 *
 * Customers increasingly find a business by asking an assistant "who is the
 * best dentist in Utrecht" rather than by searching. That answer is not a
 * ranking anyone can look up: no API reports whether a brand gets mentioned, so
 * the only honest way to measure it is to ask the question and read the reply.
 *
 * Prompts are stored rather than regenerated per run because changing the
 * question changes the answer, which would make a trend meaningless.
 */
/**
 * One row per website per day: the site-wide totals Google reports.
 *
 * WHY THIS EXISTS BESIDE gsc_metrics AND ga_metrics. Those hold the breakdown -
 * clicks by page and search term, sessions by page - and adding them up gives
 * the wrong total in both directions:
 *
 *  - Search Console leaves rare and private searches out of any report broken
 *    down by query, so summing gsc_metrics UNDERCOUNTS. imagestudio.com showed
 *    131 clicks where Search Console itself showed about 300 for the month.
 *  - GA4 counts a session once for every page it viewed when the report is
 *    broken down by page, so summing ga_metrics OVERCOUNTS sessions and users.
 *
 * Headline numbers read from here; the breakdown tables still feed "what
 * people searched", top pages and Losing Traffic.
 *
 * The two halves are written by separate import steps, so each is nullable: a
 * site with only Search Console connected has null GA columns, which is "not
 * connected", not "zero visits".
 */
export const siteDailyMetrics = pgTable(
  "site_daily_metrics",
  {
    id: pk(),
    websiteId: websiteId(),
    date: date("date").notNull(),
    gscClicks: integer("gsc_clicks"),
    gscImpressions: integer("gsc_impressions"),
    /** Google's own impression-weighted average position for the day. */
    gscPosition: real("gsc_position"),
    gaSessions: integer("ga_sessions"),
    gaUsers: integer("ga_users"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("site_daily_metrics_unique_idx").on(table.websiteId, table.date),
  ],
);

/** One assistant's answer behind a geo_results row (geo_results.answers). */
export type GeoAnswerRecord = {
  engine: string;
  model: string;
  webSearch: boolean;
  language: string;
  region: string | null;
  mentioned: boolean;
  position: number | null;
};

export const geoPrompts = pgTable(
  "geo_prompts",
  {
    id: pk(),
    websiteId: websiteId(),
    /** The question, phrased as a customer would ask it. */
    prompt: text("prompt").notNull(),
    /** Set when we suggested it rather than the customer typing it. */
    isSuggested: boolean("is_suggested").default(false).notNull(),
    active: boolean("active").default(true).notNull(),
    /**
     * The language a suggested question was written in ("Ukrainian"): the
     * website's article language when it was written. Null for one the
     * customer typed, or a suggestion written before 2026-11-27 (always
     * English then). A suggestion in another language than the website's is
     * offered for regeneration (lib/geo/regenerate.ts).
     */
    language: text("language"),
    /** The market it was written for (websites.country at the time); null as above. */
    region: text("region"),
    ...timestamps,
  },
  (table) => [
    index("geo_prompts_website_idx").on(table.websiteId),
    // The same question twice would double its weight in the score.
    uniqueIndex("geo_prompts_website_prompt_key").on(
      table.websiteId,
      table.prompt,
    ),
  ],
);

/**
 * One assistant's answer to one prompt, at one moment.
 *
 * Append-only: a check is a measurement, and overwriting yesterday's would
 * destroy the trend that makes this worth paying for.
 *
 * `mentioned` is the headline, but `position` carries most of the value —
 * being named third is materially worse than first, and a brand sliding down
 * needs to know before it disappears entirely.
 */
export const geoResults = pgTable(
  "geo_results",
  {
    id: pk(),
    geoPromptId: uuid("geo_prompt_id")
      .notNull()
      .references(() => geoPrompts.id, { onDelete: "cascade" }),
    /** Denormalised so website-wide queries avoid a join on every read. */
    websiteId: websiteId(),
    /** Which assistant answered. */
    engine: text("engine").notNull(),
    mentioned: boolean("mentioned").default(false).notNull(),
    /** 1-based rank among the brands named; null when not mentioned. */
    position: integer("position"),
    /** True when the answer pointed at the customer's own domain. */
    cited: boolean("cited").default(false).notNull(),
    sourceUrl: text("source_url"),
    /** Every brand named, in order, for competitive context. */
    competitors: jsonb("competitors").$type<string[]>().default([]).notNull(),
    /** The sentence naming the brand, so the customer sees the evidence. */
    excerpt: text("excerpt"),
    /**
     * Since 2026-11-27 one row is one QUESTION in one check: every assistant
     * is asked it several times (lib/geo/engines.ts runsPerQuestion) and the
     * row keeps the share - "named in 2 of 3 answers". Null on older rows,
     * which were one answer each.
     */
    samples: integer("samples"),
    mentionCount: integer("mention_count"),
    /** Mean position credit over every answer, 0-1 (lib/geo/score.ts positionWeight): what the score is built from. */
    weight: real("weight"),
    /** Mean position over the answers that named the business; null when none did. */
    averagePosition: real("average_position"),
    /** Every answer behind the row: assistant, model, web search, language, region, named, position. */
    answers: jsonb("answers").$type<GeoAnswerRecord[]>(),
    checkedAt: timestamp("checked_at").defaultNow().notNull(),
  },
  (table) => [
    index("geo_results_website_idx").on(table.websiteId, table.checkedAt),
    index("geo_results_prompt_idx").on(table.geoPromptId, table.checkedAt),
  ],
);

export const geoPromptsRelations = relations(geoPrompts, ({ one, many }) => ({
  website: one(websites, {
    fields: [geoPrompts.websiteId],
    references: [websites.id],
  }),
  results: many(geoResults),
}));

export const geoResultsRelations = relations(geoResults, ({ one }) => ({
  prompt: one(geoPrompts, {
    fields: [geoResults.geoPromptId],
    references: [geoPrompts.id],
  }),
}));

/* ------------------------------------------------------------------------- */
/* Backlink network                                                           */
/* ------------------------------------------------------------------------- */

export const networkSites = pgTable("network_sites", {
  id: pk(),
  websiteId: uuid("website_id")
    .notNull()
    .unique()
    .references(() => websites.id, { onDelete: "cascade" }),
  niche: text("niche"),
  language: text("language"),
  country: text("country"),
  authority: integer("authority"),
  /**
   * The owner's minimum for sites that link TO this website, on the scale of
   * the platform's authority metric (lib/authority/metric.ts - DataForSEO
   * Rank, 0-100). Null: no preference. The admin placement workflow enforces
   * it (lib/backlinks/managed.ts); a host whose metric is unknown cannot
   * satisfy a minimum.
   */
  minSourceRank: integer("min_source_rank"),
  acceptingLinks: boolean("accepting_links").default(true).notNull(),
  monthlyCap: integer("monthly_cap").default(0).notNull(),
  linksGiven: integer("links_given").default(0).notNull(),
  linksReceived: integer("links_received").default(0).notNull(),
  ...timestamps,
});

export const creditLedger = pgTable(
  "credit_ledger",
  {
    id: pk(),
    organizationId: organizationId(),
    type: text("type").notNull(),
    /** Signed: positive for credits earned or purchased, negative for spent. */
    amount: integer("amount").notNull(),
    referenceId: text("reference_id"),
    note: text("note"),
    /**
     * Stable id of the business operation this movement belongs to, e.g.
     * "purchase:<purchaseId>" or "placement:<id>:charge". Unique, so a
     * retried or concurrent delivery writes the movement once. Null for
     * rows written before it existed and for admin adjustments.
     */
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("credit_ledger_org_idx").on(table.organizationId),
    uniqueIndex("credit_ledger_idempotency_uidx")
      .on(table.idempotencyKey)
      .where(sql`${table.idempotencyKey} is not null`),
    /*
      One plan grant per workspace per billing month, enforced by the
      database. grantMonthlyCredits used to check for the month's row and then
      insert it, so two page loads at the same moment could both see "not yet"
      and grant the month's credits twice.
    */
    uniqueIndex("credit_ledger_plan_grant_unique_idx")
      .on(table.organizationId, table.referenceId)
      .where(sql`${table.type} = 'plan_grant'`),
  ],
);

/**
 * What credits buy, set by an administrator (Admin -> Credits; client,
 * 2026-10-26: "a credit system ... you can purchase separately and spend for
 * almost everything on the website").
 *
 * One row per setting: "daily_free" (credits a paying workspace is given on
 * each day it uses RepGet, lib/credits/daily.ts) and "price:<action>" (what
 * one action costs, see lib/credits/prices.ts). A missing row means the
 * default in code, which is 0 for everything - nothing costs credits until
 * an administrator says so.
 */
export const creditSettings = pgTable(
  "credit_settings",
  {
    key: text("key").primaryKey(),
    value: integer("value").notNull(),
    /** The administrator's email. */
    updatedBy: text("updated_by"),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [check("credit_settings_value_check", sql`${table.value} >= 0`)],
);

/**
 * Every time credits were spent on something (lib/credits/spend.ts): an
 * action, or a service bought with credits. The money itself is the
 * credit_ledger "spend" row (reference_id = this id); this row says what it
 * paid for, makes a retried request charge once, and lets a failed action
 * be refunded exactly once.
 */
export const creditSpends = pgTable(
  "credit_spends",
  {
    id: pk(),
    organizationId: organizationId(),
    /** The website the action was for; null for workspace-wide actions. */
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "set null" }),
    /** A key of CREDIT_ACTIONS (lib/credits/prices.ts), or "addon:<slug>" for a service bought with credits. */
    action: text("action").notNull(),
    /**
     * The caller's stable id for this one action, e.g. "audit:<reservation>".
     * Unique, so a retried request is charged once.
     */
    idempotencyKey: text("idempotency_key").notNull(),
    /** The price at the time. */
    credits: integer("credits").notNull(),
    refundedAt: timestamp("refunded_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("credit_spends_idempotency_uidx").on(table.idempotencyKey),
    index("credit_spends_org_created_idx").on(table.organizationId, table.createdAt),
    check("credit_spends_credits_check", sql`${table.credits} > 0`),
  ],
);

export const backlinkRequests = pgTable("backlink_requests", {
  id: pk(),
  websiteId: websiteId(),
  targetUrl: text("target_url").notNull(),
  anchorHint: text("anchor_hint"),
  status: text("status").default("pending").notNull(),
  creditsReserved: integer("credits_reserved").default(0).notNull(),
  ...timestamps,
});

export const placements = pgTable("placements", {
  id: pk(),
  requestId: uuid("request_id")
    .notNull()
    .references(() => backlinkRequests.id, { onDelete: "cascade" }),
  hostWebsiteId: uuid("host_website_id").references(() => websites.id, {
    onDelete: "set null",
  }),
  articleId: uuid("article_id").references(() => articles.id, {
    onDelete: "set null",
  }),
  liveUrl: text("live_url"),
  anchor: text("anchor"),
  credits: integer("credits").default(0).notNull(),
  /**
   * pending   - matched to a host, waiting for an article.
   * drafted   - the link is in a generated article that is not live yet.
   * published - the article is live at liveUrl; the link is not yet seen.
   * live      - the link was seen at liveUrl; credits moved.
   * removed   - a live link repeatedly missing; credits returned.
   * unverified- published, but the link was never seen; nothing charged.
   * See lib/backlinks/placements.ts.
   */
  status: text("status").default("pending").notNull(),
  /**
   * Placed by an administrator in the managed Partner Network, rather than by
   * automatic matching. Same lifecycle and credits; see lib/backlinks/managed.ts.
   */
  managed: boolean("managed").default(false).notNull(),
  /** The administrator who placed it (email), for managed placements. */
  createdBy: text("created_by"),
  /** Why this host, target and amount - written by the administrator. */
  reason: text("reason"),
  lastVerifiedAt: timestamp("last_verified_at"),
  /**
   * When the beneficiary last asked for an early re-check. Rate-limits the
   * request (lib/reporting/recheck.ts); it never moves credits by itself.
   */
  recheckRequestedAt: timestamp("recheck_requested_at"),
  publishedAt: timestamp("published_at"),
  liveAt: timestamp("live_at"),
  removedAt: timestamp("removed_at"),
  /*
    Backlink matching v2 (migration 0120, lib/backlinks/v2): where and why a
    v2 link was placed, and what the monthly re-check found. Null on every
    placement made without it.
  */
  /** Which paragraph (0-based, among the article's p and li elements) carries the link. */
  paragraphIndex: integer("paragraph_index"),
  /** branded | partial | exact | natural - see lib/backlinks/v2/anchors.ts. */
  anchorKind: text("anchor_kind"),
  /** The v2 match score (0-1) when it was placed. */
  matchScore: real("match_score"),
  /** The six component scores and the reasons shown to the administrator. */
  matchBreakdown: jsonb("match_breakdown"),
  /** The monthly re-check found the link gone from a page that answered (lib/backlinks/v2/recheck.ts). Nothing refunded by this. */
  removedDetectedAt: timestamp("removed_detected_at"),
  /** A replacement link was queued for an administrator. */
  replacementQueuedAt: timestamp("replacement_queued_at"),
  /** The placement that replaced this one. */
  replacedByPlacementId: uuid("replaced_by_placement_id").references((): AnyPgColumn => placements.id, { onDelete: "set null" }),
  ...timestamps,
}, (table) => [
  index("placements_replacement_queue_idx")
    .on(table.replacementQueuedAt)
    .where(sql`${table.replacementQueuedAt} is not null and ${table.replacedByPlacementId} is null`),
  check("placements_anchor_kind_check", sql`${table.anchorKind} is null or ${table.anchorKind} in ('branded', 'partial', 'exact', 'natural')`),
]);

/**
 * Pages on a website its owner wants backlinks to, in priority order.
 *
 * PREFERENCES, not orders: the RepGet team reads these when placing links
 * (lib/backlinks/managed.ts). Nothing here reserves credits or starts
 * matching - that happens only when an administrator commits a placement.
 */
export const backlinkTargets = pgTable(
  "backlink_targets",
  {
    id: pk(),
    websiteId: websiteId(),
    /** A page on this website, verified to exist when it was added. */
    url: text("url").notNull(),
    /** What the page is, in the owner's words. */
    note: text("note"),
    /** high | medium | low. */
    priority: text("priority").default("medium").notNull(),
    /** Order within the list, lowest first. */
    position: integer("position").default(0).notNull(),
    ...timestamps,
  },
  (table) => [uniqueIndex("backlink_targets_site_url_uidx").on(table.websiteId, table.url)],
);

export const linkChecks = pgTable("link_checks", {
  id: pk(),
  placementId: uuid("placement_id")
    .notNull()
    .references(() => placements.id, { onDelete: "cascade" }),
  alive: boolean("alive").default(false).notNull(),
  httpStatus: integer("http_status"),
  /**
   * alive | missing | error. Only "missing" - the page answered and the link
   * was not on it - counts toward removal; an outage ("error") does not.
   * Null on rows written before the distinction existed.
   */
  outcome: text("outcome"),
  /**
   * The rel attribute of the matching link as found on the live page
   * ("noopener nofollow", "" for none). Null when no link was found or the
   * row predates it - unknown, not "followed".
   */
  rel: text("rel"),
  /** Why an "error" check failed (timeout, DNS), trimmed. No page content. */
  error: text("error"),
  checkedAt: timestamp("checked_at").defaultNow().notNull(),
});

/* ------------------------------------------------------------------------- */
/* Authority metrics and value estimates                                       */
/* ------------------------------------------------------------------------- */

/**
 * One provider metric for one domain, as last collected.
 *
 * A FACT ABOUT A PUBLIC DOMAIN, not about a tenant - like provider_cache it
 * is shared, so a domain linked from ten websites costs one lookup. What is
 * stored is exactly what the provider said and when: its metric name and
 * native scale travel with the value, so a DataForSEO Rank is never shown as
 * another company's score. Missing data stays missing: `value` is null until
 * a lookup succeeds, and `status` says why.
 *
 * status: pending (queued, never collected) | ok | no_data (the provider
 * knows no backlinks for the domain) | no_access (the account lacks the API,
 * e.g. DataForSEO 40204) | error (temporary; retried later).
 */
export const domainMetrics = pgTable(
  "domain_metrics",
  {
    id: pk(),
    domain: text("domain").notNull(),
    provider: text("provider").notNull(),
    metric: text("metric").notNull(),
    /** The top of the provider's scale for this value, e.g. 100. */
    scaleMax: integer("scale_max").notNull(),
    value: integer("value"),
    status: text("status").default("pending").notNull(),
    error: text("error"),
    /** When the provider's value was obtained. Null until one is. */
    observedAt: timestamp("observed_at"),
    /** Last collection attempt, successful or not. */
    attemptedAt: timestamp("attempted_at"),
    attempts: integer("attempts").default(0).notNull(),
    /** Not collected again before this. */
    nextAttemptAt: timestamp("next_attempt_at").defaultNow().notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("domain_metrics_domain_metric_uidx").on(table.domain, table.provider, table.metric),
    index("domain_metrics_due_idx").on(table.nextAttemptAt),
  ],
);

/**
 * How RepGet estimates the equivalent value of traffic and backlinks.
 *
 * VERSIONED and append-only: a figure on a report can always be traced to
 * the policy that produced it, and changing the rates is a new row, not an
 * edit that silently rewrites every past number. The policy in force is the
 * newest whose effectiveFrom has passed. No row: no estimate is shown
 * ("Estimate not configured") - RepGet never invents market prices.
 */
export const valuationPolicies = pgTable(
  "valuation_policies",
  {
    id: pk(),
    version: integer("version").notNull(),
    /** ISO 4217, e.g. "USD". Every rate below is in this currency. */
    currency: text("currency").notNull(),
    /**
     * keyword_cpc: each generated article's Search Console clicks times the
     *   cost per click of the keyword it targets (DataForSEO reports USD, so
     *   only a USD policy can use it);
     * fixed: those clicks times fixedClickRate;
     * none: traffic is not valued.
     */
    clickValueMode: text("click_value_mode").default("none").notNull(),
    fixedClickRate: numeric("fixed_click_rate", { precision: 10, scale: 2 }),
    /**
     * Value of ONE verified received backlink, by source authority band:
     * [{ "minRank": 0-100 | null, "value": number }]. The band with the
     * highest minRank at or below the source's rank applies; minRank null is
     * the rate for a source whose rank is unknown. Empty: not valued.
     */
    backlinkRates: jsonb("backlink_rates").default([]).notNull(),
    /** Where the rates come from, in words. Required. */
    sources: text("sources").notNull(),
    notes: text("notes"),
    effectiveFrom: timestamp("effective_from").notNull(),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("valuation_policies_version_uidx").on(table.version)],
);

/* ------------------------------------------------------------------------- */
/* Publication control                                                         */
/* ------------------------------------------------------------------------- */

/**
 * Operator switches that every publishing path reads at dispatch time.
 *
 *   publication_freeze - when enabled, NOTHING is sent to a customer's site:
 *     direct publishing, the plugin feed, scheduled and queued jobs all hold
 *     at their dispatch boundary. For incidents and for rollback.
 *   managed_review     - when enabled, new drafts on Partner Network websites
 *     enter the RepGet team's review. Off until an operator enables it once a
 *     deploy has completed, so no article is held for review while an older
 *     build that ignores the review gate may still be running.
 *
 * A missing row means disabled.
 */
export const platformControls = pgTable("platform_controls", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").default(false).notNull(),
  reason: text("reason"),
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * One attempt to send one revision of an article to a customer's site.
 *
 * THE DISPATCH BOUNDARY (lib/publishing/dispatch.ts). Every external send -
 * each direct-publish attempt, each plugin hand-over - first claims a row
 * here, in the transaction that locks the article and re-checks the review
 * gate, the exact revision, the schedule and the freeze. From that commit
 * the revision is IN FLIGHT: it may reach the site and can no longer be
 * recalled, so edits and review changes are refused until the outcome is
 * recorded. At most one in-flight row per article, enforced by the database.
 *
 * status: in_flight -> sent | failed (the site provably refused; nothing
 * created) | uncertain (a direct send with no answer: the post may exist; it
 * is resolved only by finding the post by its marker or by an audited
 * decision) | expired (a plugin hand-over whose lease ran out unacknowledged;
 * it may still be acknowledged - "abandoned" in rows before 0045) | released
 * (an operator released an unacknowledged legacy-plugin hand-over).
 * A lease running out is NOT completion: expired and uncertain rows are
 * outstanding until settled.
 */
export const publicationDispatches = pgTable(
  "publication_dispatches",
  {
    id: pk(),
    articleId: uuid("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    websiteId: websiteId(),
    /** direct | plugin */
    channel: text("channel").notNull(),
    /** Why it was sent: manual | automatic | first_article | approval | connection | plugin. */
    trigger: text("trigger").notNull(),
    /** reviewHash() of the revision sent (lib/articles/review.ts). */
    revisionHash: text("revision_hash").notNull(),
    /** publish | draft, as requested. */
    requestedStatus: text("requested_status").notNull(),
    status: text("status").default("in_flight").notNull(),
    /** The job run or request that owns it. */
    owner: text("owner"),
    /**
     * direct | plugin_v2 (the plugin echoes this dispatch's id) |
     * plugin_legacy (plugins before 1.6.0: correlated by article, and only
     * one revision may be outstanding at a time).
     */
    protocol: text("protocol"),
    /** The direct integration the request went to. Reconciliation uses it, not whatever is connected later. */
    integrationId: uuid("integration_id"),
    /**
     * What was sent, captured before sending: title, slug, requested status,
     * content hash and the ownership marker. Reconciling an old dispatch reads
     * this, never the article's current (mutable) fields.
     */
    requestSnapshot: jsonb("request_snapshot"),
    remoteId: text("remote_id"),
    remoteUrl: text("remote_url"),
    /** The post status the CMS reported for this delivery. */
    remoteStatus: text("remote_status"),
    /** Settled after a newer dispatch of the article existed: history, not current delivery. */
    late: boolean("late").default(false).notNull(),
    /** Ownership lookups run for an uncertain send, the last one, and what it found. */
    lookupAttempts: integer("lookup_attempts").default(0).notNull(),
    lastLookupAt: timestamp("last_lookup_at"),
    /** none | found | ambiguous | error */
    lookupResult: text("lookup_result"),
    /** An explicit, audited decision by a person (who, when, why). */
    reconciledBy: text("reconciled_by"),
    reconciledAt: timestamp("reconciled_at"),
    reconcileNote: text("reconcile_note"),
    error: text("error"),
    claimedAt: timestamp("claimed_at").defaultNow().notNull(),
    completedAt: timestamp("completed_at"),
  },
  (table) => [
    index("publication_dispatches_article_idx").on(table.articleId, table.claimedAt),
    uniqueIndex("publication_dispatches_in_flight_uidx")
      .on(table.articleId)
      .where(sql`${table.status} = 'in_flight'`),
  ],
);

/* ------------------------------------------------------------------------- */
/* Infrastructure                                                             */
/* ------------------------------------------------------------------------- */

export const providerCache = pgTable(
  "provider_cache",
  {
    id: pk(),
    provider: text("provider").notNull(),
    endpoint: text("endpoint").notNull(),
    paramsHash: text("params_hash").notNull(),
    response: jsonb("response"),
    expiresAt: timestamp("expires_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("provider_cache_params_hash_idx").on(table.paramsHash),
  ],
);

/**
 * Spend reservations: how many paid calls one key has claimed in one window.
 *
 * Taken BEFORE the paid call, in one atomic upsert, so simultaneous requests
 * cannot all read "under the limit" and then all spend — which counting
 * usage_events cannot prevent, because those are written after the call
 * finishes. See lib/billing/spend-quota.ts.
 *
 * Keys are opaque strings ("public-meta:global", "article-rewrite:<site>");
 * nothing here is tenant data, and anonymous callers appear only as a hash.
 */
export const spendQuotas = pgTable(
  "spend_quotas",
  {
    id: pk(),
    key: text("key").notNull(),
    windowStart: timestamp("window_start").notNull(),
    used: integer("used").default(0).notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("spend_quotas_key_window_key").on(table.key, table.windowStart),
    index("spend_quotas_window_idx").on(table.windowStart),
  ],
);

/**
 * One row per spend reservation: capacity for a paid call, taken before it.
 *
 * Supersedes spend_quotas, whose shared counter let a repeated release hand
 * back somebody else's slot. Each row moves reserved → consumed | released
 * through guarded updates; see lib/billing/spend-quota.ts.
 *
 * A LEDGER: no foreign keys, so deleting an article or a website does not
 * give its allowance back.
 */
export const spendReservations = pgTable(
  "spend_reservations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull(),
    operation: text("operation").notNull(),
    /** The organization that pays: the website's owner. */
    organizationId: text("organization_id"),
    websiteId: uuid("website_id"),
    /** reserved | consumed | released */
    state: text("state").default("reserved").notNull(),
    /** The rule it was admitted under, so a late job can re-check it. */
    limitValue: integer("limit_value").notNull(),
    windowSeconds: integer("window_seconds"),
    windowSince: timestamp("window_since"),
    /** When the capacity was taken; window counting uses this. */
    countedAt: timestamp("counted_at").defaultNow().notNull(),
    /** paid | ambiguous | legacy, set on consume */
    spendOutcome: text("spend_outcome"),
    consumedAt: timestamp("consumed_at"),
    releasedAt: timestamp("released_at"),
    releaseReason: text("release_reason"),
    /**
     * Set, durably, BEFORE the paid call is made. From then on the
     * reservation can never be released: the provider may have billed even
     * if the process dies, the consume write fails or the job fails later.
     * `spendToken` identifies the attempt that set it, so only that attempt
     * may clear it again on a provable refusal.
     */
    spendStartedAt: timestamp("spend_started_at"),
    spendToken: uuid("spend_token"),
    /** What was paid for, e.g. the article id. Makes the baseline idempotent. */
    subjectId: text("subject_id"),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("spend_reservations_key_counted_idx").on(table.key, table.countedAt),
    index("spend_reservations_state_created_idx").on(table.state, table.createdAt),
    /** One reservation per operation and subject: one baseline row per article. */
    uniqueIndex("spend_reservations_subject_uidx")
      .on(table.operation, table.key, table.subjectId)
      .where(sql`${table.subjectId} is not null`),
  ],
);

/** An expiring single-holder lease, released only by its holder. */
export const operationLeases = pgTable("operation_leases", {
  key: text("key").primaryKey(),
  holder: uuid("holder").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  acquiredAt: timestamp("acquired_at").defaultNow().notNull(),
});

/**
 * Background jobs we have promised to run: a transactional outbox.
 *
 * Written in the SAME transaction as the business change that needs the job
 * (an article queued, a website added), so the two commit together or not
 * at all. Delivery to Inngest happens after commit and is retried with
 * backoff until Inngest accepts it, by the request itself and by the
 * job-outbox cron - a queue outage delays work instead of stranding it.
 * `eventId` is also the Inngest event id, so a delivery repeated after a
 * lost acknowledgement is de-duplicated there. See lib/jobs/outbox.ts.
 */
export const jobOutbox = pgTable(
  "job_outbox",
  {
    id: pk(),
    /** Stable: the Inngest event id. */
    eventId: text("event_id").notNull(),
    name: text("name").notNull(),
    data: jsonb("data").notNull(),
    /** pending | sent | failed */
    status: text("status").default("pending").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    nextAttemptAt: timestamp("next_attempt_at").defaultNow().notNull(),
    /** Held while one worker is sending. */
    claimToken: uuid("claim_token"),
    claimedUntil: timestamp("claimed_until"),
    lastError: text("last_error"),
    sentAt: timestamp("sent_at"),
    failedAt: timestamp("failed_at"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("job_outbox_event_uidx").on(table.eventId),
    index("job_outbox_due_idx").on(table.status, table.nextAttemptAt),
  ],
);

/**
 * Something finished, or failed, while the customer was not looking.
 *
 * Article generation, audits and keyword research all run as background jobs
 * taking minutes. Until now the only signal was a toast, which exists solely
 * while the tab is open — so someone who starts a job and closes the tab never
 * learns it finished, and worse, never learns it failed.
 *
 * Scoped to the ORGANISATION rather than the user, because the work belongs to
 * the workspace: when a colleague generates an article, everyone sharing that
 * workspace should see it. `userId` records who triggered it, for attribution
 * in the text, not for filtering.
 */
export const notifications = pgTable(
  "notifications",
  {
    id: pk(),
    organizationId: organizationId(),
    userId: userId(),
    /** Machine-readable kind, e.g. "article.ready" | "audit.failed". */
    type: text("type").notNull(),
    /** One line, written for the customer rather than for a log. */
    title: text("title").notNull(),
    /** Optional detail. A failure says what to do next. */
    body: text("body"),
    /** Where clicking goes. Relative, always inside the app. */
    href: text("href"),
    /** Null until read; the timestamp doubles as the read flag. */
    readAt: timestamp("read_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    /**
     * Every read is "this org, newest first", and the badge filters on
     * read_at. One index serves both.
     */
    index("notifications_org_idx").on(
      table.organizationId,
      table.readAt,
      table.createdAt,
    ),
  ],
);

/* ------------------------------------------------------------------------- */
/* Relations (only the joins actually used)                                   */
/* ------------------------------------------------------------------------- */

export const organizationAppRelations = relations(organization, ({ many }) => ({
  websites: many(websites),
}));

export const websitesRelations = relations(websites, ({ one, many }) => ({
  organization: one(organization, {
    fields: [websites.organizationId],
    references: [organization.id],
  }),
  pages: many(pages),
  keywords: many(keywords),
  articles: many(articles),
  integrations: many(integrations),
}));

export const pagesRelations = relations(pages, ({ one }) => ({
  website: one(websites, {
    fields: [pages.websiteId],
    references: [websites.id],
  }),
}));

export const clustersRelations = relations(clusters, ({ one, many }) => ({
  website: one(websites, {
    fields: [clusters.websiteId],
    references: [websites.id],
  }),
  keywords: many(keywords),
}));

export const keywordsRelations = relations(keywords, ({ one }) => ({
  website: one(websites, {
    fields: [keywords.websiteId],
    references: [websites.id],
  }),
  cluster: one(clusters, {
    fields: [keywords.clusterId],
    references: [clusters.id],
  }),
}));

export const articlesRelations = relations(articles, ({ one, many }) => ({
  website: one(websites, {
    fields: [articles.websiteId],
    references: [websites.id],
  }),
  versions: many(articleVersions),
  publishLogs: many(publishLogs),
}));

export const articleVersionsRelations = relations(
  articleVersions,
  ({ one }) => ({
    article: one(articles, {
      fields: [articleVersions.articleId],
      references: [articles.id],
    }),
  }),
);

export const publishLogsRelations = relations(publishLogs, ({ one }) => ({
  article: one(articles, {
    fields: [publishLogs.articleId],
    references: [articles.id],
  }),
  integration: one(integrations, {
    fields: [publishLogs.integrationId],
    references: [integrations.id],
  }),
}));

export const integrationsRelations = relations(integrations, ({ one }) => ({
  website: one(websites, {
    fields: [integrations.websiteId],
    references: [websites.id],
  }),
}));

/* ------------------------------------------------------------------------- */
/* Referrals                                                                  */
/* ------------------------------------------------------------------------- */

/**
 * A workspace's referral code.
 *
 * One per organisation, created on demand rather than for everyone up front:
 * most customers never refer anyone, and a table of unused codes is noise.
 *
 * Rewards are paid as ACCOUNT CREDIT, not cash. Cash payouts mean tax
 * reporting, a payout rail, and a fraud surface where a stolen card buys a
 * subscription that pays out real money before the chargeback lands. Credit
 * costs us margin instead of cash, cannot be withdrawn, and is worthless to a
 * fraudster — while still being worth something real to a genuine customer.
 */
export const referralCodes = pgTable(
  "referral_codes",
  {
    id: pk(),
    organizationId: organizationId(),
    /** The shareable code. Short, unambiguous, case-insensitive on lookup. */
    code: text("code").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    // One code per workspace, and no two workspaces share a code.
    uniqueIndex("referral_codes_org_key").on(table.organizationId),
    uniqueIndex("referral_codes_code_key").on(table.code),
  ],
);

/**
 * One referred signup.
 *
 * Created when someone signs up with a code, and only becomes payable once
 * that workspace actually pays for something. Rewarding a signup would pay for
 * throwaway accounts; rewarding a payment cannot be gamed without a real card
 * charge, which is the point.
 *
 * `status` moves pending -> rewarded, or pending -> rejected. Rows are never
 * deleted: a referral that was declined should stay auditable, because the
 * question "why did I not get paid for this" needs an answer.
 */
export const referrals = pgTable(
  "referrals",
  {
    id: pk(),
    /** Who gets the reward. */
    referrerOrgId: text("referrer_org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** Who signed up. */
    referredOrgId: text("referred_org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** "pending" | "rewarded" | "rejected". */
    status: text("status").default("pending").notNull(),
    /** Why a referral was rejected, for the referrer and for support. */
    rejectedReason: text("rejected_reason"),
    /** Credits awarded, once paid. */
    rewardCredits: integer("reward_credits"),
    rewardedAt: timestamp("rewarded_at"),
    ...timestamps,
  },
  (table) => [
    /**
     * A workspace can only ever be referred once. Without this, cancelling and
     * resubscribing would pay the referrer repeatedly for one customer.
     */
    uniqueIndex("referrals_referred_key").on(table.referredOrgId),
    index("referrals_referrer_idx").on(table.referrerOrgId, table.status),
  ],
);

/**
 * Earn Credits (client, 2026-11-02): a customer's claim for one of the extra
 * ways to earn - a story, a post about RepGet, a tutorial, an improvement.
 *
 * Nothing is credited on submission. An administrator reads the link or
 * text and approves (credits added, in the same transaction, with an
 * idempotency key) or declines with a reason. Each way pays once per
 * workspace: the partial unique index allows one open-or-approved claim per
 * kind, so a declined claim can be sent again but an approved one cannot be
 * repeated. Rows are kept for the audit trail.
 *
 * `status`: pending -> approved | declined.
 */
export const earnSubmissions = pgTable(
  "earn_submissions",
  {
    id: pk(),
    organizationId: organizationId(),
    /** Who sent it. */
    userId: userId(),
    /** "story" | "post" | "tutorial" | "feedback" (lib/earn/ways.ts). */
    kind: text("kind").notNull(),
    /** The public link to the post, story or tutorial; null for an idea sent as text. */
    link: text("link"),
    /** What the customer wrote. */
    message: text("message").notNull(),
    status: text("status").default("pending").notNull(),
    /** The reward at the time of submission, so a later price change does not alter a promise. */
    rewardCredits: integer("reward_credits").notNull(),
    /** The administrator's email. */
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at"),
    /** Shown to the customer when declined. */
    reviewNote: text("review_note"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("earn_submissions_once_key")
      .on(table.organizationId, table.kind)
      .where(sql`${table.status} in ('pending', 'approved')`),
    index("earn_submissions_status_idx").on(table.status, table.createdAt),
  ],
);

export const referralCodesRelations = relations(referralCodes, ({ one }) => ({
  organization: one(organization, {
    fields: [referralCodes.organizationId],
    references: [organization.id],
  }),
}));

/* ------------------------------------------------------------------------- */
/* WordPress plugin                                                           */
/* ------------------------------------------------------------------------- */

/**
 * An Integration Key, pasted into our WordPress plugin.
 *
 * The existing WordPress connection asks the customer for a username and an
 * application password, which means finding a screen buried in WordPress admin
 * and understanding that an application password is not their login password.
 * The brief asks for the other direction: install the plugin, paste one key,
 * done.
 *
 * That inverts who holds credentials. Instead of us storing write access to
 * their site, THEY hold a key that identifies them to us, and the plugin pulls
 * articles rather than us pushing them. A leaked key can publish to one
 * website; it cannot read anything else, and revoking it is one row.
 *
 * Only a HASH is stored. The key is shown once at creation and never again —
 * if our database leaks, the keys in it are useless, which is the entire point
 * of hashing a credential we do not need to read back.
 */
export const integrationKeys = pgTable(
  "integration_keys",
  {
    id: pk(),
    websiteId: websiteId(),
    /** SHA-256 of the key. The key itself is never stored. */
    keyHash: text("key_hash").notNull(),
    /** First characters, so the customer can tell two keys apart. */
    keyPrefix: text("key_prefix").notNull(),
    /** Free-text label, e.g. which site it was installed on. */
    label: text("label"),
    /** Set on first successful use, so an unused key is visible as unused. */
    lastUsedAt: timestamp("last_used_at"),
    /** Reported by the plugin, for support: "6.4.3 / plugin 1.0.0". */
    siteInfo: text("site_info"),
    /**
     * The plugin's "check now" address on the customer's site (1.4.0+),
     * which RepGet calls so Publish publishes immediately. Only ever an
     * admin-ajax.php URL on the website's own domain; see lib/plugin/sync.ts.
     */
    syncUrl: text("sync_url"),
    /**
     * WHICH WordPress install the key belongs to, for Disconnect
     * (app/api/plugin/disconnect): the WordPress that asked a one-click
     * connect for it, or else the first check-now address reported with it.
     * Set once and never overwritten - unlike syncUrl, which follows whoever
     * reported last: a staging copy of the site reports the same key from its
     * own address, and must never become "the install". Any well-formed
     * admin-ajax.php address, on any host: it identifies, it is never called.
     */
    installUrl: text("install_url"),
    /** When installUrl was set, on the database clock. */
    installSince: timestamp("install_since"),
    /** The last time a DIFFERENT address reported this key: a copy of the site, or a move. */
    otherInstallAt: timestamp("other_install_at"),
    /** Null until revoked. Revoked keys are kept for the audit trail. */
    revokedAt: timestamp("revoked_at"),
    ...timestamps,
  },
  (table) => [
    // Every authenticated plugin request is a lookup by hash.
    uniqueIndex("integration_keys_hash_key").on(table.keyHash),
    index("integration_keys_website_idx").on(table.websiteId),
  ],
);

export const integrationKeysRelations = relations(
  integrationKeys,
  ({ one }) => ({
    website: one(websites, {
      fields: [integrationKeys.websiteId],
      references: [websites.id],
    }),
  }),
);

/**
 * One-click WordPress connection requests (plugin 1.7.0+): the handshake in
 * docs/wordpress-connect.md, which hands the plugin a key server to server so
 * nobody copies one. Short-lived; expired rows are deleted as new ones are
 * written (lib/plugin/connect.ts).
 */
export const pluginConnectRequests = pgTable(
  "plugin_connect_requests",
  {
    /** 32 random bytes, base64url: the only value that appears in RepGet URLs. */
    id: text("id").primaryKey(),
    /** "repget" (started from the Integrations card) or "wordpress" (started in the plugin). */
    origin: text("origin").notNull(),
    /** Known up front for "repget"; chosen on approval for "wordpress". */
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "cascade" }),
    createdByUserId: text("created_by_user_id"),
    createdSessionId: text("created_session_id"),
    /**
     * "repget" only: the key "Connect WordPress" made in the same press, for
     * plugin 1.6. Plugin 1.7 never uses it, so it is revoked when the
     * handshake issues the real key, and never counted against the cap.
     */
    linkKeyId: uuid("link_key_id").references(() => integrationKeys.id, { onDelete: "set null" }),
    /* Registered by the plugin, server to server (connect/start). */
    siteUrl: text("site_url"),
    siteHost: text("site_host"),
    returnUrl: text("return_url"),
    pluginState: text("plugin_state"),
    /** PKCE S256 challenge: base64url(sha256(verifier)); the verifier never leaves WordPress. */
    codeChallenge: text("code_challenge"),
    pluginVersion: text("plugin_version"),
    /**
     * Hash of the address that called start (the WordPress server): open
     * requests are capped per caller, since start needs no credentials.
     */
    callerHash: text("caller_hash"),
    /** The key the plugin held when it started, if valid: revoked once the new key verifies, if it belongs to another website. */
    presentedKeyId: uuid("presented_key_id").references(() => integrationKeys.id, { onDelete: "set null" }),
    /** The first RepGet session that opened the confirmation page. */
    viewerSessionId: text("viewer_session_id"),
    approvedByUserId: text("approved_by_user_id"),
    approvedAt: timestamp("approved_at"),
    /** SHA-256 of the one-time code; the code itself is never stored. */
    codeHash: text("code_hash"),
    codeExpiresAt: timestamp("code_expires_at"),
    consumedAt: timestamp("consumed_at"),
    issuedKeyId: uuid("issued_key_id").references(() => integrationKeys.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    expiresAt: timestamp("expires_at").notNull(),
  },
  (table) => [
    index("plugin_connect_requests_expires_idx").on(table.expiresAt),
    index("plugin_connect_requests_caller_idx").on(table.callerHash),
    index("plugin_connect_requests_issued_key_idx").on(table.issuedKeyId),
  ],
);

/* ------------------------------------------------------------------------- */
/* Add-ons                                                                    */
/* ------------------------------------------------------------------------- */

/**
 * A one-off purchase, separate from the subscription.
 *
 * Two kinds exist today: extra link credits, and services we deliver by hand
 * (the brief's "Top 250 live USA Local Citations"). They share a table because
 * they share everything that matters — a price, a Stripe product, and a record
 * that someone paid.
 *
 * Rows rather than constants because the prices are a commercial decision that
 * will change, and a price change should not need a deploy. `stripePriceId`
 * stays null until `npm run stripe:setup` creates the price, and checkout
 * refuses an add-on without one, so a half-configured add-on cannot take money.
 */
export const addons = pgTable(
  "addons",
  {
    id: pk(),
    /** Stable key used in code and Stripe metadata, e.g. "credits_50". */
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    description: text("description"),
    priceCents: integer("price_cents").notNull(),
    currency: text("currency").default("eur").notNull(),
    stripePriceId: text("stripe_price_id"),
    /**
     * Link credits granted on purchase, or 0 for a service we fulfil by hand.
     * The webhook reads this to decide whether anything is granted
     * automatically — a manual service must not silently do nothing.
     */
    creditsGranted: integer("credits_granted").default(0).notNull(),
    /** "credits" | "service" | "quote". Decides what happens after payment. */
    kind: text("kind").default("credits").notNull(),
    /**
     * What a service costs in credits (client, 2026-10-26: "everything can be
     * purchased by credits now ... All this will still exists but will be
     * possible to purchase and use with credits"). Only credit packs are paid
     * by card; a service is bought with credits (lib/addons/actions.ts
     * buyAddonWithCredits), and null means it is not for sale. For a quote it
     * is the guide figure shown as "from". Set in Admin -> Credits.
     */
    creditPrice: integer("credit_price"),
    sortOrder: integer("sort_order").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    ...timestamps,
  },
  (table) => [uniqueIndex("addons_slug_key").on(table.slug)],
);

/**
 * One completed add-on purchase.
 *
 * Written by the Stripe webhook, never by the checkout redirect: someone can
 * close the tab before the redirect loads, or visit the success URL by hand.
 * If it is not recorded here, it was not paid for.
 *
 * Kept even after fulfilment, because "what did I buy and when" needs an
 * answer, and a manual service needs somewhere to track that it was delivered.
 */
/**
 * A subscription payment, from either processor.
 *
 * The brief asks for an invoice page. Stripe customers already have one — the
 * customer portal lists every invoice with a PDF — but a PayPal subscriber has
 * nothing: PayPal offers no portal API we can open on their behalf, so their
 * only record lives inside their own PayPal account.
 *
 * Recording payments as they arrive gives both providers the same in-app
 * history. Stripe's own invoice PDF stays the authoritative document and is
 * linked when we have its URL; this table is the index, not a replacement for
 * it. Nothing is reconstructed after the fact — a row exists only because a
 * webhook told us the money moved.
 */
export const payments = pgTable(
  "payments",
  {
    id: pk(),
    organizationId: organizationId(),
    /** "stripe" | "paypal". */
    provider: text("provider").notNull(),
    /**
     * The processor's own id for this payment. Unique per provider, so a
     * replayed webhook updates rather than duplicating — the same guarantee
     * addon_purchases gets from its session id.
     */
    externalId: text("external_id").notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull(),
    /** "paid" | "failed" | "refunded". */
    status: text("status").notNull(),
    /** Stripe's hosted invoice or receipt, when the event carries one. */
    invoiceUrl: text("invoice_url"),
    /** What it was for, in the customer's terms. */
    description: text("description"),
    paidAt: timestamp("paid_at").defaultNow().notNull(),
    /**
     * The provider subscription this payment belongs to, as the provider
     * reported it (Stripe invoice parent, PayPal billing agreement). What a
     * refund-with-cancellation must cancel - never "the newest subscription
     * in the workspace". Null on rows recorded before it was kept.
     */
    providerSubscriptionId: text("provider_subscription_id"),
    /** Our row for that subscription, when it was recorded. */
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id, {
      onDelete: "set null",
    }),
    /**
     * Money sent back so far, cumulative, from payment_refunds (completed or
     * pending at the provider). `status` becomes "refunded" once all of it
     * went back; a partial refund leaves it "paid" and this says how much,
     * so a second partial refund can take only what remains. 0 on rows
     * refunded before it was kept: readers fall back to the audit entry.
     */
    refundedCents: integer("refunded_cents").default(0).notNull(),
    /**
     * What `external_id` is, where the prefix does not say: "paypal_sale" (a
     * subscription payment) or "paypal_capture" (an Orders purchase). Null on
     * older rows: a PayPal row then is a sale, the only kind there was.
     */
    providerObject: text("provider_object"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("payments_provider_external_uidx").on(
      table.provider,
      table.externalId,
    ),
    index("payments_org_paid_idx").on(table.organizationId, table.paidAt),
    index("payments_provider_subscription_idx").on(table.providerSubscriptionId),
    check(
      "payments_refunded_check",
      sql`${table.refundedCents} >= 0 and ${table.refundedCents} <= greatest(${table.amountCents}, 0)`,
    ),
  ],
);

/** One new-paying-workspace event, delivered independently of payment handling. */
export const paidAcquisitions = pgTable(
  "paid_acquisitions",
  {
    id: pk(),
    organizationId: organizationId(),
    paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "set null" }),
    checkoutId: uuid("checkout_id").references(() => billingCheckouts.id, { onDelete: "set null" }),
    /** Immutable checkout identity for retries; erased when consent is withdrawn. */
    visitor: jsonb("visitor"),
    /** Pin the destination: changing deployment configuration must not silently reattribute queued work. */
    measurementId: text("measurement_id"),
    /** pending | delivered | suppressed | legacy | expired */
    status: text("status").default("pending").notNull(),
    occurredAt: timestamp("occurred_at").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    nextAttemptAt: timestamp("next_attempt_at").defaultNow().notNull(),
    claimToken: uuid("claim_token"),
    claimedUntil: timestamp("claimed_until"),
    deliveredAt: timestamp("delivered_at"),
    /** Fixed internal reason/status only; never a provider URL or secret. */
    lastError: text("last_error"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("paid_acquisitions_org_uidx").on(table.organizationId),
    index("paid_acquisitions_due_idx").on(table.status, table.nextAttemptAt),
    check("paid_acquisitions_status_check", sql`${table.status} in ('pending', 'delivered', 'suppressed', 'legacy', 'expired')`),
    check("paid_acquisitions_attempts_check", sql`${table.attempts} >= 0`),
  ],
);

/**
 * The same new-paying-workspace event for Meta's Conversions API, as a
 * Purchase (lib/conversions/meta-purchases.ts): its own delivery state, so
 * neither destination's outage or settings hold up the other.
 */
export const metaPurchases = pgTable(
  "meta_purchases",
  {
    id: pk(),
    organizationId: organizationId(),
    paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "set null" }),
    checkoutId: uuid("checkout_id").references(() => billingCheckouts.id, { onDelete: "set null" }),
    /** The payer's Meta browser identity from their checkout, for retries; erased once decided or when consent is withdrawn. */
    visitor: jsonb("visitor"),
    /** Pin the destination pixel: a changed configuration must not send queued work elsewhere. */
    pixelId: text("pixel_id"),
    /** pending | delivered | suppressed | legacy | expired */
    status: text("status").default("pending").notNull(),
    occurredAt: timestamp("occurred_at").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    nextAttemptAt: timestamp("next_attempt_at").defaultNow().notNull(),
    claimToken: uuid("claim_token"),
    claimedUntil: timestamp("claimed_until"),
    deliveredAt: timestamp("delivered_at"),
    /** Fixed internal reason/status only; never a provider URL, token or response body. */
    lastError: text("last_error"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("meta_purchases_org_uidx").on(table.organizationId),
    index("meta_purchases_due_idx").on(table.status, table.nextAttemptAt),
    check("meta_purchases_status_check", sql`${table.status} in ('pending', 'delivered', 'suppressed', 'legacy', 'expired')`),
    check("meta_purchases_attempts_check", sql`${table.attempts} >= 0`),
  ],
);

/**
 * Every refund of a payment, one row per refund OPERATION, whoever made it:
 * the admin (source "admin") or the provider's dashboard, learned from its
 * webhook (source "provider").
 *
 * WHY A ROW BEFORE THE MONEY MOVES. A refund cannot be undone, and a provider
 * call can time out after it acted. The row is written first, under the
 * payment's row lock, with the operation key that is also the provider's
 * idempotency key; its amount counts against what remains refundable until
 * it is known to have failed. So two presses, a retry or a lost answer can
 * never send back more than was paid. `unknown` means the provider may have
 * acted: the same request is repeated with the same key to learn which.
 */
export const paymentRefunds = pgTable(
  "payment_refunds",
  {
    id: pk(),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "cascade" }),
    /**
     * Copied for reading without the join. The row goes with its payment
     * (cascade): payments go with their workspace, and a refund row must
     * never block that deletion.
     */
    organizationId: text("organization_id").notNull(),
    provider: text("provider").notNull(),
    /** The provider's refund id, once known. */
    providerRefundId: text("provider_refund_id"),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull(),
    /** requested | pending | completed | failed | unknown */
    status: text("status").notNull(),
    /** admin | provider */
    source: text("source").notNull(),
    /** Unique; the provider idempotency key for an admin refund. */
    operationKey: text("operation_key").notNull(),
    reason: text("reason"),
    /** The administrator's email, or "provider". */
    actor: text("actor").notNull(),
    /** The admin also asked for the subscription to be cancelled (a separate step, after the money). */
    cancelRequested: boolean("cancel_requested").default(false).notNull(),
    error: text("error"),
    completedAt: timestamp("completed_at"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("payment_refunds_operation_uidx").on(table.operationKey),
    uniqueIndex("payment_refunds_provider_uidx")
      .on(table.provider, table.providerRefundId)
      .where(sql`${table.providerRefundId} is not null`),
    index("payment_refunds_payment_idx").on(table.paymentId),
    check(
      "payment_refunds_status_check",
      sql`${table.status} in ('requested', 'pending', 'completed', 'failed', 'unknown')`,
    ),
    check("payment_refunds_source_check", sql`${table.source} in ('admin', 'provider')`),
    check("payment_refunds_amount_check", sql`${table.amountCents} > 0`),
  ],
);

export const addonPurchases = pgTable(
  "addon_purchases",
  {
    id: pk(),
    organizationId: organizationId(),
    addonId: uuid("addon_id")
      .notNull()
      .references(() => addons.id, { onDelete: "restrict" }),
    /**
     * Stripe checkout session id, for a purchase paid by card. Unique, so a
     * replayed webhook cannot double. Null for one paid with credits.
     */
    stripeSessionId: text("stripe_session_id"),
    /** The paypal_orders row, for a purchase paid with PayPal (review P4). Unique, for the same reason. */
    paypalOrderId: uuid("paypal_order_id"),
    /** What was actually charged, in case the price changes later. 0 when paid with credits. */
    pricePaidCents: integer("price_paid_cents").notNull(),
    /** Credits paid, for a service bought with credits (the credit_spends row is keyed "addon:<this id>"). */
    creditsPaid: integer("credits_paid"),
    currency: text("currency").notNull(),
    /** "paid" for credits; "paid" then "fulfilled" for a manual service. */
    status: text("status").default("paid").notNull(),
    fulfilledAt: timestamp("fulfilled_at"),
    ...timestamps,
  },
  (table) => [
    // The idempotency guarantee: one purchase per Stripe session, ever.
    uniqueIndex("addon_purchases_session_key").on(table.stripeSessionId),
    // And one per PayPal order.
    uniqueIndex("addon_purchases_paypal_order_key").on(table.paypalOrderId),
    index("addon_purchases_org_idx").on(table.organizationId),
    // Paid one way or another: by card (a session), with PayPal (an order) or with credits.
    check(
      "addon_purchases_paid_check",
      sql`${table.stripeSessionId} is not null or ${table.paypalOrderId} is not null or ${table.creditsPaid} > 0`,
    ),
  ],
);

export const addonPurchasesRelations = relations(addonPurchases, ({ one }) => ({
  addon: one(addons, {
    fields: [addonPurchases.addonId],
    references: [addons.id],
  }),
}));

/**
 * A request for a website to be built or redesigned (lib/website-projects).
 *
 * WHY NOT A ROW IN addon_purchases: there is no tariff (client, 2026-11-05), so
 * the request exists long before there is anything to pay, and everything that
 * reads addon_purchases takes a row there to mean "paid for". The purchase is
 * recorded only when the agreed credits are paid, in the same transaction, with
 * THE SAME ID as this row: a project can be paid once, the primary key refuses a
 * second order, and the spend key "addon:<id>" refuses a second debit.
 *
 * quote_requested -> quoted -> paid -> fulfilled, or declined before payment.
 *
 * THE WORKSPACE (Dec 8 ticket, migration website_project_workspace): the
 * status above stays the commercial state (no quote / quoted / paid /
 * delivered / declined); `stage` is where the work is, 0-5, named per track
 * (lib/website-projects/workspace-shared.ts). The conversation, files and
 * approvals are in website_project_messages and website_project_files.
 */
export const websiteProjects = pgTable(
  "website_projects",
  {
    id: pk(),
    organizationId: organizationId(),
    /** Who asked. */
    userId: userId(),
    /** "new" | "redesign" | "improvements". */
    kind: text("kind").notNull(),
    status: text("status").default("quote_requested").notNull(),
    /** The business or project name the customer gave (the workspace's name for older rows). */
    name: text("name"),
    /** The website type (creation) or the improvement focus (improvements); workspace-shared.ts. */
    siteType: text("site_type"),
    /** The fixed concept template the customer saw, when one was chosen (no AI). */
    conceptTemplate: text("concept_template"),
    /** The desired domain (new website) or the existing website's address. */
    domain: text("domain"),
    /** 0-5: where the work is (workspace-shared.ts STAGE_NAMES_EN). */
    stage: integer("stage").default(0).notNull(),
    /** The team member leading it, as the team writes their name. */
    assignee: text("assignee"),
    /** The quote's title ("Website development"); the quote itself is scope + credit_cost. */
    quoteTitle: text("quote_title"),
    /** The live address given at handover. */
    finalUrl: text("final_url"),
    /** The last message from anyone, for the inbox's order. */
    lastMessageAt: timestamp("last_message_at").defaultNow().notNull(),
    /** The last message the customer sent; newer than team_read_at = unread for the team. */
    lastClientMessageAt: timestamp("last_client_message_at"),
    /** The last message the team showed the customer; newer than client_read_at = unread for them. */
    lastTeamMessageAt: timestamp("last_team_message_at"),
    /** When the team, and the customer, last opened the conversation. */
    teamReadAt: timestamp("team_read_at"),
    clientReadAt: timestamp("client_read_at"),
    /** One per form opened, so a double click or a retried request makes one project. */
    requestKey: text("request_key").notNull(),
    brief: text("brief").notNull(),
    /** The site to redesign, when the customer named one. */
    existingUrl: text("existing_url"),
    requirements: text("requirements"),
    contactName: text("contact_name").notNull(),
    contactEmail: text("contact_email").notNull(),
    contactPhone: text("contact_phone"),
    /** The agreed scope, set by an administrator; the customer sees it with the price. */
    scope: text("scope"),
    /** The price in credits. Null until an administrator sets it; nothing can be paid before. */
    creditCost: integer("credit_cost"),
    quotedAt: timestamp("quoted_at"),
    /** The administrator's email, here and below. */
    quotedBy: text("quoted_by"),
    creditsPaid: integer("credits_paid"),
    paidAt: timestamp("paid_at"),
    /** What was delivered, shown to the customer. */
    deliveryNote: text("delivery_note"),
    fulfilledAt: timestamp("fulfilled_at"),
    fulfilledBy: text("fulfilled_by"),
    /** Why it was declined, shown to the customer. */
    declineReason: text("decline_reason"),
    declinedAt: timestamp("declined_at"),
    declinedBy: text("declined_by"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("website_projects_request_key").on(table.organizationId, table.requestKey),
    index("website_projects_org_idx").on(table.organizationId, table.createdAt),
    index("website_projects_status_idx").on(table.status, table.createdAt),
    index("website_projects_activity_idx").on(table.lastMessageAt),
    check("website_projects_kind_check", sql`${table.kind} in ('new', 'redesign', 'improvements')`),
    check("website_projects_stage_check", sql`${table.stage} between 0 and 5`),
    // Work starts once the quote is paid: no stage past the proposal before that.
    check("website_projects_stage_paid_check", sql`${table.stage} <= 1 or ${table.status} in ('paid', 'fulfilled')`),
    // Launched / completed is the handover, and nothing else.
    check("website_projects_final_stage_check", sql`(${table.stage} = 5) = (${table.status} = 'fulfilled')`),
    check("website_projects_status_check", sql`${table.status} in ('quote_requested', 'quoted', 'paid', 'fulfilled', 'declined')`),
    // The rules a bug must not be able to break: no price, no quote; no credits, not paid.
    check("website_projects_cost_check", sql`${table.creditCost} is null or ${table.creditCost} > 0`),
    check(
      "website_projects_priced_check",
      sql`${table.status} not in ('quoted', 'paid', 'fulfilled') or (${table.creditCost} is not null and ${table.scope} is not null)`,
    ),
    check(
      "website_projects_paid_check",
      sql`${table.status} not in ('paid', 'fulfilled') or (${table.creditsPaid} > 0 and ${table.paidAt} is not null)`,
    ),
  ],
);

/**
 * A file in a project's conversation (Dec 8 ticket): pictures, PDF, Word, ZIP,
 * at most 10 MB, in the private "website-project-files" bucket under
 * storage_path, served only through a signed link after the reader's access
 * is checked (lib/website-projects/files.ts). Uploaded straight from the
 * browser to a signed address: "pending" until the server has checked what
 * arrived, then "ready". The retention job deletes the stored file six months
 * after the project ends and marks the row "deleted" (the message stays).
 */
export const websiteProjectFiles = pgTable(
  "website_project_files",
  {
    id: pk(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => websiteProjects.id, { onDelete: "cascade" }),
    organizationId: organizationId(),
    /** Who uploaded it. */
    userId: userId(),
    /** "client" | "team". */
    author: text("author").notNull(),
    /** Visible to the team only. */
    internal: boolean("internal").default(false).notNull(),
    storagePath: text("storage_path").notNull(),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    /** "pending" | "ready" | "deleted". */
    status: text("status").default("pending").notNull(),
    deletedAt: timestamp("deleted_at"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("website_project_files_path_key").on(table.storagePath),
    index("website_project_files_project_idx").on(table.projectId, table.createdAt),
    check("website_project_files_author_check", sql`${table.author} in ('client', 'team')`),
    check("website_project_files_status_check", sql`${table.status} in ('pending', 'ready', 'deleted')`),
    check("website_project_files_size_check", sql`${table.sizeBytes} > 0 and ${table.sizeBytes} <= 10485760`),
    check("website_project_files_internal_check", sql`not ${table.internal} or ${table.author} = 'team'`),
  ],
);

/**
 * One entry in a project's conversation (Dec 8 ticket). `kind` says what it
 * is: a message, a file, the quote (each version), an approval request, a
 * progress update or stage change, the concept, the handover. "internal"
 * entries are the team's notes, never shown to the customer.
 *
 * status: a quote "open" | "paid" | "replaced"; an approval "pending" |
 * "approved" | "revision" (the customer's answer in response).
 */
export const websiteProjectMessages = pgTable(
  "website_project_messages",
  {
    id: pk(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => websiteProjects.id, { onDelete: "cascade" }),
    organizationId: organizationId(),
    /** "client" | "team" | "system". */
    author: text("author").notNull(),
    userId: userId(),
    /** The team member's name as shown, when the team wrote it. */
    authorName: text("author_name"),
    kind: text("kind").default("text").notNull(),
    body: text("body"),
    internal: boolean("internal").default(false).notNull(),
    fileId: uuid("file_id").references(() => websiteProjectFiles.id, { onDelete: "set null" }),
    title: text("title"),
    details: text("details"),
    credits: integer("credits"),
    stage: integer("stage"),
    status: text("status"),
    response: text("response"),
    respondedAt: timestamp("responded_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("website_project_messages_project_idx").on(table.projectId, table.createdAt),
    check("website_project_messages_author_check", sql`${table.author} in ('client', 'team', 'system')`),
    check(
      "website_project_messages_kind_check",
      sql`${table.kind} in ('text', 'file', 'quote', 'approval', 'progress', 'concept', 'handover')`,
    ),
    check("website_project_messages_internal_check", sql`not ${table.internal} or ${table.author} = 'team'`),
    check("website_project_messages_stage_check", sql`${table.stage} is null or ${table.stage} between 0 and 5`),
    check("website_project_messages_credits_check", sql`${table.kind} <> 'quote' or ${table.credits} > 0`),
    check(
      "website_project_messages_status_check",
      sql`(${table.kind} = 'quote' and ${table.status} in ('open', 'paid', 'replaced')) or (${table.kind} = 'approval' and ${table.status} in ('pending', 'approved', 'revision')) or (${table.kind} not in ('quote', 'approval') and ${table.status} is null)`,
    ),
  ],
);

/* ------------------------------------------------------------------------- */
/* Nov 13 billing: credits bought for a quote (migration 0093) */
/* ------------------------------------------------------------------------- */

/**
 * Credits bought for one quote: exactly what the workspace lacked to pay it
 * (Daniel, 2026-11-13). lib/credits/quote-topup.ts.
 *
 * Written BEFORE the payment starts, with the amount and the credits the
 * server chose, so the payment carries only this row's id (Stripe metadata,
 * paypal_orders.reference_id) and the grant reads the credits from here,
 * never from the browser or the provider. The grant itself is the credit
 * pack's: one addon_purchases row per Stripe session or PayPal order, under
 * the inactive "credits_custom" add-on, and one ledger entry keyed
 * "purchase:<purchase id>" (lib/addons/fulfil.ts).
 *
 * The quote is named for the way back to it; paying grants credits only and
 * never pays or changes the quote.
 */
export const creditTopups = pgTable(
  "credit_topups",
  {
    id: pk(),
    organizationId: organizationId(),
    /** Who started it. */
    userId: userId(),
    /** The quote it was bought for. Kept if the project is ever deleted: the money is not. */
    websiteProjectId: uuid("website_project_id").references(() => websiteProjects.id, { onDelete: "set null" }),
    /** The quote's revision when it was bought (lib/credits/quote-topup-shared.ts quoteRevisionOf). */
    quoteRevision: text("quote_revision").notNull(),
    /** The quote's price in credits then, and what the workspace could spend then. */
    quoteCredits: integer("quote_credits").notNull(),
    availableCredits: integer("available_credits").notNull(),
    /** What this sells: quote_credits - available_credits. */
    credits: integer("credits").notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull(),
    /** The rate it was priced at: rate_credits for rate_cents (the smallest credit pack's, when bought). */
    rateCents: integer("rate_cents").notNull(),
    rateCredits: integer("rate_credits").notNull(),
    /** "stripe" | "paypal". */
    provider: text("provider").notNull(),
    /** The Stripe Checkout session, once created. */
    stripeSessionId: text("stripe_session_id"),
    /** "open" until "paid" (credits granted) or "failed" (a delayed payment that did not clear). */
    status: text("status").default("open").notNull(),
    /** The purchase that granted the credits. */
    addonPurchaseId: uuid("addon_purchase_id").references(() => addonPurchases.id, { onDelete: "set null" }),
    paidAt: timestamp("paid_at"),
    ...timestamps,
  },
  (table) => [
    index("credit_topups_org_idx").on(table.organizationId, table.createdAt),
    index("credit_topups_project_idx").on(table.websiteProjectId),
    uniqueIndex("credit_topups_session_key").on(table.stripeSessionId),
    uniqueIndex("credit_topups_purchase_key").on(table.addonPurchaseId),
    check("credit_topups_amounts_check", sql`${table.credits} > 0 and ${table.amountCents} > 0 and ${table.rateCents} > 0 and ${table.rateCredits} > 0`),
    check("credit_topups_provider_check", sql`${table.provider} in ('stripe', 'paypal')`),
    check("credit_topups_status_check", sql`${table.status} in ('open', 'paid', 'failed')`),
  ],
);
/* End of Nov 13 billing block. */
/* Agency workspaces                                                          */
/* ------------------------------------------------------------------------- */

/**
 * A workspace operated by us rather than sold to a customer.
 *
 * The brief: "For the start we will be using also 20-30 of our websites, in
 * this way we serve the users with backlinks until the platform grows. So we
 * need to make an account like agency level, where I insert all my websites
 * that will partecipate in backlink exchange."
 *
 * A row here rather than a plan tier, because this is not something anyone
 * buys. Inventing a price and a checkout for an internal account would be
 * ceremony around a decision that is really "this workspace is ours".
 *
 * A separate table rather than a column on organization: that table belongs to
 * Better Auth, and adding our columns to it makes every future auth upgrade a
 * merge conflict.
 */
export const agencyWorkspaces = pgTable(
  "agency_workspaces",
  {
    id: pk(),
    organizationId: organizationId(),
    /**
     * Websites this workspace may add. Agencies seed the network before it has
     * enough customers to sustain itself, so this is far above any plan.
     */
    siteLimit: integer("site_limit").default(50).notNull(),
    articleLimit: integer("article_limit").default(500).notNull(),
    keywordLimit: integer("keyword_limit").default(5000).notNull(),
    /** Why this workspace is an agency, for whoever finds the row later. */
    note: text("note"),
    ...timestamps,
  },
  (table) => [
    // One agency record per workspace.
    uniqueIndex("agency_workspaces_org_key").on(table.organizationId),
  ],
);


/* ------------------------------------------------------------------------- */
/* Administration                                                             */
/* ------------------------------------------------------------------------- */

/**
 * What an administrator did, and to whom.
 *
 * Written before the admin area could move money or delete accounts, because
 * a refund with no record is unanswerable: when a customer says they were
 * never refunded, or two operators both think the other handled it, the only
 * thing that settles it is a row written at the time.
 *
 * Append only. Nothing in the product updates or deletes these, which is the
 * point — a log that can be edited proves nothing. The actor is recorded as an
 * EMAIL rather than a user id foreign key, so removing a staff account cannot
 * erase what they did.
 */
export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: pk(),
    /** Who acted, from the ADMIN_EMAILS allowlist at the time. */
    actorEmail: text("actor_email").notNull(),
    /** Machine-readable kind: "payment.refunded", "credits.adjusted". */
    action: text("action").notNull(),
    /**
     * What was acted on. Deliberately loose text, not a foreign key: the row
     * must survive the thing it describes being deleted, which is exactly the
     * case an account deletion creates.
     */
    targetType: text("target_type").notNull(),
    targetId: text("target_id"),
    /** The affected workspace, when there is one. Text, like every org id. */
    organizationId: text("organization_id"),
    /** One line a human can read months later without opening the code. */
    summary: text("summary").notNull(),
    /** Anything worth keeping that does not fit the columns above. */
    detail: jsonb("detail"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("admin_audit_log_created_idx").on(table.createdAt),
    index("admin_audit_log_org_idx").on(table.organizationId, table.createdAt),
  ],
);


/* ------------------------------------------------------------------------- */
/* Website access                                                             */
/* ------------------------------------------------------------------------- */

/**
 * Who may work on one website, and in what capacity.
 *
 * Membership of the workspace says someone belongs to the account; this says
 * which sites they may touch. A freelance editor brought in for one client's
 * site should not see the others, and workspace membership alone cannot
 * express that.
 *
 * Roles:
 *   owner   the person who added the site; billing and deletion
 *   editor  may write, edit and publish articles on this site
 *   viewer  may read only
 *
 * The owner is NOT stored here. Ownership follows websites.organization_id
 * and the workspace's own owner, so it cannot be revoked by deleting a row
 * and leaving a site nobody controls.
 */
export const websiteMembers = pgTable(
  "website_members",
  {
    id: pk(),
    websiteId: websiteId(),
    /** Text, like every user reference: Better Auth ids are text. */
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** "editor" | "viewer". */
    role: text("role").default("editor").notNull(),
    /** Who granted it, for the same reason the admin log records an actor. */
    invitedBy: text("invited_by").references(() => user.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    // One role per person per site; a second grant updates rather than stacks.
    uniqueIndex("website_members_site_user_uidx").on(
      table.websiteId,
      table.userId,
    ),
    index("website_members_user_idx").on(table.userId),
  ],
);

/**
 * An invitation to work on one website, sent to somebody with no account yet.
 *
 * WHY NOT Better Auth's `invitation` TABLE: that one is scoped to an
 * organization, and joining a workspace is a different and larger thing than
 * being given access to a single site. A freelance editor brought in for one
 * client must not gain the others, which is the whole reason website_members
 * exists — routing invitations through the organization table would undo it.
 *
 * THE TOKEN IS STORED HASHED. It is a bearer credential: whoever holds it
 * becomes an editor on a customer's website. Storing it in the clear would
 * mean a leaked backup, a stray log line or read access to this table is
 * enough to take over a site. Only the hash is here; the token itself exists
 * in the emailed link and nowhere else — which is also why a lost invitation
 * is re-sent as a NEW one rather than recovered.
 */
export const websiteInvitations = pgTable(
  "website_invitations",
  {
    id: pk(),
    websiteId: websiteId(),
    /** Lower-cased at the call site, so a match is a plain equality test. */
    email: text("email").notNull(),
    /** "editor" | "viewer", the same two roles as websiteMembers. */
    role: text("role").default("editor").notNull(),
    /** sha256 of the token. Never the token itself. See the note above. */
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at").notNull(),
    /**
     * When it was accepted. Null while pending.
     *
     * Kept rather than deleted so the row remains a record of who let whom
     * in, which the admin log cannot reconstruct once the invitation is gone.
     */
    acceptedAt: timestamp("accepted_at"),
    invitedBy: text("invited_by").references(() => user.id, {
      onDelete: "set null",
    }),
    ...timestamps,
  },
  (table) => [
    /**
     * One live invitation per address per site. A second invite updates the
     * row — issuing a fresh token and expiry — rather than leaving two valid
     * links, of which revoking one would silently leave the other working.
     */
    uniqueIndex("website_invitations_site_email_uidx").on(
      table.websiteId,
      table.email,
    ),
    // The accept route looks an invitation up by its hash alone.
    uniqueIndex("website_invitations_token_uidx").on(table.tokenHash),
  ],
);

/**
 * RepGet's own blog (/blog), written and published by administrators in the
 * admin panel (lib/admin/blog.ts). The first posts were constants in the
 * source; migration 0046 moved them here.
 *
 * Only `published` posts are public. The slug is the post's permanent
 * address: it cannot change once the post has been published, because every
 * link to it and whatever ranking it has earned depend on it.
 */
export const blogPosts = pgTable(
  "blog_posts",
  {
    id: pk(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    seoTitle: text("seo_title"),
    primaryKeyword: text("primary_keyword"),
    secondaryKeywords: jsonb("secondary_keywords").$type<string[]>().default([]).notNull(),
    breadcrumbLabel: text("breadcrumb_label"),
    /** Meta description and card summary. */
    description: text("description").default("").notNull(),
    /** A blog_categories name. */
    category: text("category").notNull(),
    author: text("author").notNull(),
    /** Plain text, shown above the article. */
    shortAnswer: text("short_answer"),
    /**
     * The TL;DR (Daniel, 2026-12-02): 3-5 short plain-text points shown after
     * the short answer and the tool banner. Written with the plan by the blog
     * autopilot and translated with the post; editable in Admin -> Blog.
     * Empty: no TL;DR box (posts written before it).
     */
    tldr: jsonb("tldr").$type<string[]>().default([]).notNull(),
    /** Sanitised on every save (lib/articles/sanitize.ts). */
    bodyHtml: text("body_html").default("").notNull(),
    /** Each answer is sanitised HTML, like the body. */
    faqs: jsonb("faqs")
      .$type<{ question: string; answer: string }[]>()
      .default([])
      .notNull(),
    sources: jsonb("sources")
      .$type<{ label: string; url: string }[]>()
      .default([])
      .notNull(),
    /**
     * The post's own cover (client, 2026-11-07): one of the blog's pictures
     * (Admin -> Blog -> Images), shown on its cards, at the top of the post
     * and in shared links. Null shows the drawn cover (components/post-cover.tsx).
     */
    featuredImageUrl: text("featured_image_url"),
    /** Its description (alt text); null or empty when it has none. */
    featuredImageAlt: text("featured_image_alt"),
    /**
     * The business a customer story is about (client, 2026-11-11: the
     * homepage's Customer stories and Earn Credits' "Discover businesses";
     * lib/blog/engagement.ts). All optional, set in the editor's "Business"
     * section. The logo is one of the blog's pictures, chosen like the cover;
     * the website is an http(s) address; the tagline is one short line.
     */
    businessLogoUrl: text("business_logo_url"),
    businessName: text("business_name"),
    businessCategory: text("business_category"),
    businessWebsiteUrl: text("business_website_url"),
    businessTagline: text("business_tagline"),
    /**
     * The business's showcase profile (client, 2026-11-11 round 2:
     * /discover/<business_slug>, lib/discover/profiles.ts). The address is
     * unique per language: a translation keeps it, under its language's
     * prefix. Tags are the profile's chips, services its "Main services";
     * about and audience are plain text (paragraphs on blank lines).
     */
    businessSlug: text("business_slug"),
    businessTags: jsonb("business_tags").$type<string[]>().default([]).notNull(),
    businessLocation: text("business_location"),
    businessAvailability: text("business_availability"),
    businessAbout: text("business_about"),
    businessAudience: text("business_audience"),
    businessServices: jsonb("business_services").$type<string[]>().default([]).notNull(),
    businessIndustry: text("business_industry"),
    /** "draft" | "published". */
    status: text("status").default("draft").notNull(),
    /**
     * First publication. Kept when a post is unpublished, so its date stays
     * true and its slug stays locked if it comes back.
     */
    publishedAt: timestamp("published_at"),
    /** Last revision after publication: "Updated" on the post, and dateModified. */
    revisedAt: timestamp("revised_at"),
    /** Bumped on every save: a save made from an older copy is refused. */
    version: integer("version").default(0).notNull(),
    /**
     * The language the post is written in (lib/i18n/config.ts LOCALES). An
     * English post lives at /blog/<slug>, any other at /<locale>/blog/<slug>
     * (client, 2026-10-09: the blog in every language the site has, Italian
     * first). The slug stays unique across all languages.
     */
    locale: text("locale").default("en").notNull(),
    /**
     * The English post this one translates, when it is a translation (one per
     * language, unique below). Null for an original, in any language. SET
     * NULL: deleting the original leaves the translation as a post of its own.
     */
    translationOf: uuid("translation_of").references((): AnyPgColumn => blogPosts.id, { onDelete: "set null" }),
    /**
     * Nov 13 engagement (client, 2026-11-13: "Upvote and comments on blogs and
     * companies should reflect on all languages"). The discussion this post's
     * upvotes and comments belong to, the same for an original and all its
     * translations: the original's id. Set by the database when the row is
     * inserted (trigger blog_posts_discussion: the translated post's
     * discussion, else the row's own id) and never changed after, so deleting
     * the original (translation_of set null) keeps its translations together.
     * The default is only a placeholder the trigger always replaces.
     */
    discussionId: uuid("discussion_id").default(sql`gen_random_uuid()`).notNull(),
    /**
     * A translation drafted by AI (or copied to translate by hand) that no
     * person has checked yet. It cannot be published until an administrator
     * confirms a native speaker has read and corrected it (lib/admin/blog.ts).
     */
    needsReview: boolean("needs_review").default(false).notNull(),
    /** Administrators' email addresses. */
    createdBy: text("created_by"),
    updatedBy: text("updated_by"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("blog_posts_slug_uidx").on(table.slug),
    index("blog_posts_status_published_idx").on(table.status, table.publishedAt),
    index("blog_posts_locale_status_published_idx").on(table.locale, table.status, table.publishedAt),
    uniqueIndex("blog_posts_translation_locale_uidx").on(table.translationOf, table.locale),
    uniqueIndex("blog_posts_business_slug_locale_uidx")
      .on(table.locale, table.businessSlug)
      .where(sql`${table.businessSlug} is not null`),
    // Nov 13 engagement: a discussion's versions, and the target of the votes' and comments' (post, discussion) keys.
    index("blog_posts_discussion_idx").on(table.discussionId),
    uniqueIndex("blog_posts_id_discussion_uidx").on(table.id, table.discussionId),
  ],
);

/**
 * RepGet's own profiles on the blog (Daniel, 2026-12-02: "automatic upvotes
 * from repget, Dumitru Culiuc and image studio profiles", then: no extra
 * emails - every profile is run from ONE agency account, like a LinkedIn
 * page). A profile acts AS its owner account (owner_user_id) and is told
 * apart by the profile_id its upvotes and comments carry
 * (blog_post_upvotes, blog_comments, blog_comment_upvotes): the owner's own
 * upvotes and comments are the rows without one. Managed in Admin -> Blog ->
 * Blog profiles (lib/admin/blog-profiles.ts); read by lib/blog/team-profiles.ts.
 *
 * - role: "team" | "partner" - the label its comments carry
 *   (TEAM_BADGE_COPY, lib/i18n/blog-page-blocks.ts).
 * - founder: the founder's profile (client, 2026-12-04: Dumitru Culiuc's
 *   comments said "RepGet team", they must say "RepGet Founder"). Its
 *   comments carry the founder label instead of the role's; the role stays
 *   ("team"), so everything that picks RepGet's team profiles still does.
 * - slug: unique, reserved for the profile's own page (the future "Growth
 *   Club"); until then its name links to link_url.
 * - picture_url: a site path (/images/...) or an https address, shown round.
 * - Deleting a profile deletes its upvotes and comments (cascade); switching
 *   it off (active = false) keeps them and stops new ones.
 */
export const blogProfiles = pgTable(
  "blog_profiles",
  {
    id: pk(),
    ownerUserId: text("owner_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    /** "team" | "partner" (TeamBadgeRole). */
    role: text("role").default("team").notNull(),
    /** The founder's profile: its comments are labelled "RepGet Founder" (TEAM_BADGE_COPY.founder). */
    founder: boolean("founder").default(false).notNull(),
    pictureUrl: text("picture_url"),
    linkUrl: text("link_url"),
    sortOrder: integer("sort_order").default(0).notNull(),
    active: boolean("active").default(true).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("blog_profiles_slug_uidx").on(table.slug),
    index("blog_profiles_owner_idx").on(table.ownerUserId),
    check("blog_profiles_role_check", sql`${table.role} in ('team', 'partner')`),
  ],
);

/**
 * Upvotes on blog posts (client, 2026-11-11): any signed-in user, toggled on
 * and off (lib/blog/engagement.ts). Since Nov 13 one per user and DISCUSSION
 * (an article and all its translations: blog_posts.discussion_id) - the
 * unique index decides, so an upvote on the Italian version is the English
 * version's too. post_id is the version it was given on.
 */
export const blogPostUpvotes = pgTable(
  "blog_post_upvotes",
  {
    id: pk(),
    postId: uuid("post_id")
      .notNull()
      .references(() => blogPosts.id, { onDelete: "cascade" }),
    /** Nov 13 engagement: the post's discussion (held equal to it by the (post, discussion) key below). */
    discussionId: uuid("discussion_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Given as one of RepGet's blog profiles (blog_profiles; user_id is its owner); null for the member's own. */
    profileId: uuid("profile_id").references(() => blogProfiles.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    // One per member and discussion for their own, one per profile and discussion for a profile's (migration 0104).
    uniqueIndex("blog_post_upvotes_discussion_user_uidx")
      .on(table.discussionId, table.userId)
      .where(sql`${table.profileId} is null`),
    uniqueIndex("blog_post_upvotes_discussion_profile_uidx")
      .on(table.discussionId, table.profileId)
      .where(sql`${table.profileId} is not null`),
    index("blog_post_upvotes_post_idx").on(table.postId),
    index("blog_post_upvotes_user_idx").on(table.userId),
    foreignKey({
      name: "blog_post_upvotes_post_discussion_fk",
      columns: [table.postId, table.discussionId],
      foreignColumns: [blogPosts.id, blogPosts.discussionId],
    }).onDelete("cascade"),
  ],
);

/**
 * Comments on blog posts (client, 2026-11-11): any signed-in user, plain
 * text, live at once (lib/blog/engagement.ts). Never hard-deleted by the
 * app: an administrator removes one (removed_at/removed_by, restorable, in
 * Admin -> Blog -> Comments) and its author can delete their own
 * (deleted_at). Either hides it everywhere; the rows still count towards the
 * author's posting rate limit.
 */
export const blogComments = pgTable(
  "blog_comments",
  {
    id: pk(),
    /** The version it was written on (its language). It is listed on every version of the discussion. */
    postId: uuid("post_id")
      .notNull()
      .references(() => blogPosts.id, { onDelete: "cascade" }),
    /** Nov 13 engagement: the post's discussion (blog_posts.discussion_id), where it is listed. */
    discussionId: uuid("discussion_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Written as one of RepGet's blog profiles (blog_profiles; user_id is its owner); null for the member's own. */
    profileId: uuid("profile_id").references(() => blogProfiles.id, { onDelete: "cascade" }),
    /** The comment this one answers (0128); one level, so always a comment without a parent. */
    parentId: uuid("parent_id").references((): AnyPgColumn => blogComments.id, { onDelete: "set null" }),
    /** The member's Network profile it was written as (0128); null: under their own name. */
    clubProfileId: uuid("club_profile_id").references((): AnyPgColumn => clubProfiles.id, { onDelete: "set null" }),
    /** That profile's name when it was written, shown once the profile is gone. */
    clubProfileName: text("club_profile_name"),
    /** Plain text, 1-750 characters, shown escaped. */
    body: text("body").notNull(),
    /** Removed by an administrator (their email in removed_by); null while shown. */
    removedAt: timestamp("removed_at"),
    removedBy: text("removed_by"),
    /** Deleted by its author. */
    deletedAt: timestamp("deleted_at"),
    ...timestamps,
  },
  (table) => [
    index("blog_comments_post_created_idx").on(table.postId, table.createdAt),
    index("blog_comments_user_created_idx").on(table.userId, table.createdAt),
    index("blog_comments_created_idx").on(table.createdAt),
    index("blog_comments_discussion_created_idx").on(table.discussionId, table.createdAt),
    index("blog_comments_profile_idx").on(table.profileId).where(sql`${table.profileId} is not null`),
    index("blog_comments_parent_idx").on(table.parentId).where(sql`${table.parentId} is not null`),
    check("blog_comments_body_length_check", sql`char_length(${table.body}) between 1 and 750`),
    foreignKey({
      name: "blog_comments_post_discussion_fk",
      columns: [table.postId, table.discussionId],
      foreignColumns: [blogPosts.id, blogPosts.discussionId],
    }).onDelete("cascade"),
  ],
);

/* ---- Nov 13 engagement (client, 2026-11-13): one discussion across languages ---- */

/**
 * The upvotes that became duplicates when upvotes moved from one per post to
 * one per discussion (migration 0093): a
 * member who had upvoted two language versions of the same article keeps
 * their FIRST upvote; each later one is recorded here as it was, with the
 * upvote kept in its place, instead of being dropped silently. Written only
 * by that migration; nothing in the app reads it.
 */
export const blogPostUpvoteDuplicates = pgTable(
  "blog_post_upvote_duplicates",
  {
    /** The duplicate upvote's own id, as it was in blog_post_upvotes. */
    id: uuid("id").primaryKey(),
    postId: uuid("post_id")
      .notNull()
      .references(() => blogPosts.id, { onDelete: "cascade" }),
    discussionId: uuid("discussion_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** When the duplicate was given. */
    createdAt: timestamp("created_at").notNull(),
    /** The member's upvote that counts (blog_post_upvotes.id). */
    keptUpvoteId: uuid("kept_upvote_id").notNull(),
    /** "same_discussion". */
    reason: text("reason").default("same_discussion").notNull(),
    recordedAt: timestamp("recorded_at").defaultNow().notNull(),
  },
  (table) => [index("blog_post_upvote_duplicates_discussion_user_idx").on(table.discussionId, table.userId)],
);

/* ---- end Nov 13 engagement ---- */

/** Upvotes on blog comments: one per user and comment, toggled like a post's. */
export const blogCommentUpvotes = pgTable(
  "blog_comment_upvotes",
  {
    id: pk(),
    commentId: uuid("comment_id")
      .notNull()
      .references(() => blogComments.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Given as one of RepGet's blog profiles (blog_profiles; user_id is its owner); null for the member's own. */
    profileId: uuid("profile_id").references(() => blogProfiles.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    // One per member and comment for their own, one per profile and comment for a profile's (migration 0104).
    uniqueIndex("blog_comment_upvotes_comment_user_uidx")
      .on(table.commentId, table.userId)
      .where(sql`${table.profileId} is null`),
    uniqueIndex("blog_comment_upvotes_comment_profile_uidx")
      .on(table.commentId, table.profileId)
      .where(sql`${table.profileId} is not null`),
    index("blog_comment_upvotes_user_idx").on(table.userId),
  ],
);

/**
 * A business profile's views (/discover/<slug>, client 2026-11-11 round 2),
 * one row per post and UTC day: the directory's eye shows the total, the
 * profile's "Impressions this week" the last seven days
 * (lib/discover/profiles.ts).
 */
export const blogPostViews = pgTable(
  "blog_post_views",
  {
    id: pk(),
    postId: uuid("post_id")
      .notNull()
      .references(() => blogPosts.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    views: integer("views").default(0).notNull(),
  },
  (table) => [uniqueIndex("blog_post_views_post_day_uidx").on(table.postId, table.day)],
);

/**
 * Views of a blog post's own page (/blog/<slug>, /<locale>/blog/<slug>; client,
 * 22 Dec 2026), by UTC day: one visitor counts once per post a day, robots
 * never (lib/blog/views.ts). Each language is its own post. Apart from
 * blog_post_views, which counts the /discover profile pages.
 */
export const blogPostReads = pgTable(
  "blog_post_reads",
  {
    id: pk(),
    postId: uuid("post_id")
      .notNull()
      .references(() => blogPosts.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    views: integer("views").default(0).notNull(),
  },
  (table) => [uniqueIndex("blog_post_reads_post_day_uidx").on(table.postId, table.day)],
);

/**
 * Who has been counted today: a keyed hash of the day, the post and the
 * visitor (no address or browser string is stored), so one visitor counts
 * once per profile per day. Rows older than yesterday are deleted as new
 * ones arrive.
 */
export const blogPostViewKeys = pgTable(
  "blog_post_view_keys",
  {
    id: pk(),
    key: text("key").notNull(),
    day: date("day").notNull(),
  },
  (table) => [uniqueIndex("blog_post_view_keys_key_uidx").on(table.key), index("blog_post_view_keys_day_idx").on(table.day)],
);

/**
 * The homepage's testimonial cards, written in Admin -> Testimonials
 * (lib/admin/testimonials.ts; client, 2026-10-11).
 *
 * Only `published` cards reach the public homepage. Drafts show on the admin
 * design preview (/preview/testimonials) in the page's real design. Migration
 * 0055 loads the client's twelve SAMPLE cards as drafts marked `sample`: a
 * sample cannot be published until its words, name or picture have been
 * replaced, and publishing any card records who confirmed the person agreed
 * to it.
 */
export const testimonials = pgTable(
  "testimonials",
  {
    id: pk(),
    name: text("name").notNull(),
    /** Role and company, e.g. "Founder, Tatem Web Design". */
    role: text("role").default("").notNull(),
    quote: text("quote").notNull(),
    /** A 128 x 128 picture (stored, or a file under /public); null shows initials. */
    avatarUrl: text("avatar_url"),
    /** Ascending: the order on the homepage. */
    sortOrder: integer("sort_order").default(0).notNull(),
    published: boolean("published").default(false).notNull(),
    /** Placeholder content from the design package, never published as it is. */
    sample: boolean("sample").default(false).notNull(),
    /** The administrator who confirmed the person agreed to publication, and when. */
    permissionConfirmedBy: text("permission_confirmed_by"),
    permissionConfirmedAt: timestamp("permission_confirmed_at"),
    createdBy: text("created_by"),
    updatedBy: text("updated_by"),
    ...timestamps,
  },
  (table) => [index("testimonials_published_order_idx").on(table.published, table.sortOrder)],
);

/**
 * Success stories written in Admin -> Success stories (lib/admin/
 * success-stories.ts; client, 2026-11-19: "adding success stories from the
 * dashboard ... the dumitruculiuc website for example, and other websites
 * too"). Each published one has its page at /success-stories/<slug> and a
 * card after Image Studio's on the homepage, /success-stories and /discover
 * (lib/success-stories/order.ts: Image Studio is always first, whatever
 * sort_order says). Image Studio itself is not a row: its case study is
 * hand-built (lib/marketing/case-study-image-studio.ts).
 *
 * The words are single-language, as the administrator types them; the pages
 * around them are translated.
 */
export const successStories = pgTable(
  "success_stories",
  {
    id: pk(),
    /** The page's address: /success-stories/<slug>. Lower-case letters, digits and hyphens. */
    slug: text("slug").notNull(),
    /** The business's or person's name. */
    name: text("name").notNull(),
    /** http(s) only (lib/blog/business.ts businessWebsite). */
    websiteUrl: text("website_url"),
    /** One of the blog's pictures (logo or portrait); null shows the name's initial. */
    logoUrl: text("logo_url"),
    title: text("title").notNull(),
    /** The card's text, and the page's lede. */
    summary: text("summary").notNull(),
    /** The byline's label; null is "Customer story" in the reader's language. */
    categoryLabel: text("category_label"),
    /** Sanitised HTML (lib/articles/sanitize.ts), headings from H2. */
    bodyHtml: text("body_html").default("").notNull(),
    /** Key figures shown in a row under the title, e.g. { value: "291", label: "researched keywords" }. */
    metrics: jsonb("metrics").$type<{ label: string; value: string }[]>().default([]).notNull(),
    /** The business's /discover/<slug> profile, when it has one. */
    discoverSlug: text("discover_slug"),
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    published: boolean("published").default(false).notNull(),
    /** First published (kept through unpublishing): the page's datePublished. */
    publishedAt: timestamp("published_at"),
    /** Ascending, after Image Studio: the order of the cards. */
    sortOrder: integer("sort_order").default(0).notNull(),
    createdBy: text("created_by"),
    updatedBy: text("updated_by"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("success_stories_slug_uidx").on(table.slug),
    index("success_stories_published_order_idx").on(table.published, table.sortOrder),
  ],
);

/**
 * The editable parts of a hand-built case study (client, 2026-12-08: "I need
 * to be able to edit also image studio success story"), one row per case
 * study - today only key "image-studio" (lib/success-stories/
 * image-studio-fields.ts): its headline figures in every language (the story
 * page, the /success-stories card and the homepage card), the homepage card's
 * note and the page's dates. Seeded by 0113 with what the page showed in
 * code. Written in Admin -> Success stories -> Image Studio
 * (lib/admin/image-studio-story.ts).
 */
export const caseStudies = pgTable("case_studies", {
  key: text("key").primaryKey(),
  figures: jsonb("figures").$type<StoryFigure[]>().default([]).notNull(),
  cardNote: jsonb("card_note").$type<LocalizedText>().default({}).notNull(),
  updatedOn: date("updated_on", { mode: "string" }).notNull(),
  nextUpdate: date("next_update", { mode: "string" }),
  /** The page text the owner changed, per language and field (lib/success-stories/image-studio-copy.ts; Daniel, 2026-12-11, 0116). */
  copy: jsonb("copy").$type<CaseStudyCopyChanges>().default({}).notNull(),
  updatedBy: text("updated_by"),
  ...timestamps,
});

/**
 * A case study's monthly updates (client, 2026-12-08: "I want to upload the
 * info after 1 month of using repget"), written by the owner in every
 * language himself; newest first on the page, drafts only on the admin
 * preview. One per month.
 */
export const caseStudyUpdates = pgTable(
  "case_study_updates",
  {
    id: pk(),
    caseStudy: text("case_study")
      .notNull()
      .references(() => caseStudies.key, { onDelete: "cascade" }),
    /** YYYY-MM: the month the update reports on. */
    month: text("month").notNull(),
    title: jsonb("title").$type<LocalizedText>().default({}).notNull(),
    /** Plain text per language; a blank line starts a paragraph. */
    body: jsonb("body").$type<LocalizedText>().default({}).notNull(),
    figures: jsonb("figures").$type<UpdateFigure[]>().default([]).notNull(),
    published: boolean("published").default(false).notNull(),
    createdBy: text("created_by"),
    updatedBy: text("updated_by"),
    ...timestamps,
  },
  (table) => [uniqueIndex("case_study_updates_month_uidx").on(table.caseStudy, table.month)],
);

/**
 * The bar under the public site's menu (client, 2026-11-11: "a top banner
 * text with count that redirects to pricing page ... on the admin dashboard,
 * so we can change the texting quite often during different holidays").
 * One row, key "top", written in Admin -> Site banner (lib/admin/site-banner.ts);
 * what each field means and the rules a save must pass are in
 * lib/promo-banner/banner.ts. No row means no banner.
 */
export const siteBanner = pgTable("site_banner", {
  key: text("key").primaryKey().default("top"),
  /** Off until an administrator turns it on. */
  enabled: boolean("enabled").default(false).notNull(),
  /** The words, per language (lib/i18n/config.ts LOCALES); English is required to show it. */
  copy: jsonb("copy").$type<BannerCopyByLocale>().default({}).notNull(),
  /** The countdown's end. The banner hides itself then; null shows it without a countdown. */
  endsAt: timestamp("ends_at"),
  /** The bar's colour (BANNER_TONES). */
  tone: text("tone").default("orange").notNull(),
  updatedBy: text("updated_by"),
  ...timestamps,
});

/** One-time sponsored mentions; deliberately separate from subscriptions. */
export const blogSponsorships = pgTable("blog_sponsorships", {
  id: pk(),
  postSlug: text("post_slug").notNull(),
  email: text("email").notNull(),
  websiteUrl: text("website_url").notNull(),
  message: text("message").notNull(),
  status: text("status").default("pending").notNull(),
  checkoutId: text("checkout_id").unique(),
  checkoutUrl: text("checkout_url"),
  paidAt: timestamp("paid_at"),
  /** The paypal_orders row of a PayPal payment for it (review P8): open, or the one that paid. Null for card. */
  paypalOrderId: uuid("paypal_order_id"),
  ...timestamps,
});

/**
 * One PayPal Orders v2 purchase (reviews P4, P8): a credit pack, or a "Get
 * Featured" placement. Written BEFORE PayPal is called, with what the server
 * decided the buyer pays (amount, currency, product), so nothing the browser
 * sends can change it; PayPal's capture is checked against it.
 *
 * Money moves only when RepGet CAPTURES the approved order (keyed per order,
 * so twice is once). What was bought is granted only on a COMPLETED capture
 * of exactly this amount - never on the return redirect, on approval alone,
 * or on a pending, declined or repeated one. lib/paypal/orders.ts.
 *
 *   creating   the row, before PayPal answered
 *   created    PayPal has the order; the buyer has not finished
 *   pending    captured, PayPal still clearing it (no grant yet)
 *   completed  captured and granted (fulfilled_at)
 *   failed     PayPal refused, or the capture was declined
 *   voided     abandoned: PayPal voided it, or it was never approved in time
 *   unknown    PayPal did not answer a create or capture: asked again, never guessed
 */
export const paypalOrders = pgTable(
  "paypal_orders",
  {
    id: pk(),
    /** The buying workspace; null for a public "Get Featured" purchase. */
    organizationId: text("organization_id"),
    /** addon_credits | blog_sponsorship */
    purpose: text("purpose").notNull(),
    /** The addon bought (addon_credits) or the blog_sponsorships request (blog_sponsorship). */
    referenceId: uuid("reference_id").notNull(),
    amountCents: integer("amount_cents").notNull(),
    currency: text("currency").notNull(),
    description: text("description").notNull(),
    status: text("status").default("creating").notNull(),
    paypalOrderId: text("paypal_order_id"),
    paypalCaptureId: text("paypal_capture_id"),
    approveUrl: text("approve_url"),
    /** Who started it, when signed in. */
    userId: text("user_id"),
    fulfilledAt: timestamp("fulfilled_at"),
    error: text("error"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("paypal_orders_order_uidx").on(table.paypalOrderId),
    uniqueIndex("paypal_orders_capture_uidx").on(table.paypalCaptureId),
    // One open PayPal payment per placement request: a second press reuses it.
    uniqueIndex("paypal_orders_open_sponsorship_uidx")
      .on(table.referenceId)
      .where(sql`${table.purpose} = 'blog_sponsorship' and ${table.status} in ('creating', 'created', 'pending', 'unknown')`),
    index("paypal_orders_status_idx").on(table.status, table.updatedAt),
    index("paypal_orders_org_idx").on(table.organizationId),
    // club_purchase: a Network purchase (lib/club/purchases.ts, docs/network.md "Monetisation").
    check("paypal_orders_purpose_check", sql`${table.purpose} in ('addon_credits', 'blog_sponsorship', 'plan_upgrade', 'club_purchase')`),
    check(
      "paypal_orders_status_check",
      sql`${table.status} in ('creating', 'created', 'pending', 'completed', 'failed', 'voided', 'unknown')`,
    ),
    check("paypal_orders_amount_check", sql`${table.amountCents} > 0`),
  ],
);

/**
 * A plan change on a PayPal subscription (review P1; owner's decision
 * 2026-11-07: an UPGRADE charges the prorated difference NOW). PayPal's
 * revision only changes the price from the next billing date and needs the
 * buyer's approval, so an upgrade is two approved steps, recorded here so
 * either can resume after a crash, a timeout or an abandoned approval:
 *
 *   awaiting_payment    the difference is a one-off PayPal order (paypal_orders, purpose plan_upgrade)
 *   awaiting_approval   paid; the revision is asked of PayPal, the buyer approves it
 *   completed           PayPal reports the subscription on the new plan: new allowances from then
 *   refunding/refunded  paid but never revised (abandoned 72 hours, or PayPal refused): the difference goes back
 *   cancelled           abandoned before paying: nothing moved
 *   failed              needs a person (staff are told)
 *
 * A DOWNGRADE charges nothing: it is revised (buyer approves) and the current
 * paid access stays until effective_at, the next billing date, as by card.
 * One open change (awaiting payment or approval) per subscription; a refund
 * in progress never blocks the next one.
 */
export const paypalPlanChanges = pgTable(
  "paypal_plan_changes",
  {
    id: pk(),
    organizationId: text("organization_id").notNull(),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => subscriptions.id, { onDelete: "cascade" }),
    paypalSubscriptionId: text("paypal_subscription_id").notNull(),
    fromPlanId: uuid("from_plan_id").notNull(),
    toPlanId: uuid("to_plan_id").notNull(),
    /** upgrade | downgrade */
    kind: text("kind").notNull(),
    status: text("status").notNull(),
    /** The prorated difference charged now (upgrade); 0 for a downgrade. */
    differenceCents: integer("difference_cents").default(0).notNull(),
    currency: text("currency").notNull(),
    /** The paypal_orders row that charged the difference. */
    orderRowId: uuid("order_row_id"),
    /** PayPal's approval link for the revision, while awaiting it. */
    approveUrl: text("approve_url"),
    /** When the revision was asked of PayPal: the 72-hour approval window runs from here. */
    revisionRequestedAt: timestamp("revision_requested_at"),
    /**
     * A sign the buyer MAY have approved the revision (they came back through
     * the success link, or PayPal sent BILLING.SUBSCRIPTION.UPDATED since the
     * request). With it, an unconfirmed upgrade goes to staff, never to an
     * automatic refund: PayPal does not document when its subscription starts
     * reporting the new plan_id.
     */
    approvalSignalAt: timestamp("approval_signal_at"),
    /** Downgrade: when the new plan's allowances start (the next billing date). */
    effectiveAt: timestamp("effective_at"),
    /** The refund of an incomplete upgrade's difference (payment_refunds). */
    refundId: uuid("refund_id"),
    error: text("error"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("paypal_plan_changes_open_uidx")
      .on(table.subscriptionId)
      .where(sql`${table.status} in ('awaiting_payment', 'awaiting_approval')`),
    index("paypal_plan_changes_paypal_subscription_idx").on(table.paypalSubscriptionId),
    index("paypal_plan_changes_status_idx").on(table.status, table.updatedAt),
    check("paypal_plan_changes_kind_check", sql`${table.kind} in ('upgrade', 'downgrade')`),
    check(
      "paypal_plan_changes_status_check",
      sql`${table.status} in ('awaiting_payment', 'awaiting_approval', 'completed', 'refunding', 'refunded', 'cancelled', 'failed')`,
    ),
  ],
);

/** A blog category's name and description in one of the blog's other languages. */
export type BlogCategoryText = { name: string; blurb: string };
/** blog_categories.translations: by locale, for the languages other than English. */
export type BlogCategoryTranslations = Partial<Record<"es" | "fr" | "it" | "de" | "ro", BlogCategoryText>>;

/**
 * The blog's categories, managed in Admin -> Blog (lib/admin/blog.ts).
 *
 * They used to be three constants in the code (Guides, Comparisons,
 * Playbooks); the client asked to add categories himself (2026-10-01).
 * Migration 0048 creates this table with those three.
 *
 * A post names its category by `name` (blog_posts.category), as it always
 * did; renaming a category renames it on its posts in the same transaction.
 * The slug is the category page's address (/blog/category/<slug>): set when
 * the category is created and never changed, like a published post's.
 */
export const blogCategories = pgTable(
  "blog_categories",
  {
    id: pk(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    /** One line under the category's heading, and its meta description. */
    blurb: text("blurb").default("").notNull(),
    /**
     * The name and description in the blog's other languages (client,
     * 2026-10-15: categories on every language's blog), keyed by locale:
     * {"it": {"name": "Guide", "blurb": "..."}}. A language without an entry
     * shows the English ones. The address stays the same in every language
     * (/it/blog/category/<slug>). Migration 0059 fills in the first three.
     */
    translations: jsonb("translations").$type<BlogCategoryTranslations>().default({}).notNull(),
    /** Order on the blog index and in the editor. */
    sortOrder: integer("sort_order").default(0).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("blog_categories_name_uidx").on(table.name),
    uniqueIndex("blog_categories_slug_uidx").on(table.slug),
  ],
);

/* ------------------------------------------------------------------------- */
/* RepGet's blog autopilot (client, 2026-10-16)                               */
/* ------------------------------------------------------------------------- */

/**
 * The blog autopilot's settings - one row, key "blog" (lib/blog/autopilot).
 * The client's choices (2026-10-16): one English article a day in the house
 * style with every field filled, the same article in each other language as a
 * linked translation, saved as DRAFTS for an administrator to approve; the
 * client's own topic list first, then topics RepGet finds itself; pictures
 * made for each article.
 */
export const blogAutopilot = pgTable("blog_autopilot", {
  key: text("key").primaryKey().default("blog"),
  /** Off until an administrator turns it on. */
  enabled: boolean("enabled").default(false).notNull(),
  /** The UTC hour the day's article is written (0-23). */
  runHour: integer("run_hour").default(6).notNull(),
  /** Articles written a day, one an hour from runHour (1-5; client, 2026-10-20: "not just one daily"). */
  articlesPerDay: integer("articles_per_day").default(1).notNull(),
  /** The languages each article is also written in, besides English (lib/i18n/config.ts LOCALES). */
  languages: jsonb("languages").$type<string[]>().default(["es", "fr", "it", "de"]).notNull(),
  /**
   * Who new posts are written as: "Dumitru Culiuc" (the default, Daniel
   * 2026-12-02) or "RepGet team" (lib/blog/authors.ts AUTOPILOT_AUTHORS).
   * Translations keep their English post's author.
   */
  author: text("author").default("Dumitru Culiuc").notNull(),
  updatedBy: text("updated_by"),
  ...timestamps,
});

/**
 * What the autopilot writes about, in order: the client's list ("admin"),
 * then topics RepGet suggests from search data once it runs out
 * ("suggested"). A topic is written once; its post stays linked.
 *
 *   queued  - waiting its turn (lowest sort_order first)
 *   writing - the day's run has it
 *   written - its English draft (and translations) exist: post_id
 *   failed  - the run could not write it: error; "Try again" queues it again
 */
export const blogAutopilotTopics = pgTable(
  "blog_autopilot_topics",
  {
    id: pk(),
    /** What the article is about, in a line: "How to choose keywords for a local business". */
    topic: text("topic").notNull(),
    /** The search phrase to target, when the administrator has one. */
    keyword: text("keyword"),
    /** Anything the writer should know for this one article. */
    notes: text("notes"),
    /** "informative" | "comparison" (client, 2026-11-05; lib/blog/autopilot/comparison.ts). */
    articleType: text("article_type").default("informative").notNull(),
    /** What a comparison compares, and its brief (lib/blog/autopilot/comparison-brief.ts). Null for any other article. */
    comparison: jsonb("comparison").$type<ComparisonBrief>(),
    /** "admin" | "suggested". */
    source: text("source").default("admin").notNull(),
    status: text("status").default("queued").notNull(),
    sortOrder: integer("sort_order").default(0).notNull(),
    /** The English post written for it. SET NULL: deleting the post leaves the topic as history. */
    postId: uuid("post_id").references(() => blogPosts.id, { onDelete: "set null" }),
    error: text("error"),
    createdBy: text("created_by"),
    writtenAt: timestamp("written_at"),
    ...timestamps,
  },
  (table) => [index("blog_autopilot_topics_status_order_idx").on(table.status, table.sortOrder)],
);

/**
 * Each autopilot run: the daily ones ("schedule") and any an administrator
 * starts by hand ("manual"). At most one scheduled run per UTC day and slot
 * (1, 2... up to the day's articles) - the partial unique index is what
 * stops a retried or doubled schedule from writing an article twice.
 */
export const blogAutopilotRuns = pgTable(
  "blog_autopilot_runs",
  {
    id: pk(),
    /** The UTC day it ran for. */
    runDate: date("run_date").notNull(),
    /** "schedule" | "manual". */
    trigger: text("trigger").notNull(),
    /** Which of the day's scheduled articles: 1, 2... (blog_autopilot.articles_per_day). 1 for a manual run. */
    slot: integer("slot").default(1).notNull(),
    topicId: uuid("topic_id").references(() => blogAutopilotTopics.id, { onDelete: "set null" }),
    /** "running" | "done" | "failed". */
    status: text("status").default("running").notNull(),
    /** The English post it wrote. */
    postId: uuid("post_id").references(() => blogPosts.id, { onDelete: "set null" }),
    /** What each step produced: translations by language, pictures, model costs. */
    detail: jsonb("detail").$type<Record<string, unknown>>().default({}).notNull(),
    error: text("error"),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    finishedAt: timestamp("finished_at"),
  },
  (table) => [
    uniqueIndex("blog_autopilot_runs_scheduled_slot_uidx").on(table.runDate, table.slot).where(sql`${table.trigger} = 'schedule'`),
    index("blog_autopilot_runs_started_idx").on(table.startedAt),
  ],
);

/** Raw bytes (Postgres bytea), read and written as a Buffer. */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => "bytea",
});

/**
 * Feedback and improvement ideas for RepGet itself (client, 2026-10-19):
 * from signed-in customers in the dashboard and from visitors on the public
 * site. Private: only administrators read it (Admin -> Feedback), and a
 * reply goes to the sender by email.
 *
 *   status: new -> planned | done | wont_do (an administrator's choice)
 */
export const feedback = pgTable(
  "feedback",
  {
    id: pk(),
    /** "idea" | "problem" | "other". */
    kind: text("kind").notNull(),
    message: text("message").notNull(),
    /** Where a reply goes: the customer's account address, or what a visitor typed. */
    email: text("email").notNull(),
    name: text("name"),
    /** "dashboard" (a signed-in customer) | "website" (anyone on the public site). */
    source: text("source").notNull(),
    /** The signed-in customer, and their workspace at the time. */
    userId: userId(),
    organizationId: text("organization_id").references(() => organization.id, { onDelete: "set null" }),
    /** The page they were on when they wrote it. */
    pageUrl: text("page_url"),
    /** The language they wrote from; a reply is sent in it. */
    locale: text("locale").default("en").notNull(),
    /**
     * Before migration 0062, a message's one screenshot. 0062 copied these
     * into feedback_screenshots, which holds every picture since (up to
     * five); the app no longer reads or writes them. A later migration
     * drops them, after copying any sent by the old code in between.
     */
    screenshot: bytea("screenshot"),
    screenshotType: text("screenshot_type"),
    /** "new" | "planned" | "done" | "wont_do". */
    status: text("status").default("new").notNull(),
    /** Every reply sent to the sender, oldest first. */
    replies: jsonb("replies")
      .$type<{ message: string; by: string; at: string; status: string | null }[]>()
      .default([])
      .notNull(),
    /** Who sent it, as the hashed visitor key (lib/visitor-key.ts): for limits only, never shown. */
    visitor: text("visitor"),
    ...timestamps,
  },
  (table) => [
    index("feedback_status_created_idx").on(table.status, table.createdAt),
    index("feedback_created_idx").on(table.createdAt),
  ],
);

/**
 * The pictures sent with a feedback message (client, 2026-10-19: several,
 * not one), in the order they were added. Each is re-encoded as WebP, at
 * most 1,600 px wide. Kept here rather than in the public picture bucket: a
 * screenshot of someone's dashboard is private. Served to administrators
 * alone (app/(site)/admin/feedback/[id]/screenshots/[n]); deleted with the message.
 */
export const feedbackScreenshots = pgTable(
  "feedback_screenshots",
  {
    id: pk(),
    feedbackId: uuid("feedback_id")
      .notNull()
      .references(() => feedback.id, { onDelete: "cascade" }),
    /** 1, 2, 3... as the sender added them. */
    position: integer("position").notNull(),
    data: bytea("data").notNull(),
    type: text("type").default("image/webp").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("feedback_screenshots_feedback_position_uidx").on(table.feedbackId, table.position)],
);

/**
 * The articles a customer's WordPress site already has, in every language,
 * read from its public REST API (lib/sites/inventory.ts; client 2026-10-20,
 * Image Studio: "it should search for the actual blog posts first, and come
 * with a new article idea"). Planning skips topics they cover; translations
 * link to the post in their own language. Replaced whole on every read.
 */
export const sitePosts = pgTable(
  "site_posts",
  {
    id: pk(),
    websiteId: websiteId(),
    /** WordPress's REST base for its type: "posts", or a custom type such as "custom_post". */
    postType: text("post_type").notNull(),
    remoteId: integer("remote_id").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    /** Its language on a multilingual (WPML) site, "it"; null on a single-language one. */
    language: text("language"),
    publishedAt: timestamp("published_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("site_posts_website_url_uidx").on(table.websiteId, table.url),
    index("site_posts_website_language_idx").on(table.websiteId, table.language),
  ],
);

/**
 * The pictures in a customer's WordPress media library, read from its public
 * REST API (lib/sites/inventory.ts; client 2026-10-20, Image Studio: "it
 * should searching for images from our current images and place inside the
 * article, the same for feature image"). Their alt text and title say what
 * each shows. Replaced whole on every read.
 */
export const siteImages = pgTable(
  "site_images",
  {
    id: pk(),
    websiteId: websiteId(),
    /** The attachment's id in WordPress. */
    remoteId: integer("remote_id").notNull(),
    url: text("url").notNull(),
    alt: text("alt"),
    title: text("title"),
    caption: text("caption"),
    width: integer("width"),
    height: integer("height"),
    uploadedAt: timestamp("uploaded_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("site_images_website_remote_uidx").on(table.websiteId, table.remoteId)],
);

/**
 * Each try at translating a live article into one of its website's extra
 * languages (lib/articles/translations.ts). Counted BEFORE the paid call, so
 * a translation that keeps failing - or a job that dies mid-call - is paid
 * for a bounded number of times (TRANSLATION_MAX_TRIES), never once per run.
 */
export const articleTranslationAttempts = pgTable(
  "article_translation_attempts",
  {
    id: pk(),
    articleId: uuid("article_id")
      .references(() => articles.id, { onDelete: "cascade" })
      .notNull(),
    language: text("language").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    lastError: text("last_error"),
    lastTriedAt: timestamp("last_tried_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("article_translation_attempts_uidx").on(table.articleId, table.language)],
);

/**
 * Social media (client, 2026-10-27; docs/social-media.md): a website's
 * accounts on Reddit, Quora, X, Threads, Pinterest and Bluesky, one per
 * platform.
 *
 * Quora is a username only - it has no API, so everything there is posted by
 * the customer with one click. The others are connected through bundle.social
 * when it is configured (bundleAccountId set), which lets RepGet publish the
 * customer's OWN posts itself; without it they are a username too, and own
 * posts are one-click like replies.
 */
export const socialAccounts = pgTable(
  "social_accounts",
  {
    id: pk(),
    websiteId: websiteId(),
    /** SOCIAL_PLATFORMS (lib/social/platforms.ts): reddit | quora | x | threads. */
    platform: text("platform").notNull(),
    /** Without the @ or u/. */
    username: text("username").notNull(),
    /** bundle.social's id for the connected account; null for a username only. */
    bundleAccountId: text("bundle_account_id"),
    /** RepGet publishes the own posts itself (bundle.social accounts only). */
    autoPost: boolean("auto_post").default(true).notNull(),
    /** Where own posts go: the Pinterest board's name. Reddit posts go to the profile (u/username). */
    target: text("target"),
    /**
     * Automatic posting stopped after the platform refused a post or limited
     * the account (lib/social/publish.ts) - so a problem is never repeated
     * daily into a ban. The customer resumes it.
     */
    pausedAt: timestamp("paused_at"),
    pausedReason: text("paused_reason"),
    /**
     * The end of the account's warm-up: no links or product names before it
     * (client: the first 7 days). Set when the account is connected.
     */
    warmupEndsAt: timestamp("warmup_ends_at").notNull(),
    ...timestamps,
  },
  (table) => [uniqueIndex("social_accounts_website_platform_uidx").on(table.websiteId, table.platform)],
);

/**
 * The bundle.social team that holds a website's connected accounts - one per
 * website, as bundle.social recommends ("one team per brand"), created on the
 * first connection.
 */
export const socialTeams = pgTable("social_teams", {
  websiteId: uuid("website_id")
    .primaryKey()
    .references(() => websites.id, { onDelete: "cascade" }),
  teamId: text("team_id").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * The suggestions: up to SUGGESTIONS_PER_DAY a website a day.
 *
 * kind "reply" answers someone else's discussion (threadUrl) and is always
 * posted by the customer with one click. kind "post" is the customer's own
 * post: published by RepGet at scheduledFor when the account is connected
 * through bundle.social, otherwise one-click as well.
 *
 * status: new -> posted (one click), or scheduled -> posting -> posted |
 * failed (published by RepGet); dismissed when the customer skips it. draft
 * is a new one the customer edited and saved without posting (the
 * Opportunities page's Drafts, 2026-11-03): still one-click, never published
 * by RepGet. A post's credit is charged under creditSpendKey, once.
 */
export const socialSuggestions = pgTable(
  "social_suggestions",
  {
    id: pk(),
    websiteId: websiteId(),
    platform: text("platform").notNull(),
    kind: text("kind").notNull(),
    /** The UTC day it was suggested on, for the daily count. */
    day: date("day").notNull(),
    /** The discussion a reply answers. Unique per website, so one is never suggested twice. */
    threadUrl: text("thread_url"),
    threadTitle: text("thread_title"),
    threadSnippet: text("thread_snippet"),
    /** A Reddit post's title, a Pin's title. */
    title: text("title"),
    body: text("body").notNull(),
    /** A Pin's image (the article's own picture). */
    imageUrl: text("image_url"),
    /** Where a Pin links to, or a Bluesky post's link card: never during the warm-up. */
    link: text("link"),
    /** Written during the account's warm-up: no links or product names. */
    warmup: boolean("warmup").default(false).notNull(),
    status: text("status").default("new").notNull(),
    scheduledFor: timestamp("scheduled_for"),
    creditSpendKey: text("credit_spend_key"),
    bundlePostId: text("bundle_post_id"),
    /** Where the published post can be seen, when the platform says. */
    postedUrl: text("posted_url"),
    error: text("error"),
    postedAt: timestamp("posted_at"),
    /* --- Dec 12 social formats (0119) --- */
    /** A Pin's alt text, written by the AI with the post and editable on review; null = the title (as before). */
    altText: text("alt_text"),
    ...timestamps,
  },
  (table) => [
    index("social_suggestions_website_day_idx").on(table.websiteId, table.day),
    uniqueIndex("social_suggestions_thread_uidx")
      .on(table.websiteId, table.threadUrl)
      .where(sql`${table.threadUrl} is not null`),
  ],
);

/**
 * Videos (client, 2026-10-29; docs/videos.md): a website's video settings.
 * One row per website, written when the customer first changes something;
 * no row means the defaults (lib/video/settings.ts).
 *
 * The accounts videos are published to (Instagram, TikTok, YouTube, Facebook, Pinterest)
 * are social_accounts rows like the other platforms', in the same
 * bundle.social team.
 */
export const videoSettings = pgTable("video_settings", {
  websiteId: uuid("website_id")
    .primaryKey()
    .references(() => websites.id, { onDelete: "cascade" }),
  /** VIDEO_STYLES (lib/video/formats.ts): the style new ideas use. */
  style: text("style").default("bold").notNull(),
  /** The AI voice (VOICES); null = no voice. */
  voice: text("voice").default("coral"),
  music: boolean("music").default(true).notNull(),
  captions: boolean("captions").default(true).notNull(),
  /** manual: the customer presses Publish; auto: RepGet publishes each ready video at the next good time. */
  publishMode: text("publish_mode").default("manual").notNull(),
  /** VIDEO_PLATFORMS a video goes to, of those connected. */
  platforms: jsonb("platforms").$type<string[]>().default(["instagram", "tiktok", "youtube", "facebook"]).notNull(),
  /** The customer's logo for the closing card; null uses the website's icon. */
  logoUrl: text("logo_url"),
  /*
    Viral social content (client, 2026-11-12; lib/video/formats.ts). Audience,
    language, market, tone and avoided topics are NOT here: they are the
    website's profile (websites) and Brand Voice (brand_voice), shared.
  */
  /** Percent of each batch written as viral ideas, 0-100 in steps of 10. */
  viralMix: integer("viral_mix").default(40).notNull(),
  /** CONTENT_GOALS: how the non-viral rest is split (NON_VIRAL_SPLIT). */
  goal: text("goal").default("balanced").notNull(),
  /** VIRAL_TECHNIQUES chosen. */
  techniques: jsonb("techniques").$type<string[]>().default(["curiosity_hooks", "trend_inspired", "myth_busting"]).notNull(),
  /** Trend-inspired concepts from proven formats and niche knowledge; never labelled "currently trending" without data. */
  trendInspired: boolean("trend_inspired").default(true).notNull(),
  /** Topics to prioritise (the only audience field the profile did not have). */
  priorityTopics: text("priority_topics"),
  /** TONE_PRESETS, applied next to brand_voice.tone (never replacing it). */
  tonePreset: text("tone_preset").default("professional").notNull(),
  /** Noncritical creative preferences (HUMOR_LEVELS; controversy; stronger language). */
  humor: text("humor").default("light").notNull(),
  allowControversial: boolean("allow_controversial").default(false).notNull(),
  strongLanguage: boolean("strong_language").default(false).notNull(),
  /** Brand safety: figures need a person's check, controversial angles need approval, before automatic publishing. */
  requireFactReview: boolean("require_fact_review").default(true).notNull(),
  requireControversyReview: boolean("require_controversy_review").default(true).notNull(),
  /** VIDEO_FORMATS ideas may use. */
  formats: jsonb("formats").$type<string[]>().default(["reel", "story", "carousel"]).notNull(),
  /** DURATION_RANGES. */
  duration: text("duration").default("30-45").notNull(),
  /** AUDIO_MODES; NARRATION_STYLES; CAPTION_STYLES; MUSIC_DIRECTIONS. */
  audioMode: text("audio_mode").default("auto").notNull(),
  narration: text("narration").default("natural").notNull(),
  captionStyle: text("caption_style").default("bold").notNull(),
  musicDirection: text("music_direction").default("auto").notNull(),
  /** CLIP_SOUNDS: the sound of videos built on an AI clip (lib/video/clip-sound.ts; client, 2026-12-03). */
  clipSound: text("clip_sound").default("original").notNull(),
  showHook: boolean("show_hook").default(true).notNull(),
  includeCta: boolean("include_cta").default(true).notNull(),
  defaultCta: text("default_cta"),
  /** POSTING_FREQUENCIES for automatic posting; null = as before 2026-11-12 (each made video at the next best hour). */
  frequency: text("frequency"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * The batches of ideas a website asked for on a UTC day (client,
 * 2026-11-12): slot 0 is the free daily batch (DAILY_BATCH_SIZE), slots
 * 1..EXTRA_BATCHES_PER_DAY the free extra ones (EXTRA_BATCH_SIZE each).
 * The unique (website, day, slot) is the reservation: two requests at once
 * never get the same slot, and a skipped idea never gives a slot back.
 */
export const videoIdeaBatches = pgTable(
  "video_idea_batches",
  {
    id: pk(),
    websiteId: websiteId(),
    day: date("day").notNull(),
    slot: integer("slot").notNull(),
    /** BATCH_KINDS */
    kind: text("kind").notNull(),
    /** BATCH_STATUSES */
    status: text("status").default("reserved").notNull(),
    /** Ideas asked for, and written. */
    size: integer("size").notNull(),
    created: integer("created").default(0).notNull(),
    /** Writing attempts (bounded). */
    attempts: integer("attempts").default(0).notNull(),
    requestedBy: text("requested_by"),
    /** button | chat | job */
    requestedVia: text("requested_via"),
    /** The caller's idempotency key: the same key never reserves a second slot. */
    requestKey: text("request_key"),
    error: text("error"),
    finishedAt: timestamp("finished_at"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("video_idea_batches_slot_uq").on(table.websiteId, table.day, table.slot),
    uniqueIndex("video_idea_batches_key_uq").on(table.websiteId, table.requestKey),
  ],
);

/** The customer's own pictures and clips, used in the videos' scenes. */
export const videoMedia = pgTable(
  "video_media",
  {
    id: pk(),
    websiteId: websiteId(),
    url: text("url").notNull(),
    /** image | video */
    kind: text("kind").notNull(),
    name: text("name"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("video_media_website_idx").on(table.websiteId)],
);

/**
 * The ideas: IDEAS_PER_DAY a website a day, each a script the customer swipes.
 *
 * status: new -> approved (charged one credit, creditSpendKey) -> making ->
 * ready -> scheduled -> posting -> posted | failed; skipped when the customer
 * swipes it away. A video that could not be made gives its credit back.
 */
export const videoIdeas = pgTable(
  "video_ideas",
  {
    id: pk(),
    websiteId: websiteId(),
    /** The UTC day it was suggested on, for the daily count. */
    day: date("day").notNull(),
    /** reel | carousel */
    format: text("format").default("reel").notNull(),
    style: text("style").notNull(),
    /** The website's language the script is written in (ISO code). */
    language: text("language").notNull(),
    /** A short name for the idea, shown on its card. */
    title: text("title").notNull(),
    /** VideoScript (lib/video/formats.ts). */
    script: jsonb("script").notNull(),
    /** The text posted with the video, hashtags included. */
    caption: text("caption").notNull(),
    /** The article the idea comes from, for its pictures; null for a general idea. */
    articleId: uuid("article_id"),
    /** Pictures and clips for its scenes (MediaItem[]). */
    media: jsonb("media").$type<{ url: string; kind: string }[]>().default([]).notNull(),
    /** Chosen when it is approved: the voice (null = none), music track id (null = none), captions. */
    voice: text("voice"),
    musicTrack: text("music_track"),
    captions: boolean("captions").default(true).notNull(),
    status: text("status").default("new").notNull(),
    approvedAt: timestamp("approved_at"),
    /** Who made it (a user id, kept for the record) and how: MakeVia (button, swipe, key, retry, chat). */
    approvedBy: text("approved_by"),
    approvedVia: text("approved_via"),
    creditSpendKey: text("credit_spend_key"),
    /** The voice track and its timing (CaptionWord[] and scene starts). */
    voiceUrl: text("voice_url"),
    timing: jsonb("timing"),
    durationMs: integer("duration_ms"),
    /** The finished reel, or the carousel's slides. */
    videoUrl: text("video_url"),
    slideUrls: jsonb("slide_urls").$type<string[]>(),
    coverUrl: text("cover_url"),
    /** The platforms it goes to, and when. */
    platforms: jsonb("platforms").$type<string[]>(),
    scheduledFor: timestamp("scheduled_for"),
    bundlePostId: text("bundle_post_id"),
    /** Per platform: where it can be seen. */
    postedUrls: jsonb("posted_urls").$type<Record<string, string>>(),
    /** Per platform: views, likes, comments and shares, read daily. */
    stats: jsonb("stats").$type<Record<string, { views: number; likes: number; comments: number; shares: number }>>(),
    statsAt: timestamp("stats_at"),
    /** When the "1,000 views" email went out, so it goes once. */
    milestoneAt: timestamp("milestone_at"),
    /** When its files were deleted from storage (FILE_DAYS after posting). */
    filesDeletedAt: timestamp("files_deleted_at"),
    error: text("error"),
    postedAt: timestamp("posted_at"),
    /* Viral social content (client, 2026-11-12; types in lib/video/formats.ts). */
    /** IDEA_CATEGORIES; ideas written before 2026-11-12 are educational. */
    category: text("category").default("educational").notNull(),
    /** CREATIVE_DIRECTIONS; "animated" = the original templates (style). */
    direction: text("direction").default("animated").notNull(),
    /** The batch it was written in (video_idea_batches); null before 2026-11-12. */
    batchId: uuid("batch_id").references(() => videoIdeaBatches.id, { onDelete: "set null" }),
    /** Viral: why it could perform well (never a promise) and its technique tags. */
    why: text("why"),
    techniques: jsonb("techniques").$type<string[]>().default([]).notNull(),
    /** ShotPlan: how each scene is produced. null before 2026-11-12 (animated). */
    plan: jsonb("plan"),
    /** ProductionChoices: audio, narration, captions, music, duration, hook/CTA. null = derived from voice/captions/musicTrack. */
    production: jsonb("production"),
    /** IdeaOverrides: this video's audience/tone/avoid, never the global profile. */
    overrides: jsonb("overrides").$type<Record<string, string>>().default({}).notNull(),
    /** ResolvedAsset[]: the real pictures/clips used, with provenance and licence. */
    assets: jsonb("assets").$type<Record<string, unknown>[]>().default([]).notNull(),
    /** FactClaim[]: factual statements and their source; an unsourced one needs review. */
    claims: jsonb("claims").$type<{ text: string; source: string | null }[]>().default([]).notNull(),
    /** REVIEW_STATUSES / REVIEW_REASONS; an approval holds only for the content hash it was given on. */
    reviewStatus: text("review_status").default("none").notNull(),
    reviewReasons: jsonb("review_reasons").$type<string[]>().default([]).notNull(),
    reviewedHash: text("reviewed_hash"),
    reviewedBy: text("reviewed_by"),
    reviewedAt: timestamp("reviewed_at"),
    /** CostLedger: internal production cost across every attempt. */
    cost: jsonb("cost"),
    /** NativeAudioSelection for Instagram; the video sent there then has no RepGet music (altVideoUrl). */
    nativeAudio: jsonb("native_audio"),
    altVideoUrl: text("alt_video_url"),
    /* --- Dec 12 social formats (0119; lib/social/capabilities.ts) --- */
    /** A Pin's alt text, written by the AI with the caption and editable in Review & publish; null = from the title. */
    altText: text("alt_text"),
    /** A carousel's slides as a slideshow Short (YouTube; lib/video/slideshow.ts), made when first needed. */
    slideshowUrl: text("slideshow_url"),
    /** When a slideshow render was claimed (lib/video/slideshow.ts): one render per idea; a claim older than SLIDESHOW_CLAIM_MS has expired. */
    slideshowRenderingAt: timestamp("slideshow_rendering_at"),
    /** Per destination: DestinationState. */
    destinations: jsonb("destinations").$type<Record<string, unknown>>().default({}).notNull(),
    ...timestamps,
  },
  (table) => [
    index("video_ideas_website_day_idx").on(table.websiteId, table.day),
    index("video_ideas_status_idx").on(table.status),
    index("video_ideas_batch_idx").on(table.batchId),
  ],
);

/**
 * Licensed stock pictures and clips RepGet stored (providers forbid
 * permanent hotlinking), with provenance and licence: reused across videos.
 */
export const videoStockAssets = pgTable(
  "video_stock_assets",
  {
    id: pk(),
    provider: text("provider").notNull(),
    providerId: text("provider_id").notNull(),
    /** image | video */
    kind: text("kind").notNull(),
    /** RepGet's stored copy. */
    url: text("url").notNull(),
    width: integer("width"),
    height: integer("height"),
    durationMs: integer("duration_ms"),
    licence: text("licence").notNull(),
    sourceUrl: text("source_url"),
    author: text("author"),
    query: text("query"),
    /** What fetching it cost, when the provider charges (null = free or unknown, see licence notes). */
    costUsd: numeric("cost_usd", { precision: 10, scale: 6 }),
    lastUsedAt: timestamp("last_used_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("video_stock_assets_provider_uq").on(table.provider, table.providerId, table.kind)],
);

/**
 * Automatic posting slots: one video per website per hour. The unique index
 * reserves a slot atomically, so simultaneous jobs never take the same one.
 */
export const videoScheduleSlots = pgTable(
  "video_schedule_slots",
  {
    id: pk(),
    websiteId: websiteId(),
    /** UTC, on the hour. */
    at: timestamp("at").notNull(),
    ideaId: uuid("idea_id")
      .notNull()
      .references(() => videoIdeas.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("video_schedule_slots_uq").on(table.websiteId, table.at),
    uniqueIndex("video_schedule_slots_idea_uq").on(table.ideaId),
  ],
);

/**
 * Spending limits for metered providers (X posting, 2026-11-12): a monthly
 * limit, and what is reserved and spent against it. A reservation is one
 * conditional UPDATE (reserved + spent + amount <= limit), so simultaneous
 * posts never overspend.
 */
export const providerSpend = pgTable(
  "provider_spend",
  {
    id: pk(),
    /** e.g. "x_posts" */
    scope: text("scope").notNull(),
    /** A UTC month, "2026-11". */
    period: text("period").notNull(),
    limitUsd: numeric("limit_usd", { precision: 12, scale: 6 }).notNull(),
    reservedUsd: numeric("reserved_usd", { precision: 12, scale: 6 }).default("0").notNull(),
    spentUsd: numeric("spent_usd", { precision: 12, scale: 6 }).default("0").notNull(),
    ...timestamps,
  },
  (table) => [uniqueIndex("provider_spend_scope_period_uq").on(table.scope, table.period)],
);

/** Each reservation against provider_spend: reserved -> charged | released, once per key. */
export const providerSpendEvents = pgTable(
  "provider_spend_events",
  {
    id: pk(),
    scope: text("scope").notNull(),
    period: text("period").notNull(),
    /** Idempotency key (e.g. "x:<ideaId>:<attempt>"). */
    key: text("key").notNull(),
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "set null" }),
    ideaId: uuid("idea_id"),
    amountUsd: numeric("amount_usd", { precision: 12, scale: 6 }).notNull(),
    /** reserved | charged | released */
    status: text("status").default("reserved").notNull(),
    note: text("note"),
    ...timestamps,
  },
  (table) => [uniqueIndex("provider_spend_events_key_uq").on(table.key), index("provider_spend_events_period_idx").on(table.scope, table.period)],
);

/* ------------------------------------------------------------------------- */
/* AI chat (docs/ai-chat.md)                                                  */
/* ------------------------------------------------------------------------- */

/**
 * A conversation with the assistant on the Home page, about one website. Kept
 * CHAT_KEEP_DAYS after its last message (lib/chat/cleanup), then deleted.
 */
export const chatThreads = pgTable(
  "chat_threads",
  {
    id: pk(),
    organizationId: organizationId(),
    websiteId: websiteId(),
    userId: userId(),
    /** The first question, shortened: the history list shows it. */
    title: text("title").notNull(),
    ...timestamps,
  },
  (table) => [index("chat_threads_website_idx").on(table.websiteId, table.updatedAt)],
);

/**
 * One message. A user message is free (one of the workspace's free messages of
 * the day) or charged one credit (creditSpendKey). An assistant message keeps
 * its text and the RepGet pages it points to.
 */
export const chatMessages = pgTable(
  "chat_messages",
  {
    id: pk(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => chatThreads.id, { onDelete: "cascade" }),
    organizationId: organizationId(),
    userId: userId(),
    /** user | assistant */
    role: text("role").notNull(),
    text: text("text").notNull(),
    /** Assistant: the pages linked under the answer ({ label, href }). */
    links: jsonb("links").$type<{ label: string; href: string }[]>().default([]).notNull(),
    /** User: true when it was one of the day's free messages. */
    free: boolean("free").default(false).notNull(),
    creditSpendKey: text("credit_spend_key"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("chat_messages_thread_idx").on(table.threadId, table.createdAt),
    index("chat_messages_org_day_idx").on(table.organizationId, table.role, table.createdAt),
  ],
);

/**
 * Something the assistant offers to do. Nothing runs until a person presses
 * Confirm: proposed -> done | failed, or cancelled. The action runs through the
 * same server action as its own page, with that page's checks and price.
 */
export const chatActions = pgTable(
  "chat_actions",
  {
    id: pk(),
    threadId: uuid("thread_id")
      .notNull()
      .references(() => chatThreads.id, { onDelete: "cascade" }),
    messageId: uuid("message_id")
      .notNull()
      .references(() => chatMessages.id, { onDelete: "cascade" }),
    websiteId: websiteId(),
    /** CHAT_ACTION_KINDS (lib/chat/actions-catalog.ts) */
    kind: text("kind").notNull(),
    input: jsonb("input").$type<Record<string, unknown>>().default({}).notNull(),
    /** What the card says it will do: the topics, the article or video title, the address. */
    details: text("details").default("").notNull(),
    status: text("status").default("proposed").notNull(),
    /** What happened, for the card: a short note or an error. */
    outcome: text("outcome"),
    decidedBy: text("decided_by").references(() => user.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("chat_actions_message_idx").on(table.messageId)],
);

/* ------------------------------------------------------------------------- */
/* Lifecycle emails                                                           */
/* ------------------------------------------------------------------------- */

/**
 * Every lifecycle email (lib/email/lifecycle.ts, docs/emails.md): one row per
 * recipient scope, kind and dedupe key, CLAIMED before the email is sent.
 *
 * The unique index is the whole guarantee. The moments these emails follow
 * are retried - a webhook redelivered, an Inngest step re-run, two syncs of
 * one subscription - and an email cannot be taken back. So the row is
 * inserted first ("sending"), and only the caller whose insert won sends;
 * every other attempt finds the row and stops. Only a "failed" row may be
 * claimed again, a few times (attempts), so a Resend outage delays an email
 * rather than losing it.
 *
 * scope is "org:<id>" for an email about a workspace (sent to its owner) and
 * "user:<id>" for one about a person, so the key is unique without two
 * nullable columns. status: sending -> sent | failed | skipped (reason says
 * why: unsubscribed, no_recipient, nothing_to_send...). Nothing is written
 * while the kill switch is off - see lifecycleEmailsEnabled.
 */
export const lifecycleEmails = pgTable(
  "lifecycle_emails",
  {
    id: pk(),
    organizationId: text("organization_id").references(() => organization.id, { onDelete: "cascade" }),
    userId: userId(),
    scope: text("scope").notNull(),
    /** LIFECYCLE_KINDS (lib/email/lifecycle-copy.ts). */
    kind: text("kind").notNull(),
    /** What makes this email one of a kind: a subscription, an article, an ISO week. */
    dedupeKey: text("dedupe_key").notNull(),
    /** The address it went to; null when nobody could be found. */
    recipient: text("recipient"),
    locale: text("locale"),
    status: text("status").default("sending").notNull(),
    reason: text("reason"),
    /** Resend's message id, for looking a delivery up in its dashboard. */
    providerMessageId: text("provider_message_id"),
    attempts: integer("attempts").default(1).notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("lifecycle_emails_dedupe_uidx").on(table.scope, table.kind, table.dedupeKey),
    index("lifecycle_emails_created_idx").on(table.createdAt),
  ],
);

/**
 * A person's email choices. No row means the defaults: every email.
 *
 * Only the non-essential emails ("tips and reports": the setup reminder,
 * article and video updates, the weekly summary) can be turned off - from
 * Settings, or without signing in from the link in each of them. Emails
 * about billing, failures and the free period are always sent.
 */
export const emailPreferences = pgTable("email_preferences", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  tips: boolean("tips").default(true).notNull(),
  /** "settings" | "link": where tips was last changed. */
  tipsChangedVia: text("tips_changed_via"),
  /**
   * The browser's language at sign-up, for emails to someone who never chose
   * one in Settings (user.locale stays null, as resolveAppLocale wants).
   */
  signupLocale: text("signup_locale"),
  ...timestamps,
});

/* ------------------------------------------------------------------------- */
/* Email broadcasts (ticket 2026-11-24, migration 0097)                       */
/* ------------------------------------------------------------------------- */

/**
 * One email an administrator writes once and sends to many registered users
 * (Admin -> Email broadcasts; lib/broadcasts). The content is frozen from the
 * moment it starts: nothing edits a row that is not a draft or scheduled.
 *
 * status: draft -> scheduled -> sending -> sent, or cancelled from scheduled
 * or sending. Counts are read from its recipients, never stored.
 */
export const emailBroadcasts = pgTable(
  "email_broadcasts",
  {
    id: pk(),
    /** BROADCAST_AUDIENCES (lib/broadcasts/shared.ts): all | free | paid | inactive | person. */
    audience: text("audience").default("all").notNull(),
    /**
     * The one account a "person" broadcast goes to (owner, 2026-11-27: email
     * one person from Admin -> Users). Null for every other audience, and once
     * that account is deleted - a draft for a deleted account reaches nobody.
     */
    personId: text("person_id").references(() => user.id, { onDelete: "set null" }),
    subject: text("subject").notNull(),
    /** The large title inside the email; empty means the subject. */
    heading: text("heading").default("").notNull(),
    /** The grey line after the subject in an inbox list. */
    previewText: text("preview_text").default("").notNull(),
    /** Sanitised HTML: paragraphs, bold, italic, lists and links only (lib/broadcasts/content.ts). */
    bodyHtml: text("body_html").default("").notNull(),
    /** Pictures under the message, in order: our own stored addresses only. */
    images: jsonb("images").$type<{ url: string; alt: string }[]>().default([]).notNull(),
    ctaLabel: text("cta_label"),
    /** https only. */
    ctaUrl: text("cta_url"),
    status: text("status").default("draft").notNull(),
    /** Optimistic locking: bumped by every save, so two administrators cannot overwrite each other. */
    revision: integer("revision").default(0).notNull(),
    scheduledFor: timestamp("scheduled_for"),
    startedAt: timestamp("started_at"),
    finishedAt: timestamp("finished_at"),
    /** How many people it was addressed to when it started; those who opt out meanwhile are skipped. */
    recipientCount: integer("recipient_count"),
    /** Administrators' emails, as admin_audit_log records actors. */
    createdBy: text("created_by").notNull(),
    updatedBy: text("updated_by"),
    /** Who pressed Send, or scheduled it. */
    sentBy: text("sent_by"),
    cancelledBy: text("cancelled_by"),
    cancelledAt: timestamp("cancelled_at"),
    ...timestamps,
  },
  (table) => [
    index("email_broadcasts_status_idx").on(table.status, table.scheduledFor),
    index("email_broadcasts_created_idx").on(table.createdAt),
    check("email_broadcasts_status_check", sql`${table.status} in ('draft', 'scheduled', 'sending', 'sent', 'cancelled')`),
    check("email_broadcasts_audience_check", sql`${table.audience} in ('all', 'free', 'paid', 'inactive', 'person')`),
    check("email_broadcasts_scheduled_check", sql`${table.status} <> 'scheduled' or ${table.scheduledFor} is not null`),
  ],
);

/**
 * One person a broadcast is addressed to, written when it starts. The unique
 * pair is what makes a second email to the same person impossible: the row is
 * claimed (queued -> sending) before the send, and its id is Resend's
 * idempotency key. Deleting the account deletes the row.
 *
 * status: queued -> sending -> sent | failed | skipped (reason says why).
 */
export const emailBroadcastRecipients = pgTable(
  "email_broadcast_recipients",
  {
    id: pk(),
    broadcastId: uuid("broadcast_id")
      .notNull()
      .references(() => emailBroadcasts.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The address it went to; null until it is sent. */
    email: text("email"),
    status: text("status").default("queued").notNull(),
    reason: text("reason"),
    attempts: integer("attempts").default(0).notNull(),
    /** After a failed attempt: not before this. */
    nextAttemptAt: timestamp("next_attempt_at"),
    claimedAt: timestamp("claimed_at"),
    sentAt: timestamp("sent_at"),
    /** Resend's message id, for looking a delivery up in its dashboard. */
    providerMessageId: text("provider_message_id"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("email_broadcast_recipients_once_uidx").on(table.broadcastId, table.userId),
    index("email_broadcast_recipients_queue_idx").on(table.broadcastId, table.status, table.nextAttemptAt),
    index("email_broadcast_recipients_user_idx").on(table.userId),
    check("email_broadcast_recipients_status_check", sql`${table.status} in ('queued', 'sending', 'sent', 'failed', 'skipped')`),
  ],
);

/* ------------------------------------------------------------------------- */
/* Rewarded ads on Earn Credits (ticket 2026-11-13, area "ads")              */
/* ------------------------------------------------------------------------- */

/**
 * One "Watch an ad to earn credits" attempt (lib/earn/rewarded-ads.ts): created
 * when the member opts in on the card, BEFORE any ad is requested, and closed
 * once - granted (the credits, in the same transaction, with the ledger key
 * "rewarded-ad:<id>"), cancelled (closed early, no ad, blocked), rejected
 * (failed a check at the claim) or expired.
 *
 * A grant follows Google Publisher Tag's rewardedSlotGranted event in the
 * browser: plausibility checks here, not proof (Google offers no per-user
 * verification for web rewarded ads through GPT). So every bound is enforced
 * on these rows: one open attempt per person (partial unique index), a daily
 * limit per person, caps per workspace and across RepGet, a cooldown, a
 * shortest and a longest time from start to reward.
 *
 * Times are written by the application (UTC wall-clock), never defaultNow():
 * the bounds are compared in the application. `day` is the UTC day the
 * attempt started, which is the day it counts for.
 *
 * `status`: started -> granted | cancelled | rejected | expired.
 */
export const rewardedAdViews = pgTable(
  "rewarded_ad_views",
  {
    id: pk(),
    organizationId: organizationId(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    status: text("status").default("started").notNull(),
    /** Why it closed without a grant: closed_early, no_fill, unsupported, blocked, superseded, too_early, limit... */
    reason: text("reason"),
    /** The reward promised when it started; a later change of the setting does not alter it. */
    rewardCredits: integer("reward_credits").notNull(),
    day: date("day").notNull(),
    startedAt: timestamp("started_at").notNull(),
    endedAt: timestamp("ended_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("rewarded_ad_views_one_open_uidx")
      .on(table.userId)
      .where(sql`${table.status} = 'started'`),
    index("rewarded_ad_views_user_day_idx").on(table.userId, table.day, table.status),
    index("rewarded_ad_views_org_day_idx").on(table.organizationId, table.day, table.status),
    index("rewarded_ad_views_day_idx").on(table.day, table.status),
    check("rewarded_ad_views_reward_check", sql`${table.rewardCredits} > 0`),
  ],
);

/* ------------------------------------------------------------------------- */
/* The Free Forever plan (lib/plans/free-plan.ts, 2026-11-19)                 */
/* ------------------------------------------------------------------------- */

/**
 * The workspaces that started Free, one row each: their Free website, and
 * when they started. This IS the Free plan - it has no plans row and no
 * subscription (nothing is charged, nothing at Stripe or PayPal) - and the
 * launch counter is the number of rows ("430 / 500 free spots taken"),
 * admitted one at a time under a lock against the cap
 * (lib/plans/free-plan-server.ts startFreePlan).
 *
 * ONE PER WORKSPACE, ONE PER WEBSITE, ONE PER DOMAIN (unique indexes): Free
 * covers one website, and a domain cannot be on two Free accounts (the
 * client's worry is AI cost, and a second free account for the same site is
 * the cheapest way to double it). `domain` is lower-case without "www.".
 *
 * A subscription on the website always wins (lib/usage.ts resolvePlan), so
 * upgrading needs no change here: the row stays as the launch dashboard's
 * history ("converted to paid"). Deleting the website keeps the row, with a
 * null website: the workspace has used its Free start.
 */
export const freePlanAccounts = pgTable(
  "free_plan_accounts",
  {
    id: pk(),
    organizationId: organizationId(),
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "set null" }),
    domain: text("domain").notNull(),
    /** Who pressed "Start Free". */
    userId: userId(),
    startedAt: timestamp("started_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("free_plan_accounts_org_uidx").on(table.organizationId),
    uniqueIndex("free_plan_accounts_website_uidx").on(table.websiteId),
    uniqueIndex("free_plan_accounts_domain_uidx").on(table.domain),
    index("free_plan_accounts_started_idx").on(table.startedAt),
  ],
);

/**
 * What the launch dashboard cannot derive from other tables: a Free
 * workspace pressing an upgrade prompt (kind "upgrade_click", with where:
 * `source`). Checkouts started and plans bought are read from
 * billing_checkouts and subscriptions instead.
 */
export const freePlanEvents = pgTable(
  "free_plan_events",
  {
    id: pk(),
    organizationId: organizationId(),
    userId: userId(),
    kind: text("kind").notNull(),
    source: text("source"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("free_plan_events_org_kind_idx").on(table.organizationId, table.kind)],
);

/* ------------------------------------------------------------------------- */
/* The Network ("Growth Club", Daniel 2026-12-04) - docs/network.md           */
/* ------------------------------------------------------------------------- */

/**
 * One public business profile per website (/@<handle>), auto-created for
 * every listable website and for RepGet's own blog profiles (blog_profile_id).
 * Business information only - never a person's details. "club", not
 * "network": network_sites is the Partner Network (the backlink exchange).
 *
 * dofollow_source/dofollow_until are the RESOLVED link state, recomputed by
 * lib/club/dofollow.ts syncDofollow from the facts (a paid subscription, the
 * purchased_* grant, badge_ok); each source carries an end so a stale row
 * expires by itself.
 */
export const clubProfiles = pgTable(
  "club_profiles",
  {
    id: pk(),
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "cascade" }),
    /** The owning workspace; null for a team profile with no website. */
    organizationId: text("organization_id").references(() => organization.id, { onDelete: "cascade" }),
    /** RepGet's own profile (blog_profiles): its blog comments link here. */
    blogProfileId: uuid("blog_profile_id").references(() => blogProfiles.id, { onDelete: "set null" }),
    /** Lowercase [a-z0-9-], 2-40 characters (lib/club/handles.ts). */
    handle: text("handle").notNull(),
    businessName: text("business_name").notNull(),
    /** One line (the design's tagline). */
    description: text("description"),
    /** Paragraphs, plain text. */
    about: text("about"),
    logoUrl: text("logo_url"),
    websiteUrl: text("website_url"),
    category: text("category"),
    country: text("country"),
    /** "visible" | "hidden" | "removed" (an administrator took it out of the Network as spam; Restore in Admin -> Growth Club). */
    visibility: text("visibility").default("visible").notNull(),
    hiddenAt: timestamp("hidden_at"),
    /** Set with visibility "removed": when, and the administrator (email, like club_posts.removed_by). */
    removedAt: timestamp("removed_at"),
    removedBy: text("removed_by"),
    /** "plan" | "purchase" | "badge" | "none" - resolved (lib/club/dofollow.ts). */
    dofollowSource: text("dofollow_source").default("none").notNull(),
    /** When the resolved source ends; null with "none" or a forever purchase. */
    dofollowUntil: timestamp("dofollow_until"),
    dofollowSyncedAt: timestamp("dofollow_synced_at"),
    /** The bought dofollow (EUR 4.99/year: until; EUR 24.99: forever). Written by the checkout. */
    purchasedDofollowUntil: timestamp("purchased_dofollow_until"),
    purchasedDofollowForever: boolean("purchased_dofollow_forever").default(false).notNull(),
    /** The weekly badge check: does the website link to RepGet? */
    badgeOk: boolean("badge_ok").default(false).notNull(),
    badgeCheckedAt: timestamp("badge_checked_at"),
    badgeOkSince: timestamp("badge_ok_since"),
    /** "backfill" | "onboarding" | "team" | "sync". */
    createdVia: text("created_via").default("sync").notNull(),
    /** The "your profile is live - hide it in one click" email went out. */
    hideEmailSentAt: timestamp("hide_email_sent_at"),
    /** The day-2 "get a dofollow link" email went out. */
    dofollowOfferSentAt: timestamp("dofollow_offer_sent_at"),
    /** The uploaded cover (1440 x 320 WebP, lib/club/profile-images.ts); null = the coloured default. */
    coverUrl: text("cover_url"),
    /** Public social profiles by platform key (lib/club/socials.ts SOCIAL_PLATFORMS): { linkedin: "https://..." }. */
    socials: jsonb("socials").$type<Record<string, string>>(),
    /** "Other website links" (Label | https://...): 4 on Free, 8 on Pro (lib/club/socials.ts). */
    links: jsonb("links").$type<{ label: string; url: string }[]>(),
    /** 12 Dec 2026 (0117): the uploaded cover's original (WebP, at most 2880 px wide) and the chosen crop, for "Reposition". */
    coverSourceUrl: text("cover_source_url"),
    coverCrop: jsonb("cover_crop").$type<{ x: number; y: number; width: number; height: number }>(),
    /** The same for the logo (a square crop of the original). */
    logoSourceUrl: text("logo_source_url"),
    logoCrop: jsonb("logo_crop").$type<{ x: number; y: number; width: number; height: number }>(),
    /** What the business is open to (0125): OPEN_TO_KEYS, lib/club/post-kinds.ts. Null: not said. */
    openTo: jsonb("open_to").$type<string[]>(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("club_profiles_handle_uidx").on(table.handle),
    uniqueIndex("club_profiles_website_uidx").on(table.websiteId),
    uniqueIndex("club_profiles_blog_profile_uidx").on(table.blogProfileId),
    index("club_profiles_org_idx").on(table.organizationId),
    index("club_profiles_listing_idx").on(table.visibility, table.dofollowSource),
    check("club_profiles_visibility_check", sql`${table.visibility} in ('visible', 'hidden', 'removed')`),
    check("club_profiles_dofollow_source_check", sql`${table.dofollowSource} in ('plan', 'purchase', 'badge', 'none')`),
    check("club_profiles_handle_check", sql`${table.handle} ~ '^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$'`),
  ],
);

/**
 * Upvotes on a profile: one per voting profile, toggled. A team profile's automatic upvote
 * (the daily job) is its owner's user id plus team_profile_id, one per team
 * profile - the blog_post_upvotes pattern.
 */
export const clubProfileUpvotes = pgTable(
  "club_profile_upvotes",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    voterUserId: text("voter_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    teamProfileId: uuid("team_profile_id").references(() => blogProfiles.id, { onDelete: "cascade" }),
    /** The profile it was given as (0128); null: as the account (a member without a profile). */
    voterProfileId: uuid("voter_profile_id").references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** Between profiles of one account: shown and counted, without weight in any ranking (0128). */
    sameAccount: boolean("same_account").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_profile_upvotes_user_uidx")
      .on(table.profileId, table.voterUserId)
      .where(sql`${table.teamProfileId} is null and ${table.voterProfileId} is null`),
    uniqueIndex("club_profile_upvotes_voter_uidx")
      .on(table.profileId, table.voterProfileId)
      .where(sql`${table.voterProfileId} is not null`),
    uniqueIndex("club_profile_upvotes_team_uidx")
      .on(table.profileId, table.teamProfileId)
      .where(sql`${table.teamProfileId} is not null`),
    index("club_profile_upvotes_profile_created_idx").on(table.profileId, table.createdAt),
  ],
);

/** A profile following another (the feed's Follow button). */
export const clubFollows = pgTable(
  "club_follows",
  {
    id: pk(),
    followerProfileId: uuid("follower_profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    followedProfileId: uuid("followed_profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** Given by a RepGet team profile's daily round (0131, lib/club/team-gestures.ts), not by a person. */
    automatic: boolean("automatic").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_follows_pair_uidx").on(table.followerProfileId, table.followedProfileId),
    index("club_follows_followed_idx").on(table.followedProfileId),
    check("club_follows_not_self_check", sql`${table.followerProfileId} <> ${table.followedProfileId}`),
  ],
);

/**
 * The feed: live at once. Reported posts stay live and are listed in Admin ->
 * Growth Club; an administrator removes one (removed_at, restorable); its
 * author deletes their own (deleted_at).
 */
export const clubPosts = pgTable(
  "club_posts",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** Who wrote it (a member of the profile's workspace). */
    userId: userId(),
    /** The text; empty only when a photo or a video carries the post (lib/club/post-rules.ts). */
    body: text("body").notNull(),
    linkUrl: text("link_url"),
    /** The post's photo (our image storage, WebP). */
    imageUrl: text("image_url"),
    /** The post's video (our video storage) and its file name as chosen. */
    videoUrl: text("video_url"),
    videoName: text("video_name"),
    /** The cover its author chose for the video (0131, our image storage); null: the still taken when it was added. */
    videoCoverUrl: text("video_cover_url"),
    /** "Post with background": a palette key (bg1..bg13, lib/club/post-rules.ts); its text is up to 500. */
    background: text("background"),
    /** When its author last edited it. */
    editedAt: timestamp("edited_at"),
    /** What the post is (0125): "post" | "intro" | "opportunity" | "launch" | "growth" | "poll" (lib/club/post-kinds.ts). */
    kind: text("kind").default("post").notNull(),
    /** The headline of the kinds that have one (intro, opportunity, launch, growth). */
    title: text("title"),
    /** The kind's other fields: an introduction's openTo; a growth story's period, metrics, trend and source (lib/club/post-kinds.ts PostDetails). */
    details: jsonb("details").$type<Record<string, unknown>>(),
    reportCount: integer("report_count").default(0).notNull(),
    reportedAt: timestamp("reported_at"),
    removedAt: timestamp("removed_at"),
    removedBy: text("removed_by"),
    deletedAt: timestamp("deleted_at"),
    ...timestamps,
  },
  (table) => [
    index("club_posts_created_idx").on(table.createdAt),
    index("club_posts_profile_created_idx").on(table.profileId, table.createdAt),
    index("club_posts_reported_idx").on(table.reportedAt).where(sql`${table.reportedAt} is not null`),
    index("club_posts_kind_created_idx").on(table.kind, table.createdAt),
    check("club_posts_kind_check", sql`${table.kind} in ('post', 'intro', 'opportunity', 'launch', 'growth', 'poll')`),
    check("club_posts_title_length_check", sql`${table.title} is null or char_length(${table.title}) between 1 and 160`),
    check("club_posts_body_length_check", sql`char_length(${table.body}) between 0 and 3000`),
    check("club_posts_content_check", sql`char_length(${table.body}) > 0 or ${table.imageUrl} is not null or ${table.videoUrl} is not null`),
  ],
);

/**
 * Posts RepGet put on a customer's Network profile from Videos (a video, a
 * set of slides, a Story) or Social (client, 22 Dec 2026: "RepGet Network" as
 * a place to publish; lib/club/publish-from-social.ts). One per source: the
 * unique index stops a second Network post of the same thing.
 */
export const networkShares = pgTable(
  "network_shares",
  {
    id: pk(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    /** "video_idea" (lib/video/network-share.ts). */
    sourceType: text("source_type").notNull(),
    sourceId: text("source_id").notNull(),
    /** The Network post; null if it was deleted later. */
    clubPostId: uuid("club_post_id").references(() => clubPosts.id, { onDelete: "set null" }),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("network_shares_source_uidx").on(table.sourceType, table.sourceId)],
);

/** Upvotes on a post: one per voting profile (voter_profile_id), or one per account that has none. */
export const clubPostUpvotes = pgTable(
  "club_post_upvotes",
  {
    id: pk(),
    postId: uuid("post_id")
      .notNull()
      .references(() => clubPosts.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** The profile it was given as (0128); null: as the account. */
    voterProfileId: uuid("voter_profile_id").references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** Between profiles of one account: shown and counted, without weight in any order (0128). */
    sameAccount: boolean("same_account").default(false).notNull(),
    /** Given by a RepGet team profile's round (0131, lib/club/team-gestures.ts): shown, but no weight, no reward, never in RepGet Impact. */
    automatic: boolean("automatic").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_post_upvotes_post_user_uidx").on(table.postId, table.userId).where(sql`${table.voterProfileId} is null`),
    uniqueIndex("club_post_upvotes_post_profile_uidx").on(table.postId, table.voterProfileId).where(sql`${table.voterProfileId} is not null`),
  ],
);

/** Private messages between two profiles. */
export const clubMessages = pgTable(
  "club_messages",
  {
    id: pk(),
    senderProfileId: uuid("sender_profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    recipientProfileId: uuid("recipient_profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    senderUserId: text("sender_user_id").references(() => user.id, { onDelete: "set null" }),
    body: text("body").notNull(),
    readAt: timestamp("read_at"),
    reportedAt: timestamp("reported_at"),
    reportedBy: text("reported_by"),
    /** The opportunity this message answers (0125). */
    postId: uuid("post_id").references(() => clubPosts.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("club_messages_post_idx").on(table.postId).where(sql`${table.postId} is not null`),
    index("club_messages_recipient_created_idx").on(table.recipientProfileId, table.createdAt),
    index("club_messages_sender_created_idx").on(table.senderProfileId, table.createdAt),
    index("club_messages_reported_idx").on(table.reportedAt).where(sql`${table.reportedAt} is not null`),
    check("club_messages_body_length_check", sql`char_length(${table.body}) between 1 and 2000`),
    check("club_messages_not_self_check", sql`${table.senderProfileId} <> ${table.recipientProfileId}`),
  ],
);

/** Messages a profile sent on one UTC day: the 10/30 a day limit (lib/club/messages.ts). */
export const clubMessageDays = pgTable(
  "club_message_days",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    sent: integer("sent").default(0).notNull(),
  },
  (table) => [uniqueIndex("club_message_days_profile_day_uidx").on(table.profileId, table.day)],
);

/** Who reported which post or message - once per person. */
export const clubReports = pgTable(
  "club_reports",
  {
    id: pk(),
    /** "post" | "message" | "comment" (comments: Network wave 2, club-engage-tables.ts). */
    targetType: text("target_type").notNull(),
    targetId: uuid("target_id").notNull(),
    reporterUserId: text("reporter_user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    reason: text("reason"),
    /** The reporter's optional details (the report modal's "Additional context", up to 600 characters). */
    context: text("context"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_reports_target_reporter_uidx").on(table.targetType, table.targetId, table.reporterUserId),
    // "feedback": profile feedback (club-profile-tables.ts). "collection": a member's list of businesses (club-redesign-tables.ts).
    check("club_reports_target_type_check", sql`${table.targetType} in ('post', 'message', 'comment', 'feedback', 'collection')`),
  ],
);

/* ------------------------------------------------------------------------- */
/* Network wave 2 - engagement (reputation, rewards, referrals, comments,     */
/* polls, saved, notifications, challenges, verification): its own file,      */
/* exported here, after clubProfiles and clubPosts which it references.       */
/* ------------------------------------------------------------------------- */
export * from "./club-engage-tables";

/* The feed's hidden posts and post impressions (lib/club/hidden-posts.ts, lib/club/post-stats.ts). */
export * from "./club-feed-tables";
/* ------------------------------------------------------------------------- */
/* Network growth gap build - collaborations and the weekly editorial award:  */
/* its own file, exported here, after clubProfiles which it references.       */
/* ------------------------------------------------------------------------- */
export * from "./club-growth-tables";
// The profile's feedback threads (the design's profile Feedback tab).
export * from "./club-profile-tables";

/* ------------------------------------------------------------------------- */
/* Network, 12 Dec 2026 ticket (0117): a post's photos, up to 10, in order.   */
/* club_posts.image_url keeps the first one for older readers.                */
/* ------------------------------------------------------------------------- */
export * from "./club-post-images";

/* ------------------------------------------------------------------------- */
/* The Network redesign, 16 Dec 2026 ticket (0125): opportunities, business   */
/* connections, Business of the week and collections.                         */
/* ------------------------------------------------------------------------- */
export * from "./club-redesign-tables";

/* ------------------------------------------------------------------------- */
/* RepGet Impact, 19 Dec 2026 ticket (0130; docs/impact.md): campaign         */
/* reports, their publications, daily totals and Network share counts.       */
/* ------------------------------------------------------------------------- */
export * from "./impact-tables";

/* ------------------------------------------------------------------------- */
/* Network points and free Grow periods, 19 Dec 2026 ticket (0132;           */
/* docs/points.md).                                                          */
/* ------------------------------------------------------------------------- */
export * from "./points-tables";

/* ------------------------------------------------------------------------- */
/* Website improvement opportunities (12 Dec ticket, migration 0118;         */
/* lib/opportunities)                                                        */
/* ------------------------------------------------------------------------- */

/**
 * One improvement RepGet found on a customer's website and offers to do
 * (Daniel, 12 Dec: "We find real problems and offer the solution"): the
 * finding's facts, the pitch in the customer's dashboard language, and the
 * before/after pictures in the private "site-intel" bucket.
 *
 * signature = kind + page + evidence hash (lib/opportunities/signature.ts),
 * unique per website, so the same finding is never offered twice.
 *
 * status: detected -> ready (pictures and words done) -> notified (bell,
 * banner, email) -> viewed -> interested (asked a question) -> requested
 * (a website project was opened); or snoozed (until snoozed_until),
 * dismissed, fixed (the monthly re-check found the problem gone) or expired.
 */
export const websiteOpportunities = pgTable(
  "website_opportunities",
  {
    id: pk(),
    websiteId: websiteId(),
    organizationId: organizationId(),
    /** OPPORTUNITY_KINDS (lib/opportunities/shared.ts). */
    kind: text("kind").notNull(),
    pageUrl: text("page_url").notNull(),
    signature: text("signature").notNull(),
    /** The rule's facts: what was looked at and what was (not) found. */
    evidence: jsonb("evidence").$type<Record<string, unknown>>().default({}).notNull(),
    locale: text("locale").default("en").notNull(),
    headline: text("headline"),
    problem: text("problem"),
    solution: text("solution"),
    benefits: jsonb("benefits").$type<string[]>().default([]).notNull(),
    cta: text("cta"),
    /** The "after" section: template id, copy and colours (lib/opportunities/templates.ts PreviewSpec). */
    previewSpec: jsonb("preview_spec").$type<Record<string, unknown>>(),
    beforeDesktopPath: text("before_desktop_path"),
    beforeMobilePath: text("before_mobile_path"),
    afterPath: text("after_path"),
    status: text("status").default("detected").notNull(),
    snoozedUntil: timestamp("snoozed_until"),
    /** The website project opened from "I want this on my website". */
    projectId: uuid("project_id").references(() => websiteProjects.id, { onDelete: "set null" }),
    aiCostCents: integer("ai_cost_cents").default(0).notNull(),
    /** Hidden by an administrator (Admin -> Opportunities). */
    suppressed: boolean("suppressed").default(false).notNull(),
    detectedAt: timestamp("detected_at").defaultNow().notNull(),
    readyAt: timestamp("ready_at"),
    notifiedAt: timestamp("notified_at"),
    viewedAt: timestamp("viewed_at"),
    requestedAt: timestamp("requested_at"),
    dismissedAt: timestamp("dismissed_at"),
    fixedAt: timestamp("fixed_at"),
    expiredAt: timestamp("expired_at"),
    /** The last monthly re-check of the problem. */
    lastCheckedAt: timestamp("last_checked_at"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("website_opportunities_signature_uidx").on(table.websiteId, table.signature),
    index("website_opportunities_website_status_idx").on(table.websiteId, table.status, table.detectedAt),
    index("website_opportunities_org_idx").on(table.organizationId, table.detectedAt),
    index("website_opportunities_status_idx").on(table.status, table.detectedAt),
    index("website_opportunities_project_idx").on(table.projectId),
    check(
      "website_opportunities_status_check",
      sql`${table.status} in ('detected', 'ready', 'notified', 'viewed', 'interested', 'requested', 'snoozed', 'dismissed', 'fixed', 'expired')`,
    ),
    check("website_opportunities_kind_check", sql`${table.kind} ~ '^[a-z_]{2,40}$'`),
    check("website_opportunities_cost_check", sql`${table.aiCostCents} >= 0`),
    check("website_opportunities_snooze_check", sql`${table.status} <> 'snoozed' or ${table.snoozedUntil} is not null`),
  ],
);

/**
 * One look at one website for opportunities, found or not: the pacing (Free
 * once ever, trial and paid every 14 days), the daily limit and each run's
 * cost. status: running -> done | failed | skipped (outcome says why).
 */
export const websiteOpportunityRuns = pgTable(
  "website_opportunity_runs",
  {
    id: pk(),
    websiteId: websiteId(),
    organizationId: organizationId(),
    /** "cron" | "event" | "admin". */
    trigger: text("trigger").default("cron").notNull(),
    status: text("status").default("running").notNull(),
    /** "found" | "nothing" | "no_screenshot" | "cost_cap" | "ai_unusable"... */
    outcome: text("outcome"),
    findings: integer("findings").default(0).notNull(),
    opportunityId: uuid("opportunity_id").references(() => websiteOpportunities.id, { onDelete: "set null" }),
    costCents: integer("cost_cents").default(0).notNull(),
    error: text("error"),
    startedAt: timestamp("started_at").defaultNow().notNull(),
    finishedAt: timestamp("finished_at"),
  },
  (table) => [
    index("website_opportunity_runs_website_idx").on(table.websiteId, table.startedAt),
    index("website_opportunity_runs_started_idx").on(table.startedAt),
    check("website_opportunity_runs_status_check", sql`${table.status} in ('running', 'done', 'failed', 'skipped')`),
    check("website_opportunity_runs_cost_check", sql`${table.costCents} >= 0`),
  ],
);

/* ------------------------------------------------------------------------- */
/* Backlink matching v2 (Dec 12 ticket, stream S8; migration 0120)            */
/* ------------------------------------------------------------------------- */

/**
 * What backlink matching v2 knows about one website (lib/backlinks/v2/profiles.ts):
 * its fine-grained topics, a topic embedding, quality signals and whether it
 * may take part in v2 matching, with the reasons. Recomputed weekly and on an
 * administrator's request; read only while the "Backlink matching v2" switch
 * is on.
 *
 *   topics          - [{ term, weight }], weights summing to 1, from page
 *                     titles, H1s and headings (no AI call).
 *   topic_embedding - the average of the website's top pages' embeddings, the
 *                     same type and size as pages.embedding; null when none
 *                     of its pages has one.
 *   quality         - SiteQuality (lib/backlinks/v2/quality.ts).
 *   reasons         - EligibilityReason codes; empty when eligible.
 */
export const backlinkSiteProfiles = pgTable("backlink_site_profiles", {
  websiteId: uuid("website_id")
    .primaryKey()
    .references(() => websites.id, { onDelete: "cascade" }),
  topics: jsonb("topics").$type<{ term: string; weight: number }[]>().default([]).notNull(),
  topicEmbedding: vector("topic_embedding", { dimensions: 1536 }),
  quality: jsonb("quality").$type<Record<string, unknown>>().default({}).notNull(),
  eligible: boolean("eligible").default(false).notNull(),
  reasons: jsonb("reasons").$type<string[]>().default([]).notNull(),
  computedAt: timestamp("computed_at").defaultNow().notNull(),
});

/* ------------------------------------------------------------------------- */
/* "Made with RepGet" (17 Dec 2026, migration 0129)                           */
/* ------------------------------------------------------------------------- */

/**
 * What an administrator decided about an article RepGet wrote for its OWN
 * website (lib/blog/made-with): posted to the blog's "Made with RepGet"
 * category, or skipped. One row per article, so an article is posted once
 * however often the button is pressed. An article without a row is waiting.
 *
 *   post_id - the blog post made from it; null when skipped, or when that post
 *             has been deleted since. The post lives its own life from then on:
 *             nothing here ever writes to it again.
 */
export const blogOwnArticles = pgTable(
  "blog_own_articles",
  {
    articleId: uuid("article_id")
      .primaryKey()
      .references(() => articles.id, { onDelete: "cascade" }),
    /** "posted" | "skipped" (a check constraint says the same). */
    decision: text("decision").notNull(),
    postId: uuid("post_id").references(() => blogPosts.id, { onDelete: "set null" }),
    decidedBy: text("decided_by").notNull(),
    decidedAt: timestamp("decided_at").defaultNow().notNull(),
  },
  (table) => [
    index("blog_own_articles_post_idx").on(table.postId),
    check("blog_own_articles_decision_check", sql`${table.decision} in ('posted', 'skipped')`),
  ],
);

/* ------------------------------------------------------------------------- */
/* A website's own look (17 Dec 2026, article banners; migration 0127)        */
/* ------------------------------------------------------------------------- */

/**
 * What a website looks like, read from its own pages for the article banners:
 * see lib/brand/site-look.ts (what is read) and site-look-store.ts (when).
 * A table of its own, so websites.brand_color stays what the customer typed.
 */
export const websiteLooks = pgTable(
  "website_looks",
  {
    websiteId: uuid("website_id")
      .primaryKey()
      .references(() => websites.id, { onDelete: "cascade" }),
    /** SiteLook, read with readSiteLook(); null until something was found. */
    look: jsonb("look").$type<Record<string, unknown>>(),
    /** "reading" | "found" | "nothing" | "failed". */
    status: text("status").default("reading").notNull(),
    /** When the last read started. */
    readAt: timestamp("read_at").notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [check("website_looks_status_check", sql`${table.status} in ('reading', 'found', 'nothing', 'failed')`)],
);

/* ------------------------------------------------------------------------- */
/* Spending page and limits per service (lib/spending)                        */
/* ------------------------------------------------------------------------- */

/** The most a service may cost per UTC day and month, in USD. Null, or no row: no limit. */
export const serviceSpendLimits = pgTable("service_spend_limits", {
  service: text("service").primaryKey(),
  dailyUsd: numeric("daily_usd", { precision: 10, scale: 2 }),
  monthlyUsd: numeric("monthly_usd", { precision: 10, scale: 2 }),
  updatedBy: text("updated_by"),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/** What the team was told about a service's spending: once per service, kind and period. */
export const serviceSpendNotices = pgTable(
  "service_spend_notices",
  {
    id: pk(),
    service: text("service").notNull(),
    /** warning (80%) | reached (100%) | provider_limit (the service's own account limit) */
    kind: text("kind").notNull(),
    /** The UTC day "2026-12-18" or month "2026-12". */
    period: text("period").notNull(),
    spentUsd: numeric("spent_usd", { precision: 12, scale: 4 }),
    limitUsd: numeric("limit_usd", { precision: 10, scale: 2 }),
    detail: text("detail"),
    /** Since when a server has been sending the email; a claim left unsent is taken over. */
    claimedAt: timestamp("claimed_at").defaultNow().notNull(),
    emailedAt: timestamp("emailed_at"),
    lastSeenAt: timestamp("last_seen_at").defaultNow().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("service_spend_notices_once_uidx").on(table.service, table.kind, table.period)],
);

/** Costs with no customer behind them: RepGet's blog, the free tools, visitors' chats. */
export const platformUsageEvents = pgTable(
  "platform_usage_events",
  {
    id: pk(),
    kind: text("kind").notNull(),
    provider: text("provider").notNull(),
    model: text("model"),
    purpose: text("purpose").notNull(),
    quantity: integer("quantity").default(1).notNull(),
    costUsd: numeric("cost_usd", { precision: 10, scale: 6 }),
    metadata: jsonb("metadata"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [index("platform_usage_events_created_idx").on(table.createdAt)],
);

// Daniel's ticket of 22 Dec 2026 (Network): post tags.
export * from "./club-dec22-tables";

// Daniel's ticket of 22 Dec 2026: saved article banner words (0142).
export * from "./banner-words-tables";
// Daniel's ticket of 22 Dec 2026: the monthly banner and its email (docs/monthly-banner.md).
export * from "./monthly-banner-tables";
