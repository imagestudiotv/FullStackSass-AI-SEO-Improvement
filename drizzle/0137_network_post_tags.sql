-- RepGet Network: businesses tagged on a post (Daniel, 22 December 2026; docs/network.md, "Tagging businesses on a post").
-- Additive: one new table. The code before this release does not read it and keeps working.
CREATE TABLE "club_post_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"profile_id" uuid NOT NULL,
	"tagged_by_profile_id" uuid,
	"removed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "club_post_tags" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "club_post_tags" ADD CONSTRAINT "club_post_tags_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_post_tags" ADD CONSTRAINT "club_post_tags_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_post_tags" ADD CONSTRAINT "club_post_tags_tagged_by_profile_id_club_profiles_id_fk" FOREIGN KEY ("tagged_by_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "club_post_tags_post_profile_uidx" ON "club_post_tags" USING btree ("post_id","profile_id");--> statement-breakpoint
CREATE INDEX "club_post_tags_profile_idx" ON "club_post_tags" USING btree ("profile_id");
