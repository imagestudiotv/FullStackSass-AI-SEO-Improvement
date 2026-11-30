-- Quality v2, part A (review-reports/2026-11-29/quality-plan, Step 1): the business
-- facts sheet (business_facts, one row per fact with its source page; business_sheets,
-- one row per website: market, Google's competitors and view, pages read, the two
-- questions) and brand_voice.prefilled (what the site analysis filled in). New tables
-- and one nullable column: nothing existing changes meaning.
CREATE TABLE "business_facts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"website_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"text" text NOT NULL,
	"source_url" text,
	"origin" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "business_facts_origin_check" CHECK ("business_facts"."origin" in ('site', 'customer'))
);
--> statement-breakpoint
ALTER TABLE "business_facts" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "business_sheets" (
	"website_id" uuid PRIMARY KEY NOT NULL,
	"market" jsonb,
	"competitors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"google" jsonb,
	"pages_read" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"profile_model" text,
	"questions_status" text,
	"questions_asked_at" timestamp,
	"dismissed_facts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "business_sheets_questions_check" CHECK ("business_sheets"."questions_status" is null or "business_sheets"."questions_status" in ('asked', 'answered', 'skipped'))
);
--> statement-breakpoint
ALTER TABLE "business_sheets" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "brand_voice" ADD COLUMN "prefilled" jsonb;--> statement-breakpoint
ALTER TABLE "business_facts" ADD CONSTRAINT "business_facts_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_sheets" ADD CONSTRAINT "business_sheets_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "business_facts_website_idx" ON "business_facts" USING btree ("website_id","position");