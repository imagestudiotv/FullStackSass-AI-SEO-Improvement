-- Image Studio's case study, editable in Admin -> Success stories -> Image Studio (client, 2026-12-08:
-- "I need to be able to edit also image studio success story"). Additive only: two new tables (RLS on,
-- no grants) and one seeded row - the figures, homepage-card note and dates the page showed in code
-- (src/lib/success-stories/image-studio-defaults.ts; image-studio-story.test.ts checks they agree), so
-- nothing on the site changes on the day it ships. The seed is idempotent (ON CONFLICT DO NOTHING): it
-- never overwrites what the owner has saved. An earlier build ignores both tables.
CREATE TABLE "case_studies" (
	"key" text PRIMARY KEY NOT NULL,
	"figures" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"card_note" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_on" date NOT NULL,
	"next_update" date,
	"updated_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "case_studies" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE TABLE "case_study_updates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"case_study" text NOT NULL,
	"month" text NOT NULL,
	"title" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"body" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"figures" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"published" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"updated_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "case_study_updates" ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE "case_study_updates" ADD CONSTRAINT "case_study_updates_case_study_case_studies_key_fk" FOREIGN KEY ("case_study") REFERENCES "public"."case_studies"("key") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "case_study_updates_month_uidx" ON "case_study_updates" USING btree ("case_study","month");
--> statement-breakpoint
INSERT INTO "case_studies" ("key", "figures", "card_note", "updated_on", "next_update", "updated_by") VALUES ('image-studio', '[
  {
    "value": "291",
    "label": {
      "en": "keywords researched on day one",
      "es": "palabras clave investigadas el primer día",
      "fr": "mots-clés étudiés le premier jour",
      "it": "parole chiave analizzate il primo giorno",
      "de": "Keywords am ersten Tag recherchiert",
      "ro": "cuvinte-cheie cercetate în prima zi"
    },
    "cardLabel": {
      "en": "Keywords researched",
      "es": "Palabras clave investigadas",
      "fr": "Mots-clés étudiés",
      "it": "Parole chiave analizzate",
      "de": "Recherchierte Keywords",
      "ro": "Cuvinte-cheie cercetate"
    },
    "onCard": true
  },
  {
    "value": "35",
    "label": {
      "en": "articles in the content plan",
      "es": "artículos en el plan de contenidos",
      "fr": "articles dans le plan de contenu",
      "it": "articoli nel piano editoriale",
      "de": "Artikel im Content-Plan",
      "ro": "articole în planul de conținut"
    },
    "cardLabel": {},
    "onCard": false
  },
  {
    "value": "16",
    "label": {
      "en": "articles written in two weeks (2 live, 14 scheduled)",
      "es": "artículos escritos en dos semanas (2 publicados, 14 programados)",
      "fr": "articles rédigés en deux semaines (2 publiés, 14 programmés)",
      "it": "articoli scritti in due settimane (2 pubblicati, 14 in programma)",
      "de": "Artikel in zwei Wochen geschrieben (2 online, 14 geplant)",
      "ro": "articole scrise în două săptămâni (2 publicate, 14 programate)"
    },
    "cardLabel": {
      "en": "Articles written in two weeks",
      "es": "Artículos escritos en dos semanas",
      "fr": "Articles rédigés en deux semaines",
      "it": "Articoli scritti in due settimane",
      "de": "In zwei Wochen geschriebene Artikel",
      "ro": "Articole scrise în două săptămâni"
    },
    "onCard": true
  },
  {
    "value": "20",
    "label": {
      "en": "AI questions tracked (no mentions yet)",
      "es": "preguntas a la IA en seguimiento (aún sin menciones)",
      "fr": "questions IA suivies (aucune mention pour l''instant)",
      "it": "domande all''IA monitorate (ancora nessuna menzione)",
      "de": "beobachtete KI-Fragen (noch keine Erwähnung)",
      "ro": "întrebări AI urmărite (încă nicio mențiune)"
    },
    "cardLabel": {},
    "onCard": false
  },
  {
    "value": "≈ 71",
    "label": {
      "en": "clicks a week from Google at the start",
      "es": "clics semanales desde Google al inicio",
      "fr": "clics par semaine depuis Google au départ",
      "it": "clic a settimana da Google all''inizio",
      "de": "Klicks pro Woche aus Google zu Beginn",
      "ro": "clicuri pe săptămână din Google la început"
    },
    "cardLabel": {
      "en": "Weekly Google clicks at baseline",
      "es": "Clics semanales de Google al inicio",
      "fr": "Clics Google par semaine au départ",
      "it": "Clic settimanali da Google all''inizio",
      "de": "Wöchentliche Google-Klicks zu Beginn",
      "ro": "Clicuri săptămânale din Google la început"
    },
    "onCard": true
  },
  {
    "value": "≈ 15",
    "label": {
      "en": "average position in Google at the start",
      "es": "posición media en Google al inicio",
      "fr": "position moyenne dans Google au départ",
      "it": "posizione media su Google all''inizio",
      "de": "durchschnittliche Position in Google zu Beginn",
      "ro": "poziția medie în Google la început"
    },
    "cardLabel": {},
    "onCard": false
  }
]'::jsonb, '{
  "en": "Published baseline, October 2026. Not a forecast or growth guarantee.",
  "es": "Punto de partida publicado, octubre de 2026. No es una previsión ni una garantía de crecimiento.",
  "fr": "Point de départ publié, octobre 2026. Ni une prévision ni une garantie de croissance.",
  "it": "Punto di partenza pubblicato, ottobre 2026. Non è una previsione né una garanzia di crescita.",
  "de": "Veröffentlichter Ausgangspunkt, Oktober 2026. Keine Prognose und keine Wachstumsgarantie.",
  "ro": "Punct de plecare publicat, octombrie 2026. Nu este o prognoză sau o garanție de creștere."
}'::jsonb, '2026-10-15', '2026-11-01', 'migration 0113') ON CONFLICT ("key") DO NOTHING;
