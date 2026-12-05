-- Network growth gap build (branch net-gap/growth). To be folded into 0111 by the lead.
-- Idempotent: safe on a database that already has part of it.
-- Schema source: src/lib/db/club-growth-tables.ts, club-pay-tables.ts (club_profile_stats), club-engage-tables.ts (club_rp_events kind check).

-- 1. Discovery sources: each day's profile views by where the visitor came from.
ALTER TABLE "club_profile_stats" ADD COLUMN IF NOT EXISTS "views_explore" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "club_profile_stats" ADD COLUMN IF NOT EXISTS "views_feed" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "club_profile_stats" ADD COLUMN IF NOT EXISTS "views_direct" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "club_profile_stats" ADD COLUMN IF NOT EXISTS "views_search" integer DEFAULT 0 NOT NULL;--> statement-breakpoint

-- 2. Reputation kinds for collaborations (+150) and the weekly editorial award (+250).
ALTER TABLE "club_rp_events" DROP CONSTRAINT IF EXISTS "club_rp_events_kind_check";--> statement-breakpoint
ALTER TABLE "club_rp_events" ADD CONSTRAINT "club_rp_events_kind_check" CHECK ("club_rp_events"."kind" in ('milestone', 'vote', 'helpful', 'referral', 'collaboration', 'weekly'));--> statement-breakpoint

-- 3. Collaborations: request -> confirm -> both review.
CREATE TABLE IF NOT EXISTS "club_collaborations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requester_profile_id" uuid NOT NULL,
	"partner_profile_id" uuid NOT NULL,
	"title" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"requested_by_user_id" text,
	"responded_by_user_id" text,
	"responded_at" timestamp,
	"requester_review" text,
	"requester_reviewed_at" timestamp,
	"partner_review" text,
	"partner_reviewed_at" timestamp,
	"completed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_collaborations_status_check" CHECK ("club_collaborations"."status" in ('pending', 'confirmed', 'declined', 'cancelled')),
	CONSTRAINT "club_collaborations_pair_check" CHECK ("club_collaborations"."requester_profile_id" <> "club_collaborations"."partner_profile_id"),
	CONSTRAINT "club_collaborations_title_check" CHECK (char_length("club_collaborations"."title") between 3 and 160)
);
--> statement-breakpoint
ALTER TABLE "club_collaborations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "club_collaborations" ADD CONSTRAINT "club_collaborations_requester_profile_id_club_profiles_id_fk" FOREIGN KEY ("requester_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "club_collaborations" ADD CONSTRAINT "club_collaborations_partner_profile_id_club_profiles_id_fk" FOREIGN KEY ("partner_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "club_collaborations_requester_idx" ON "club_collaborations" USING btree ("requester_profile_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "club_collaborations_partner_idx" ON "club_collaborations" USING btree ("partner_profile_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "club_collaborations_open_uidx" ON "club_collaborations" USING btree ("requester_profile_id","partner_profile_id") WHERE "club_collaborations"."status" = 'pending';--> statement-breakpoint

-- 4. Contributor of the week (admin-granted), once per profile and week.
CREATE TABLE IF NOT EXISTS "club_editorial_awards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"week" date NOT NULL,
	"note" text,
	"awarded_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_editorial_awards" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "club_editorial_awards" ADD CONSTRAINT "club_editorial_awards_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "club_editorial_awards_profile_week_uidx" ON "club_editorial_awards" USING btree ("profile_id","week");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "club_editorial_awards_week_idx" ON "club_editorial_awards" USING btree ("week");
