-- Backlink matching v2 (Daniel's ticket 2026-12-12, stream S8): site profiles for ranking partner links, and
-- the facts a v2 placement records. Additive only: a new table, and nullable columns on placements. Nothing
-- reads them while the admin switch "Backlink matching v2" (platform_controls "backlink_matching_v2") is off,
-- and a missing switch row is off, so the day this ships nothing changes.
--
-- backlink_site_profiles: one row per website, recomputed weekly and on demand
-- (src/lib/backlinks/v2/profiles.ts). topic_embedding has the same type and size as pages.embedding (the
-- average of the website's top pages' embeddings).
CREATE TABLE "backlink_site_profiles" (
	"website_id" uuid PRIMARY KEY NOT NULL,
	"topics" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"topic_embedding" vector(1536),
	"quality" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"eligible" boolean DEFAULT false NOT NULL,
	"reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"computed_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "backlink_site_profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "backlink_site_profiles" ADD CONSTRAINT "backlink_site_profiles_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- The existing placements table is extended rather than duplicated: its status lifecycle
-- (pending/drafted/published/live/removed/unverified/cancelled) already is the link's state; these record
-- where and why a v2 link was placed, and the monthly re-check's removal and replacement.
ALTER TABLE "placements" ADD COLUMN "paragraph_index" integer;--> statement-breakpoint
ALTER TABLE "placements" ADD COLUMN "anchor_kind" text;--> statement-breakpoint
ALTER TABLE "placements" ADD COLUMN "match_score" real;--> statement-breakpoint
ALTER TABLE "placements" ADD COLUMN "match_breakdown" jsonb;--> statement-breakpoint
ALTER TABLE "placements" ADD COLUMN "removed_detected_at" timestamp;--> statement-breakpoint
ALTER TABLE "placements" ADD COLUMN "replacement_queued_at" timestamp;--> statement-breakpoint
ALTER TABLE "placements" ADD COLUMN "replaced_by_placement_id" uuid;--> statement-breakpoint
ALTER TABLE "placements" ADD CONSTRAINT "placements_replaced_by_placement_id_placements_id_fk" FOREIGN KEY ("replaced_by_placement_id") REFERENCES "public"."placements"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placements" ADD CONSTRAINT "placements_anchor_kind_check" CHECK ("placements"."anchor_kind" is null or "placements"."anchor_kind" in ('branded', 'partial', 'exact', 'natural'));--> statement-breakpoint
CREATE INDEX "placements_replacement_queue_idx" ON "placements" USING btree ("replacement_queued_at") WHERE "placements"."replacement_queued_at" is not null and "placements"."replaced_by_placement_id" is null;
