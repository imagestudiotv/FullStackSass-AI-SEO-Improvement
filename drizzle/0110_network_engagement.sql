-- The Network, wave 2 - engagement (docs/network.md, "Wave 2: engagement"): reputation ledger, streak activity days,
-- milestone claims and their grants, invitation referrals, post comments and helpful endorsements, saved items,
-- notifications, polls and their votes, challenge progress, and domain-ownership verification.
-- Additive: thirteen new tables (RLS on, lib/db/table.ts); the only change to an existing table is club_reports'
-- target_type check, which now also accepts 'comment'. No data is written here.
CREATE TABLE "club_activity_days" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"day" date NOT NULL,
	"task" text NOT NULL,
	"source_key" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_activity_days_task_check" CHECK ("club_activity_days"."task" in ('contribution', 'upvote', 'helpful'))
);
--> statement-breakpoint
ALTER TABLE "club_activity_days" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_challenge_progress" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"challenge_id" text NOT NULL,
	"status" text DEFAULT 'joined' NOT NULL,
	"joined_at" timestamp DEFAULT now() NOT NULL,
	"completed_at" timestamp,
	CONSTRAINT "club_challenge_progress_status_check" CHECK ("club_challenge_progress"."status" in ('joined', 'complete'))
);
--> statement-breakpoint
ALTER TABLE "club_challenge_progress" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_comment_upvotes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"comment_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_comment_upvotes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"profile_id" uuid NOT NULL,
	"user_id" text,
	"parent_id" uuid,
	"body" text NOT NULL,
	"report_count" integer DEFAULT 0 NOT NULL,
	"reported_at" timestamp,
	"removed_at" timestamp,
	"removed_by" text,
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_comments_body_length_check" CHECK (char_length("club_comments"."body") between 1 and 1200)
);
--> statement-breakpoint
ALTER TABLE "club_comments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"actor_profile_id" uuid,
	"post_id" uuid,
	"data" jsonb,
	"dedupe_key" text,
	"read_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_notifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_poll_votes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"profile_id" uuid NOT NULL,
	"user_id" text,
	"option_index" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_poll_votes_option_check" CHECK ("club_poll_votes"."option_index" between 0 and 5)
);
--> statement-breakpoint
ALTER TABLE "club_poll_votes" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_polls" (
	"post_id" uuid PRIMARY KEY NOT NULL,
	"options" jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_polls" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_referrals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"referrer_profile_id" uuid NOT NULL,
	"referred_user_id" text NOT NULL,
	"validated_at" timestamp,
	"rejected_reason" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_referrals" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_reward_claims" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"milestone" text NOT NULL,
	"claimed_by_user_id" text,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_reward_claims" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_reward_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid,
	"organization_id" text,
	"kind" text NOT NULL,
	"amount" integer NOT NULL,
	"reason" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"applied_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_reward_grants_kind_check" CHECK ("club_reward_grants"."kind" in ('promo_credits', 'pro_trial_days', 'profile_boost_hours'))
);
--> statement-breakpoint
ALTER TABLE "club_reward_grants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_rp_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"event_key" text NOT NULL,
	"kind" text NOT NULL,
	"reason" text NOT NULL,
	"amount" integer NOT NULL,
	"source_profile_id" uuid,
	"source_user_id" text,
	"day" date NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_rp_events_kind_check" CHECK ("club_rp_events"."kind" in ('milestone', 'vote', 'helpful', 'referral')),
	CONSTRAINT "club_rp_events_amount_check" CHECK ("club_rp_events"."amount" > 0)
);
--> statement-breakpoint
ALTER TABLE "club_rp_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_saves" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_saves_target_type_check" CHECK ("club_saves"."target_type" in ('post', 'profile'))
);
--> statement-breakpoint
ALTER TABLE "club_saves" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"domain" text NOT NULL,
	"token" text NOT NULL,
	"method" text,
	"verified_at" timestamp,
	"last_checked_at" timestamp,
	"last_error" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_verifications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "club_reports" DROP CONSTRAINT "club_reports_target_type_check";--> statement-breakpoint
