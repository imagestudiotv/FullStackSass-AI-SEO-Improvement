-- Blog profiles (Daniel, 2026-12-02): RepGet's own profiles (RepGet, Dumitru Culiuc, Image Studio)
-- are run from ONE owner account, like LinkedIn pages; their upvotes and comments carry profile_id.
-- Additive: one new table, one nullable column on three tables (every existing row keeps NULL =
-- the member's own, as before). The two unique indexes on upvotes are rebuilt as partial indexes:
-- the old rule (one per member and post/comment) now applies WHERE profile_id IS NULL, which every
-- existing row is, so it holds exactly as before; a second index allows one per profile.
-- drizzle-kit migrate runs this in one transaction: each DROP INDEX holds its table's lock until
-- commit, so no upvote can slip in between a DROP and its CREATE.
CREATE TABLE "blog_profiles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"role" text DEFAULT 'team' NOT NULL,
	"picture_url" text,
	"link_url" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "blog_profiles_role_check" CHECK ("blog_profiles"."role" in ('team', 'partner'))
);
--> statement-breakpoint
ALTER TABLE "blog_profiles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "blog_profiles" ADD CONSTRAINT "blog_profiles_owner_user_id_user_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "blog_profiles_slug_uidx" ON "blog_profiles" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "blog_profiles_owner_idx" ON "blog_profiles" USING btree ("owner_user_id");--> statement-breakpoint
ALTER TABLE "blog_comment_upvotes" ADD COLUMN "profile_id" uuid;--> statement-breakpoint
ALTER TABLE "blog_comments" ADD COLUMN "profile_id" uuid;--> statement-breakpoint
ALTER TABLE "blog_post_upvotes" ADD COLUMN "profile_id" uuid;--> statement-breakpoint
ALTER TABLE "blog_comment_upvotes" ADD CONSTRAINT "blog_comment_upvotes_profile_id_blog_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."blog_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blog_comments" ADD CONSTRAINT "blog_comments_profile_id_blog_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."blog_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blog_post_upvotes" ADD CONSTRAINT "blog_post_upvotes_profile_id_blog_profiles_id_fk" FOREIGN KEY ("profile_id") REFERENCES "public"."blog_profiles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "blog_comments_profile_idx" ON "blog_comments" USING btree ("profile_id") WHERE "blog_comments"."profile_id" is not null;--> statement-breakpoint
DROP INDEX "blog_post_upvotes_discussion_user_uidx";--> statement-breakpoint
CREATE UNIQUE INDEX "blog_post_upvotes_discussion_user_uidx" ON "blog_post_upvotes" USING btree ("discussion_id","user_id") WHERE "blog_post_upvotes"."profile_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "blog_post_upvotes_discussion_profile_uidx" ON "blog_post_upvotes" USING btree ("discussion_id","profile_id") WHERE "blog_post_upvotes"."profile_id" is not null;--> statement-breakpoint
DROP INDEX "blog_comment_upvotes_comment_user_uidx";--> statement-breakpoint
CREATE UNIQUE INDEX "blog_comment_upvotes_comment_user_uidx" ON "blog_comment_upvotes" USING btree ("comment_id","user_id") WHERE "blog_comment_upvotes"."profile_id" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "blog_comment_upvotes_comment_profile_uidx" ON "blog_comment_upvotes" USING btree ("comment_id","profile_id") WHERE "blog_comment_upvotes"."profile_id" is not null;
