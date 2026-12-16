-- Safer customer articles (ticket of 2026-12-16). Additive only: two nullable columns and one new table.
-- Nothing writes the columns while the admin switch "Safer articles" (platform_controls "article_guard:*") is
-- off, and a missing switch row is off, so the day this ships nothing changes for customers.
--
-- articles.assessment: the automatic checks of exactly one saved text (src/lib/articles/guard-types.ts
-- ArticleAssessment): the revision hash it is about, each check's result, and what it was compared against.
-- Null: written without the switch, or before it existed.
ALTER TABLE "articles" ADD COLUMN "assessment" jsonb;--> statement-breakpoint
-- article_versions.fields: the saved text's title, address, description and picture next to its body_html, so an
-- earlier version can be restored whole. Null: a version written before this.
ALTER TABLE "article_versions" ADD COLUMN "fields" jsonb;--> statement-breakpoint
-- pipeline_events: a step that failed, was skipped or fell back while a website was read, topics were chosen or an
-- article was written, as a fixed code with counts (src/lib/pipeline-events.ts). No page text and no customer data.
CREATE TABLE "pipeline_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"website_id" uuid,
	"article_id" uuid,
	"stage" text NOT NULL,
	"code" text NOT NULL,
	"level" text NOT NULL,
	"detail" jsonb,
	"dedupe_key" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "pipeline_events_level_check" CHECK ("pipeline_events"."level" in ('info', 'warning', 'error'))
);
--> statement-breakpoint
ALTER TABLE "pipeline_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "pipeline_events" ADD CONSTRAINT "pipeline_events_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pipeline_events" ADD CONSTRAINT "pipeline_events_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "pipeline_events_dedupe_uidx" ON "pipeline_events" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "pipeline_events_created_idx" ON "pipeline_events" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "pipeline_events_website_idx" ON "pipeline_events" USING btree ("website_id","created_at");
