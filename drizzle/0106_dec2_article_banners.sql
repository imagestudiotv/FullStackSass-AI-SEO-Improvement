ALTER TABLE "websites" ADD COLUMN "article_banners" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "websites" ADD COLUMN "article_banner_header" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "websites" ADD COLUMN "article_banner_footer" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "websites" ADD COLUMN "article_banner" jsonb DEFAULT '{}'::jsonb NOT NULL;