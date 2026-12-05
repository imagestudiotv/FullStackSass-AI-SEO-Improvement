/**
 * The Network's paid side (docs/network.md, "Monetisation"; Daniel's
 * 2026-12-04 ticket): purchases, Pro and dofollow memberships, promotions,
 * the promo-credit ledger, the Pro showcase and contact options, and the
 * daily view/click counters. Re-exported by ./schema.
 *
 * The club_profiles / club_posts references are callbacks, so the circular
 * import with ./schema (which re-exports this file) is only read once both
 * modules exist.
 */

import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, jsonb, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { organization, user } from "./auth-tables";
import { pk, timestamps } from "./columns";
// Lazy references only (see above): a cycle with ./schema that never reads a value at load.
import { clubPosts, clubProfiles } from "./schema";
import { pgTable } from "./table";

/** What a purchase was for, beyond its product (lib/club/purchases.ts). */
export type ClubPurchaseDetails = {
  /** Promote a Post: the post. */
  postId?: string;
  /** Sponsored article / newsletter spotlight: the request form. */
  request?: { email: string; website: string; message: string };
  /** A free engagement reward (provider "reward"): its club_reward_grants idempotency key. */
  rewardKey?: string;
  /** Where the buyer was, to send them back there. */
  returnPath?: string;
};

/**
 * One order: a card checkout (Stripe), a PayPal order, or promo credits.
 * Created "pending" before the payment starts; the verified webhook (or the
 * PayPal settle, or the credit spend) moves it to "paid" and grants what it
 * bought in the SAME transaction, once (lib/club/fulfil.ts). The two manual
 * products (sponsored article, newsletter spotlight) also carry the
 * administrators' handling (request_status).
 */
