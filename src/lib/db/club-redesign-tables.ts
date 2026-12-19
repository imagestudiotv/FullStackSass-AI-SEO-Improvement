/**
 * The Network redesign's tables (16 December 2026 ticket, migration 0125;
 * docs/network.md "The redesign"), re-exported by ./schema at its end. Every
 * table goes through ./table's pgTable, so RLS is on with no policy
 * (server-only access).
 *
 * - club_opportunities: the facts of a post of kind 'opportunity'.
 * - club_connections: two businesses that agreed to be connected.
 * - club_weekly_picks: "Business of the week", chosen by an administrator.
 * - club_collections, club_collection_items: a member's list of businesses.
 * - club_top_posts (0128): the posts an administrator chose to be shown first.
 * - club_team_gestures (0131): the follows and post upvotes RepGet's team
 *   profiles have given by themselves, each once ever.
 */

import { sql } from "drizzle-orm";
import { check, date, index, integer, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { pk } from "./columns";
// Lazy references only: a cycle with ./schema that never reads a value at load.
import { clubPosts, clubProfiles } from "./schema";
import { pgTable } from "./table";

/** What an opportunity post is about; its title, text, picture and link are the post's own. */
export const clubOpportunities = pgTable(
  "club_opportunities",
  {
    postId: uuid("post_id")
      .primaryKey()
      .references(() => clubPosts.id, { onDelete: "cascade" }),
    /** OPPORTUNITY_CATEGORIES (lib/club/post-kinds.ts). */
    category: text("category").notNull(),
    /** Free text: a town, a country, "Remote". */
    location: text("location"),
    /** The card's drawn design: OPPORTUNITY_THEMES, worked out from the category. */
    theme: text("theme").default("signature").notNull(),
    /** "open" | "closed" (its author took it off the list; the post stays). */
    status: text("status").default("open").notNull(),
    closedAt: timestamp("closed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("club_opportunities_listing_idx").on(table.status, table.category, table.createdAt),
    check(
      "club_opportunities_category_check",
      sql`${table.category} in ('partnerships', 'collaborations', 'services', 'new_clients', 'affiliates', 'backlink_exchange', 'hiring', 'media_exposure', 'business_acquisitions', 'founder_connections', 'other')`,
    ),
    check("club_opportunities_theme_check", sql`${table.theme} in ('signature', 'affiliate', 'service', 'link', 'media', 'hiring')`),
    check("club_opportunities_status_check", sql`${table.status} in ('open', 'closed')`),
    check("club_opportunities_location_check", sql`${table.location} is null or char_length(${table.location}) between 1 and 120`),
  ],
);

/**
 * One row per pair of profiles, whoever asked (the pair index reads them in
 * either order). Taking a request back or removing a connection deletes the
 * row; a declined one stays, so it cannot be asked again and again.
 */
export const clubConnections = pgTable(
  "club_connections",
  {
    id: pk(),
    requesterProfileId: uuid("requester_profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    addresseeProfileId: uuid("addressee_profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** "pending" | "accepted" | "declined". */
    status: text("status").default("pending").notNull(),
    requestedByUserId: text("requested_by_user_id"),
    respondedByUserId: text("responded_by_user_id"),
    respondedAt: timestamp("responded_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_connections_pair_uidx").on(sql`least(${table.requesterProfileId}, ${table.addresseeProfileId})`, sql`greatest(${table.requesterProfileId}, ${table.addresseeProfileId})`),
    index("club_connections_requester_idx").on(table.requesterProfileId, table.status, table.createdAt),
    index("club_connections_addressee_idx").on(table.addresseeProfileId, table.status, table.createdAt),
    check("club_connections_status_check", sql`${table.status} in ('pending', 'accepted', 'declined')`),
    check("club_connections_pair_check", sql`${table.requesterProfileId} <> ${table.addresseeProfileId}`),
  ],
);

/** "Business of the week": one per week (its Monday, UTC), chosen by an administrator. */
export const clubWeeklyPicks = pgTable(
  "club_weekly_picks",
  {
    id: pk(),
    week: date("week").notNull(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** Why it was chosen: shown on the page when there is one. */
    note: text("note"),
    chosenBy: text("chosen_by"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [uniqueIndex("club_weekly_picks_week_uidx").on(table.week), check("club_weekly_picks_note_check", sql`${table.note} is null or char_length(${table.note}) between 1 and 300`)],
);

/** A member's list of businesses. Public ones can be opened, saved (club_saves) and reported (club_reports). */
export const clubCollections = pgTable(
  "club_collections",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    createdByUserId: text("created_by_user_id"),
    name: text("name").notNull(),
    description: text("description"),
    /** "public" | "private". */
    visibility: text("visibility").default("public").notNull(),
    reportCount: integer("report_count").default(0).notNull(),
    reportedAt: timestamp("reported_at"),
    removedAt: timestamp("removed_at"),
    removedBy: text("removed_by"),
    deletedAt: timestamp("deleted_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at")
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    index("club_collections_profile_idx").on(table.profileId, table.createdAt),
    index("club_collections_listing_idx").on(table.visibility, table.createdAt),
    index("club_collections_reported_idx").on(table.reportedAt).where(sql`${table.reportedAt} is not null`),
    check("club_collections_name_check", sql`char_length(${table.name}) between 1 and 70`),
    check("club_collections_description_check", sql`${table.description} is null or char_length(${table.description}) between 1 and 200`),
    check("club_collections_visibility_check", sql`${table.visibility} in ('public', 'private')`),
  ],
);

export const clubCollectionItems = pgTable(
  "club_collection_items",
  {
    id: pk(),
    collectionId: uuid("collection_id")
      .notNull()
      .references(() => clubCollections.id, { onDelete: "cascade" }),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("club_collection_items_pair_uidx").on(table.collectionId, table.profileId), index("club_collection_items_profile_idx").on(table.profileId)],
);

/**
 * The posts an administrator chose to be shown first, in their order (Admin
 * -> Growth Club, at most TOP_POSTS_MAX). The choice only; where it is shown
 * is lib/club/config.ts TOP_POSTS_ON_FEED.
 */
export const clubTopPosts = pgTable(
  "club_top_posts",
  {
    id: pk(),
    postId: uuid("post_id")
      .notNull()
      .references(() => clubPosts.id, { onDelete: "cascade" }),
    /** 1 for the first. */
    position: integer("position").notNull(),
    chosenBy: text("chosen_by"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_top_posts_post_uidx").on(table.postId),
    uniqueIndex("club_top_posts_position_uidx").on(table.position),
    check("club_top_posts_position_check", sql`${table.position} between 1 and 10`),
  ],
);

/**
 * What RepGet's team profiles have already given by themselves
 * (lib/club/team-gestures.ts): a follow (profile_id) or a post upvote
 * (post_id). The row stays when the follow or the upvote is taken back, so
 * nothing is given twice.
 */
export const clubTeamGestures = pgTable(
  "club_team_gestures",
  {
    id: pk(),
    teamProfileId: uuid("team_profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    profileId: uuid("profile_id").references(() => clubProfiles.id, { onDelete: "cascade" }),
    postId: uuid("post_id").references(() => clubPosts.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("club_team_gestures_profile_uidx").on(table.profileId, table.teamProfileId).where(sql`${table.profileId} is not null`),
    uniqueIndex("club_team_gestures_post_uidx").on(table.postId, table.teamProfileId).where(sql`${table.postId} is not null`),
    check("club_team_gestures_target_check", sql`num_nonnulls(${table.profileId}, ${table.postId}) = 1`),
  ],
);
