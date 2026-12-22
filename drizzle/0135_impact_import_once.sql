-- RepGet Impact: one bundle.social import a link (22 December 2026; docs/impact.md, "Connected accounts").
-- A link no imported post matched started a new import every 12 hours, using up the monthly allowance
-- (Pro: 100 posts) on posts that are never there. Only adds a column that may be empty: the code before
-- this release does not read it and keeps working.
ALTER TABLE "impact_publications" ADD COLUMN "import_asked_at" timestamp;
