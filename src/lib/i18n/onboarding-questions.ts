import type { Locale } from "@/lib/i18n/config";

/**
 * The plan step's line above the two short questions (components/onboarding/
 * onboarding-questions.tsx); the questions themselves are messages.ts
 * app.quality, as on the dashboard. Formal address, as the rest of onboarding.
 */
export type OnboardingQuestionsCopy = {
  /** Under the title: why now, and that nothing waits for long. */
  lead: string;
};

export const ONBOARDING_QUESTIONS_COPY: Record<Locale, OnboardingQuestionsCopy> = {
  en: { lead: "Your website is read. Answer now and your first article fits your business from the start - it is written within minutes either way." },
  es: { lead: "Ya hemos leído su sitio web. Responda ahora y su primer artículo se ajustará a su negocio desde el principio; en cualquier caso se escribe en pocos minutos." },
  fr: { lead: "Votre site est lu. Répondez maintenant et votre premier article correspondra à votre activité dès le départ - il est rédigé en quelques minutes dans tous les cas." },
  it: { lead: "Abbiamo letto il suo sito. Risponda ora e il suo primo articolo sarà adatto alla sua attività fin dall'inizio: viene scritto in pochi minuti in ogni caso." },
  de: { lead: "Ihre Website ist gelesen. Antworten Sie jetzt, damit Ihr erster Artikel von Anfang an zu Ihrem Unternehmen passt - er wird so oder so in wenigen Minuten geschrieben." },
  ro: { lead: "Am citit site-ul dumneavoastră. Răspundeți acum și primul articol se va potrivi afacerii dumneavoastră încă de la început; oricum, este scris în câteva minute." },
};
