import { LOCALES, type Locale } from "@/lib/i18n/config";
import { format, formatNumber } from "@/lib/i18n/format";
import { CASE_STUDY_COPY, IMAGE_STUDIO } from "@/lib/marketing/case-study-image-studio";

import { inLocale, type CaseStudySettings, type LocalizedText, type StoryFigure } from "./image-studio-fields";

/**
 * What the Image Studio case study showed before it was editable (October
 * 2026, lib/marketing/case-study-image-studio.ts): the six figures under the
 * page's title, the homepage card's three (labels from the step-34 homepage
 * mockup, 2026-12-08) and its note, and the page's dates.
 *
 * Migration 0113_success_story_updates seeds the database row with exactly
 * this (image-studio-story.test.ts checks the two agree), and the pages fall
 * back to it while the table is missing or there is no database (a build
 * without one), so nothing changes on the day it ships.
 */

const every = (pick: (locale: Locale) => string): LocalizedText => Object.fromEntries(LOCALES.map((locale) => [locale, pick(locale)]));

/** The homepage card's words (mockup repget-step-34-graphite-backlink.html), in every language. */
const CARD_WORDS: Record<Locale, { keywords: string; written: string; clicks: string; note: string }> = {
  en: {
    keywords: "Keywords researched",
    written: "Articles written in two weeks",
    clicks: "Weekly Google clicks at baseline",
    note: "Published baseline, October 2026. Not a forecast or growth guarantee.",
  },
  es: {
    keywords: "Palabras clave investigadas",
    written: "Artículos escritos en dos semanas",
    clicks: "Clics semanales de Google al inicio",
    note: "Punto de partida publicado, octubre de 2026. No es una previsión ni una garantía de crecimiento.",
  },
  fr: {
    keywords: "Mots-clés étudiés",
    written: "Articles rédigés en deux semaines",
    clicks: "Clics Google par semaine au départ",
    note: "Point de départ publié, octobre 2026. Ni une prévision ni une garantie de croissance.",
  },
  it: {
    keywords: "Parole chiave analizzate",
    written: "Articoli scritti in due settimane",
    clicks: "Clic settimanali da Google all'inizio",
    note: "Punto di partenza pubblicato, ottobre 2026. Non è una previsione né una garanzia di crescita.",
  },
  de: {
    keywords: "Recherchierte Keywords",
    written: "In zwei Wochen geschriebene Artikel",
    clicks: "Wöchentliche Google-Klicks zu Beginn",
    note: "Veröffentlichter Ausgangspunkt, Oktober 2026. Keine Prognose und keine Wachstumsgarantie.",
  },
  ro: {
    keywords: "Cuvinte-cheie cercetate",
    written: "Articole scrise în două săptămâni",
    clicks: "Clicuri săptămânale din Google la început",
    note: "Punct de plecare publicat, octombrie 2026. Nu este o prognoză sau o garanție de creștere.",
  },
};

export function imageStudioDefaults(): CaseStudySettings {
  const s = IMAGE_STUDIO;
  const live = s.liveArticles.length;
  const n = (value: number) => formatNumber(value, "en");
  const label = (key: keyof (typeof CASE_STUDY_COPY)["en"]["figures"]) =>
    every((locale) =>
      key === "written"
        ? format(CASE_STUDY_COPY[locale].figures.written, {
            live: formatNumber(live, locale),
            scheduled: formatNumber(s.writtenArticles - live, locale),
          })
        : CASE_STUDY_COPY[locale].figures[key],
    );
  const card = (key: "keywords" | "written" | "clicks") => every((locale) => CARD_WORDS[locale][key]);
  return {
    figures: [
      { value: n(s.dayOne.keywords), label: label("keywords"), cardLabel: card("keywords"), onCard: true },
      { value: n(s.plannedArticles), label: label("planned"), cardLabel: {}, onCard: false },
      { value: n(s.writtenArticles), label: label("written"), cardLabel: card("written"), onCard: true },
      { value: n(s.aiQuestions), label: label("ai"), cardLabel: {}, onCard: false },
      { value: `≈ ${n(s.baseline.clicks)}`, label: label("clicks"), cardLabel: card("clicks"), onCard: true },
      { value: `≈ ${n(s.baseline.position)}`, label: label("position"), cardLabel: {}, onCard: false },
    ],
    cardNote: every((locale) => CARD_WORDS[locale].note),
    updatedOn: s.updated,
    nextUpdate: s.nextUpdate,
  };
}

/** The October figures, in imageStudioDefaults()'s order. */
const OCTOBER_FIGURES = ["keywords", "planned", "written", "ai", "clicks", "position"] as const;
export type OctoberFigure = (typeof OCTOBER_FIGURES)[number];

/**
 * The saved figures as the case study page places them (2026-12-16 design):
 * one whose English label is still the October one keeps its place on the page
 * (the growth strategy's steps, the starting point) with its saved value; any
 * other is the owner's own, shown under the results with his label.
 */
export function placeFigures(settings: CaseStudySettings): { october: Partial<Record<OctoberFigure, string>>; own: StoryFigure[] } {
  const labels = imageStudioDefaults().figures.map((figure) => figure.label.en);
  const october: Partial<Record<OctoberFigure, string>> = {};
  const own: StoryFigure[] = [];
  for (const figure of settings.figures) {
    const key = OCTOBER_FIGURES[labels.indexOf(figure.label.en)];
    if (key && october[key] === undefined) october[key] = figure.value;
    else own.push(figure);
  }
  return { october, own };
}

/**
 * The first `ownLabels.length` homepage-card figures (Admin -> Success
 * stories -> Image Studio), for a page with its own words for them - the
 * About page's "Keywords researched at the start" / "Articles written in the
 * first two weeks". The value is always the saved one. The page's own label
 * is kept while the figure's card label is still the October one in that
 * language (only the number was updated); once the owner rewrites the label,
 * his label is shown instead, so a page can never put a new figure under an
 * old description. Fewer figures on the card: fewer here.
 */
export function cardFiguresWithOwnLabels(settings: CaseStudySettings, locale: Locale, ownLabels: string[]): { value: string; label: string }[] {
  const october = imageStudioDefaults().figures.filter((figure) => figure.onCard);
  return settings.figures
    .filter((figure) => figure.onCard)
    .slice(0, ownLabels.length)
    .map((figure, index) => {
      const saved = inLocale(figure.cardLabel, locale) || inLocale(figure.label, locale);
      const unchanged = october[index] !== undefined && saved === inLocale(october[index].cardLabel, locale);
      return { value: figure.value, label: unchanged ? ownLabels[index] : saved };
    });
}
