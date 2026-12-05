-- Network gap build, profile stream (branch net-gap/profile). Idempotent; the
-- lead combines drizzle/pending/*.sql into 0111. Matches the TS schema in
-- src/lib/db/schema.ts (club_profiles, club_reports), club-pay-tables.ts
-- (club_showcase_items) and club-profile-tables.ts (feedback).

-- Profile: uploaded cover, social profiles, other website links.
ALTER TABLE "club_profiles" ADD COLUMN IF NOT EXISTS "cover_url" text;--> statement-breakpoint
ALTER TABLE "club_profiles" ADD COLUMN IF NOT EXISTS "socials" jsonb;--> statement-breakpoint
ALTER TABLE "club_profiles" ADD COLUMN IF NOT EXISTS "links" jsonb;--> statement-breakpoint

-- Showcase: the designed artwork's symbol.
ALTER TABLE "club_showcase_items" ADD COLUMN IF NOT EXISTS "icon" text;--> statement-breakpoint

-- Reports may target profile feedback.
ALTER TABLE "club_reports" DROP CONSTRAINT IF EXISTS "club_reports_target_type_check";--> statement-breakpoint
ALTER TABLE "club_reports" ADD CONSTRAINT "club_reports_target_type_check" CHECK ("club_reports"."target_type" in ('post', 'message', 'comment', 'feedback'));--> statement-breakpoint

-- Profile feedback threads.
CREATE TABLE IF NOT EXISTS "club_profile_feedback" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"author_profile_id" uuid NOT NULL,
	"user_id" text,
	"parent_id" uuid,
	"body" text NOT NULL,
	"report_count" integer DEFAULT 0 NOT NULL,
	"reported_at" timestamp,
	"removed_at" timestamp,
	"removed_by" text,
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_profile_feedback_body_length_check" CHECK (char_length("club_profile_feedback"."body") between 1 and 1200)
);
--> statement-breakpoint
ALTER TABLE "club_profile_feedback" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "club_profile_feedback_votes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"feedback_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_profile_feedback_votes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "club_profile_feedback" ADD CONSTRAINT "club_profile_feedback_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "club_profile_feedback" ADD CONSTRAINT "club_profile_feedback_author_profile_id_club_profiles_id_fk" FOREIGN KEY ("author_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "club_profile_feedback" ADD CONSTRAINT "club_profile_feedback_parent_id_club_profile_feedback_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."club_profile_feedback"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "club_profile_feedback_votes" ADD CONSTRAINT "club_profile_feedback_votes_feedback_id_club_profile_feedback_id_fk" FOREIGN KEY ("feedback_id") REFERENCES "public"."club_profile_feedback"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "club_profile_feedback_profile_created_idx" ON "club_profile_feedback" USING btree ("profile_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "club_profile_feedback_author_idx" ON "club_profile_feedback" USING btree ("author_profile_id","created_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "club_profile_feedback_reported_idx" ON "club_profile_feedback" USING btree ("reported_at") WHERE "club_profile_feedback"."reported_at" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "club_profile_feedback_votes_feedback_user_uidx" ON "club_profile_feedback_votes" USING btree ("feedback_id","user_id");