export const clubPurchases = pgTable(
  "club_purchases",
  {
    id: pk(),
    profileId: uuid("profile_id").references(() => clubProfiles.id, { onDelete: "set null" }),
    organizationId: text("organization_id").references(() => organization.id, { onDelete: "set null" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    /** lib/club/pay-config.ts ClubProductId. */
    product: text("product").notNull(),
    /** "stripe" | "paypal" | "credits" | "reward" (an engagement reward, free: lib/club/reward-grants.ts). */
    provider: text("provider").notNull(),
    /** "pending" | "paid" | "failed" | "cancelled". */
    status: text("status").default("pending").notNull(),
    amountCents: integer("amount_cents").default(0).notNull(),
    currency: text("currency").default("eur").notNull(),
    /** Promo credits it was paid with (provider "credits"). */
    creditsPaid: integer("credits_paid").default(0).notNull(),
    stripeSessionId: text("stripe_session_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    /** Our paypal_orders row (purpose club_purchase). */
    paypalOrderId: uuid("paypal_order_id"),
    details: jsonb("details").$type<ClubPurchaseDetails>(),
    paidAt: timestamp("paid_at"),
    /** Manual products: "new" | "in_progress" | "done" | "declined" (Admin -> Growth Club). */
    requestStatus: text("request_status"),
    handledBy: text("handled_by"),
    handledAt: timestamp("handled_at"),
    adminNote: text("admin_note"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("club_purchases_stripe_session_uidx").on(table.stripeSessionId).where(sql`${table.stripeSessionId} is not null`),
    uniqueIndex("club_purchases_paypal_order_uidx").on(table.paypalOrderId).where(sql`${table.paypalOrderId} is not null`),
    index("club_purchases_profile_created_idx").on(table.profileId, table.createdAt),
    index("club_purchases_status_product_idx").on(table.status, table.product),
    check("club_purchases_provider_check", sql`${table.provider} in ('stripe', 'paypal', 'credits', 'reward')`),
    check("club_purchases_status_check", sql`${table.status} in ('pending', 'paid', 'failed', 'cancelled')`),
    check(
      "club_purchases_request_status_check",
      sql`${table.requestStatus} is null or ${table.requestStatus} in ('new', 'in_progress', 'done', 'declined')`,
    ),
  ],
);

/**
 * A recurring entitlement of one profile: Network Pro, or the EUR 4.99 a
 * year dofollow. By card it is a Stripe subscription (synced from its
 * webhooks, renews); with PayPal it is one prepaid interval from the
 * payment (no renewal). Active while status is active/trialing/past_due
 * and current_period_end plus MEMBERSHIP_GRACE_DAYS is ahead.
 */
export const clubMemberships = pgTable(
  "club_memberships",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    organizationId: text("organization_id").references(() => organization.id, { onDelete: "set null" }),
    /** "pro" | "dofollow". */
    product: text("product").notNull(),
    /** "month" | "year". */
    interval: text("interval").notNull(),
    /** "stripe" | "paypal" | "reward" (free Pro days from an engagement reward; never renews). */
    provider: text("provider").notNull(),
    /** Stripe's subscription status, or "active" / "expired" for a prepaid PayPal interval. */
    status: text("status").notNull(),
    stripeSubscriptionId: text("stripe_subscription_id"),
    purchaseId: uuid("purchase_id").references(() => clubPurchases.id, { onDelete: "set null" }),
    currentPeriodEnd: timestamp("current_period_end"),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false).notNull(),
    canceledAt: timestamp("canceled_at"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("club_memberships_stripe_sub_uidx").on(table.stripeSubscriptionId).where(sql`${table.stripeSubscriptionId} is not null`),
    uniqueIndex("club_memberships_purchase_uidx").on(table.purchaseId).where(sql`${table.purchaseId} is not null`),
    index("club_memberships_profile_product_idx").on(table.profileId, table.product),
    check("club_memberships_product_check", sql`${table.product} in ('pro', 'dofollow')`),
    check("club_memberships_interval_check", sql`${table.interval} in ('month', 'year')`),
    check("club_memberships_provider_check", sql`${table.provider} in ('stripe', 'paypal', 'reward')`),
  ],
);

/**
 * A paid placement (Quick Boost, Featured Profile, Visibility Plus, Promote
 * a Post): labelled "Sponsored"/"Featured", shown in its own slots apart
 * from the organic order (lib/club/promotions.ts), and over by itself at
 * ends_at. One per purchase.
 */
export const clubPromotions = pgTable(
  "club_promotions",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    postId: uuid("post_id").references(() => clubPosts.id, { onDelete: "cascade" }),
    /** quick_boost | featured_profile | visibility_plus | promote_post. */
    kind: text("kind").notNull(),
    /** "sponsored" | "featured": the chip shown with it. */
    label: text("label").notNull(),
    purchaseId: uuid("purchase_id")
      .notNull()
      .references(() => clubPurchases.id, { onDelete: "cascade" }),
    startsAt: timestamp("starts_at").notNull(),
    endsAt: timestamp("ends_at").notNull(),
    cancelledAt: timestamp("cancelled_at"),
    cancelledBy: text("cancelled_by"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_promotions_purchase_uidx").on(table.purchaseId),
    index("club_promotions_window_idx").on(table.endsAt, table.startsAt),
    index("club_promotions_profile_idx").on(table.profileId, table.endsAt),
    check("club_promotions_kind_check", sql`${table.kind} in ('quick_boost', 'featured_profile', 'visibility_plus', 'promote_post')`),
    check("club_promotions_label_check", sql`${table.label} in ('sponsored', 'featured')`),
    check("club_promotions_window_check", sql`${table.endsAt} > ${table.startsAt}`),
    check("club_promotions_post_check", sql`(${table.kind} = 'promote_post') = (${table.postId} is not null)`),
  ],
);

/**
 * Promo credits: a wallet per profile, SEPARATE from the app's credits
 * (credit_ledger). The balance is the sum of these immutable rows; every
 * row has an idempotency key (a replay adds nothing), and a spend takes the
 * profile's advisory lock and checks the sum first, so the balance never
 * goes below 0 (lib/club/promo-credits.ts).
 */
export const clubPromoLedger = pgTable(
  "club_promo_ledger",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** Signed: positive adds, negative spends. */
    amount: integer("amount").notNull(),
    /** purchase | pro_allowance | reward | spend | refund | adjustment. */
    kind: text("kind").notNull(),
    reason: text("reason"),
    idempotencyKey: text("idempotency_key").notNull(),
    purchaseId: uuid("purchase_id").references(() => clubPurchases.id, { onDelete: "set null" }),
    /** An administrator's email for an adjustment; null for automatic rows. */
    createdBy: text("created_by"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_promo_ledger_key_uidx").on(table.idempotencyKey),
    index("club_promo_ledger_profile_created_idx").on(table.profileId, table.createdAt),
    check("club_promo_ledger_amount_check", sql`${table.amount} <> 0`),
    check("club_promo_ledger_kind_check", sql`${table.kind} in ('purchase', 'pro_allowance', 'reward', 'spend', 'refund', 'adjustment')`),
  ],
);

/** The Pro showcase (EUR 4.99 once): up to three product/service cards on the public profile. */
export const clubShowcaseItems = pgTable(
  "club_showcase_items",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** 1-3. */
    position: integer("position").notNull(),
    title: text("title").notNull(),
    description: text("description"),
    url: text("url"),
    imageUrl: text("image_url"),
    /** The designed artwork's symbol when there is no picture (lib/club/showcase.ts SHOWCASE_ICONS); null = "box". */
    icon: text("icon"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("club_showcase_items_profile_position_uidx").on(table.profileId, table.position),
    check("club_showcase_items_position_check", sql`${table.position} between 1 and 3`),
    check("club_showcase_items_title_check", sql`char_length(${table.title}) between 1 and 80`),
  ],
);

/** Pro's "additional profile contact options": business contact details shown on the public profile while Pro. */
export const clubProfileContacts = pgTable("club_profile_contacts", {
  profileId: uuid("profile_id")
    .primaryKey()
    .references(() => clubProfiles.id, { onDelete: "cascade" }),
  email: text("email"),
  phone: text("phone"),
  contactUrl: text("contact_url"),
  bookingUrl: text("booking_url"),
  ...timestamps,
});

/** Daily profile views and website-link clicks (the analytics page). */
export const clubProfileStats = pgTable(
  "club_profile_stats",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    views: integer("views").default(0).notNull(),
    clicks: integer("clicks").default(0).notNull(),
    /**
     * The same day's views by where the visitor came from (the analytics
     * page's "Discovery sources"; lib/club/stats-rules.ts viewSource): the
     * Network directory, the community feed (and post pages), an external
     * search engine, or anything else (direct, shared links, other sites).
     * Added by the growth gap build (drizzle/0111_network_gaps.sql).
     */
    viewsExplore: integer("views_explore").default(0).notNull(),
    viewsFeed: integer("views_feed").default(0).notNull(),
    viewsDirect: integer("views_direct").default(0).notNull(),
    viewsSearch: integer("views_search").default(0).notNull(),
  },
  (table) => [uniqueIndex("club_profile_stats_profile_day_uidx").on(table.profileId, table.day)],
);
