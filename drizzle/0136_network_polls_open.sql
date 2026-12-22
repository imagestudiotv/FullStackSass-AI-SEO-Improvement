-- RepGet Network: polls never close (Daniel, 22 December 2026; docs/network.md, "Polls never close").
-- From 16 to 22 December 2026 a poll got an end (24 hours, 3 days or 7 days) and refused votes after it.
-- Clears every end so every poll, old and new, takes votes again; the code no longer writes the column.
-- Safe to run twice: the second run finds no row to change.
UPDATE "club_polls" SET "ends_at" = NULL WHERE "ends_at" IS NOT NULL;
