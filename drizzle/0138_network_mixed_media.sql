-- RepGet Network: photos and videos in the same post (Daniel, 22 December 2026; docs/network.md, "Photos and videos in the same post").
-- Additive: one column with a default, so every row already there is a photo and the code before this release keeps working.
ALTER TABLE "club_post_images" ADD COLUMN "kind" text DEFAULT 'photo' NOT NULL;--> statement-breakpoint
ALTER TABLE "club_post_images" ADD CONSTRAINT "club_post_images_kind_check" CHECK ("club_post_images"."kind" in ('photo', 'video'));
