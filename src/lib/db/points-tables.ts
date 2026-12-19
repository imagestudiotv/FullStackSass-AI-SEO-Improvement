/**
 * The Network's points and the free Grow periods (19 December 2026 ticket,
 * migration 0132; docs/points.md), re-exported by ./schema at its end. Every
 * table goes through ./table's pgTable, so RLS is on with no policy
 * (server-only access).
 *
 * - network_registrations: which websites joined with the Network's own plan
 *   choice (Free or Business Pro), without a RepGet plan.
 * - plan_grants: Grow for a period without payment - bought with points, or
 *   given by an administrator. Never a subscription, never "paid".
 * - point_ledger: every point earned, taken back or spent. Append-only (a
 *   trigger refuses UPDATE); the balance is its sum.
 * - point_gestures: the follows and upvotes that may earn, one row per
 *   account and target for ever, so giving one again never counts twice.
 * - point_link_opens: who opened an account's invitation link, as a hash.
 */

import { sql } from "drizzle-orm";
import { boolean, check, date, index, integer, jsonb, primaryKey, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { organization, user } from "./auth-tables";
import { pk } from "./columns";
// Lazy references only: a cycle with ./schema that never reads a value at load.
import { websites } from "./schema";
import { pgTable } from "./table";

export const networkRegistrations = pgTable(
  "network_registrations",
  {
    websiteId: uuid("website_id")
      .primaryKey()
      .references(() => websites.id, { onDelete: "cascade" }),
    organizationId: text("organization_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    /** What was picked: "free" | "pro". Picking Pro is not owning it (club_subscriptions says that). */
    choice: text("choice").default("free").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [index("network_registrations_org_idx").on(table.organizationId), check("network_registrations_choice_check", sql`${table.choice} in ('free', 'pro')`)],
);

export const planGrants = pgTable(
  "plan_grants",
  {
    id: pk(),
    organizationId: text("organization_id").references(() => organization.id, { onDelete: "set null" }),
    /** Emptied when the website is deleted: the month's total still counts the period. */
    websiteId: uuid("website_id").references(() => websites.id, { onDelete: "set null" }),
    /** The website's domain when it was given. */
    domain: text("domain").notNull(),
    /** The plan it gives: "grow". */
    tier: text("tier").default("grow").notNull(),
    /** "points" (a member's redemption) | "admin" (given by RepGet). */
    source: text("source").notNull(),
    days: integer("days").notNull(),
    startsAt: timestamp("starts_at").notNull(),
    endsAt: timestamp("ends_at").notNull(),
    pointsSpent: integer("points_spent").default(0).notNull(),
    /** Whose points paid for it. */
    userId: text("user_id").references(() => user.id, { onDelete: "set null" }),
    /** The administrator's email, for a gift. */
    grantedBy: text("granted_by"),
    note: text("note"),
    stoppedAt: timestamp("stopped_at"),
    stoppedBy: text("stopped_by"),
    /** When the "it ends in 2 days" reminder was written. */
    remindedAt: timestamp("reminded_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("plan_grants_website_idx").on(table.websiteId, table.endsAt),
    index("plan_grants_created_idx").on(table.createdAt),
    check("plan_grants_source_check", sql`${table.source} in ('points', 'admin')`),
    check("plan_grants_tier_check", sql`${table.tier} in ('grow')`),
    check("plan_grants_days_check", sql`${table.days} between 1 and 366`),
    check("plan_grants_period_check", sql`${table.endsAt} > ${table.startsAt}`),
    check("plan_grants_points_check", sql`(${table.source} = 'points' and ${table.pointsSpent} > 0) or (${table.source} = 'admin' and ${table.pointsSpent} = 0)`),
  ],
);

export const pointLedger = pgTable(
  "point_ledger",
  {
    id: pk(),
    /** The account, not a profile: a person with three businesses has one balance. */
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Earned (> 0), taken back or spent (< 0). */
    points: integer("points").notNull(),
    /** lib/points/config.ts POINT_KINDS. */
    kind: text("kind").notNull(),
    /** What this row is for; a second row for the same thing is refused. */
    eventKey: text("event_key").notNull(),
    /** The UTC day it belongs to. */
    day: date("day").notNull(),
    grantId: uuid("grant_id").references(() => planGrants.id),
    metadata: jsonb("metadata").$type<Record<string, unknown>>(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("point_ledger_event_uidx").on(table.eventKey),
    index("point_ledger_user_day_idx").on(table.userId, table.day, table.kind),
    check("point_ledger_points_check", sql`${table.points} <> 0`),
    check("point_ledger_kind_check", sql`${table.kind} in ('visit', 'support', 'contribute', 'share', 'invite', 'redeem')`),
  ],
);

export const pointGestures = pgTable(
  "point_gestures",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** "follow:<profile>", "profile:<profile>" or "post:<post>". */
    objectKey: text("object_key").notNull(),
    /** The business that received it (its profile): five DIFFERENT ones make the day's task. */
    targetProfileId: uuid("target_profile_id").notNull(),
    /** The UTC day it was first given; never moves. */
    day: date("day").notNull(),
    /** Taken back (and not given again). */
    withdrawnAt: timestamp("withdrawn_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [primaryKey({ name: "point_gestures_pk", columns: [table.userId, table.objectKey] }), index("point_gestures_day_idx").on(table.userId, table.day)],
);

export const pointLinkOpens = pgTable(
  "point_link_opens",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** lib/visitor-key.ts: a hash, never an address. */
    visitorKey: text("visitor_key").notNull(),
    day: date("day").notNull(),
    /** The member's own device (noted at their daily visit): its opens never count. */
    own: boolean("own").default(false).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [primaryKey({ name: "point_link_opens_pk", columns: [table.userId, table.visitorKey] }), index("point_link_opens_day_idx").on(table.userId, table.day)],
);
