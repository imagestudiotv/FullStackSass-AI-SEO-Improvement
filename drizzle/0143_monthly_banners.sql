-- The monthly banner (client, 22 December 2026: "Once a month create a similar banner for each individual website ... and
-- send an individual email"; docs/monthly-banner.md). One row per website and calendar month (UTC, "2027-01"): the
-- words, colour and logo it was drawn with, kept so this month's and earlier months' banners are drawn the same way
-- each time they are opened (src/lib/monthly-banner). The unique index is what makes it once a month: the job's insert
-- for a month that already has a row does nothing. Additive: a new table the code before this release does not read.
CREATE TABLE "website_monthly_banners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"website_id" uuid NOT NULL,
	"organization_id" text NOT NULL,
	"month" text NOT NULL,
	"brand_name" text NOT NULL,
	"headline" text NOT NULL,
	"line" text,
	"domain" text NOT NULL,
	"color" text,
	"logo_png" "bytea",
	"logo_width" integer,
	"logo_height" integer,
	"logo_tone" text,
	"words_from" text NOT NULL,
	"cost_cents" integer DEFAULT 0 NOT NULL,
	"email_status" text,
	"email_reason" text,
	"emailed_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "website_monthly_banners_month_check" CHECK ("month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$')
);
--> statement-breakpoint
ALTER TABLE "website_monthly_banners" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "website_monthly_banners" ADD CONSTRAINT "website_monthly_banners_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_monthly_banners" ADD CONSTRAINT "website_monthly_banners_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "website_monthly_banners_website_month_uidx" ON "website_monthly_banners" USING btree ("website_id","month");--> statement-breakpoint
CREATE INDEX "website_monthly_banners_month_idx" ON "website_monthly_banners" USING btree ("month");
