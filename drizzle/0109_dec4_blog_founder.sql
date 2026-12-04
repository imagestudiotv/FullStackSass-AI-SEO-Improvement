ALTER TABLE "blog_profiles" ADD COLUMN "founder" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- The founder's profile, as scripts/ops/blog-profiles-2026-12-02.mjs created it (client, 2026-12-04: "RepGet Founder", not "RepGet team"). Changeable in Admin -> Blog -> Blog profiles; no row, no change.
UPDATE "blog_profiles" SET "founder" = true WHERE "slug" = 'dumitru-culiuc';
