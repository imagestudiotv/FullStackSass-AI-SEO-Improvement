import type { Locale } from "@/lib/i18n/config";

/**
 * Said when a change to a planned topic could not be saved because the topic
 * is no longer there: the plan was rebuilt, or the topic removed, while the
 * page was open (lib/keywords/actions.ts updateCalendarItem). Formal address.
 */
export const DEC17_ARTICLES_PLAN: Record<Locale, { topicGone: string }> = {
  en: { topicGone: "This topic is no longer in your content plan, so your change was not saved. Please refresh the page to see the current plan." },
  es: { topicGone: "Este tema ya no está en su plan de contenidos, por lo que el cambio no se ha guardado. Actualice la página para ver el plan actual." },
  fr: { topicGone: "Ce sujet ne figure plus dans votre plan de contenu, votre modification n'a donc pas été enregistrée. Veuillez actualiser la page pour voir le plan actuel." },
  it: { topicGone: "Questo argomento non è più nel Suo piano dei contenuti, quindi la modifica non è stata salvata. Aggiorni la pagina per vedere il piano attuale." },
  de: { topicGone: "Dieses Thema ist nicht mehr in Ihrem Contentplan, daher wurde Ihre Änderung nicht gespeichert. Bitte laden Sie die Seite neu, um den aktuellen Plan zu sehen." },
  ro: { topicGone: "Acest subiect nu mai este în planul dumneavoastră de conținut, așa că modificarea nu a fost salvată. Vă rugăm să reîncărcați pagina pentru a vedea planul actual." },
};