ALTER TABLE "club_activity_days" ADD CONSTRAINT "club_activity_days_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_challenge_progress" ADD CONSTRAINT "club_challenge_progress_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_comment_upvotes" ADD CONSTRAINT "club_comment_upvotes_comment_id_club_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."club_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_comments" ADD CONSTRAINT "club_comments_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_comments" ADD CONSTRAINT "club_comments_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_comments" ADD CONSTRAINT "club_comments_parent_id_club_comments_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."club_comments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_notifications" ADD CONSTRAINT "club_notifications_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_notifications" ADD CONSTRAINT "club_notifications_actor_profile_id_club_profiles_id_fk" FOREIGN KEY ("actor_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_notifications" ADD CONSTRAINT "club_notifications_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_poll_votes" ADD CONSTRAINT "club_poll_votes_post_id_club_polls_post_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_polls"("post_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_poll_votes" ADD CONSTRAINT "club_poll_votes_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_polls" ADD CONSTRAINT "club_polls_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_referrals" ADD CONSTRAINT "club_referrals_referrer_profile_id_club_profiles_id_fk" FOREIGN KEY ("referrer_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_referrals" ADD CONSTRAINT "club_referrals_referred_user_id_user_id_fk" FOREIGN KEY ("referred_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_reward_claims" ADD CONSTRAINT "club_reward_claims_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_reward_grants" ADD CONSTRAINT "club_reward_grants_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_rp_events" ADD CONSTRAINT "club_rp_events_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_rp_events" ADD CONSTRAINT "club_rp_events_source_profile_id_club_profiles_id_fk" FOREIGN KEY ("source_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_saves" ADD CONSTRAINT "club_saves_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_verifications" ADD CONSTRAINT "club_verifications_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "club_activity_days_source_uidx" ON "club_activity_days" USING btree ("profile_id","task","source_key");--> statement-breakpoint
CREATE INDEX "club_activity_days_profile_day_idx" ON "club_activity_days" USING btree ("profile_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "club_challenge_progress_profile_challenge_uidx" ON "club_challenge_progress" USING btree ("profile_id","challenge_id");--> statement-breakpoint
CREATE UNIQUE INDEX "club_comment_upvotes_comment_user_uidx" ON "club_comment_upvotes" USING btree ("comment_id","user_id");--> statement-breakpoint
CREATE INDEX "club_comments_post_created_idx" ON "club_comments" USING btree ("post_id","created_at");--> statement-breakpoint
CREATE INDEX "club_comments_profile_created_idx" ON "club_comments" USING btree ("profile_id","created_at");--> statement-breakpoint
CREATE INDEX "club_comments_reported_idx" ON "club_comments" USING btree ("reported_at") WHERE "club_comments"."reported_at" is not null;--> statement-breakpoint
CREATE INDEX "club_notifications_profile_created_idx" ON "club_notifications" USING btree ("profile_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "club_notifications_dedupe_uidx" ON "club_notifications" USING btree ("profile_id","dedupe_key");--> statement-breakpoint
CREATE UNIQUE INDEX "club_poll_votes_post_profile_uidx" ON "club_poll_votes" USING btree ("post_id","profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "club_referrals_referred_uidx" ON "club_referrals" USING btree ("referred_user_id");--> statement-breakpoint
CREATE INDEX "club_referrals_referrer_idx" ON "club_referrals" USING btree ("referrer_profile_id","validated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "club_reward_claims_profile_milestone_uidx" ON "club_reward_claims" USING btree ("profile_id","milestone");--> statement-breakpoint
CREATE UNIQUE INDEX "club_reward_grants_key_uidx" ON "club_reward_grants" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "club_reward_grants_profile_idx" ON "club_reward_grants" USING btree ("profile_id");--> statement-breakpoint
CREATE UNIQUE INDEX "club_rp_events_profile_key_uidx" ON "club_rp_events" USING btree ("profile_id","event_key");--> statement-breakpoint
CREATE INDEX "club_rp_events_profile_created_idx" ON "club_rp_events" USING btree ("profile_id","created_at");--> statement-breakpoint
CREATE INDEX "club_rp_events_profile_kind_day_idx" ON "club_rp_events" USING btree ("profile_id","kind","day");--> statement-breakpoint
CREATE UNIQUE INDEX "club_saves_user_target_uidx" ON "club_saves" USING btree ("user_id","target_type","target_id");--> statement-breakpoint
CREATE INDEX "club_saves_user_created_idx" ON "club_saves" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "club_verifications_profile_uidx" ON "club_verifications" USING btree ("profile_id");--> statement-breakpoint
ALTER TABLE "club_reports" ADD CONSTRAINT "club_reports_target_type_check" CHECK ("club_reports"."target_type" in ('post', 'message', 'comment'));