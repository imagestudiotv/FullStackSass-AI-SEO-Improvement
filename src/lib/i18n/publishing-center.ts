import type { Locale } from "@/lib/i18n/config";
import type { QueueState } from "@/lib/articles/publishing-queue-state";

/**
 * The publishing centre's words (client, 2026-12-04, design
 * repget-publishing-experience-v2.html): the dashboard card, the reminder, the
 * Planned Articles banner, its filters and calendar tags. Formal address, like
 * the rest of the app. "one|many" templates go through plural(); {placeholders}
 * through format() (lib/i18n/format.ts). Romanian uses "one|few|other".
 */
export type PublishingCenterCopy = {
  /** The seven states, as badges and filters say them. */
  state: Record<QueueState, string>;
  /** One line under a title, per state. */
  stateHelp: Record<QueueState, string>;
  /** Calendar day tags: "{count} to publish". */
  dayTag: Record<QueueState, string>;
  all: string;

  /* Home dashboard card. */
  eyebrow: string;
  /** "{count} article is ready for you|{count} articles are ready for you" */
  readyTitle: string;
  caughtUpTitle: string;
  bodyApproved: string;
  bodyReview: string;
  caughtUpBody: string;
  emptyNext: string;
  todays: string;
  /** "Planned {date}" */
  plannedOn: string;
  /** "{count} searches/mo" */
  searches: string;
  preview: string;
  publishNow: string;
  reviewPublish: string;
  inControl: string;
  viewAll: string;

  /* Home dashboard "Publishing progress" card. */
  progressEyebrow: string;
  progressTitle: string;
  viewPlan: string;
  publishedArticles: string;
  readyMetric: string;
  /** "{published} published out of {total} written article|{published} published out of {total} written articles" */
  progressSummary: string;
  nextAction: string;
  nextActionReady: string;
  nextActionScheduled: string;
  nextActionNone: string;
  reviewNext: string;

  /* The reminder, bottom right. */
  /** "{count} article is ready to publish|{count} articles are ready to publish" */
  nudgeTitleApproved: string;
  nudgeTitleReview: string;
  nudgeBodyApproved: string;
  nudgeBodyReview: string;
  nudgeCtaApproved: string;
  nudgeCtaReview: string;
  nudgeLater: string;
  nudgeDismiss: string;
  nudgeLabel: string;

  /* Planned Articles. */
  /** "{count} article is waiting for your next action|{count} articles are waiting for your next action" */
  bannerTitle: string;
  bannerNone: string;
  /** "{approved} ready to publish · {review} ready to review" */
  bannerCounts: string;
  /** " · {count} need attention" */
  bannerAttention: string;
  bannerHelp: string;
  queueCta: string;
  viewArticles: string;
  /** The filter bars' group label, for screen readers. */
  filterLabel: string;
  /** Articles tab filters: "Ready" (to publish + to review) and "All articles". */
  filterReady: string;
  filterAllArticles: string;
  /** Calendar: back to this month and today. */
  today: string;
  /** The day list's count: "{count} article|{count} articles" */
  dayArticles: string;
  dayEmptyFiltered: string;
  /** Day list and Articles actions beyond Publish now / Review & publish. */
  reviewIssue: string;
  viewSchedule: string;
  viewArticle: string;

  /* Publish now. */
  publishing: string;
  publishedToast: string;
  publishedToastBody: string;
  queuedToast: string;
  queuedToastBody: string;
  publishFailed: string;
};

