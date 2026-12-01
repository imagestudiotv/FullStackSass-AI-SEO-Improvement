-- Quality v2, part C (review-reports/2026-11-29/quality-plan): what each
-- article's format check found - the format plan, the verdicts, the one
-- correction and the outcome - and, on the quality switch, the business facts
-- the writer was given. Shown in Admin. One nullable column: existing rows
-- stay as they are (null = written before this). Safe to run twice.
-- Numbered 0101: 0100 is reserved for quality v2 part A (the site reader).
ALTER TABLE "articles" ADD COLUMN IF NOT EXISTS "format_check" jsonb;
