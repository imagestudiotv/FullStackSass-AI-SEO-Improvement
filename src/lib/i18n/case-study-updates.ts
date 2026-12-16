import type { Locale } from "@/lib/i18n/config";

/**
 * The words around the Image Studio case study's monthly updates (client,
 * 2026-12-08), on /success-stories/image-studio in every language. The
 * updates themselves are written by the owner in each language (Admin ->
 * Success stories -> Image Studio); only these are the site's. Formal
 * register, as the rest of the site.
 */
export type CaseStudyUpdatesCopy = {
  /** An update's figures, for screen readers. {month} */
  figuresLabel: string;
  /** The updated line when no next update is set. {date} */
  updatedOnly: string;
};

export const CASE_STUDY_UPDATES_COPY: Record<Locale, CaseStudyUpdatesCopy> = {
  en: {
    figuresLabel: "Figures for {month}",
    updatedOnly: "Updated {date}",
  },
  es: {
    figuresLabel: "Cifras de {month}",
    updatedOnly: "Actualizado el {date}",
  },
  fr: {
    figuresLabel: "Chiffres de {month}",
    updatedOnly: "Mis à jour le {date}",
  },
  it: {
    figuresLabel: "Numeri di {month}",
    updatedOnly: "Aggiornato il {date}",
  },
  de: {
    figuresLabel: "Zahlen für {month}",
    updatedOnly: "Aktualisiert am {date}",
  },
  ro: {
    figuresLabel: "Cifrele pentru {month}",
    updatedOnly: "Actualizat pe {date}",
  },
};