const en: PublishingCenterCopy = {
  state: {
    approved: "Ready to publish",
    review: "Ready to review",
    warning: "Needs attention",
    scheduled: "Scheduled",
    published: "Published",
    planned: "Planned",
    writing: "Writing",
  },
  stateHelp: {
    approved: "Approved and not yet published",
    review: "Article written. Awaiting your review.",
    warning: "Needs your review before publishing.",
    scheduled: "Approved. Publishing is scheduled.",
    published: "Published to your website.",
    planned: "Topic planned. Not written yet.",
    writing: "Article is being written.",
  },
  dayTag: {
    approved: "{count} to publish",
    review: "{count} to review",
    warning: "{count} Issue|{count} Issues",
    scheduled: "{count} Scheduled",
    published: "{count} Published",
    planned: "{count} Planned",
    writing: "{count} Writing",
  },
  all: "All",

  eyebrow: "Your next step · Article publishing",
  readyTitle: "{count} article is ready for you|{count} articles are ready for you",
  caughtUpTitle: "You’re all caught up",
  bodyApproved: "Your article has been written. Publish it directly to your website.",
  bodyReview: "Your article has been written. Review it and publish it directly to your website.",
  caughtUpBody: "No completed articles are waiting for review or publication.",
  emptyNext: "New completed articles will appear here.",
  todays: "Today’s article",
  plannedOn: "Planned {date}",
  searches: "{count} searches/mo",
  preview: "Preview",
  publishNow: "Publish now",
  reviewPublish: "Review & publish",
  inControl: "You stay in control. Articles are never published before your approval.",
  viewAll: "View all articles",

  progressEyebrow: "Content performance",
  progressTitle: "Publishing progress",
  viewPlan: "View plan",
  publishedArticles: "Published articles",
  readyMetric: "Ready to review or publish",
  progressSummary:
    "{published} published out of {total} written article|{published} published out of {total} written articles",
  nextAction: "Next action",
  nextActionReady: "Review completed content to start publishing.",
  nextActionScheduled: "Your approved articles are scheduled.",
  nextActionNone: "Keep creating your next articles.",
  reviewNext: "Review next",

  nudgeTitleApproved: "{count} article is ready to publish|{count} articles are ready to publish",
  nudgeTitleReview: "{count} article is ready to review|{count} articles are ready to review",
  nudgeBodyApproved: "Your approved content is waiting. Publish it now or see your other completed articles.",
  nudgeBodyReview: "Your content is written. Take a moment to review and publish it.",
  nudgeCtaApproved: "Review & publish",
  nudgeCtaReview: "Review articles",
  nudgeLater: "Remind me tomorrow",
  nudgeDismiss: "Dismiss reminder",
  nudgeLabel: "Publishing reminder",

  bannerTitle: "{count} article is waiting for your next action|{count} articles are waiting for your next action",
  bannerNone: "No articles waiting for review or publication",
  bannerCounts: "{approved} ready to publish · {review} ready to review",
  bannerAttention: " · {count} need attention",
  bannerHelp: "Choose a completed article to review or publish.",
  queueCta: "Review publishing queue",
  viewArticles: "View articles",
  filterLabel: "Filter by article status",
  filterReady: "Ready",
  filterAllArticles: "All articles",
  today: "Today",
  dayArticles: "{count} article|{count} articles",
  dayEmptyFiltered: "No articles match this date and filter.",
  reviewIssue: "Review issue",
  viewSchedule: "View schedule",
  viewArticle: "View article",

  publishing: "Publishing…",
  publishedToast: "Article published",
  publishedToastBody: "“{title}” is on its way to your website.",
  queuedToast: "Sent to your website",
  queuedToastBody: "“{title}” will appear on your website at its next check.",
  publishFailed: "The article could not be published. Open it to see why.",
};

