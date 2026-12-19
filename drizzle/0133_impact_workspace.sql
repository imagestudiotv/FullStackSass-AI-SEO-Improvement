-- RepGet Impact's workspace (19 December 2026 ticket, round 2; docs/impact.md). Additive: one nullable column and
-- one new table. The code before this release keeps working with them.
--
-- checked_at: when YouTube was last asked for a publication's numbers, also when it had none.
ALTER TABLE "impact_publications" ADD COLUMN "checked_at" timestamp;--> statement-breakpoint
-- Publisher briefs (the design's Backlinks tab): a text its owner prepares and sends by hand. Nothing is sent from here.
CREATE TABLE "impact_briefs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"kind" text DEFAULT 'pitch' NOT NULL,
	"title" text NOT NULL,
	"audience" text NOT NULL,
	"target_url" text NOT NULL,
	"body" text NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"stage" text DEFAULT 'draft' NOT NULL,
	"live_url" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "impact_briefs_kind_check" CHECK ("impact_briefs"."kind" in ('pitch', 'placement', 'follow_up')),
	CONSTRAINT "impact_briefs_stage_check" CHECK ("impact_briefs"."stage" in ('draft', 'ready', 'recorded')),
	CONSTRAINT "impact_briefs_live_check" CHECK ("impact_briefs"."stage" <> 'recorded' or "impact_briefs"."live_url" is not null)
);
--> statement-breakpoint
ALTER TABLE "impact_briefs" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "impact_briefs" ADD CONSTRAINT "impact_briefs_project_id_impact_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."impact_projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "impact_briefs_project_idx" ON "impact_briefs" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE INDEX "impact_publications_youtube_idx" ON "impact_publications" USING btree ("checked_at") WHERE "impact_publications"."channel" = 'youtube' and "impact_publications"."url" is not null;
