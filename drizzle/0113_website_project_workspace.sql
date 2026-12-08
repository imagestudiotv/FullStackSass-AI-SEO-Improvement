CREATE TABLE "website_project_files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text,
	"author" text NOT NULL,
	"internal" boolean DEFAULT false NOT NULL,
	"storage_path" text NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"deleted_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "website_project_files_author_check" CHECK ("website_project_files"."author" in ('client', 'team')),
	CONSTRAINT "website_project_files_status_check" CHECK ("website_project_files"."status" in ('pending', 'ready', 'deleted')),
	CONSTRAINT "website_project_files_size_check" CHECK ("website_project_files"."size_bytes" > 0 and "website_project_files"."size_bytes" <= 10485760),
	CONSTRAINT "website_project_files_internal_check" CHECK (not "website_project_files"."internal" or "website_project_files"."author" = 'team')
);
--> statement-breakpoint
ALTER TABLE "website_project_files" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "website_project_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"organization_id" text NOT NULL,
	"author" text NOT NULL,
	"user_id" text,
	"author_name" text,
	"kind" text DEFAULT 'text' NOT NULL,
	"body" text,
	"internal" boolean DEFAULT false NOT NULL,
	"file_id" uuid,
	"title" text,
	"details" text,
	"credits" integer,
	"stage" integer,
	"status" text,
	"response" text,
	"responded_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "website_project_messages_author_check" CHECK ("website_project_messages"."author" in ('client', 'team', 'system')),
	CONSTRAINT "website_project_messages_kind_check" CHECK ("website_project_messages"."kind" in ('text', 'file', 'quote', 'approval', 'progress', 'concept', 'handover')),
	CONSTRAINT "website_project_messages_internal_check" CHECK (not "website_project_messages"."internal" or "website_project_messages"."author" = 'team'),
	CONSTRAINT "website_project_messages_stage_check" CHECK ("website_project_messages"."stage" is null or "website_project_messages"."stage" between 0 and 5),
	CONSTRAINT "website_project_messages_credits_check" CHECK ("website_project_messages"."kind" <> 'quote' or "website_project_messages"."credits" > 0),
	CONSTRAINT "website_project_messages_status_check" CHECK (("website_project_messages"."kind" = 'quote' and "website_project_messages"."status" in ('open', 'paid', 'replaced')) or ("website_project_messages"."kind" = 'approval' and "website_project_messages"."status" in ('pending', 'approved', 'revision')) or ("website_project_messages"."kind" not in ('quote', 'approval') and "website_project_messages"."status" is null))
);
--> statement-breakpoint
ALTER TABLE "website_project_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "website_projects" DROP CONSTRAINT "website_projects_kind_check";--> statement-breakpoint
ALTER TABLE "website_projects" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "website_projects" ADD COLUMN "site_type" text;--> statement-breakpoint
ALTER TABLE "website_projects" ADD COLUMN "concept_template" text;--> statement-breakpoint
ALTER TABLE "website_projects" ADD COLUMN "domain" text;--> statement-breakpoint
ALTER TABLE "website_projects" ADD COLUMN "stage" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "website_projects" ADD COLUMN "assignee" text;--> statement-breakpoint
ALTER TABLE "website_projects" ADD COLUMN "quote_title" text;--> statement-breakpoint
ALTER TABLE "website_projects" ADD COLUMN "final_url" text;--> statement-breakpoint
ALTER TABLE "website_projects" ADD COLUMN "last_message_at" timestamp DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "website_projects" ADD COLUMN "last_client_message_at" timestamp;--> statement-breakpoint
ALTER TABLE "website_projects" ADD COLUMN "last_team_message_at" timestamp;--> statement-breakpoint
ALTER TABLE "website_projects" ADD COLUMN "team_read_at" timestamp;--> statement-breakpoint
ALTER TABLE "website_projects" ADD COLUMN "client_read_at" timestamp;--> statement-breakpoint
ALTER TABLE "website_project_files" ADD CONSTRAINT "website_project_files_project_id_website_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."website_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_project_files" ADD CONSTRAINT "website_project_files_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_project_files" ADD CONSTRAINT "website_project_files_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_project_messages" ADD CONSTRAINT "website_project_messages_project_id_website_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."website_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_project_messages" ADD CONSTRAINT "website_project_messages_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_project_messages" ADD CONSTRAINT "website_project_messages_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_project_messages" ADD CONSTRAINT "website_project_messages_file_id_website_project_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "public"."website_project_files"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Projects that existed before the workspace (written by hand after drizzle-kit generate): a name, a domain, the stage their status means, read markers, and their history as conversation entries. Before the checks below are added.
UPDATE "website_projects" wp SET "name" = o."name" FROM "organization" o WHERE o."id" = wp."organization_id" AND wp."name" IS NULL;--> statement-breakpoint
UPDATE "website_projects" SET "domain" = regexp_replace(lower(substring("existing_url" from '^[a-zA-Z][a-zA-Z0-9+.-]*://([^/:?#]+)')), '^www\.', '') WHERE "domain" IS NULL AND "existing_url" IS NOT NULL;--> statement-breakpoint
UPDATE "website_projects" SET "stage" = CASE "status" WHEN 'quoted' THEN 1 WHEN 'paid' THEN 2 WHEN 'fulfilled' THEN 5 ELSE 0 END;--> statement-breakpoint
UPDATE "website_projects" SET "last_message_at" = "updated_at", "last_client_message_at" = "created_at", "team_read_at" = "updated_at", "client_read_at" = "updated_at";--> statement-breakpoint
INSERT INTO "website_project_messages" ("project_id", "organization_id", "author", "user_id", "kind", "body", "created_at")
	SELECT "id", "organization_id", 'client', "user_id", 'text', "brief" || coalesce(E'\n\n' || "requirements", ''), "created_at" FROM "website_projects";--> statement-breakpoint
