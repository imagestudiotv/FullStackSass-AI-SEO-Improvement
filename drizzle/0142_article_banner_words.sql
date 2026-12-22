-- "Reuse article banners" (client, 22 December 2026: "the banners we create for articles ... to not generate again
-- but to save them and using for future posts too"; docs/article-banners.md). One row per article whose banner words
-- were written by the model and passed every check (reused_from null), or taken from such a row instead of a new
-- model call (reused_from = that row). Read and written only while the Admin switch "Reuse article banners" covers
-- the website; off by default. Additive: a new table the code before this release does not read.
CREATE TABLE "article_banner_words" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"website_id" uuid NOT NULL,
	"article_id" uuid NOT NULL,
	"language" text NOT NULL,
	"target" text NOT NULL,
	"offer_key" text DEFAULT '' NOT NULL,
	"words" jsonb NOT NULL,
	"reused_from" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "article_banner_words" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "article_banner_words" ADD CONSTRAINT "article_banner_words_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "article_banner_words" ADD CONSTRAINT "article_banner_words_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "article_banner_words_article_uidx" ON "article_banner_words" USING btree ("article_id");--> statement-breakpoint
CREATE INDEX "article_banner_words_key_idx" ON "article_banner_words" USING btree ("website_id","language","target","offer_key");--> statement-breakpoint
CREATE INDEX "article_banner_words_reused_from_idx" ON "article_banner_words" USING btree ("reused_from");
