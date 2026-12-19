-- The Network's automatic follows and post upvotes, and a video's chosen cover (19 December 2026 ticket;
-- docs/network.md "RepGet's own profiles"). Additive: three new columns that are nullable or have a default and
-- one new table. The code before this release keeps working with them.
--
-- automatic: given by a RepGet team profile's daily round, not by a person. Shown and counted like any other, but
-- without weight in any order and never counted for rewards, achievements or RepGet Impact.
ALTER TABLE "club_post_upvotes" ADD COLUMN "automatic" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "club_follows" ADD COLUMN "automatic" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- The picture shown before a post's video plays, when its author chose one (our image storage, WebP). Null: the
-- still taken when the video was added.
ALTER TABLE "club_posts" ADD COLUMN "video_cover_url" text;--> statement-breakpoint
-- What each team profile has already given, kept after the follow or the upvote is taken back: each is given once,
-- ever. One row per team profile and target (a profile to follow, or a post to upvote).
CREATE TABLE "club_team_gestures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_profile_id" uuid NOT NULL,
	"profile_id" uuid,
	"post_id" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_team_gestures_target_check" CHECK (num_nonnulls("club_team_gestures"."profile_id", "club_team_gestures"."post_id") = 1)
);
--> statement-breakpoint
ALTER TABLE "club_team_gestures" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "club_team_gestures" ADD CONSTRAINT "club_team_gestures_team_profile_id_club_profiles_id_fk" FOREIGN KEY ("team_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_team_gestures" ADD CONSTRAINT "club_team_gestures_profile_id_club_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_team_gestures" ADD CONSTRAINT "club_team_gestures_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "club_team_gestures_profile_uidx" ON "club_team_gestures" USING btree ("profile_id","team_profile_id") WHERE "club_team_gestures"."profile_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "club_team_gestures_post_uidx" ON "club_team_gestures" USING btree ("post_id","team_profile_id") WHERE "club_team_gestures"."post_id" is not null;
