-- The Network acts as the selected profile (18 December 2026 ticket; docs/network.md "One account, several
-- profiles"), the chosen top posts, and replies and Network names in the blog's comments. Additive: new columns
-- that are nullable or have a default and one new table. Four unique indexes are replaced by two each (a vote
-- given as the account, a vote given as a profile); the code before this release keeps working with them.
--
-- voter_profile_id: the profile an upvote was given as. Null: given as the account (a member without a profile,
-- and every row written before this release by code that does not know the column).
-- same_account: voter and author belong to one account. Shown and counted like any other vote, but without
-- weight in any order or ranking (lib/club/ownership.ts sameAccount).
ALTER TABLE "club_post_upvotes" ADD COLUMN "voter_profile_id" uuid;--> statement-breakpoint
ALTER TABLE "club_post_upvotes" ADD COLUMN "same_account" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "club_post_upvotes" ADD CONSTRAINT "club_post_upvotes_voter_profile_id_club_profiles_id_fk" FOREIGN KEY ("voter_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profile_upvotes" ADD COLUMN "voter_profile_id" uuid;--> statement-breakpoint
ALTER TABLE "club_profile_upvotes" ADD COLUMN "same_account" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "club_profile_upvotes" ADD CONSTRAINT "club_profile_upvotes_voter_profile_id_club_profiles_id_fk" FOREIGN KEY ("voter_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_comment_upvotes" ADD COLUMN "voter_profile_id" uuid;--> statement-breakpoint
ALTER TABLE "club_comment_upvotes" ADD COLUMN "same_account" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "club_comment_upvotes" ADD CONSTRAINT "club_comment_upvotes_voter_profile_id_club_profiles_id_fk" FOREIGN KEY ("voter_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "club_profile_feedback_votes" ADD COLUMN "voter_profile_id" uuid;--> statement-breakpoint
ALTER TABLE "club_profile_feedback_votes" ADD CONSTRAINT "club_profile_feedback_votes_voter_profile_id_club_profiles_id_fk" FOREIGN KEY ("voter_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
DROP INDEX "club_post_upvotes_post_user_uidx";--> statement-breakpoint
CREATE UNIQUE INDEX "club_post_upvotes_post_user_uidx" ON "club_post_upvotes" USING btree ("post_id","user_id") WHERE "club_post_upvotes"."voter_profile_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "club_post_upvotes_post_profile_uidx" ON "club_post_upvotes" USING btree ("post_id","voter_profile_id") WHERE "club_post_upvotes"."voter_profile_id" is not null;--> statement-breakpoint
DROP INDEX "club_profile_upvotes_user_uidx";--> statement-breakpoint
CREATE UNIQUE INDEX "club_profile_upvotes_user_uidx" ON "club_profile_upvotes" USING btree ("profile_id","voter_user_id") WHERE "club_profile_upvotes"."team_profile_id" is null and "club_profile_upvotes"."voter_profile_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "club_profile_upvotes_voter_uidx" ON "club_profile_upvotes" USING btree ("profile_id","voter_profile_id") WHERE "club_profile_upvotes"."voter_profile_id" is not null;--> statement-breakpoint
DROP INDEX "club_comment_upvotes_comment_user_uidx";--> statement-breakpoint
CREATE UNIQUE INDEX "club_comment_upvotes_comment_user_uidx" ON "club_comment_upvotes" USING btree ("comment_id","user_id") WHERE "club_comment_upvotes"."voter_profile_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "club_comment_upvotes_comment_profile_uidx" ON "club_comment_upvotes" USING btree ("comment_id","voter_profile_id") WHERE "club_comment_upvotes"."voter_profile_id" is not null;--> statement-breakpoint
DROP INDEX "club_profile_feedback_votes_feedback_user_uidx";--> statement-breakpoint
CREATE UNIQUE INDEX "club_profile_feedback_votes_feedback_user_uidx" ON "club_profile_feedback_votes" USING btree ("feedback_id","user_id") WHERE "club_profile_feedback_votes"."voter_profile_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "club_profile_feedback_votes_feedback_profile_uidx" ON "club_profile_feedback_votes" USING btree ("feedback_id","voter_profile_id") WHERE "club_profile_feedback_votes"."voter_profile_id" is not null;--> statement-breakpoint
-- The votes given before move to their account's first profile: the one it acts as by default (ownership.ts
-- ownedProfiles: visible first, then the oldest). When two people of one workspace voted for the same thing,
-- the first vote becomes the profile's and the other stays its account's, so no count changes. The team
-- profiles' automatic upvotes (team_profile_id) name their profile already and stay as they are.
WITH controls AS (
	SELECT p."id" AS profile_id, m."user_id" AS user_id, p."visibility" AS visibility, p."created_at" AS created_at
	FROM "club_profiles" p JOIN "member" m ON m."organization_id" = p."organization_id" WHERE p."visibility" <> 'removed'
	UNION
	SELECT p."id", b."owner_user_id", p."visibility", p."created_at"
	FROM "club_profiles" p JOIN "blog_profiles" b ON b."id" = p."blog_profile_id" WHERE p."visibility" <> 'removed' AND b."owner_user_id" IS NOT NULL
), first_profile AS (
	SELECT DISTINCT ON (c.user_id) c.user_id, c.profile_id FROM controls c
	ORDER BY c.user_id, (c.visibility <> 'visible'), c.created_at, c.profile_id
), ranked AS (
	SELECT u."id", f.profile_id, row_number() OVER (PARTITION BY u."post_id", f.profile_id ORDER BY u."created_at", u."id") AS n
	FROM "club_post_upvotes" u JOIN first_profile f ON f.user_id = u."user_id"
)
UPDATE "club_post_upvotes" v SET "voter_profile_id" = r.profile_id FROM ranked r WHERE r."id" = v."id" AND r.n = 1;--> statement-breakpoint
WITH controls AS (
	SELECT p."id" AS profile_id, m."user_id" AS user_id, p."visibility" AS visibility, p."created_at" AS created_at
	FROM "club_profiles" p JOIN "member" m ON m."organization_id" = p."organization_id" WHERE p."visibility" <> 'removed'
	UNION
	SELECT p."id", b."owner_user_id", p."visibility", p."created_at"
	FROM "club_profiles" p JOIN "blog_profiles" b ON b."id" = p."blog_profile_id" WHERE p."visibility" <> 'removed' AND b."owner_user_id" IS NOT NULL
), first_profile AS (
	SELECT DISTINCT ON (c.user_id) c.user_id, c.profile_id FROM controls c
	ORDER BY c.user_id, (c.visibility <> 'visible'), c.created_at, c.profile_id
), ranked AS (
	SELECT u."id", f.profile_id, row_number() OVER (PARTITION BY u."profile_id", f.profile_id ORDER BY u."created_at", u."id") AS n
	FROM "club_profile_upvotes" u JOIN first_profile f ON f.user_id = u."voter_user_id"
	WHERE u."team_profile_id" IS NULL AND f.profile_id <> u."profile_id"
)
UPDATE "club_profile_upvotes" v SET "voter_profile_id" = r.profile_id FROM ranked r WHERE r."id" = v."id" AND r.n = 1;--> statement-breakpoint
WITH controls AS (
	SELECT p."id" AS profile_id, m."user_id" AS user_id, p."visibility" AS visibility, p."created_at" AS created_at
	FROM "club_profiles" p JOIN "member" m ON m."organization_id" = p."organization_id" WHERE p."visibility" <> 'removed'
	UNION
	SELECT p."id", b."owner_user_id", p."visibility", p."created_at"
	FROM "club_profiles" p JOIN "blog_profiles" b ON b."id" = p."blog_profile_id" WHERE p."visibility" <> 'removed' AND b."owner_user_id" IS NOT NULL
), first_profile AS (
	SELECT DISTINCT ON (c.user_id) c.user_id, c.profile_id FROM controls c
	ORDER BY c.user_id, (c.visibility <> 'visible'), c.created_at, c.profile_id
), ranked AS (
	SELECT u."id", f.profile_id, row_number() OVER (PARTITION BY u."comment_id", f.profile_id ORDER BY u."created_at", u."id") AS n
	FROM "club_comment_upvotes" u JOIN first_profile f ON f.user_id = u."user_id"
)
UPDATE "club_comment_upvotes" v SET "voter_profile_id" = r.profile_id FROM ranked r WHERE r."id" = v."id" AND r.n = 1;--> statement-breakpoint
WITH controls AS (
	SELECT p."id" AS profile_id, m."user_id" AS user_id, p."visibility" AS visibility, p."created_at" AS created_at
	FROM "club_profiles" p JOIN "member" m ON m."organization_id" = p."organization_id" WHERE p."visibility" <> 'removed'
	UNION
	SELECT p."id", b."owner_user_id", p."visibility", p."created_at"
	FROM "club_profiles" p JOIN "blog_profiles" b ON b."id" = p."blog_profile_id" WHERE p."visibility" <> 'removed' AND b."owner_user_id" IS NOT NULL
), first_profile AS (
	SELECT DISTINCT ON (c.user_id) c.user_id, c.profile_id FROM controls c
	ORDER BY c.user_id, (c.visibility <> 'visible'), c.created_at, c.profile_id
), ranked AS (
	SELECT u."id", f.profile_id, row_number() OVER (PARTITION BY u."feedback_id", f.profile_id ORDER BY u."created_at", u."id") AS n
	FROM "club_profile_feedback_votes" u JOIN first_profile f ON f.user_id = u."user_id"
)
UPDATE "club_profile_feedback_votes" v SET "voter_profile_id" = r.profile_id FROM ranked r WHERE r."id" = v."id" AND r.n = 1;--> statement-breakpoint
-- Which of them were given inside one account: the voter, or anyone else who runs the voting profile, runs the
-- author's profile too.
WITH controls AS (
	SELECT p."id" AS profile_id, m."user_id" AS user_id, p."visibility" AS visibility, p."created_at" AS created_at
	FROM "club_profiles" p JOIN "member" m ON m."organization_id" = p."organization_id" WHERE p."visibility" <> 'removed'
	UNION
	SELECT p."id", b."owner_user_id", p."visibility", p."created_at"
	FROM "club_profiles" p JOIN "blog_profiles" b ON b."id" = p."blog_profile_id" WHERE p."visibility" <> 'removed' AND b."owner_user_id" IS NOT NULL
)
UPDATE "club_post_upvotes" v SET "same_account" = true FROM "club_posts" p WHERE p."id" = v."post_id" AND EXISTS (
	SELECT 1 FROM controls a WHERE a.profile_id = p."profile_id"
	AND (a.user_id = v."user_id" OR EXISTS (SELECT 1 FROM controls b WHERE b.user_id = a.user_id AND b.profile_id = v."voter_profile_id"))
);--> statement-breakpoint
WITH controls AS (
	SELECT p."id" AS profile_id, m."user_id" AS user_id, p."visibility" AS visibility, p."created_at" AS created_at
	FROM "club_profiles" p JOIN "member" m ON m."organization_id" = p."organization_id" WHERE p."visibility" <> 'removed'
	UNION
	SELECT p."id", b."owner_user_id", p."visibility", p."created_at"
	FROM "club_profiles" p JOIN "blog_profiles" b ON b."id" = p."blog_profile_id" WHERE p."visibility" <> 'removed' AND b."owner_user_id" IS NOT NULL
)
UPDATE "club_profile_upvotes" v SET "same_account" = true WHERE EXISTS (
	SELECT 1 FROM controls a WHERE a.profile_id = v."profile_id"
	AND (a.user_id = v."voter_user_id" OR EXISTS (SELECT 1 FROM controls b WHERE b.user_id = a.user_id AND b.profile_id = v."voter_profile_id"))
);--> statement-breakpoint
WITH controls AS (
	SELECT p."id" AS profile_id, m."user_id" AS user_id, p."visibility" AS visibility, p."created_at" AS created_at
	FROM "club_profiles" p JOIN "member" m ON m."organization_id" = p."organization_id" WHERE p."visibility" <> 'removed'
	UNION
	SELECT p."id", b."owner_user_id", p."visibility", p."created_at"
	FROM "club_profiles" p JOIN "blog_profiles" b ON b."id" = p."blog_profile_id" WHERE p."visibility" <> 'removed' AND b."owner_user_id" IS NOT NULL
)
UPDATE "club_comment_upvotes" v SET "same_account" = true FROM "club_comments" c WHERE c."id" = v."comment_id" AND EXISTS (
	SELECT 1 FROM controls a WHERE a.profile_id = c."profile_id"
	AND (a.user_id = v."user_id" OR EXISTS (SELECT 1 FROM controls b WHERE b.user_id = a.user_id AND b.profile_id = v."voter_profile_id"))
);--> statement-breakpoint
-- club_top_posts: up to ten posts an administrator chose to be shown first, in their order (Admin -> Growth
-- Club). Only the choice: where it is shown is the code's (lib/club/config.ts TOP_POSTS_ON_FEED).
CREATE TABLE "club_top_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"chosen_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "club_top_posts_position_check" CHECK ("club_top_posts"."position" between 1 and 10)
);
--> statement-breakpoint
ALTER TABLE "club_top_posts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "club_top_posts" ADD CONSTRAINT "club_top_posts_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "club_top_posts_post_uidx" ON "club_top_posts" USING btree ("post_id");--> statement-breakpoint
CREATE UNIQUE INDEX "club_top_posts_position_uidx" ON "club_top_posts" USING btree ("position");--> statement-breakpoint
-- The blog's comments: parent_id is the comment a reply answers (one level). club_profile_id is the Network
-- profile a member wrote as (null: their own name, or a RepGet blog profile in profile_id); club_profile_name is
-- its name at that moment, shown when the profile is gone.
ALTER TABLE "blog_comments" ADD COLUMN "parent_id" uuid;--> statement-breakpoint
ALTER TABLE "blog_comments" ADD COLUMN "club_profile_id" uuid;--> statement-breakpoint
ALTER TABLE "blog_comments" ADD COLUMN "club_profile_name" text;--> statement-breakpoint
ALTER TABLE "blog_comments" ADD CONSTRAINT "blog_comments_parent_id_blog_comments_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."blog_comments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blog_comments" ADD CONSTRAINT "blog_comments_club_profile_id_club_profiles_id_fk" FOREIGN KEY ("club_profile_id") REFERENCES "public"."club_profiles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "blog_comments_parent_idx" ON "blog_comments" USING btree ("parent_id") WHERE "blog_comments"."parent_id" is not null;
