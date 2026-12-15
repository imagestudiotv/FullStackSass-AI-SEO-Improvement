import type { Locale } from "@/lib/i18n/config";

/** The small "New website improvement" bubble, bottom right (Daniel, 15 Dec 2026; components/opportunities/improvement-bubble.tsx). */
export type ImprovementBubbleCopy = { title: string; link: string; close: string };

export const IMPROVEMENT_BUBBLE_COPY: Record<Locale, ImprovementBubbleCopy> = {
  en: { title: "New website improvement", link: "View recommendation", close: "Close" },
  es: { title: "Nueva mejora para su web", link: "Ver la recomendación", close: "Cerrar" },
  fr: { title: "Nouvelle amélioration du site", link: "Voir la recommandation", close: "Fermer" },
  it: { title: "Nuovo miglioramento del sito", link: "Vedi il consiglio", close: "Chiudi" },
  de: { title: "Neue Website-Verbesserung", link: "Empfehlung ansehen", close: "Schließen" },
  ro: { title: "Îmbunătățire nouă pentru site", link: "Vedeți recomandarea", close: "Închideți" },
};
