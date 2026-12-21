-- RepGet Impact: Instagram numbers from the customer's account connected on bundle.social (21 December 2026;
-- docs/impact.md, "Instagram"). Only widens a check: a publication's source may now also be 'connected'.
-- The code before this release never writes it, and keeps working with it.
ALTER TABLE "impact_publications" DROP CONSTRAINT "impact_publications_source_check";--> statement-breakpoint
ALTER TABLE "impact_publications" ADD CONSTRAINT "impact_publications_source_check" CHECK ("impact_publications"."source" in ('automatic', 'manual', 'youtube', 'connected'));
