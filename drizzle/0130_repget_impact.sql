-- RepGet Impact (19 December 2026 ticket; docs/impact.md, src/lib/db/impact-tables.ts): campaign reports.
-- Additive: five new tables, nothing existing is changed. RLS on with no policy, like every table (server only).
-- The pages stay closed to everyone but administrators until Admin -> Impact (platform_controls 'impact_public') is on.
-- impact_post_shares: a Network post shared, once per person, post and UTC day; "person" is a keyed hash made
-- anew for every post and day, so it names nobody.
CREATE TABLE "impact_commitments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"agreed" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "impact_commitments_channel_check" CHECK ("impact_commitments"."channel" in ('instagram', 'youtube', 'facebook', 'tiktok', 'network', 'linkedin', 'pinterest', 'x', 'threads', 'reddit', 'quora', 'bluesky', 'google_business', 'article', 'other')),
	CONSTRAINT "impact_commitments_agreed_check" CHECK ("impact_commitments"."agreed" between 1 and 9999)
);
--> statement-breakpoint
ALTER TABLE "impact_commitments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "impact_post_shares" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"post_id" uuid NOT NULL,
	"day" date NOT NULL,
	"person" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "impact_post_shares" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "impact_projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" text NOT NULL,
	"created_by" text,
	"name" text NOT NULL,
	"subtitle" text,
	"prepared_by" text NOT NULL,
	"slug" text NOT NULL,
	"cover_url" text,
	"network_topic" text,
	"period_start" date,
	"period_end" date,
	"report_reference" text NOT NULL,
	"visibility" text DEFAULT 'private' NOT NULL,
	"published_at" timestamp,
	"is_sample" boolean DEFAULT false NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"result_visits" bigint,
	"result_inquiries" bigint,
	"result_bookings" bigint,
	"results_note" text,
	"removed_at" timestamp,
	"removed_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "impact_projects_visibility_check" CHECK ("impact_projects"."visibility" in ('private', 'public')),
	CONSTRAINT "impact_projects_slug_check" CHECK ("impact_projects"."slug" ~ '^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$'),
	CONSTRAINT "impact_projects_text_check" CHECK (char_length("impact_projects"."name") between 1 and 160 and char_length("impact_projects"."prepared_by") between 1 and 160 and ("impact_projects"."subtitle" is null or char_length("impact_projects"."subtitle") between 1 and 200)),
	CONSTRAINT "impact_projects_topic_check" CHECK ("impact_projects"."network_topic" is null or (char_length("impact_projects"."network_topic") between 1 and 30 and "impact_projects"."network_topic" !~ '[#[:space:]]')),
	CONSTRAINT "impact_projects_period_check" CHECK ("impact_projects"."period_start" is null or "impact_projects"."period_end" is null or "impact_projects"."period_end" >= "impact_projects"."period_start"),
	CONSTRAINT "impact_projects_results_check" CHECK (coalesce("impact_projects"."result_visits", 0) >= 0 and coalesce("impact_projects"."result_inquiries", 0) >= 0 and coalesce("impact_projects"."result_bookings", 0) >= 0)
);
--> statement-breakpoint
ALTER TABLE "impact_projects" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "impact_publications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"channel" text NOT NULL,
	"relationship" text DEFAULT 'owned' NOT NULL,
	"publisher" text NOT NULL,
	"handle" text,
	"title" text NOT NULL,
	"url" text,
	"url_key" text,
	"original_id" uuid,
	"network_post_id" uuid,
	"views" bigint,
	"likes" bigint,
	"comments" bigint,
	"shares" bigint,
	"saves" bigint,
	"source" text DEFAULT 'manual' NOT NULL,
	"evidence_url" text,
	"share_evidence" boolean DEFAULT false NOT NULL,
	"recorded_on" date NOT NULL,
	"in_public_report" boolean DEFAULT false NOT NULL,
	"approval" text DEFAULT 'approved' NOT NULL,
	"featured" boolean DEFAULT false NOT NULL,
	"direct_credit" boolean DEFAULT false NOT NULL,
	"backlink" boolean DEFAULT false NOT NULL,
	"destination_url" text,
	"tracked_on" date,
	"summary" text,
	"language" text,
	"workspace_clicks" integer DEFAULT 0 NOT NULL,
	"report_clicks" integer DEFAULT 0 NOT NULL,
	"added_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "impact_publications_channel_check" CHECK ("impact_publications"."channel" in ('instagram', 'youtube', 'facebook', 'tiktok', 'network', 'linkedin', 'pinterest', 'x', 'threads', 'reddit', 'quora', 'bluesky', 'google_business', 'article', 'other')),
	CONSTRAINT "impact_publications_relationship_check" CHECK ("impact_publications"."relationship" in ('owned', 'mention', 'repost', 'contributor', 'placement', 'unclassified')),
	CONSTRAINT "impact_publications_source_check" CHECK ("impact_publications"."source" in ('automatic', 'manual', 'youtube')),
	CONSTRAINT "impact_publications_approval_check" CHECK ("impact_publications"."approval" in ('pending', 'approved', 'hidden')),
	CONSTRAINT "impact_publications_article_check" CHECK (not ("impact_publications"."channel" = 'article' and "impact_publications"."relationship" = 'repost')),
	CONSTRAINT "impact_publications_original_check" CHECK ("impact_publications"."original_id" is null or ("impact_publications"."relationship" = 'repost' and "impact_publications"."original_id" <> "impact_publications"."id")),
	CONSTRAINT "impact_publications_network_check" CHECK ("impact_publications"."network_post_id" is null or "impact_publications"."channel" = 'network'),
	CONSTRAINT "impact_publications_backlink_check" CHECK (not "impact_publications"."backlink" or "impact_publications"."channel" = 'article'),
	CONSTRAINT "impact_publications_counts_check" CHECK (coalesce("impact_publications"."views", 0) >= 0 and coalesce("impact_publications"."likes", 0) >= 0 and coalesce("impact_publications"."comments", 0) >= 0 and coalesce("impact_publications"."shares", 0) >= 0 and coalesce("impact_publications"."saves", 0) >= 0),
	CONSTRAINT "impact_publications_evidence_check" CHECK (not "impact_publications"."share_evidence" or "impact_publications"."evidence_url" is not null)
);
--> statement-breakpoint
ALTER TABLE "impact_publications" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "impact_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"day" date NOT NULL,
	"views" bigint,
	"likes" bigint,
	"comments" bigint,
	"shares" bigint,
	"saves" bigint,
	"posts" integer DEFAULT 0 NOT NULL,
	"articles" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "impact_snapshots" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "impact_commitments" ADD CONSTRAINT "impact_commitments_project_id_impact_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."impact_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impact_post_shares" ADD CONSTRAINT "impact_post_shares_post_id_club_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impact_projects" ADD CONSTRAINT "impact_projects_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impact_projects" ADD CONSTRAINT "impact_projects_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impact_publications" ADD CONSTRAINT "impact_publications_project_id_impact_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."impact_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impact_publications" ADD CONSTRAINT "impact_publications_original_id_impact_publications_id_fk" FOREIGN KEY ("original_id") REFERENCES "public"."impact_publications"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impact_publications" ADD CONSTRAINT "impact_publications_network_post_id_club_posts_id_fk" FOREIGN KEY ("network_post_id") REFERENCES "public"."club_posts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impact_publications" ADD CONSTRAINT "impact_publications_added_by_user_id_fk" FOREIGN KEY ("added_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "impact_snapshots" ADD CONSTRAINT "impact_snapshots_project_id_impact_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."impact_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "impact_commitments_project_channel_uidx" ON "impact_commitments" USING btree ("project_id","channel");--> statement-breakpoint
