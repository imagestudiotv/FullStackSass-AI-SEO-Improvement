import type { Locale } from "@/lib/i18n/config";

/**
 * The words around the Image Studio case study's monthly updates (client,
 * 2026-12-08), on /success-stories/image-studio in every language. The
 * updates themselves are written by the owner in each language (Admin ->
 * Success stories -> Image Studio); only these are the site's. Formal
 * register, as the rest of the site.
 */
export type CaseStudyUpdatesCopy = {
  /** Over the updates, newest first. */
  title: string;
  /** Under the title. */
  intro: string;
  /** An update's figures, for screen readers. {month} */
  figuresLabel: string;
  /** The line under the page's title when no next update is set. {date} */
  updatedOnly: string;
};

export const CASE_STUDY_UPDATES_COPY: Record<Locale, CaseStudyUpdatesCopy> = {
  en: {
    title: "Monthly updates",
    intro: "What changed each month, newest first, against the starting point below.",
    figuresLabel: "Figures for {month}",
    updatedOnly: "Updated {date}",
  },
  es: {
    title: "Actualizaciones mensuales",
    intro: "Lo que cambió cada mes, de la más reciente a la más antigua, frente al punto de partida que se muestra más abajo.",
    figuresLabel: "Cifras de {month}",
    updatedOnly: "Actualizado el {date}",
  },
  fr: {
    title: "Mises à jour mensuelles",
    intro: "Ce qui a changé chaque mois, de la plus récente à la plus ancienne, par rapport au point de départ présenté plus bas.",
    figuresLabel: "Chiffres de {month}",
    updatedOnly: "Mis à jour le {date}",
  },
  it: {
    title: "Aggiornamenti mensili",
    intro: "Cosa è cambiato ogni mese, dal più recente, rispetto al punto di partenza riportato più sotto.",
    figuresLabel: "Numeri di {month}",
    updatedOnly: "Aggiornato il {date}",
  },
  de: {
    title: "Monatliche Updates",
    intro: "Was sich jeden Monat verändert hat, das Neueste zuerst, gemessen am Ausgangspunkt weiter unten.",
    figuresLabel: "Zahlen für {month}",
    updatedOnly: "Aktualisiert am {date}",
  },
  ro: {
    title: "Actualizări lunare",
    intro: "Ce s-a schimbat în fiecare lună, de la cea mai recentă, față de punctul de plecare de mai jos.",
    figuresLabel: "Cifrele pentru {month}",
    updatedOnly: "Actualizat pe {date}",
  },
};
