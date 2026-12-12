-- Website improvement opportunities (Daniel, 12 Dec ticket: "RepGet identifies problems/issues and improvements
-- for the registered website ... show a real website screenshot problem or a compelling suggestion and a visual
-- preview of the improvement ... 'I want this on RepGet'"). Code: src/lib/opportunities.
--
-- Additive only: two new tables, nothing existing changes. Everything is behind the Admin switch
-- credit_settings "opportunities:enabled" (a missing row is OFF), so an earlier build never reads them and
-- nothing runs on the day this ships.
--
-- website_opportunities: one finding RepGet chose for one website, its pitch in the customer's language, and the
-- stored screenshots (private bucket "site-intel"). signature = kind + page + evidence hash, unique per website,
-- so the same finding is never offered twice.
-- website_opportunity_runs: one look at one website (pacing: Free once ever, trial/paid every 14 days; the
-- daily limit; the cost of each run), whether or not it found anything.
CREATE TABLE "website_opportunities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"website_id" uuid NOT NULL,
	"organization_id" text NOT NULL,
	"kind" text NOT NULL,
	"page_url" text NOT NULL,
	"signature" text NOT NULL,
	"evidence" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"locale" text DEFAULT 'en' NOT NULL,
	"headline" text,
	"problem" text,
	"solution" text,
	"benefits" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"cta" text,
	"preview_spec" jsonb,
	"before_desktop_path" text,
	"before_mobile_path" text,
	"after_path" text,
	"status" text DEFAULT 'detected' NOT NULL,
	"snoozed_until" timestamp,
	"project_id" uuid,
	"ai_cost_cents" integer DEFAULT 0 NOT NULL,
	"suppressed" boolean DEFAULT false NOT NULL,
	"detected_at" timestamp DEFAULT now() NOT NULL,
	"ready_at" timestamp,
	"notified_at" timestamp,
	"viewed_at" timestamp,
	"requested_at" timestamp,
	"dismissed_at" timestamp,
	"fixed_at" timestamp,
	"expired_at" timestamp,
	"last_checked_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "website_opportunities_status_check" CHECK ("website_opportunities"."status" in ('detected', 'ready', 'notified', 'viewed', 'interested', 'requested', 'snoozed', 'dismissed', 'fixed', 'expired')),
	CONSTRAINT "website_opportunities_kind_check" CHECK ("website_opportunities"."kind" ~ '^[a-z_]{2,40}$'),
	CONSTRAINT "website_opportunities_cost_check" CHECK ("website_opportunities"."ai_cost_cents" >= 0),
	CONSTRAINT "website_opportunities_snooze_check" CHECK ("website_opportunities"."status" <> 'snoozed' or "website_opportunities"."snoozed_until" is not null)
);
--> statement-breakpoint
ALTER TABLE "website_opportunities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "website_opportunity_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"website_id" uuid NOT NULL,
	"organization_id" text NOT NULL,
	"trigger" text DEFAULT 'cron' NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"outcome" text,
	"findings" integer DEFAULT 0 NOT NULL,
	"opportunity_id" uuid,
	"cost_cents" integer DEFAULT 0 NOT NULL,
	"error" text,
	"started_at" timestamp DEFAULT now() NOT NULL,
	"finished_at" timestamp,
	CONSTRAINT "website_opportunity_runs_status_check" CHECK ("website_opportunity_runs"."status" in ('running', 'done', 'failed', 'skipped')),
	CONSTRAINT "website_opportunity_runs_cost_check" CHECK ("website_opportunity_runs"."cost_cents" >= 0)
);
--> statement-breakpoint
ALTER TABLE "website_opportunity_runs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "website_opportunities" ADD CONSTRAINT "website_opportunities_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_opportunities" ADD CONSTRAINT "website_opportunities_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_opportunities" ADD CONSTRAINT "website_opportunities_project_id_website_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."website_projects"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_opportunity_runs" ADD CONSTRAINT "website_opportunity_runs_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_opportunity_runs" ADD CONSTRAINT "website_opportunity_runs_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_opportunity_runs" ADD CONSTRAINT "website_opportunity_runs_opportunity_id_website_opportunities_id_fk" FOREIGN KEY ("opportunity_id") REFERENCES "public"."website_opportunities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "website_opportunities_signature_uidx" ON "website_opportunities" USING btree ("website_id","signature");--> statement-breakpoint
CREATE INDEX "website_opportunities_website_status_idx" ON "website_opportunities" USING btree ("website_id","status","detected_at");--> statement-breakpoint
CREATE INDEX "website_opportunities_org_idx" ON "website_opportunities" USING btree ("organization_id","detected_at");--> statement-breakpoint
CREATE INDEX "website_opportunities_status_idx" ON "website_opportunities" USING btree ("status","detected_at");--> statement-breakpoint
CREATE INDEX "website_opportunities_project_idx" ON "website_opportunities" USING btree ("project_id");--> statement-breakpoint
CREATE INDEX "website_opportunity_runs_website_idx" ON "website_opportunity_runs" USING btree ("website_id","started_at");--> statement-breakpoint
CREATE INDEX "website_opportunity_runs_started_idx" ON "website_opportunity_runs" USING btree ("started_at");