CREATE UNIQUE INDEX "impact_post_shares_once_uidx" ON "impact_post_shares" USING btree ("post_id","day","person");--> statement-breakpoint
CREATE UNIQUE INDEX "impact_projects_slug_uidx" ON "impact_projects" USING btree ("slug");--> statement-breakpoint
CREATE UNIQUE INDEX "impact_projects_reference_uidx" ON "impact_projects" USING btree ("report_reference");--> statement-breakpoint
CREATE INDEX "impact_projects_org_idx" ON "impact_projects" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "impact_projects_public_idx" ON "impact_projects" USING btree ("published_at") WHERE "impact_projects"."visibility" = 'public' and "impact_projects"."removed_at" is null;--> statement-breakpoint
CREATE INDEX "impact_publications_project_idx" ON "impact_publications" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "impact_publications_url_uidx" ON "impact_publications" USING btree ("project_id","url_key") WHERE "impact_publications"."url_key" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "impact_publications_network_post_uidx" ON "impact_publications" USING btree ("project_id","network_post_id") WHERE "impact_publications"."network_post_id" is not null;--> statement-breakpoint
CREATE INDEX "impact_publications_post_idx" ON "impact_publications" USING btree ("network_post_id") WHERE "impact_publications"."network_post_id" is not null;--> statement-breakpoint
CREATE INDEX "impact_publications_original_idx" ON "impact_publications" USING btree ("original_id") WHERE "impact_publications"."original_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "impact_snapshots_project_day_uidx" ON "impact_snapshots" USING btree ("project_id","day");
