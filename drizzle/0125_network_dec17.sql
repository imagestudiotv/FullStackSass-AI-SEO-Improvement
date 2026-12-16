-- The RepGet Network redesign (16 December 2026 ticket; docs/network.md). Additive only: new columns that
-- are nullable or have a default, new tables, and two checks that allow one more value each. Nothing here
-- changes what the code before this release reads or writes: a post it inserts is kind 'post'.
--
-- club_posts.kind: what a post is - 'post' (text, photo, video, background), 'intro' (a business
-- introduction), 'opportunity' (its facts are in club_opportunities), 'launch', 'growth' (a growth story) or
-- 'poll' (its options are in club_polls). title: the headline of the kinds that have one. details: the other
-- fields of 'intro' ({ openTo }) and 'growth' ({ period, metrics, trend, source }), lib/club/post-kinds.ts.
ALTER TABLE "club_posts" ADD COLUMN "kind" text DEFAULT 'post' NOT NULL;--> statement-breakpoint
ALTER TABLE "club_posts" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "club_posts" ADD COLUMN "details" jsonb;--> statement-breakpoint
UPDATE "club_posts" SET "kind" = 'poll' WHERE EXISTS (SELECT 1 FROM "club_polls" WHERE "club_polls"."post_id" = "club_posts"."id");--> statement-breakpoint
ALTER TABLE "club_posts" ADD CONSTRAINT "club_posts_kind_check" CHECK ("club_posts"."kind" in ('post', 'intro', 'opportunity', 'launch', 'growth', 'poll'));--> statement-breakpoint
ALTER TABLE "club_posts" ADD CONSTRAINT "club_posts_title_length_check" CHECK ("club_posts"."title" is null or char_length("club_posts"."title") between 1 and 160);--> statement-breakpoint
CREATE INDEX "club_posts_kind_created_idx" ON "club_posts" USING btree ("kind","created_at");--> statement-breakpoint
-- club_profiles.open_to: what a business says it is open to (OPEN_TO_KEYS, lib/club/post-kinds.ts), for its
-- passport and for matching. Null: not said.
ALTER TABLE "club_profiles" ADD COLUMN "open_to" jsonb;--> statement-breakpoint
-- club_messages.post_id: the opportunity a message answers.
ALTER TABLE "club_messages" ADD COLUMN "post_id" uuid;--> statement-breakpoint
ALTER TABLE "club_messages" ADD CONSTRAINT "club_messages_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "club_messages_post_idx" ON "club_messages" USING btree ("post_id") WHERE "club_messages"."post_id" is not null;--> statement-breakpoint
-- club_polls.ends_at: when voting closes (24 hours, 3 days or 7 days). Null: a poll from before, which stays open.
ALTER TABLE "club_polls" ADD COLUMN "ends_at" timestamp;--> statement-breakpoint
CREATE TABLE "club_opportunities" (
	"post_id" uuid PRIMARY KEY NOT NULL,
	"category" text NOT NULL,
	"location" text,
	"theme" text DEFAULT 'signature' NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"closed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_opportunities_category_check" CHECK ("club_opportunities"."category" in ('partnerships', 'collaborations', 'services', 'new_clients', 'affiliates', 'backlink_exchange', 'hiring', 'media_exposure', 'business_acquisitions', 'founder_connections', 'other')),
	CONSTRAINT "club_opportunities_theme_check" CHECK ("club_opportunities"."theme" in ('signature', 'affiliate', 'service', 'link', 'media', 'hiring')),
	CONSTRAINT "club_opportunities_status_check" CHECK ("club_opportunities"."status" in ('open', 'closed')),
	CONSTRAINT "club_opportunities_location_check" CHECK ("club_opportunities"."location" is null or char_length("club_opportunities"."location") between 1 and 120)
);
--> statement-breakpoint
ALTER TABLE "club_opportunities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "club_opportunities" ADD CONSTRAINT "club_opportunities_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "club_opportunities_listing_idx" ON "club_opportunities" USING btree ("status","category","created_at");--> statement-breakpoint
-- club_connections: two businesses that agreed to be connected. One row per pair, whoever asked; removing the
-- connection (or taking the request back) deletes the row. A declined row stays, so the same request cannot
-- be sent again and again.
CREATE TABLE "club_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"requester_profile_id" uuid NOT NULL,
	"addressee_profile_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"requested_by_user_id" text,
	"responded_by_user_id" text,
	"responded_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_connections_status_check" CHECK ("club_connections"."status" in ('pending', 'accepted', 'declined')),
	CONSTRAINT "club_connections_pair_check" CHECK ("club_connections"."requester_profile_id" <> "club_connections"."addressee_profile_id")
);
--> statement-breakpoint
ALTER TABLE "club_connections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "club_connections" ADD CONSTRAINT "club_connections_requester_profile_id_club_profiles_id_fk" FOREIGN KEY ("requester_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_connections" ADD CONSTRAINT "club_connections_addressee_profile_id_club_profiles_id_fk" FOREIGN KEY ("addressee_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "club_connections_pair_uidx" ON "club_connections" USING btree (least("requester_profile_id", "addressee_profile_id"),greatest("requester_profile_id", "addressee_profile_id"));--> statement-breakpoint
CREATE INDEX "club_connections_requester_idx" ON "club_connections" USING btree ("requester_profile_id","status","created_at");--> statement-breakpoint
CREATE INDEX "club_connections_addressee_idx" ON "club_connections" USING btree ("addressee_profile_id","status","created_at");--> statement-breakpoint
-- club_weekly_picks: "Business of the week", chosen by an administrator (Admin -> Growth Club); one per week,
-- by the week's Monday (UTC).
CREATE TABLE "club_weekly_picks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"week" date NOT NULL,
	"profile_id" uuid NOT NULL,
	"note" text,
	"chosen_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_weekly_picks_note_check" CHECK ("club_weekly_picks"."note" is null or char_length("club_weekly_picks"."note") between 1 and 300)
);
--> statement-breakpoint
ALTER TABLE "club_weekly_picks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "club_weekly_picks" ADD CONSTRAINT "club_weekly_picks_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "club_weekly_picks_week_uidx" ON "club_weekly_picks" USING btree ("week");--> statement-breakpoint
-- club_collections, club_collection_items: a member's list of businesses (Business Discovery). Public ones can
-- be opened and saved by others (club_saves target_type 'collection'), reported (club_reports, the same) and
-- removed by an administrator, like a post.
CREATE TABLE "club_collections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"profile_id" uuid NOT NULL,
	"created_by_user_id" text,
	"name" text NOT NULL,
	"description" text,
	"visibility" text DEFAULT 'public' NOT NULL,
	"report_count" integer DEFAULT 0 NOT NULL,
	"reported_at" timestamp,
	"removed_at" timestamp,
	"removed_by" text,
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_collections_name_check" CHECK (char_length("club_collections"."name") between 1 and 70),
	CONSTRAINT "club_collections_description_check" CHECK ("club_collections"."description" is null or char_length("club_collections"."description") between 1 and 200),
	CONSTRAINT "club_collections_visibility_check" CHECK ("club_collections"."visibility" in ('public', 'private'))
);
--> statement-breakpoint
ALTER TABLE "club_collections" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "club_collections" ADD CONSTRAINT "club_collections_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "club_collections_profile_idx" ON "club_collections" USING btree ("profile_id","created_at");--> statement-breakpoint
CREATE INDEX "club_collections_listing_idx" ON "club_collections" USING btree ("visibility","created_at");--> statement-breakpoint
CREATE INDEX "club_collections_reported_idx" ON "club_collections" USING btree ("reported_at") WHERE "club_collections"."reported_at" is not null;--> statement-breakpoint
CREATE TABLE "club_collection_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"collection_id" uuid NOT NULL,
	"profile_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_collection_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "club_collection_items" ADD CONSTRAINT "club_collection_items_collection_id_club_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."club_collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_collection_items" ADD CONSTRAINT "club_collection_items_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "club_collection_items_pair_uidx" ON "club_collection_items" USING btree ("collection_id","profile_id");--> statement-breakpoint
CREATE INDEX "club_collection_items_profile_idx" ON "club_collection_items" USING btree ("profile_id");--> statement-breakpoint
-- Two checks allow one more value: a collection can be saved and reported.
ALTER TABLE "club_saves" DROP CONSTRAINT "club_saves_target_type_check";--> statement-breakpoint
ALTER TABLE "club_saves" ADD CONSTRAINT "club_saves_target_type_check" CHECK ("club_saves"."target_type" in ('post', 'profile', 'collection'));--> statement-breakpoint
ALTER TABLE "club_reports" DROP CONSTRAINT "club_reports_target_type_check";--> statement-breakpoint
ALTER TABLE "club_reports" ADD CONSTRAINT "club_reports_target_type_check" CHECK ("club_reports"."target_type" in ('post', 'message', 'comment', 'feedback', 'collection'));--> statement-breakpoint
-- The monthly reputation ranking sums every event since the 1st.
CREATE INDEX "club_rp_events_day_idx" ON "club_rp_events" USING btree ("day","profile_id");
