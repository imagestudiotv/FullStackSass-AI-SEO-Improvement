-- Network, Daniel's 12 Dec 2026 ticket. Additive only; an earlier build ignores all of it.
--  - club_post_images: up to 10 photos per post (lib/club/post-rules.ts NETWORK_POST_MAX_IMAGES), in order,
--    each with its 640 px thumbnail, its size (no layout shift) and optional alt text. club_posts.image_url
--    keeps the FIRST photo, so the feeds, the share image and older code read a post as before.
--  - club_profiles cover / logo sources: the uploaded original (WebP, at most 2880 px wide) and the crop
--    rectangle chosen in the reframe editor, so the owner can reposition the picture later
--    (lib/club/profile-images.ts).
CREATE TABLE "club_post_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"url" text NOT NULL,
	"thumb_url" text,
	"width" integer,
	"height" integer,
	"alt" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_post_images_position_check" CHECK ("club_post_images"."position" between 0 and 9)
);
--> statement-breakpoint
ALTER TABLE "club_post_images" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "club_post_images" ADD CONSTRAINT "club_post_images_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "club_post_images_post_position_uidx" ON "club_post_images" USING btree ("post_id","position");--> statement-breakpoint
ALTER TABLE "club_profiles" ADD COLUMN "cover_source_url" text;--> statement-breakpoint
ALTER TABLE "club_profiles" ADD COLUMN "cover_crop" jsonb;--> statement-breakpoint
ALTER TABLE "club_profiles" ADD COLUMN "logo_source_url" text;--> statement-breakpoint
ALTER TABLE "club_profiles" ADD COLUMN "logo_crop" jsonb;
