-- Which generation run saved an article, and which run a recovery's history entry belongs to
-- (docs/specs/article-delivery/issues/01-saved-article-not-marked-failed.md, #221). Additive only:
-- three nullable text columns, no default, no backfill, no index: instant, and ignored by an earlier
-- build. Apply before merging #221 (the new build writes them); nothing to undo on a rollback.
ALTER TABLE "article_versions" ADD COLUMN "generation_run" text;--> statement-breakpoint
ALTER TABLE "article_versions" ADD COLUMN "revision_hash" text;--> statement-breakpoint
ALTER TABLE "publish_logs" ADD COLUMN "generation_run" text;