INSERT INTO "website_project_messages" ("project_id", "organization_id", "author", "kind", "details", "credits", "status", "created_at")
	SELECT "id", "organization_id", 'team', 'quote', "scope", "credit_cost", CASE WHEN "status" IN ('paid', 'fulfilled') THEN 'paid' WHEN "status" = 'quoted' THEN 'open' ELSE 'replaced' END, "quoted_at"
	FROM "website_projects" WHERE "credit_cost" IS NOT NULL AND "scope" IS NOT NULL AND "quoted_at" IS NOT NULL;--> statement-breakpoint
INSERT INTO "website_project_messages" ("project_id", "organization_id", "author", "kind", "stage", "credits", "created_at")
	SELECT "id", "organization_id", 'system', 'progress', 2, "credits_paid", "paid_at" FROM "website_projects" WHERE "paid_at" IS NOT NULL AND "credits_paid" > 0;--> statement-breakpoint
INSERT INTO "website_project_messages" ("project_id", "organization_id", "author", "kind", "stage", "details", "created_at")
	SELECT "id", "organization_id", 'team', 'handover', 5, "delivery_note", "fulfilled_at" FROM "website_projects" WHERE "status" = 'fulfilled' AND "fulfilled_at" IS NOT NULL;--> statement-breakpoint
INSERT INTO "website_project_messages" ("project_id", "organization_id", "author", "kind", "body", "created_at")
	SELECT "id", "organization_id", 'team', 'text', "decline_reason", "declined_at" FROM "website_projects" WHERE "status" = 'declined' AND "decline_reason" IS NOT NULL AND "declined_at" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "website_project_files_path_key" ON "website_project_files" USING btree ("storage_path");--> statement-breakpoint
CREATE INDEX "website_project_files_project_idx" ON "website_project_files" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE INDEX "website_project_messages_project_idx" ON "website_project_messages" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE INDEX "website_projects_activity_idx" ON "website_projects" USING btree ("last_message_at");--> statement-breakpoint
ALTER TABLE "website_projects" ADD CONSTRAINT "website_projects_stage_check" CHECK ("website_projects"."stage" between 0 and 5);--> statement-breakpoint
ALTER TABLE "website_projects" ADD CONSTRAINT "website_projects_stage_paid_check" CHECK ("website_projects"."stage" <= 1 or "website_projects"."status" in ('paid', 'fulfilled'));--> statement-breakpoint
ALTER TABLE "website_projects" ADD CONSTRAINT "website_projects_final_stage_check" CHECK (("website_projects"."stage" = 5) = ("website_projects"."status" = 'fulfilled'));--> statement-breakpoint
ALTER TABLE "website_projects" ADD CONSTRAINT "website_projects_kind_check" CHECK ("website_projects"."kind" in ('new', 'redesign', 'improvements'));--> statement-breakpoint
-- Website improvements replace "We fix the errors for you" (audit_fix): that one is no longer sold; any order of it already made is untouched. The redesign stays, design only. No price on purpose: kind "quote" is priced per project.
INSERT INTO "addons" ("slug", "name", "description", "price_cents", "currency", "credits_granted", "credit_price", "kind", "sort_order", "is_active") VALUES
	('website_improvements', 'Website improvements', 'Our team fixes and improves your existing website: speed, errors, mobile use and search foundations. Send a request and we will agree the scope and quote a price in credits.', 0, 'eur', 0, NULL, 'quote', 32, true)
ON CONFLICT ("slug") DO NOTHING;--> statement-breakpoint
UPDATE "addons" SET "is_active" = false, "updated_at" = now() WHERE "slug" = 'audit_fix';--> statement-breakpoint
UPDATE "addons" SET "description" = 'Our team redesigns the look of your current website. This is design only: for fixes, choose Website improvements. Send a brief and we will agree the scope and quote a price in credits.', "updated_at" = now() WHERE "slug" = 'website_redesign';
