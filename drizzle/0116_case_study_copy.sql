-- Every text on the Image Studio case study, editable per language in Admin -> Success stories -> Image
-- Studio -> Page text (Daniel, 2026-12-11: "can I having like the full edit, replacing text and everything
-- is present on that page"). Additive only: one column holding the owner's CHANGES to the page text
-- (src/lib/success-stories/image-studio-copy.ts); empty, the page shows the text written in code, so
-- nothing on the site changes on the day it ships. An earlier build does not read it.
--
-- Only this column: 0113-0114 were written by hand on other branches, so drizzle-kit's diff against the
-- 0115 snapshot also listed them again. The 0116 snapshot is the full, current schema.
ALTER TABLE "case_studies" ADD COLUMN "copy" jsonb DEFAULT '{}'::jsonb NOT NULL;
