-- The Network ("Growth Club", Daniel 2026-12-04; docs/network.md), all three waves in ONE migration:
-- base (club_profiles, upvotes, follows, posts, messages + daily counter, reports), monetisation
-- (memberships, purchases, promo-credit ledger, promotions, contacts, showcase, daily stats;
-- tables in src/lib/db/club-pay-tables.ts) and engagement (reputation, streak days, reward claims
-- and grants, referrals, comments, saves, notifications, polls, challenges, verification; tables in
-- src/lib/db/club-engage-tables.ts). 28 new tables, every one with RLS on (lib/db/table.ts). Engagement
-- rewards (Pro days, boosts) are free club_purchases / club_memberships rows with provider 'reward'.
-- The only change to an existing table: paypal_orders_purpose_check also accepts 'club_purchase'.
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
	CONSTRAINT "club_reports_target_type_check" CHECK ("club_reports"."target_type" in ('post', 'message', 'comment'))
);
--> statement-breakpoint
ALTER TABLE "club_reports" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_memberships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"organization_id" text,
	"product" text NOT NULL,
	"interval" text NOT NULL,
	"provider" text NOT NULL,
	"status" text NOT NULL,
	"stripe_subscription_id" text,
	"purchase_id" uuid,
	"current_period_end" timestamp,
	"cancel_at_period_end" boolean DEFAULT false NOT NULL,
	"canceled_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_memberships_product_check" CHECK ("club_memberships"."product" in ('pro', 'dofollow')),
	CONSTRAINT "club_memberships_interval_check" CHECK ("club_memberships"."interval" in ('month', 'year')),
	CONSTRAINT "club_memberships_provider_check" CHECK ("club_memberships"."provider" in ('stripe', 'paypal', 'reward'))
);
--> statement-breakpoint
ALTER TABLE "club_memberships" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_profile_contacts" (
	"profile_id" uuid PRIMARY KEY NOT NULL,
	"email" text,
	"phone" text,
	"contact_url" text,
	"booking_url" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_profile_contacts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_profile_stats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"day" date NOT NULL,
	"views" integer DEFAULT 0 NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_profile_stats" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_promo_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"amount" integer NOT NULL,
	"kind" text NOT NULL,
	"reason" text,
	"idempotency_key" text NOT NULL,
	"purchase_id" uuid,
	"created_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_promo_ledger_amount_check" CHECK ("club_promo_ledger"."amount" <> 0),
	CONSTRAINT "club_promo_ledger_kind_check" CHECK ("club_promo_ledger"."kind" in ('purchase', 'pro_allowance', 'reward', 'spend', 'refund', 'adjustment'))
);
--> statement-breakpoint
ALTER TABLE "club_promo_ledger" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_promotions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"post_id" uuid,
	"kind" text NOT NULL,
	"label" text NOT NULL,
	"purchase_id" uuid NOT NULL,
	"starts_at" timestamp NOT NULL,
	"ends_at" timestamp NOT NULL,
	"cancelled_at" timestamp,
	"cancelled_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_promotions_kind_check" CHECK ("club_promotions"."kind" in ('quick_boost', 'featured_profile', 'visibility_plus', 'promote_post')),
	CONSTRAINT "club_promotions_label_check" CHECK ("club_promotions"."label" in ('sponsored', 'featured')),
	CONSTRAINT "club_promotions_window_check" CHECK ("club_promotions"."ends_at" > "club_promotions"."starts_at"),
	CONSTRAINT "club_promotions_post_check" CHECK (("club_promotions"."kind" = 'promote_post') = ("club_promotions"."post_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "club_promotions" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_purchases" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid,
	"organization_id" text,
	"user_id" text,
	"product" text NOT NULL,
	"provider" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"amount_cents" integer DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'eur' NOT NULL,
	"credits_paid" integer DEFAULT 0 NOT NULL,
	"stripe_session_id" text,
	"stripe_subscription_id" text,
	"paypal_order_id" uuid,
	"details" jsonb,
	"paid_at" timestamp,
	"request_status" text,
	"handled_by" text,
	"handled_at" timestamp,
	"admin_note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_purchases_provider_check" CHECK ("club_purchases"."provider" in ('stripe', 'paypal', 'credits', 'reward')),
	CONSTRAINT "club_purchases_status_check" CHECK ("club_purchases"."status" in ('pending', 'paid', 'failed', 'cancelled')),
	CONSTRAINT "club_purchases_request_status_check" CHECK ("club_purchases"."request_status" is null or "club_purchases"."request_status" in ('new', 'in_progress', 'done', 'declined'))
);
--> statement-breakpoint
ALTER TABLE "club_purchases" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "club_showcase_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"url" text,
	"image_url" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_showcase_items_position_check" CHECK ("club_showcase_items"."position" between 1 and 3),
	CONSTRAINT "club_showcase_items_title_check" CHECK (char_length("club_showcase_items"."title") between 1 and 80)
);
--> statement-breakpoint
ALTER TABLE "club_showcase_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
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
ALTER TABLE "paypal_orders" DROP CONSTRAINT "paypal_orders_purpose_check";--> statement-breakpoint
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
ALTER TABLE "club_memberships" ADD CONSTRAINT "club_memberships_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_memberships" ADD CONSTRAINT "club_memberships_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_memberships" ADD CONSTRAINT "club_memberships_purchase_id_club_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."club_purchases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profile_contacts" ADD CONSTRAINT "club_profile_contacts_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profile_stats" ADD CONSTRAINT "club_profile_stats_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_promo_ledger" ADD CONSTRAINT "club_promo_ledger_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_promo_ledger" ADD CONSTRAINT "club_promo_ledger_purchase_id_club_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."club_purchases"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_promotions" ADD CONSTRAINT "club_promotions_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_promotions" ADD CONSTRAINT "club_promotions_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_promotions" ADD CONSTRAINT "club_promotions_purchase_id_club_purchases_id_fk" FOREIGN KEY ("purchase_id") REFERENCES "public"."club_purchases"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_purchases" ADD CONSTRAINT "club_purchases_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_purchases" ADD CONSTRAINT "club_purchases_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_purchases" ADD CONSTRAINT "club_purchases_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_showcase_items" ADD CONSTRAINT "club_showcase_items_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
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
CREATE UNIQUE INDEX "club_reports_target_reporter_uidx" ON "club_reports" USING btree ("target_type","target_id","reporter_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "club_memberships_stripe_sub_uidx" ON "club_memberships" USING btree ("stripe_subscription_id") WHERE "club_memberships"."stripe_subscription_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "club_memberships_purchase_uidx" ON "club_memberships" USING btree ("purchase_id") WHERE "club_memberships"."purchase_id" is not null;--> statement-breakpoint
CREATE INDEX "club_memberships_profile_product_idx" ON "club_memberships" USING btree ("profile_id","product");--> statement-breakpoint
CREATE UNIQUE INDEX "club_profile_stats_profile_day_uidx" ON "club_profile_stats" USING btree ("profile_id","day");--> statement-breakpoint
CREATE UNIQUE INDEX "club_promo_ledger_key_uidx" ON "club_promo_ledger" USING btree ("idempotency_key");--> statement-breakpoint
CREATE INDEX "club_promo_ledger_profile_created_idx" ON "club_promo_ledger" USING btree ("profile_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "club_promotions_purchase_uidx" ON "club_promotions" USING btree ("purchase_id");--> statement-breakpoint
CREATE INDEX "club_promotions_window_idx" ON "club_promotions" USING btree ("ends_at","starts_at");--> statement-breakpoint
CREATE INDEX "club_promotions_profile_idx" ON "club_promotions" USING btree ("profile_id","ends_at");--> statement-breakpoint
CREATE UNIQUE INDEX "club_purchases_stripe_session_uidx" ON "club_purchases" USING btree ("stripe_session_id") WHERE "club_purchases"."stripe_session_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "club_purchases_paypal_order_uidx" ON "club_purchases" USING btree ("paypal_order_id") WHERE "club_purchases"."paypal_order_id" is not null;--> statement-breakpoint
CREATE INDEX "club_purchases_profile_created_idx" ON "club_purchases" USING btree ("profile_id","created_at");--> statement-breakpoint
CREATE INDEX "club_purchases_status_product_idx" ON "club_purchases" USING btree ("status","product");--> statement-breakpoint
CREATE UNIQUE INDEX "club_showcase_items_profile_position_uidx" ON "club_showcase_items" USING btree ("profile_id","position");--> statement-breakpoint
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
ALTER TABLE "paypal_orders" ADD CONSTRAINT "paypal_orders_purpose_check" CHECK ("paypal_orders"."purpose" in ('addon_credits', 'blog_sponsorship', 'plan_upgrade', 'club_purchase'));