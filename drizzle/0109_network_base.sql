-- The Network ("Growth Club", Daniel 2026-12-04; docs/network.md): public business profiles at /@<handle>,
-- their upvotes, follows, feed posts, private messages with a daily counter, and reports.
-- Additive only: eight new tables, nothing existing is altered. Every table has RLS on (lib/db/table.ts).
-- No data is written here: profiles are created by the club-backfill job after the owner's OK.
CREATE TABLE "club_follows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"follower_profile_id" uuid NOT NULL,
	"followed_profile_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_follows_not_self_check" CHECK ("club_follows"."follower_profile_id" <> "club_follows"."followed_profile_id")
);
--> statement-breakpoint
ALTER TABLE "club_follows" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_message_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"day" date NOT NULL,
	"sent" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_message_days" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sender_profile_id" uuid NOT NULL,
	"recipient_profile_id" uuid NOT NULL,
	"sender_user_id" text,
	"body" text NOT NULL,
	"read_at" timestamp,
	"reported_at" timestamp,
	"reported_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_messages_body_length_check" CHECK (char_length("club_messages"."body") between 1 and 2000),
	CONSTRAINT "club_messages_not_self_check" CHECK ("club_messages"."sender_profile_id" <> "club_messages"."recipient_profile_id")
);
--> statement-breakpoint
ALTER TABLE "club_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_post_upvotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_post_upvotes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"user_id" text,
	"body" text NOT NULL,
	"link_url" text,
	"report_count" integer DEFAULT 0 NOT NULL,
	"reported_at" timestamp,
	"removed_at" timestamp,
	"removed_by" text,
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_posts_body_length_check" CHECK (char_length("club_posts"."body") between 1 and 3000)
);
--> statement-breakpoint
ALTER TABLE "club_posts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_profile_upvotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"voter_user_id" text NOT NULL,
	"team_profile_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_profile_upvotes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"website_id" uuid,
	"organization_id" text,
	"blog_profile_id" uuid,
	"handle" text NOT NULL,
	"business_name" text NOT NULL,
	"description" text,
	"about" text,
	"logo_url" text,
	"website_url" text,
	"category" text,
	"country" text,
	"visibility" text DEFAULT 'visible' NOT NULL,
	"hidden_at" timestamp,
	"dofollow_source" text DEFAULT 'none' NOT NULL,
	"dofollow_until" timestamp,
	"dofollow_synced_at" timestamp,
	"purchased_dofollow_until" timestamp,
	"purchased_dofollow_forever" boolean DEFAULT false NOT NULL,
	"badge_ok" boolean DEFAULT false NOT NULL,
	"badge_checked_at" timestamp,
	"badge_ok_since" timestamp,
	"created_via" text DEFAULT 'sync' NOT NULL,
	"hide_email_sent_at" timestamp,
	"dofollow_offer_sent_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_profiles_visibility_check" CHECK ("club_profiles"."visibility" in ('visible', 'hidden')),
	CONSTRAINT "club_profiles_dofollow_source_check" CHECK ("club_profiles"."dofollow_source" in ('plan', 'purchase', 'badge', 'none')),
	CONSTRAINT "club_profiles_handle_check" CHECK ("club_profiles"."handle" ~ '^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$')
);
--> statement-breakpoint
ALTER TABLE "club_profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_type" text NOT NULL,
	"target_id" uuid NOT NULL,
	"reporter_user_id" text NOT NULL,
	"reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_reports_target_type_check" CHECK ("club_reports"."target_type" in ('post', 'message'))
);
--> statement-breakpoint
ALTER TABLE "club_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "club_follows" ADD CONSTRAINT "club_follows_follower_profile_id_club_profiles_id_fk" FOREIGN KEY ("follower_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_follows" ADD CONSTRAINT "club_follows_followed_profile_id_club_profiles_id_fk" FOREIGN KEY ("followed_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_message_days" ADD CONSTRAINT "club_message_days_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_messages" ADD CONSTRAINT "club_messages_sender_profile_id_club_profiles_id_fk" FOREIGN KEY ("sender_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_messages" ADD CONSTRAINT "club_messages_recipient_profile_id_club_profiles_id_fk" FOREIGN KEY ("recipient_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_messages" ADD CONSTRAINT "club_messages_sender_user_id_user_id_fk" FOREIGN KEY ("sender_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_post_upvotes" ADD CONSTRAINT "club_post_upvotes_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_post_upvotes" ADD CONSTRAINT "club_post_upvotes_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_posts" ADD CONSTRAINT "club_posts_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_posts" ADD CONSTRAINT "club_posts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profile_upvotes" ADD CONSTRAINT "club_profile_upvotes_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profile_upvotes" ADD CONSTRAINT "club_profile_upvotes_voter_user_id_user_id_fk" FOREIGN KEY ("voter_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profile_upvotes" ADD CONSTRAINT "club_profile_upvotes_team_profile_id_blog_profiles_id_fk" FOREIGN KEY ("team_profile_id") REFERENCES "public"."blog_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profiles" ADD CONSTRAINT "club_profiles_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profiles" ADD CONSTRAINT "club_profiles_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profiles" ADD CONSTRAINT "club_profiles_blog_profile_id_blog_profiles_id_fk" FOREIGN KEY ("blog_profile_id") REFERENCES "public"."blog_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_reports" ADD CONSTRAINT "club_reports_reporter_user_id_user_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "club_follows_pair_uidx" ON "club_follows" USING btree ("follower_profile_id","followed_profile_id");--> statement-breakpoint
CREATE INDEX "club_follows_followed_idx" ON "club_follows" USING btree ("followed_profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "club_message_days_profile_day_uidx" ON "club_message_days" USING btree ("profile_id","day");--> statement-breakpoint
CREATE INDEX "club_messages_recipient_created_idx" ON "club_messages" USING btree ("recipient_profile_id","created_at");--> statement-breakpoint
CREATE INDEX "club_messages_sender_created_idx" ON "club_messages" USING btree ("sender_profile_id","created_at");--> statement-breakpoint
CREATE INDEX "club_messages_reported_idx" ON "club_messages" USING btree ("reported_at") WHERE "club_messages"."reported_at" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "club_post_upvotes_post_user_uidx" ON "club_post_upvotes" USING btree ("post_id","user_id");--> statement-breakpoint
CREATE INDEX "club_posts_created_idx" ON "club_posts" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "club_posts_profile_created_idx" ON "club_posts" USING btree ("profile_id","created_at");--> statement-breakpoint
CREATE INDEX "club_posts_reported_idx" ON "club_posts" USING btree ("reported_at") WHERE "club_posts"."reported_at" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "club_profile_upvotes_user_uidx" ON "club_profile_upvotes" USING btree ("profile_id","voter_user_id") WHERE "club_profile_upvotes"."team_profile_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "club_profile_upvotes_team_uidx" ON "club_profile_upvotes" USING btree ("profile_id","team_profile_id") WHERE "club_profile_upvotes"."team_profile_id" is not null;--> statement-breakpoint
CREATE INDEX "club_profile_upvotes_profile_created_idx" ON "club_profile_upvotes" USING btree ("profile_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "club_profiles_handle_uidx" ON "club_profiles" USING btree ("handle");--> statement-breakpoint
CREATE UNIQUE INDEX "club_profiles_website_uidx" ON "club_profiles" USING btree ("website_id");--> statement-breakpoint
CREATE UNIQUE INDEX "club_profiles_blog_profile_uidx" ON "club_profiles" USING btree ("blog_profile_id");--> statement-breakpoint
CREATE INDEX "club_profiles_org_idx" ON "club_profiles" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "club_profiles_listing_idx" ON "club_profiles" USING btree ("visibility","dofollow_source");--> statement-breakpoint
CREATE UNIQUE INDEX "club_reports_target_reporter_uidx" ON "club_reports" USING btree ("target_type","target_id","reporter_user_id");