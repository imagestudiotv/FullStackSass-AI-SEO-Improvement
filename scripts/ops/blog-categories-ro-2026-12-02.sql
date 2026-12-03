-- Romanian names and descriptions for the blog's three original categories
-- (Guides, Comparisons, Playbooks), as migration 0059 gave them in es/fr/it/de,
-- and for Customer stories.
-- Romanian joined the blog on 2026-12-02 (feat/dec2-romanian).
--
-- OWNER-RUN, once, after the Romanian release is live. Not a migration on purpose:
-- the categories are the client's own data (Admin -> Blog -> Categories), and any
-- category added since has no Romanian name until it is given one there.
--
-- Safe to run again: a category that already has a Romanian name is left as it is.
-- Changes only blog_categories.translations; each description is its page's meta
-- description (70-158 characters, like the other languages').

BEGIN;

UPDATE "blog_categories"
SET "translations" = "translations" || '{"ro":{"name":"Ghiduri","blurb":"Explicații clare, fără jargon, despre cum funcționează cu adevărat motoarele de căutare și asistenții de inteligență artificială."}}'::jsonb
WHERE "slug" = 'guides' AND NOT ("translations" ? 'ro');

UPDATE "blog_categories"
SET "translations" = "translations" || '{"ro":{"name":"Comparații","blurb":"Instrumente și abordări SEO comparate: prin ce se deosebesc opțiunile și care se potrivește cel mai bine nevoilor dumneavoastră."}}'::jsonb
WHERE "slug" = 'comparisons' AND NOT ("translations" ? 'ro');

UPDATE "blog_categories"
SET "translations" = "translations" || '{"ro":{"name":"Strategii","blurb":"Pași SEO concreți pe care îi puteți face săptămâna aceasta, în ordinea potrivită, pentru a apărea pe Google și în răspunsurile AI."}}'::jsonb
WHERE "slug" = 'playbooks' AND NOT ("translations" ? 'ro');

-- The customer stories category (its other languages came with the engagement migration).
UPDATE "blog_categories"
SET "translations" = "translations" || '{"ro":{"name":"Poveștile clienților","blurb":"Descoperiți site-uri reale și urmăriți progresul lor cu RepGet."}}'::jsonb
WHERE "slug" = 'customer-stories' AND NOT ("translations" ? 'ro');

-- What is left without a Romanian name (give it one in Admin -> Blog -> Categories):
SELECT "slug", "name" FROM "blog_categories" WHERE NOT ("translations" ? 'ro') ORDER BY "name";

COMMIT;
