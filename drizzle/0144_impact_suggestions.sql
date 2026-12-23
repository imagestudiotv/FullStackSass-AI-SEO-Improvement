-- "Suggest a publication" on a public Impact report (Daniel, 23 December 2026; docs/impact.md, "Suggestions and feedback"). A reader
-- sends a link; it is kept as a publication that waits (approval 'pending', never in the report or any number) until the
-- project's people add it or dismiss it. suggested_at marks such a row and when it came; suggester_email is the address
-- the reader left for a reply, if any. impact_projects.suggestions_mailed_at is when the owner was last told about new
-- ones, so they get at most one email a day. Additive: nullable columns the code before this release does not read.
ALTER TABLE "impact_publications" ADD COLUMN "suggested_at" timestamp;--> statement-breakpoint
ALTER TABLE "impact_publications" ADD COLUMN "suggester_email" text;--> statement-breakpoint
ALTER TABLE "impact_projects" ADD COLUMN "suggestions_mailed_at" timestamp;--> statement-breakpoint
CREATE INDEX "impact_publications_suggested_idx" ON "impact_publications" USING btree ("project_id","suggested_at") WHERE "suggested_at" is not null and "approval" = 'pending';
