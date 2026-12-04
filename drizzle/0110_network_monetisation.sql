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
	CONSTRAINT "club_memberships_provider_check" CHECK ("club_memberships"."provider" in ('stripe', 'paypal'))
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
	CONSTRAINT "club_purchases_provider_check" CHECK ("club_purchases"."provider" in ('stripe', 'paypal', 'credits')),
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
ALTER TABLE "paypal_orders" DROP CONSTRAINT "paypal_orders_purpose_check";--> statement-breakpoint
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
ALTER TABLE "paypal_orders" ADD CONSTRAINT "paypal_orders_purpose_check" CHECK ("paypal_orders"."purpose" in ('addon_credits', 'blog_sponsorship', 'plan_upgrade', 'club_purchase'));