-- Feed gap build (net-gap/feed): photo / video / background posts, post editing, report context,
-- "Hide from feed" and post impressions. Tables in src/lib/db/club-feed-tables.ts, columns in
-- src/lib/db/schema.ts (club_posts, club_reports). Idempotent; RLS on like 0110. No data written.

-- club_posts: media, background, edit time; a photo or video post may have no text.
ALTER TABLE "club_posts" ADD COLUMN IF NOT EXISTS "image_url" text;--> statement-breakpoint
ALTER TABLE "club_posts" ADD COLUMN IF NOT EXISTS "video_url" text;--> statement-breakpoint
ALTER TABLE "club_posts" ADD COLUMN IF NOT EXISTS "video_name" text;--> statement-breakpoint
ALTER TABLE "club_posts" ADD COLUMN IF NOT EXISTS "background" text;--> statement-breakpoint
ALTER TABLE "club_posts" ADD COLUMN IF NOT EXISTS "edited_at" timestamp;--> statement-breakpoint
ALTER TABLE "club_posts" DROP CONSTRAINT IF EXISTS "club_posts_body_length_check";--> statement-breakpoint
ALTER TABLE "club_posts" ADD CONSTRAINT "club_posts_body_length_check" CHECK (char_length("club_posts"."body") between 0 and 3000);--> statement-breakpoint
ALTER TABLE "club_posts" DROP CONSTRAINT IF EXISTS "club_posts_content_check";--> statement-breakpoint
ALTER TABLE "club_posts" ADD CONSTRAINT "club_posts_content_check" CHECK (char_length("club_posts"."body") > 0 or "club_posts"."image_url" is not null or "club_posts"."video_url" is not null);--> statement-breakpoint

-- club_reports: the report modal's "Additional context" (up to 600 characters, checked in code).
ALTER TABLE "club_reports" ADD COLUMN IF NOT EXISTS "context" text;--> statement-breakpoint

-- "Hide from feed": per member (user), filtered out of their feed.
CREATE TABLE IF NOT EXISTS "club_hidden_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"post_id" uuid NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_hidden_posts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "club_hidden_posts" ADD CONSTRAINT "club_hidden_posts_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "club_hidden_posts" ADD CONSTRAINT "club_hidden_posts_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "club_hidden_posts_user_post_uidx" ON "club_hidden_posts" USING btree ("user_id","post_id");--> statement-breakpoint

-- Post impressions per UTC day (the post footer's Views; growth's analytics read them).
CREATE TABLE IF NOT EXISTS "club_post_stats" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"day" date NOT NULL,
	"impressions" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_post_stats" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$ BEGIN
	ALTER TABLE "club_post_stats" ADD CONSTRAINT "club_post_stats_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "club_post_stats_post_day_uidx" ON "club_post_stats" USING btree ("post_id","day");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "club_post_stats_day_idx" ON "club_post_stats" USING btree ("day");
