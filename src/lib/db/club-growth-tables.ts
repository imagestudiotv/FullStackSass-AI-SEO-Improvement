/**
 * The Network's growth gap build (design repget-network-rewards-edition.html,
 * rpTaskList items 7-8 and rpBadges Collaborator / Top Contributor),
 * re-exported by ./schema at its end. Every table goes through ./table's
 * pgTable, so RLS is on with no policy (server-only access).
 *
 * - club_collaborations: "Complete a collaboration" (+150 Reputation):
 *   one member asks another profile to confirm they worked together, the
 *   partner confirms, then each side writes a short review of the other.
 *   Confirmed + both reviews = complete, and both profiles earn the award
 *   (once per pair of profiles: lib/club/collaborations.ts).
 * - club_editorial_awards: "Contributor of the week" (+250 Reputation),
 *   granted by an administrator in Admin -> Growth Club, once per profile
 *   and week.
 *
 * The per-view discovery source buckets are columns on club_profile_stats
 * (./club-pay-tables.ts).
 */

import { sql } from "drizzle-orm";
import { check, date, index, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { pk } from "./columns";
// Lazy reference only: a cycle with ./schema that never reads a value at load.
import { clubProfiles } from "./schema";
import { pgTable } from "./table";

/** A collaboration between two profiles: requested by one, confirmed by the other, then reviewed by both. */
export const clubCollaborations = pgTable(
  "club_collaborations",
  {
    id: pk(),
    requesterProfileId: uuid("requester_profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    partnerProfileId: uuid("partner_profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    /** What the two worked on (shown to both sides). */
    title: text("title").notNull(),
    /** "pending" | "confirmed" | "declined" | "cancelled". */
    status: text("status").default("pending").notNull(),
    requestedByUserId: text("requested_by_user_id"),
    respondedByUserId: text("responded_by_user_id"),
    respondedAt: timestamp("responded_at"),
    /** The requester's review of the partner, and the partner's of the requester. */
    requesterReview: text("requester_review"),
    requesterReviewedAt: timestamp("requester_reviewed_at"),
    partnerReview: text("partner_review"),
    partnerReviewedAt: timestamp("partner_reviewed_at"),
    /** Confirmed and reviewed by both: the Reputation award was made. */
    completedAt: timestamp("completed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("club_collaborations_requester_idx").on(table.requesterProfileId, table.createdAt),
    index("club_collaborations_partner_idx").on(table.partnerProfileId, table.createdAt),
    // One open request at a time between the same two profiles, in that direction.
    uniqueIndex("club_collaborations_open_uidx").on(table.requesterProfileId, table.partnerProfileId).where(sql`${table.status} = 'pending'`),
    check("club_collaborations_status_check", sql`${table.status} in ('pending', 'confirmed', 'declined', 'cancelled')`),
    check("club_collaborations_pair_check", sql`${table.requesterProfileId} <> ${table.partnerProfileId}`),
    check("club_collaborations_title_check", sql`char_length(${table.title}) between 3 and 160`),
  ],
);

/** "Contributor of the week": an administrator's editorial award, once per profile and week (the week's Monday, UTC). */
export const clubEditorialAwards = pgTable(
  "club_editorial_awards",
  {
    id: pk(),
    profileId: uuid("profile_id")
      .notNull()
      .references(() => clubProfiles.id, { onDelete: "cascade" }),
    week: date("week").notNull(),
    note: text("note"),
    awardedBy: text("awarded_by"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("club_editorial_awards_profile_week_uidx").on(table.profileId, table.week), index("club_editorial_awards_week_idx").on(table.week)],
);
