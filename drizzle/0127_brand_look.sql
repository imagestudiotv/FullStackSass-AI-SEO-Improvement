-- What a website looks like, read from its own pages for the article banners (lib/brand/site-look.ts):
-- its colours, whether it is light or dark, its logo, telephone number, the pages it links to and one picture.
-- One row per website, additive only: without a row, or before this table exists, the banners use
-- websites.brand_color (which the customer types, and which always wins) or the neutral look.
--
-- look: SiteLook, read with readSiteLook(). Null: nothing found yet.
-- status: 'reading' (claimed by a run), 'found', 'nothing' (read, nothing trustworthy) or 'failed' (not readable).
-- read_at: when the last read started; another one starts only after a period (lib/brand/site-look-store.ts).
CREATE TABLE "website_looks" (
	"website_id" uuid PRIMARY KEY NOT NULL,
	"look" jsonb,
	"status" text DEFAULT 'reading' NOT NULL,
	"read_at" timestamp NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "website_looks_status_check" CHECK ("website_looks"."status" in ('reading', 'found', 'nothing', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "website_looks" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "website_looks" ADD CONSTRAINT "website_looks_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE cascade ON UPDATE no action;
