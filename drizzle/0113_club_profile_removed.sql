ALTER TABLE "club_profiles" DROP CONSTRAINT "club_profiles_visibility_check";--> statement-breakpoint
ALTER TABLE "club_profiles" ADD COLUMN "removed_at" timestamp;--> statement-breakpoint
ALTER TABLE "club_profiles" ADD COLUMN "removed_by" text;--> statement-breakpoint
ALTER TABLE "club_profiles" ADD CONSTRAINT "club_profiles_visibility_check" CHECK ("club_profiles"."visibility" in ('visible', 'hidden', 'removed'));