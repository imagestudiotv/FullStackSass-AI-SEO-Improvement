-- The Network's points and the free Grow periods (19 December 2026 ticket; docs/points.md). Additive: five new
-- tables and one trigger; nothing existing changes, and the code before this release does not read them.
--
-- A website that joined with the Network's own plan choice (Free or Business Pro), without a RepGet plan.
CREATE TABLE "network_registrations" (
	"website_id" uuid PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text,
	"choice" text DEFAULT 'free' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "network_registrations_choice_check" CHECK ("network_registrations"."choice" in ('free', 'pro'))
);
--> statement-breakpoint
ALTER TABLE "network_registrations" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Grow for a period without payment: a member's points, or a gift from RepGet. Never a subscription.
CREATE TABLE "plan_grants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text,
	"website_id" uuid,
	"domain" text NOT NULL,
	"tier" text DEFAULT 'grow' NOT NULL,
	"source" text NOT NULL,
	"days" integer NOT NULL,
	"starts_at" timestamp NOT NULL,
	"ends_at" timestamp NOT NULL,
	"points_spent" integer DEFAULT 0 NOT NULL,
	"user_id" text,
	"granted_by" text,
	"note" text,
	"stopped_at" timestamp,
	"stopped_by" text,
	"reminded_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "plan_grants_source_check" CHECK ("plan_grants"."source" in ('points', 'admin')),
	CONSTRAINT "plan_grants_tier_check" CHECK ("plan_grants"."tier" in ('grow')),
	CONSTRAINT "plan_grants_days_check" CHECK ("plan_grants"."days" between 1 and 366),
	CONSTRAINT "plan_grants_period_check" CHECK ("plan_grants"."ends_at" > "plan_grants"."starts_at"),
	CONSTRAINT "plan_grants_points_check" CHECK (("plan_grants"."source" = 'points' and "plan_grants"."points_spent" > 0) or ("plan_grants"."source" = 'admin' and "plan_grants"."points_spent" = 0))
);
--> statement-breakpoint
ALTER TABLE "plan_grants" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Every point earned, taken back or spent. The balance of an account is the sum of its rows.
CREATE TABLE "point_ledger" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"points" integer NOT NULL,
	"kind" text NOT NULL,
	"event_key" text NOT NULL,
	"day" date NOT NULL,
	"grant_id" uuid,
	"metadata" jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "point_ledger_points_check" CHECK ("point_ledger"."points" <> 0),
	CONSTRAINT "point_ledger_kind_check" CHECK ("point_ledger"."kind" in ('visit', 'support', 'contribute', 'share', 'invite', 'redeem'))
);
--> statement-breakpoint
ALTER TABLE "point_ledger" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- The follows and upvotes that may earn: one row per account and target, for ever, so giving one again never counts
-- twice.
CREATE TABLE "point_gestures" (
	"user_id" text NOT NULL,
	"object_key" text NOT NULL,
	"target_profile_id" uuid NOT NULL,
	"day" date NOT NULL,
	"withdrawn_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "point_gestures_pk" PRIMARY KEY("user_id","object_key")
);
--> statement-breakpoint
ALTER TABLE "point_gestures" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
-- Who opened an account's invitation link, as a hash: one visitor counts once, ever. "own": the member's own device.
CREATE TABLE "point_link_opens" (
	"user_id" text NOT NULL,
	"visitor_key" text NOT NULL,
	"day" date NOT NULL,
	"own" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "point_link_opens_pk" PRIMARY KEY("user_id","visitor_key")
);
--> statement-breakpoint
ALTER TABLE "point_link_opens" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "network_registrations" ADD CONSTRAINT "network_registrations_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_registrations" ADD CONSTRAINT "network_registrations_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "network_registrations" ADD CONSTRAINT "network_registrations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_grants" ADD CONSTRAINT "plan_grants_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_grants" ADD CONSTRAINT "plan_grants_website_id_websites_id_fk" FOREIGN KEY ("website_id") REFERENCES "public"."websites"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_grants" ADD CONSTRAINT "plan_grants_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "point_ledger" ADD CONSTRAINT "point_ledger_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "point_ledger" ADD CONSTRAINT "point_ledger_grant_id_plan_grants_id_fk" FOREIGN KEY ("grant_id") REFERENCES "public"."plan_grants"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "point_gestures" ADD CONSTRAINT "point_gestures_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "point_link_opens" ADD CONSTRAINT "point_link_opens_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "network_registrations_org_idx" ON "network_registrations" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "plan_grants_website_idx" ON "plan_grants" USING btree ("website_id","ends_at");--> statement-breakpoint
CREATE INDEX "plan_grants_created_idx" ON "plan_grants" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "point_ledger_event_uidx" ON "point_ledger" USING btree ("event_key");--> statement-breakpoint
CREATE INDEX "point_ledger_user_day_idx" ON "point_ledger" USING btree ("user_id","day","kind");--> statement-breakpoint
CREATE INDEX "point_gestures_day_idx" ON "point_gestures" USING btree ("user_id","day");--> statement-breakpoint
CREATE INDEX "point_link_opens_day_idx" ON "point_link_opens" USING btree ("user_id","day");--> statement-breakpoint
-- The ledger is written once: a correction is another row, never a changed one. (Deleting an account deletes its rows.)
CREATE FUNCTION "point_ledger_no_update"() RETURNS trigger LANGUAGE plpgsql AS $$
begin
  raise exception 'point_ledger is append-only';
end;
$$;--> statement-breakpoint
REVOKE ALL ON FUNCTION point_ledger_no_update() FROM PUBLIC;--> statement-breakpoint
DO $$
DECLARE
	api_role text;
BEGIN
	FOREACH api_role IN ARRAY ARRAY['anon', 'authenticated'] LOOP
		IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = api_role) THEN
			EXECUTE format('REVOKE ALL ON FUNCTION point_ledger_no_update() FROM %I', api_role);
		END IF;
	END LOOP;
END;
$$;--> statement-breakpoint
CREATE TRIGGER "point_ledger_no_update" BEFORE UPDATE ON "point_ledger" FOR EACH ROW EXECUTE FUNCTION "point_ledger_no_update"();
