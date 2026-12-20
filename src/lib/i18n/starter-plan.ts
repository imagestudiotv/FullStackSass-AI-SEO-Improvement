import type { Locale } from "@/lib/i18n/config";
import { format } from "@/lib/i18n/format";
import { STARTER_PLAN } from "@/lib/plans/starter";

/**
 * What the app says to a website on Starter (lib/plans/starter.ts): its
 * monthly checks, and the parts that come with Grow. Formal address, like the
 * rest of the app. {action} is the AI visibility page's own button.
 */
export type StarterPlanCopy = {
  /** The notice's button, to the website's plans. */
  seeGrow: string;
  audit: string;
  /** {date}: the first day of next month. */
  auditUsed: string;
  /** Beside "Check again". */
  auditLabel: string;
  visibility: string;
  visibilityUsed: string;
  /** "How we check", in place of the weekly schedule. */
  visibilitySchedule: string;
  /** "What next" after a check, in place of the weekly line. */
  visibilityUpToDate: string;
  calendar: string;
  /** The locked Calendar tab, read out. */
  calendarTab: string;
  clustering: string;
  repurposing: string;
  reportsTitle: string;
  reports: string;
};

export const STARTER_COPY: Record<Locale, StarterPlanCopy> = {
  en: {
    seeGrow: "See Grow",
    audit: "Starter includes one site audit a month. Grow has no monthly limit.",
    auditUsed: "This month's site audit is done. The next one opens on {date}.",
    auditLabel: "this month's audit",
    visibility: "Starter includes one AI visibility check a month, with up to {questions} questions. Grow checks every week.",
    visibilityUsed: "This month's AI visibility check is done. The next one opens on {date}.",
    visibilitySchedule: "Once a month: by itself on a Monday, or earlier when an owner or an editor presses {action}. Answers arrive one question at a time over several minutes.",
    visibilityUpToDate: "Your results are up to date. Checks also run automatically once a month.",
    calendar: "Your planned articles and their dates are in this list. The campaign calendar comes with Grow.",
    calendarTab: "Campaign calendar, comes with Grow",
    clustering: "With Grow, your search terms are also grouped by topic.",
    repurposing: "Posts and Pins made from each of your articles come with Grow. On Starter, suggested posts are about your business.",
    reportsTitle: "Growth reports come with Grow",
    reports: "See how your pages do in Google over time, and which articles are losing visitors and need an update.",
  },
  es: {
    seeGrow: "Ver Grow",
    audit: "Starter incluye una auditoría del sitio al mes. Grow no tiene límite mensual.",
    auditUsed: "La auditoría de este mes ya está hecha. La próxima se abre el {date}.",
    auditLabel: "la auditoría de este mes",
    visibility: "Starter incluye una comprobación de visibilidad en IA al mes, con hasta {questions} preguntas. Grow comprueba cada semana.",
    visibilityUsed: "La comprobación de visibilidad en IA de este mes ya está hecha. La próxima se abre el {date}.",
    visibilitySchedule: "Una vez al mes: automáticamente un lunes, o antes si un propietario o un editor pulsa {action}. Las respuestas llegan pregunta a pregunta en varios minutos.",
    visibilityUpToDate: "Sus resultados están al día. Las comprobaciones también se hacen automáticamente una vez al mes.",
    calendar: "Sus artículos planificados y sus fechas están en esta lista. El calendario de campañas viene con Grow.",
    calendarTab: "Calendario de campañas, viene con Grow",
    clustering: "Con Grow, sus términos de búsqueda también se agrupan por tema.",
    repurposing: "Las publicaciones y los Pines creados a partir de cada artículo vienen con Grow. En Starter, las publicaciones sugeridas tratan de su negocio.",
    reportsTitle: "Los informes de crecimiento vienen con Grow",
    reports: "Vea cómo evolucionan sus páginas en Google y qué artículos pierden visitas y necesitan una actualización.",
  },
  fr: {
    seeGrow: "Voir Grow",
    audit: "Starter comprend un audit du site par mois. Grow n'a pas de limite mensuelle.",
    auditUsed: "L'audit de ce mois est fait. Le prochain sera disponible le {date}.",
    auditLabel: "l'audit de ce mois",
    visibility: "Starter comprend une vérification de visibilité dans l'IA par mois, avec {questions} questions au plus. Grow vérifie chaque semaine.",
    visibilityUsed: "La vérification de visibilité dans l'IA de ce mois est faite. La prochaine sera disponible le {date}.",
    visibilitySchedule: "Une fois par mois : automatiquement un lundi, ou plus tôt quand un propriétaire ou un éditeur clique sur {action}. Les réponses arrivent question par question en plusieurs minutes.",
    visibilityUpToDate: "Vos résultats sont à jour. Une vérification a aussi lieu automatiquement une fois par mois.",
    calendar: "Vos articles prévus et leurs dates sont dans cette liste. Le calendrier de campagne est inclus dans Grow.",
    calendarTab: "Calendrier de campagne, inclus dans Grow",
    clustering: "Avec Grow, vos termes de recherche sont aussi regroupés par thème.",
    repurposing: "Les publications et les Épingles créées à partir de chaque article sont incluses dans Grow. Avec Starter, les publications suggérées parlent de votre entreprise.",
    reportsTitle: "Les rapports de croissance sont inclus dans Grow",
    reports: "Voyez comment vos pages évoluent dans Google et quels articles perdent des visiteurs et doivent être mis à jour.",
  },
  it: {
    seeGrow: "Vedi Grow",
    audit: "Starter include un controllo del sito al mese. Grow non ha un limite mensile.",
    auditUsed: "Il controllo del sito di questo mese è stato fatto. Il prossimo sarà disponibile il {date}.",
    auditLabel: "il controllo di questo mese",
    visibility: "Starter include un controllo della visibilità nell'IA al mese, con un massimo di {questions} domande. Grow controlla ogni settimana.",
    visibilityUsed: "Il controllo della visibilità nell'IA di questo mese è stato fatto. Il prossimo sarà disponibile il {date}.",
    visibilitySchedule: "Una volta al mese: automaticamente di lunedì, o prima se un proprietario o un editor preme {action}. Le risposte arrivano una domanda alla volta nel giro di diversi minuti.",
    visibilityUpToDate: "I suoi risultati sono aggiornati. I controlli avvengono anche automaticamente una volta al mese.",
    calendar: "I Suoi articoli pianificati e le loro date sono in questo elenco. Il calendario delle campagne è incluso in Grow.",
    calendarTab: "Calendario delle campagne, incluso in Grow",
    clustering: "Con Grow, i Suoi termini di ricerca sono anche raggruppati per argomento.",
    repurposing: "I post e i Pin creati da ogni articolo sono inclusi in Grow. Con Starter, i post suggeriti parlano della Sua attività.",
    reportsTitle: "I report di crescita sono inclusi in Grow",
    reports: "Veda come vanno le Sue pagine su Google nel tempo e quali articoli perdono visitatori e vanno aggiornati.",
  },
  de: {
    seeGrow: "Grow ansehen",
    audit: "Starter enthält eine Website-Prüfung pro Monat. Grow hat kein Monatslimit.",
    auditUsed: "Die Website-Prüfung dieses Monats ist erledigt. Die nächste ist ab {date} möglich.",
    auditLabel: "die Prüfung dieses Monats",
    visibility: "Starter enthält eine Prüfung der KI-Sichtbarkeit pro Monat mit bis zu {questions} Fragen. Grow prüft jede Woche.",
    visibilityUsed: "Die Prüfung der KI-Sichtbarkeit dieses Monats ist erledigt. Die nächste ist ab {date} möglich.",
    visibilitySchedule: "Einmal im Monat: automatisch an einem Montag oder früher, wenn ein Inhaber oder ein Bearbeiter auf {action} klickt. Die Antworten treffen Frage für Frage innerhalb mehrerer Minuten ein.",
    visibilityUpToDate: "Ihre Ergebnisse sind aktuell. Prüfungen laufen außerdem automatisch einmal pro Monat.",
    calendar: "Ihre geplanten Artikel und ihre Termine stehen in dieser Liste. Der Kampagnenkalender ist in Grow enthalten.",
    calendarTab: "Kampagnenkalender, in Grow enthalten",
    clustering: "Mit Grow werden Ihre Suchbegriffe auch nach Themen gruppiert.",
    repurposing: "Beiträge und Pins aus jedem Ihrer Artikel sind in Grow enthalten. Mit Starter geht es in den vorgeschlagenen Beiträgen um Ihr Unternehmen.",
    reportsTitle: "Wachstumsberichte sind in Grow enthalten",
    reports: "Sehen Sie, wie sich Ihre Seiten bei Google entwickeln und welche Artikel Besucher verlieren und aktualisiert werden sollten.",
  },
  ro: {
    seeGrow: "Vedeți Grow",
    audit: "Starter include o verificare a site-ului pe lună. Grow nu are limită lunară.",
    auditUsed: "Verificarea site-ului din această lună este făcută. Următoarea va fi disponibilă pe {date}.",
    auditLabel: "verificarea din această lună",
    visibility: "Starter include o verificare a vizibilității în AI pe lună, cu cel mult {questions} întrebări. Grow verifică în fiecare săptămână.",
    visibilityUsed: "Verificarea vizibilității în AI din această lună este făcută. Următoarea va fi disponibilă pe {date}.",
    visibilitySchedule: "O dată pe lună: automat, într-o zi de luni, sau mai devreme, când un proprietar sau un editor apasă {action}. Răspunsurile sosesc pe rând, câte o întrebare, pe parcursul mai multor minute.",
    visibilityUpToDate: "Rezultatele sunt la zi. Verificările rulează și automat o dată pe lună.",
    calendar: "Articolele planificate și datele lor sunt în această listă. Calendarul campaniilor este inclus în Grow.",
    calendarTab: "Calendarul campaniilor, inclus în Grow",
    clustering: "Cu Grow, termenii dumneavoastră de căutare sunt și grupați pe subiecte.",
    repurposing: "Postările și Pinurile create din fiecare articol sunt incluse în Grow. Cu Starter, postările sugerate sunt despre afacerea dumneavoastră.",
    reportsTitle: "Rapoartele de creștere sunt incluse în Grow",
    reports: "Vedeți cum evoluează paginile dumneavoastră în Google și ce articole pierd vizitatori și trebuie actualizate.",
  },
};

/** The notice lines' values. */
export const STARTER_VALUES = { questions: STARTER_PLAN.visibilityQuestions };

/*
  The refusals of the server's own check, in English on the wire as every
  refusal in this codebase; {date} is the day itself in ISO, so the screen can
  write it in the reader's language (localiseStarterMessage).
*/
export const STARTER_REFUSALS = ["auditUsed", "visibilityUsed"] as const;
export type StarterRefusal = (typeof STARTER_REFUSALS)[number];

export function starterRefusal(key: StarterRefusal, opens: Date): string {
  return format(STARTER_COPY.en[key], { date: opens.toISOString().slice(0, 10) });
}
