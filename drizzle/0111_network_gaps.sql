-- The Network design gaps (Daniel's repget-network-rewards-edition.html, 2026-12-05), ONE migration
-- after 0110_network. Additive only: 6 new club_* tables (hidden posts, post impressions,
-- collaborations, weekly editorial awards, profile feedback + votes), every one with RLS on; new
-- nullable columns on club_posts (photo, video, background, edited_at), club_profiles (cover, socials,
-- links), club_reports (context), club_showcase_items (icon); 4 discovery-source counters on
-- club_profile_stats (default 0); and three widened CHECKs (post body may be empty when a photo or
-- video is attached; report target 'feedback'; reputation kinds 'collaboration' and 'weekly').
-- No existing row is changed or removed.
CREATE TABLE "club_hidden_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"post_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_hidden_posts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_post_stats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"day" date NOT NULL,
	"impressions" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_post_stats" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_collaborations" (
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
CREATE TABLE "club_editorial_awards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"week" date NOT NULL,
	"note" text,
	"awarded_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_editorial_awards" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_profile_feedback" (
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
CREATE TABLE "club_profile_feedback_votes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"feedback_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_profile_feedback_votes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "club_posts" DROP CONSTRAINT "club_posts_body_length_check";--> statement-breakpoint
ALTER TABLE "club_reports" DROP CONSTRAINT "club_reports_target_type_check";--> statement-breakpoint
ALTER TABLE "club_rp_events" DROP CONSTRAINT "club_rp_events_kind_check";--> statement-breakpoint
ALTER TABLE "club_posts" ADD COLUMN "image_url" text;--> statement-breakpoint
ALTER TABLE "club_posts" ADD COLUMN "video_url" text;--> statement-breakpoint
ALTER TABLE "club_posts" ADD COLUMN "video_name" text;--> statement-breakpoint
ALTER TABLE "club_posts" ADD COLUMN "background" text;--> statement-breakpoint
ALTER TABLE "club_posts" ADD COLUMN "edited_at" timestamp;--> statement-breakpoint
ALTER TABLE "club_profiles" ADD COLUMN "cover_url" text;--> statement-breakpoint
ALTER TABLE "club_profiles" ADD COLUMN "socials" jsonb;--> statement-breakpoint
ALTER TABLE "club_profiles" ADD COLUMN "links" jsonb;--> statement-breakpoint
ALTER TABLE "club_reports" ADD COLUMN "context" text;--> statement-breakpoint
ALTER TABLE "club_profile_stats" ADD COLUMN "views_explore" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "club_profile_stats" ADD COLUMN "views_feed" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "club_profile_stats" ADD COLUMN "views_direct" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "club_profile_stats" ADD COLUMN "views_search" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "club_showcase_items" ADD COLUMN "icon" text;--> statement-breakpoint
ALTER TABLE "club_hidden_posts" ADD CONSTRAINT "club_hidden_posts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_hidden_posts" ADD CONSTRAINT "club_hidden_posts_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_post_stats" ADD CONSTRAINT "club_post_stats_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_collaborations" ADD CONSTRAINT "club_collaborations_requester_profile_id_club_profiles_id_fk" FOREIGN KEY ("requester_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_collaborations" ADD CONSTRAINT "club_collaborations_partner_profile_id_club_profiles_id_fk" FOREIGN KEY ("partner_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_editorial_awards" ADD CONSTRAINT "club_editorial_awards_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profile_feedback" ADD CONSTRAINT "club_profile_feedback_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profile_feedback" ADD CONSTRAINT "club_profile_feedback_author_profile_id_club_profiles_id_fk" FOREIGN KEY ("author_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profile_feedback" ADD CONSTRAINT "club_profile_feedback_parent_id_club_profile_feedback_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."club_profile_feedback"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profile_feedback_votes" ADD CONSTRAINT "club_profile_feedback_votes_feedback_id_club_profile_feedback_id_fk" FOREIGN KEY ("feedback_id") REFERENCES "public"."club_profile_feedback"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "club_hidden_posts_user_post_uidx" ON "club_hidden_posts" USING btree ("user_id","post_id");--> statement-breakpoint
CREATE UNIQUE INDEX "club_post_stats_post_day_uidx" ON "club_post_stats" USING btree ("post_id","day");--> statement-breakpoint
CREATE INDEX "club_post_stats_day_idx" ON "club_post_stats" USING btree ("day");--> statement-breakpoint
CREATE INDEX "club_collaborations_requester_idx" ON "club_collaborations" USING btree ("requester_profile_id","created_at");--> statement-breakpoint
CREATE INDEX "club_collaborations_partner_idx" ON "club_collaborations" USING btree ("partner_profile_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "club_collaborations_open_uidx" ON "club_collaborations" USING btree ("requester_profile_id","partner_profile_id") WHERE "club_collaborations"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "club_editorial_awards_profile_week_uidx" ON "club_editorial_awards" USING btree ("profile_id","week");--> statement-breakpoint
CREATE INDEX "club_editorial_awards_week_idx" ON "club_editorial_awards" USING btree ("week");--> statement-breakpoint
CREATE INDEX "club_profile_feedback_profile_created_idx" ON "club_profile_feedback" USING btree ("profile_id","created_at");--> statement-breakpoint
CREATE INDEX "club_profile_feedback_author_idx" ON "club_profile_feedback" USING btree ("author_profile_id","created_at");--> statement-breakpoint
CREATE INDEX "club_profile_feedback_reported_idx" ON "club_profile_feedback" USING btree ("reported_at") WHERE "club_profile_feedback"."reported_at" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "club_profile_feedback_votes_feedback_user_uidx" ON "club_profile_feedback_votes" USING btree ("feedback_id","user_id");--> statement-breakpoint
ALTER TABLE "club_posts" ADD CONSTRAINT "club_posts_content_check" CHECK (char_length("club_posts"."body") > 0 or "club_posts"."image_url" is not null or "club_posts"."video_url" is not null);--> statement-breakpoint
ALTER TABLE "club_posts" ADD CONSTRAINT "club_posts_body_length_check" CHECK (char_length("club_posts"."body") between 0 and 3000);--> statement-breakpoint
ALTER TABLE "club_reports" ADD CONSTRAINT "club_reports_target_type_check" CHECK ("club_reports"."target_type" in ('post', 'message', 'comment', 'feedback'));--> statement-breakpoint
ALTER TABLE "club_rp_events" ADD CONSTRAINT "club_rp_events_kind_check" CHECK ("club_rp_events"."kind" in ('milestone', 'vote', 'helpful', 'referral', 'collaboration', 'weekly'));