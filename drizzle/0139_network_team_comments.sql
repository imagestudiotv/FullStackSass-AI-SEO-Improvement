-- RepGet Network: automatic comments of RepGet's team profiles on a new post (Daniel, 22 December 2026; docs/network.md,
-- "Automatic comments from the team profiles"). Additive: one new table, used only while the Admin switch
-- "network_team_comments" is on (a missing row is off).
CREATE TABLE "club_team_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"slot" integer NOT NULL,
	"team_profile_id" uuid NOT NULL,
	"due_at" timestamp NOT NULL,
	"body" text,
	"comment_id" uuid,
	"skipped" text,
	"done_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_team_comments_slot_check" CHECK ("club_team_comments"."slot" between 1 and 3)
);
--> statement-breakpoint
ALTER TABLE "club_team_comments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "club_team_comments" ADD CONSTRAINT "club_team_comments_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_team_comments" ADD CONSTRAINT "club_team_comments_team_profile_id_club_profiles_id_fk" FOREIGN KEY ("team_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_team_comments" ADD CONSTRAINT "club_team_comments_comment_id_club_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "public"."club_comments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "club_team_comments_post_slot_uidx" ON "club_team_comments" USING btree ("post_id","slot");--> statement-breakpoint
CREATE UNIQUE INDEX "club_team_comments_post_profile_uidx" ON "club_team_comments" USING btree ("post_id","team_profile_id");
