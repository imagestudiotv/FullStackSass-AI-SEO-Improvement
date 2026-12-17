-- "Made with RepGet" (17 Dec 2026): articles RepGet wrote for its own website, posted to its blog.
-- Additive: one blog category (kept as it is when an administrator already made it) and one new table.
INSERT INTO "blog_categories" ("name", "slug", "blurb", "translations", "sort_order")
SELECT
	'Made with RepGet',
	'made-with-repget',
	'Discover real, SEO-focused articles created using RepGet''s AI-powered content platform. Explore the quality, depth and versatility of content your business can create with RepGet.',
	'{"es":{"name":"Hecho con RepGet","blurb":"Descubra artículos reales, pensados para el SEO y creados con la plataforma de contenidos con IA de RepGet. Compruebe la calidad, la profundidad y la variedad de contenidos que su empresa puede crear con RepGet."},"fr":{"name":"Créé avec RepGet","blurb":"Découvrez de vrais articles, pensés pour le SEO et créés avec la plateforme de contenu par IA de RepGet. Voyez la qualité, la profondeur et la variété des contenus que votre entreprise peut créer avec RepGet."},"it":{"name":"Creato con RepGet","blurb":"Scopra articoli reali, pensati per la SEO e creati con la piattaforma di contenuti con IA di RepGet. Veda la qualità, la profondità e la varietà dei contenuti che la sua azienda può creare con RepGet."},"de":{"name":"Mit RepGet erstellt","blurb":"Entdecken Sie echte, auf SEO ausgerichtete Artikel, die mit der KI-Plattform von RepGet erstellt wurden. Sehen Sie Qualität, Tiefe und Vielfalt der Inhalte, die Ihr Unternehmen mit RepGet erstellen kann."},"ro":{"name":"Creat cu RepGet","blurb":"Descoperiți articole reale, gândite pentru SEO și create cu platforma de conținut cu AI a RepGet. Vedeți calitatea, profunzimea și varietatea conținutului pe care afacerea dvs. îl poate crea cu RepGet."}}'::jsonb,
	COALESCE((SELECT max("sort_order") + 1 FROM "blog_categories"), 0)
ON CONFLICT DO NOTHING;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "blog_own_articles" (
	"article_id" uuid PRIMARY KEY NOT NULL,
	"decision" text NOT NULL,
	"post_id" uuid,
	"decided_by" text NOT NULL,
	"decided_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "blog_own_articles_decision_check" CHECK ("decision" in ('posted', 'skipped'))
);--> statement-breakpoint
ALTER TABLE "blog_own_articles" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "blog_own_articles" ADD CONSTRAINT "blog_own_articles_article_id_articles_id_fk" FOREIGN KEY ("article_id") REFERENCES "public"."articles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "blog_own_articles" ADD CONSTRAINT "blog_own_articles_post_id_blog_posts_id_fk" FOREIGN KEY ("post_id") REFERENCES "public"."blog_posts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "blog_own_articles_post_idx" ON "blog_own_articles" USING btree ("post_id");
