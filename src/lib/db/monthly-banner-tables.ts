/**
 * The monthly banner (client, 22 Dec 2026; docs/monthly-banner.md), re-exported by ./schema at its end. Through
 * ./table's pgTable, so RLS is on with no policy (server-only access). Migration 0143.
 */

import { sql } from "drizzle-orm";
import { check, customType, index, integer, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

import { organizationId, pk, timestamps } from "./columns";
// Lazy reference only: a cycle with ./schema that never reads a value at load.
import { websites } from "./schema";
import { pgTable } from "./table";

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/**
 * One website's banner for one calendar month (UTC, "2027-01"): what it is drawn with
 * (lib/monthly-banner/image.tsx draws it again each time it is opened, so it never needs a stored picture), where
 * its words came from, and what happened to its email. The unique index on (website, month) makes it once a month.
 */
export const websiteMonthlyBanners = pgTable(
  "website_monthly_banners",
  {
    id: pk(),
    websiteId: uuid("website_id")
      .notNull()
      .references(() => websites.id, { onDelete: "cascade" }),
    organizationId: organizationId(),
    /** "YYYY-MM", UTC. */
    month: text("month").notNull(),
    brandName: text("brand_name").notNull(),
    headline: text("headline").notNull(),
    line: text("line"),
    /** Written at the bottom of the banner, as the website's address without www. */
    domain: text("domain").notNull(),
    /** "#rrggbb"; null draws the neutral colour. */
    color: text("color"),
    /** The website's logo, checked and fitted when the banner was made; null draws the name's initial. */
    logoPng: bytea("logo_png"),
    logoWidth: integer("logo_width"),
    logoHeight: integer("logo_height"),
    /** "light": a white logo, drawn on a dark chip; otherwise a white chip. */
    logoTone: text("logo_tone"),
    /** Where the headline came from: "settings" (the customer's banner words), "homepage" or "analysis". */
    wordsFrom: text("words_from").notNull(),
    /** What making it cost, in US cents: 0, no model call and no paid picture. Kept so the admin page shows it. */
    costCents: integer("cost_cents").default(0).notNull(),
    /** The lifecycle email's outcome ("sent", "skipped", "failed", "duplicate") and why. */
    emailStatus: text("email_status"),
    emailReason: text("email_reason"),
    emailedAt: timestamp("emailed_at"),
    ...timestamps,
  },
  (table) => [
    uniqueIndex("website_monthly_banners_website_month_uidx").on(table.websiteId, table.month),
    index("website_monthly_banners_month_idx").on(table.month),
    check("website_monthly_banners_month_check", sql`${table.month} ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'`),
  ],
);