/*
  All six languages are translated: en, es, fr, it, de and ro. Terms follow
  article-delivery.ts ("ready to publish", "the RepGet team", the Publish
  button). Romanian plurals carry three forms, "one|few|other".
*/
export const PUBLISHING_CENTER: Record<Locale, PublishingCenterCopy> = {
  en,
  es: {
    state: {
      approved: "Listo para publicar",
      review: "Listo para revisar",
      warning: "Requiere atención",
      scheduled: "Programado",
      published: "Publicado",
      planned: "Planificado",
      writing: "En redacción",
    },
    stateHelp: {
      approved: "Aprobado y aún no publicado",
      review: "Artículo escrito. Pendiente de su revisión.",
      warning: "Requiere su revisión antes de publicarse.",
      scheduled: "Aprobado. La publicación está programada.",
      published: "Publicado en su sitio web.",
      planned: "Tema planificado. Aún sin escribir.",
      writing: "El artículo se está escribiendo.",
    },
    dayTag: {
      approved: "{count} por publicar",
      review: "{count} por revisar",
      warning: "{count} incidencia|{count} incidencias",
      scheduled: "{count} programado|{count} programados",
      published: "{count} publicado|{count} publicados",
      planned: "{count} planificado|{count} planificados",
      writing: "{count} en redacción",
    },
    all: "Todos",

    eyebrow: "Su próximo paso · Publicación de artículos",
    readyTitle: "{count} artículo está listo para usted|{count} artículos están listos para usted",
    caughtUpTitle: "Lo tiene todo al día",
    bodyApproved: "Su artículo ya está escrito. Publíquelo directamente en su sitio web.",
    bodyReview: "Su artículo ya está escrito. Revíselo y publíquelo directamente en su sitio web.",
    caughtUpBody: "No hay artículos terminados pendientes de revisión o publicación.",
    emptyNext: "Los nuevos artículos terminados aparecerán aquí.",
    todays: "Artículo de hoy",
    plannedOn: "Previsto para el {date}",
    searches: "{count} búsquedas/mes",
    preview: "Vista previa",
    publishNow: "Publicar ahora",
    reviewPublish: "Revisar y publicar",
    inControl: "Usted mantiene el control. Los artículos nunca se publican sin su aprobación.",
    viewAll: "Ver todos los artículos",

    progressEyebrow: "Rendimiento del contenido",
    progressTitle: "Progreso de publicación",
    viewPlan: "Ver plan",
    publishedArticles: "Artículos publicados",
    readyMetric: "Listos para revisar o publicar",
    progressSummary:
      "{published} de {total} artículo escrito publicado|{published} de {total} artículos escritos publicados",
    nextAction: "Siguiente paso",
    nextActionReady: "Revise el contenido terminado para empezar a publicar.",
    nextActionScheduled: "Sus artículos aprobados están programados.",
    nextActionNone: "Siga creando sus próximos artículos.",
    reviewNext: "Revisar el siguiente",

    nudgeTitleApproved: "{count} artículo está listo para publicar|{count} artículos están listos para publicar",
    nudgeTitleReview: "{count} artículo está listo para revisar|{count} artículos están listos para revisar",
    nudgeBodyApproved: "Su contenido aprobado le espera. Publíquelo ahora o vea sus otros artículos terminados.",
    nudgeBodyReview: "Su contenido ya está escrito. Dedique un momento a revisarlo y publicarlo.",
    nudgeCtaApproved: "Revisar y publicar",
    nudgeCtaReview: "Revisar artículos",
    nudgeLater: "Recordármelo mañana",
    nudgeDismiss: "Descartar recordatorio",
    nudgeLabel: "Recordatorio de publicación",

    bannerTitle: "{count} artículo espera su próxima acción|{count} artículos esperan su próxima acción",
    bannerNone: "Ningún artículo pendiente de revisión o publicación",
    bannerCounts: "{approved} por publicar · {review} por revisar",
    bannerAttention: " · {count} por atender",
    bannerHelp: "Elija un artículo terminado para revisarlo o publicarlo.",
    queueCta: "Revisar cola de publicación",
    viewArticles: "Ver artículos",
    filterLabel: "Filtrar por estado del artículo",
    filterReady: "Listos",
    filterAllArticles: "Todos los artículos",
    today: "Hoy",
    dayArticles: "{count} artículo|{count} artículos",
    dayEmptyFiltered: "Ningún artículo coincide con esta fecha y este filtro.",
    reviewIssue: "Revisar incidencia",
    viewSchedule: "Ver programación",
    viewArticle: "Ver artículo",

    publishing: "Publicando…",
    publishedToast: "Artículo publicado",
    publishedToastBody: "“{title}” va de camino a su sitio web.",
    queuedToast: "Enviado a su sitio web",
    queuedToastBody: "“{title}” aparecerá en su sitio web en la próxima comprobación.",
    publishFailed: "No se pudo publicar el artículo. Ábralo para ver el motivo.",
  },
  fr: {
    state: {
      approved: "Prêt à publier",
      review: "Prêt à relire",
      warning: "Attention requise",
      scheduled: "Programmé",
      published: "Publié",
      planned: "Planifié",
      writing: "En rédaction",
    },
    stateHelp: {
      approved: "Approuvé, pas encore publié",
      review: "Article rédigé. En attente de votre relecture.",
      warning: "Nécessite votre relecture avant publication.",
      scheduled: "Approuvé. La publication est programmée.",
      published: "Publié sur votre site.",
      planned: "Sujet planifié. Pas encore rédigé.",
      writing: "L’article est en cours de rédaction.",
    },
    dayTag: {
      approved: "{count} à publier",
      review: "{count} à relire",
      warning: "{count} problème|{count} problèmes",
      scheduled: "{count} programmé|{count} programmés",
      published: "{count} publié|{count} publiés",
      planned: "{count} planifié|{count} planifiés",
      writing: "{count} en rédaction",
    },
    all: "Tous",

    eyebrow: "Votre prochaine étape · Publication d’articles",
    readyTitle: "{count} article est prêt pour vous|{count} articles sont prêts pour vous",
    caughtUpTitle: "Vous êtes à jour",
    bodyApproved: "Votre article est rédigé. Publiez-le directement sur votre site.",
    bodyReview: "Votre article est rédigé. Relisez-le et publiez-le directement sur votre site.",
    caughtUpBody: "Aucun article terminé n’attend de relecture ou de publication.",
    emptyNext: "Les nouveaux articles terminés apparaîtront ici.",
    todays: "Article du jour",
    plannedOn: "Prévu le {date}",
    searches: "{count} recherches/mois",
    preview: "Aperçu",
    publishNow: "Publier maintenant",
    reviewPublish: "Relire et publier",
    inControl: "Vous gardez le contrôle. Aucun article n’est publié sans votre approbation.",
    viewAll: "Voir tous les articles",

    progressEyebrow: "Performance du contenu",
    progressTitle: "Progression des publications",
    viewPlan: "Voir le plan",
    publishedArticles: "Articles publiés",
    readyMetric: "Prêts à relire ou à publier",
    progressSummary:
      "{published} sur {total} article rédigé publié|{published} sur {total} articles rédigés publiés",
    nextAction: "Prochaine action",
    nextActionReady: "Relisez le contenu terminé pour commencer à publier.",
    nextActionScheduled: "Vos articles approuvés sont programmés.",
    nextActionNone: "Continuez à créer vos prochains articles.",
    reviewNext: "Relire le suivant",

    nudgeTitleApproved: "{count} article est prêt à publier|{count} articles sont prêts à publier",
    nudgeTitleReview: "{count} article est prêt à relire|{count} articles sont prêts à relire",
    nudgeBodyApproved: "Votre contenu approuvé vous attend. Publiez-le maintenant ou consultez vos autres articles terminés.",
    nudgeBodyReview: "Votre contenu est rédigé. Prenez un moment pour le relire et le publier.",
    nudgeCtaApproved: "Relire et publier",
    nudgeCtaReview: "Relire les articles",
    nudgeLater: "Me le rappeler demain",
    nudgeDismiss: "Ignorer le rappel",
    nudgeLabel: "Rappel de publication",

    bannerTitle: "{count} article attend votre prochaine action|{count} articles attendent votre prochaine action",
    bannerNone: "Aucun article en attente de relecture ou de publication",
    bannerCounts: "{approved} à publier · {review} à relire",
    bannerAttention: " · {count} à vérifier",
    bannerHelp: "Choisissez un article terminé à relire ou à publier.",
    queueCta: "Voir la file de publication",
    viewArticles: "Voir les articles",
    filterLabel: "Filtrer par statut d’article",
    filterReady: "Prêts",
    filterAllArticles: "Tous les articles",
    today: "Aujourd’hui",
    dayArticles: "{count} article|{count} articles",
    dayEmptyFiltered: "Aucun article ne correspond à cette date et à ce filtre.",
    reviewIssue: "Voir le problème",
    viewSchedule: "Voir la programmation",
    viewArticle: "Voir l’article",

    publishing: "Publication…",
    publishedToast: "Article publié",
    publishedToastBody: "“{title}” est en route vers votre site.",
    queuedToast: "Envoyé à votre site",
    queuedToastBody: "“{title}” apparaîtra sur votre site lors de sa prochaine vérification.",
    publishFailed: "L’article n’a pas pu être publié. Ouvrez-le pour en voir la raison.",
  },
  it: {
    state: {
      approved: "Pronto per la pubblicazione",
      review: "Pronto per la revisione",
      warning: "Richiede attenzione",
      scheduled: "Programmato",
      published: "Pubblicato",
      planned: "Pianificato",
      writing: "In scrittura",
    },
    stateHelp: {
      approved: "Approvato e non ancora pubblicato",
      review: "Articolo scritto. In attesa della sua revisione.",
      warning: "Richiede la sua revisione prima della pubblicazione.",
      scheduled: "Approvato. La pubblicazione è programmata.",
      published: "Pubblicato sul suo sito.",
      planned: "Argomento pianificato. Non ancora scritto.",
      writing: "L’articolo è in fase di scrittura.",
    },
    dayTag: {
      approved: "{count} da pubblicare",
      review: "{count} da rivedere",
      warning: "{count} problema|{count} problemi",
      scheduled: "{count} programmato|{count} programmati",
      published: "{count} pubblicato|{count} pubblicati",
      planned: "{count} pianificato|{count} pianificati",
      writing: "{count} in scrittura",
    },
    all: "Tutti",

    eyebrow: "Il suo prossimo passo · Pubblicazione degli articoli",
    readyTitle: "{count} articolo è pronto per lei|{count} articoli sono pronti per lei",
    caughtUpTitle: "Non ha nulla in sospeso",
    bodyApproved: "Il suo articolo è stato scritto. Lo pubblichi direttamente sul suo sito.",
    bodyReview: "Il suo articolo è stato scritto. Lo riveda e lo pubblichi direttamente sul suo sito.",
    caughtUpBody: "Nessun articolo completato è in attesa di revisione o pubblicazione.",
    emptyNext: "I nuovi articoli completati appariranno qui.",
    todays: "Articolo di oggi",
    plannedOn: "Previsto per il {date}",
    searches: "{count} ricerche/mese",
    preview: "Anteprima",
    publishNow: "Pubblica ora",
    reviewPublish: "Rivedi e pubblica",
    inControl: "Il controllo resta suo. Gli articoli non vengono mai pubblicati prima della sua approvazione.",
    viewAll: "Vedi tutti gli articoli",

    progressEyebrow: "Rendimento dei contenuti",
    progressTitle: "Avanzamento delle pubblicazioni",
    viewPlan: "Vedi il piano",
    publishedArticles: "Articoli pubblicati",
    readyMetric: "Pronti per la revisione o la pubblicazione",
    progressSummary:
      "{published} su {total} articolo scritto pubblicato|{published} su {total} articoli scritti pubblicati",
    nextAction: "Prossima azione",
    nextActionReady: "Riveda i contenuti completati per iniziare a pubblicare.",
    nextActionScheduled: "I suoi articoli approvati sono programmati.",
    nextActionNone: "Continui a creare i suoi prossimi articoli.",
    reviewNext: "Rivedi il prossimo",

    nudgeTitleApproved:
      "{count} articolo è pronto per la pubblicazione|{count} articoli sono pronti per la pubblicazione",
    nudgeTitleReview: "{count} articolo è pronto per la revisione|{count} articoli sono pronti per la revisione",
    nudgeBodyApproved: "I suoi contenuti approvati la aspettano. Li pubblichi ora o veda gli altri articoli completati.",
    nudgeBodyReview: "I suoi contenuti sono stati scritti. Si prenda un momento per rivederli e pubblicarli.",
    nudgeCtaApproved: "Rivedi e pubblica",
    nudgeCtaReview: "Rivedi gli articoli",
    nudgeLater: "Ricordamelo domani",
    nudgeDismiss: "Chiudi promemoria",
    nudgeLabel: "Promemoria di pubblicazione",

    bannerTitle: "{count} articolo attende la sua prossima azione|{count} articoli attendono la sua prossima azione",
    bannerNone: "Nessun articolo in attesa di revisione o pubblicazione",
    bannerCounts: "{approved} da pubblicare · {review} da rivedere",
    bannerAttention: " · {count} da controllare",
    bannerHelp: "Scelga un articolo completato da rivedere o pubblicare.",
    queueCta: "Rivedi la coda di pubblicazione",
    viewArticles: "Vedi gli articoli",
    filterLabel: "Filtra per stato dell’articolo",
    filterReady: "Pronti",
    filterAllArticles: "Tutti gli articoli",
    today: "Oggi",
    dayArticles: "{count} articolo|{count} articoli",
    dayEmptyFiltered: "Nessun articolo corrisponde a questa data e a questo filtro.",
    reviewIssue: "Controlla il problema",
    viewSchedule: "Vedi la programmazione",
    viewArticle: "Vedi l’articolo",

    publishing: "Pubblicazione…",
    publishedToast: "Articolo pubblicato",
    publishedToastBody: "“{title}” è in viaggio verso il suo sito.",
    queuedToast: "Inviato al suo sito",
    queuedToastBody: "“{title}” comparirà sul suo sito al prossimo controllo.",
    publishFailed: "Non è stato possibile pubblicare l’articolo. Lo apra per vedere il motivo.",
  },
  de: {
    state: {
      approved: "Bereit zur Veröffentlichung",
      review: "Bereit zur Prüfung",
      warning: "Handlungsbedarf",
      scheduled: "Terminiert",
      published: "Veröffentlicht",
      planned: "Geplant",
      writing: "Wird geschrieben",
    },
    stateHelp: {
      approved: "Freigegeben, aber noch nicht veröffentlicht",
      review: "Artikel geschrieben. Wartet auf Ihre Prüfung.",
      warning: "Muss vor der Veröffentlichung von Ihnen geprüft werden.",
      scheduled: "Freigegeben. Die Veröffentlichung ist terminiert.",
      published: "Auf Ihrer Website veröffentlicht.",
      planned: "Thema geplant. Noch nicht geschrieben.",
      writing: "Der Artikel wird geschrieben.",
    },
    dayTag: {
      approved: "{count} zu veröffentlichen",
      review: "{count} zu prüfen",
      warning: "{count} Problem|{count} Probleme",
      scheduled: "{count} terminiert",
      published: "{count} veröffentlicht",
      planned: "{count} geplant",
      writing: "{count} in Arbeit",
    },
    all: "Alle",

    eyebrow: "Ihr nächster Schritt · Artikel veröffentlichen",
    readyTitle: "{count} Artikel ist für Sie bereit|{count} Artikel sind für Sie bereit",
    caughtUpTitle: "Alles erledigt",
    bodyApproved: "Ihr Artikel ist geschrieben. Veröffentlichen Sie ihn direkt auf Ihrer Website.",
    bodyReview: "Ihr Artikel ist geschrieben. Prüfen Sie ihn und veröffentlichen Sie ihn direkt auf Ihrer Website.",
    caughtUpBody: "Keine fertigen Artikel warten auf Prüfung oder Veröffentlichung.",
    emptyNext: "Neue fertige Artikel erscheinen hier.",
    todays: "Heutiger Artikel",
    plannedOn: "Geplant für den {date}",
    searches: "{count} Suchanfragen/Monat",
    preview: "Vorschau",
    publishNow: "Jetzt veröffentlichen",
    reviewPublish: "Prüfen & veröffentlichen",
    inControl: "Sie behalten die Kontrolle. Artikel werden nie ohne Ihre Freigabe veröffentlicht.",
    viewAll: "Alle Artikel ansehen",

    progressEyebrow: "Content-Performance",
    progressTitle: "Veröffentlichungsfortschritt",
    viewPlan: "Plan ansehen",
    publishedArticles: "Veröffentlichte Artikel",
    readyMetric: "Bereit zur Prüfung oder Veröffentlichung",
    progressSummary:
      "{published} von {total} geschriebenen Artikel veröffentlicht|{published} von {total} geschriebenen Artikeln veröffentlicht",
    nextAction: "Nächster Schritt",
    nextActionReady: "Prüfen Sie fertige Inhalte, um mit der Veröffentlichung zu beginnen.",
    nextActionScheduled: "Ihre freigegebenen Artikel sind terminiert.",
    nextActionNone: "Erstellen Sie weiter Ihre nächsten Artikel.",
    reviewNext: "Nächsten prüfen",

    nudgeTitleApproved:
      "{count} Artikel ist bereit zur Veröffentlichung|{count} Artikel sind bereit zur Veröffentlichung",
    nudgeTitleReview: "{count} Artikel ist bereit zur Prüfung|{count} Artikel sind bereit zur Prüfung",
    nudgeBodyApproved:
      "Ihre freigegebenen Inhalte warten. Veröffentlichen Sie sie jetzt oder sehen Sie sich Ihre anderen fertigen Artikel an.",
    nudgeBodyReview:
      "Ihre Inhalte sind geschrieben. Nehmen Sie sich einen Moment Zeit, um sie zu prüfen und zu veröffentlichen.",
    nudgeCtaApproved: "Prüfen & veröffentlichen",
    nudgeCtaReview: "Artikel prüfen",
    nudgeLater: "Morgen erinnern",
    nudgeDismiss: "Erinnerung schließen",
    nudgeLabel: "Veröffentlichungserinnerung",

    bannerTitle: "{count} Artikel wartet auf Ihren nächsten Schritt|{count} Artikel warten auf Ihren nächsten Schritt",
    bannerNone: "Keine Artikel warten auf Prüfung oder Veröffentlichung",
    bannerCounts: "{approved} zu veröffentlichen · {review} zu prüfen",
    bannerAttention: " · {count} mit Handlungsbedarf",
    bannerHelp: "Wählen Sie einen fertigen Artikel zum Prüfen oder Veröffentlichen.",
    queueCta: "Veröffentlichungsliste prüfen",
    viewArticles: "Artikel ansehen",
    filterLabel: "Nach Artikelstatus filtern",
    filterReady: "Bereit",
    filterAllArticles: "Alle Artikel",
    today: "Heute",
    dayArticles: "{count} Artikel|{count} Artikel",
    dayEmptyFiltered: "Keine Artikel für dieses Datum und diesen Filter.",
    reviewIssue: "Problem prüfen",
    viewSchedule: "Zeitplan ansehen",
    viewArticle: "Artikel öffnen",

    publishing: "Wird veröffentlicht…",
    publishedToast: "Artikel veröffentlicht",
    publishedToastBody: "“{title}” ist auf dem Weg zu Ihrer Website.",
    queuedToast: "An Ihre Website gesendet",
    queuedToastBody: "“{title}” erscheint bei der nächsten Abfrage auf Ihrer Website.",
    publishFailed: "Der Artikel konnte nicht veröffentlicht werden. Öffnen Sie ihn, um den Grund zu sehen.",
  },
  ro: {
    state: {
      approved: "Gata de publicare",
      review: "Gata de revizuire",
      warning: "Necesită atenție",
      scheduled: "Programat",
      published: "Publicat",
      planned: "Planificat",
      writing: "În redactare",
    },
    stateHelp: {
      approved: "Aprobat și încă nepublicat",
      review: "Articol scris. Așteaptă revizuirea dumneavoastră.",
      warning: "Necesită revizuirea dumneavoastră înainte de publicare.",
      scheduled: "Aprobat. Publicarea este programată.",
      published: "Publicat pe site-ul dumneavoastră.",
      planned: "Subiect planificat. Încă nescris.",
      writing: "Articolul este în curs de redactare.",
    },
    dayTag: {
      approved: "{count} de publicat",
      review: "{count} de revizuit",
      warning: "{count} problemă|{count} probleme|{count} de probleme",
      scheduled: "{count} programat|{count} programate|{count} de programate",
      published: "{count} publicat|{count} publicate|{count} de publicate",
      planned: "{count} planificat|{count} planificate|{count} de planificate",
      writing: "{count} în redactare",
    },
    all: "Toate",

    eyebrow: "Următorul pas · Publicarea articolelor",
    readyTitle:
      "{count} articol este gata pentru dumneavoastră|{count} articole sunt gata pentru dumneavoastră|{count} de articole sunt gata pentru dumneavoastră",
    caughtUpTitle: "Sunteți la zi",
    bodyApproved: "Articolul dumneavoastră a fost scris. Publicați-l direct pe site.",
    bodyReview: "Articolul dumneavoastră a fost scris. Revizuiți-l și publicați-l direct pe site.",
    caughtUpBody: "Niciun articol finalizat nu așteaptă revizuire sau publicare.",
    emptyNext: "Articolele noi finalizate vor apărea aici.",
    todays: "Articolul de azi",
    plannedOn: "Planificat pe {date}",
    searches: "{count} căutări/lună",
    preview: "Previzualizare",
    publishNow: "Publicați acum",
    reviewPublish: "Revizuiți și publicați",
    inControl: "Controlul rămâne la dumneavoastră. Articolele nu sunt publicate niciodată înainte de aprobarea dumneavoastră.",
    viewAll: "Vedeți toate articolele",

    progressEyebrow: "Performanța conținutului",
    progressTitle: "Progresul publicării",
    viewPlan: "Vedeți planul",
    publishedArticles: "Articole publicate",
    readyMetric: "Gata de revizuire sau publicare",
    progressSummary:
      "{published} din {total} articol scris publicat|{published} din {total} articole scrise publicate|{published} din {total} de articole scrise publicate",
    nextAction: "Următoarea acțiune",
    nextActionReady: "Revizuiți conținutul finalizat pentru a începe publicarea.",
    nextActionScheduled: "Articolele aprobate sunt programate.",
    nextActionNone: "Continuați să creați următoarele articole.",
    reviewNext: "Revizuiți următorul",

    nudgeTitleApproved:
      "{count} articol este gata de publicare|{count} articole sunt gata de publicare|{count} de articole sunt gata de publicare",
    nudgeTitleReview:
      "{count} articol este gata de revizuire|{count} articole sunt gata de revizuire|{count} de articole sunt gata de revizuire",
    nudgeBodyApproved: "Conținutul aprobat vă așteaptă. Publicați-l acum sau vedeți celelalte articole finalizate.",
    nudgeBodyReview: "Conținutul este scris. Acordați-vă un moment să îl revizuiți și să îl publicați.",
    nudgeCtaApproved: "Revizuiți și publicați",
    nudgeCtaReview: "Revizuiți articolele",
    nudgeLater: "Amintiți-mi mâine",
    nudgeDismiss: "Închideți mementoul",
    nudgeLabel: "Memento de publicare",

    bannerTitle:
      "{count} articol așteaptă următoarea acțiune|{count} articole așteaptă următoarea acțiune|{count} de articole așteaptă următoarea acțiune",
    bannerNone: "Niciun articol nu așteaptă revizuire sau publicare",
    bannerCounts: "{approved} de publicat · {review} de revizuit",
    bannerAttention: " · {count} necesită atenție",
    bannerHelp: "Alegeți un articol finalizat pentru revizuire sau publicare.",
    queueCta: "Revizuiți coada de publicare",
    viewArticles: "Vedeți articolele",
    filterLabel: "Filtrați după starea articolului",
    filterReady: "Gata",
    filterAllArticles: "Toate articolele",
    today: "Astăzi",
    dayArticles: "{count} articol|{count} articole|{count} de articole",
    dayEmptyFiltered: "Niciun articol nu corespunde acestei date și acestui filtru.",
    reviewIssue: "Verificați problema",
    viewSchedule: "Vedeți programarea",
    viewArticle: "Vedeți articolul",

    publishing: "Se publică…",
    publishedToast: "Articol publicat",
    publishedToastBody: "„{title}” este în drum spre site-ul dumneavoastră.",
    queuedToast: "Trimis pe site-ul dumneavoastră",
    queuedToastBody: "„{title}” va apărea pe site-ul dumneavoastră la următoarea verificare.",
    publishFailed: "Articolul nu a putut fi publicat. Deschideți-l pentru a vedea motivul.",
  },
};
