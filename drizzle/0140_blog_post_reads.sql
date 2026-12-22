-- Views of the blog's posts (client, 22 December 2026: "display also the views on the blog posts"; docs/blog.md, "Views").
-- One row per post (each language is its own post) and UTC day, counted by lib/blog/views.ts from a call the
-- page makes once it is open in a browser: robots are not counted and one visitor counts once per post a day
-- (the day's keys are hashed in blog_post_view_keys, no address stored). Kept apart from blog_post_views, which
-- counts the /discover profile pages. Additive: a new table the code before this release does not read.
CREATE TABLE "blog_post_reads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"day" date NOT NULL,
	"views" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "blog_post_reads" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "blog_post_reads" ADD CONSTRAINT "blog_post_reads_post_id_blog_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."blog_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "blog_post_reads_post_day_uidx" ON "blog_post_reads" USING btree ("post_id","day");
