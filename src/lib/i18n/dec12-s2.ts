import type { Locale } from "@/lib/i18n/config";

/**
 * The 12 Dec ticket, stream S2 (the Free 3-article flow and the Planned
 * Articles redesign, repget-planned-articles-v3.html), in the six languages,
 * formal address as everywhere in the app (usted / vous / Lei / Sie /
 * dumneavoastră). `{placeholders}` are filled by format().
 *
 * - flow:   a Free refusal a server returns (English on the wire; the screen
 *           swaps it for the reader's language, lib/plans/free-plan.ts).
 * - page:   Planned Articles (content/planned-articles.tsx).
 * - dialog: the upgrade dialog, and the top bar's button that opens it.
 * - notice: the dashboard notice; bell: the notification bell.
 * - email:  the flow's two lifecycle emails, merged into LIFECYCLE_COPY.
 */

export type Dec12S2Copy = {
  flow: { waiting: string; tomorrow: string; usedUp: string };
  page: {
    eyebrow: string;
    title: string;
    subtitle: string;
    readyOne: string;
    readyMany: string;
    plannedNext: string;
    upToDate: string;
    subReady: string;
    subPlanned: string;
    subDone: string;
    subWaiting: string;
    /** Nothing waits on the customer: their article is still with the RepGet team (managed review). */
    subTeam: string;
    subTomorrow: string;
    subUsedUp: string;
    reviewPublish: string;
    writeArticle: string;
    unlockMore: string;
    quotaTitle: string;
    allocated: string;
    quotaAria: string;
    quotaSummary: string;
    metricPublished: string;
    metricReady: string;
    metricPlanned: string;
    viewsLabel: string;
    tabCalendar: string;
    tabList: string;
    tabUpcoming: string;
    tabMonth: string;
    research: string;
    calSub: string;
    calendarAria: string;
    previousMonth: string;
    nextMonth: string;
    previousWeek: string;
    nextWeek: string;
    today: string;
    labels: { published: string; ready: string; planned: string; locked: string };
    chips: { published: string; ready: string; planned: string; locked: string };
    slot: string;
    moreOnDay: string;
    queueTitle: string;
    queueAria: string;
    queueSubFree: string;
    queueSubPaid: string;
    tagFree: string;
    tagPaid: string;
    emptyTitle: string;
    emptyBody: string;
    backToday: string;
    dayToday: string;
    dayTomorrow: string;
    dayYesterday: string;
    viewArticle: string;
    writeNow: string;
    heldWaiting: string;
    heldTomorrow: string;
    comingUp: string;
    additional: string;
    /** One topic; `additionalMany` where the language has a third form (Romanian 20+: "de"). Chosen by countForm(). */
    additionalOne: string;
    additionalMany?: string;
    seeAll: string;
    showFewer: string;
    unlockAria: string;
    moreActions: string;
  };
  dialog: {
    eyebrow: string;
    title: string;
    intro: string;
    topicMeta: string;
    plannedForYou: string;
    additional: string;
    /** One topic; `additionalMany` where the language has a third form (Romanian 20+: "de"). Chosen by countForm(). */
    additionalOne: string;
    additionalMany?: string;
    benefits: [string, string, string];
    cta: string;
    dismiss: string;
    close: string;
    headerFull: string;
    headerShort: string;
    headerAria: string;
  };
  notice: {
    waitingTitle: string;
    waitingBody: string;
    waitingCta: string;
    tomorrowTitle: string;
    tomorrowBody: string;
    lockedTitle: string;
    lockedBody: string;
    lockedCta: string;
  };
  bell: { waitingTitle: string; waitingBody: string; lockedTitle: string; lockedBody: string };
};

export type FreeFlowEmailCopy = {
  /** Essential: the article is ready and nothing more is written until it is live (days 0, 1, 3, 7). */
  free_flow_ready: {
    subject0: string;
    subject1: string;
    subject3: string;
    subject7: string;
    heading: string;
    preheader: string;
    body: string;
    how: string;
    paste: string;
    next: string;
    button: string;
  };
  /** Tips and reports: after the free articles, the next planned topic and how to unlock it. */
  free_flow_unlock: { subject: string; heading: string; preheader: string; body: string; more: string; plan: string; button: string };
};

const en: Dec12S2Copy = {
  flow: {
    waiting: "Publish your waiting article first. On Free, your next article is written the day after the last one is live on your website. Already published? Paste its link on the article page.",
    tomorrow: "Your last article went live today. On Free, the next one is written tomorrow.",
    usedUp: "Your free articles are all written. Unlock a plan to keep publishing from your content plan.",
  },
  page: {
    eyebrow: "Content & SEO",
    title: "Planned Articles",
    subtitle: "Your next publishing steps, all in one place.",
    readyOne: "Your next article is ready.",
    readyMany: "{count} articles ready to publish.",
    plannedNext: "Your next article is planned.",
    upToDate: "You’re up to date.",
    subReady: "Review it and publish when you’re ready.",
    subPlanned: "Write your next article whenever you’re ready.",
    subDone: "All available articles have been published.",
    subWaiting: "Publish it on your website: your next free article is written the day after it is live.",
    subTeam: "The RepGet team is preparing your article. Once it is ready, publish it on your website: your next free article is written the day after it is live.",
    subTomorrow: "Your last article is live. Your next free article is written tomorrow.",
    subUsedUp: "Your free articles are written. Unlock more to keep publishing from your plan.",
    reviewPublish: "Review & publish",
    writeArticle: "Write article",
    unlockMore: "Unlock more",
    quotaTitle: "Free publishing slots",
    allocated: "allocated",
    quotaAria: "{used} of {total} free article slots are allocated",
    quotaSummary: "{published} published · {ready} ready · {planned} planned",
    metricPublished: "Published",
    metricReady: "Ready to publish",
    metricPlanned: "Planned",
    viewsLabel: "Schedule view",
    tabCalendar: "Calendar",
    tabList: "List view",
    tabUpcoming: "Upcoming",
    tabMonth: "Month",
    research: "Research before writing enabled",
    calSub: "Your publishing schedule",
    calendarAria: "Monthly publishing calendar",
    previousMonth: "Previous month",
    nextMonth: "Next month",
    previousWeek: "Previous week",
    nextWeek: "Next week",
    today: "Today",
    labels: { published: "Published", ready: "Ready to publish", planned: "Planned", locked: "Locked" },
    chips: { published: "Published", ready: "Ready", planned: "Planned", locked: "Locked" },
    slot: "Publishing slot",
    moreOnDay: "+{count} more",
    queueTitle: "Publishing queue",
    queueAria: "Publishing timeline",
    queueSubFree: "Your included articles, followed by locked slots",
    queueSubPaid: "Your full editorial schedule",
    tagFree: "{count} free slots",
    tagPaid: "{count} articles",
    emptyTitle: "Nothing planned this month",
    emptyBody: "Go back to this month to see your publishing queue.",
    backToday: "Back to today",
    dayToday: "Today",
    dayTomorrow: "Tomorrow",
    dayYesterday: "Yesterday",
    viewArticle: "View article",
    writeNow: "Write now",
    heldWaiting: "Written once your last article is live on your website.",
    heldTomorrow: "Written tomorrow, the day after your last article went live.",
    comingUp: "Coming up next",
    additional: "{count} additional topics",
    additionalOne: "{count} additional topic",
    seeAll: "See all {count} planned topics",
    showFewer: "Show fewer locked articles",
    unlockAria: "Unlock article: {title}",
    moreActions: "More actions",
  },
  dialog: {
    eyebrow: "Publishing access",
    title: "Your next article is waiting.",
    intro: "Your {count} free publishing slots are allocated. Upgrade to keep publishing from your content plan.",
    topicMeta: "{date} · Planned article",
    plannedForYou: "Already planned for you",
    additional: "{count} additional article topics",
    additionalOne: "{count} additional article topic",
    benefits: ["More monthly publishing slots", "Continue with your existing content plan", "Keep access to your existing articles"],
    cta: "Unlock more articles",
    dismiss: "Maybe later",
    close: "Close dialog",
    headerFull: "Unlock the full power",
    headerShort: "Unlock",
    headerAria: "Unlock the full power of RepGet",
  },
  notice: {
    waitingTitle: "Your article is ready to publish",
    waitingBody: "Publish “{title}” on your website. Your next free article is written the day after we find it live. Already published? Paste its link on the article page.",
    waitingCta: "Open the article",
    tomorrowTitle: "Your next article comes tomorrow",
    tomorrowBody: "“{title}” is live, well done. Your next free article is written tomorrow.",
    lockedTitle: "Tomorrow’s article: {title}",
    lockedBody: "Your free articles are written. Unlock to publish this one and the rest of your content plan.",
    lockedCta: "Unlock to publish",
  },
  bell: {
    waitingTitle: "Ready to publish: {title}",
    waitingBody: "Publish it on your website to get your next free article. Already published? Paste its link on the article page.",
    lockedTitle: "Tomorrow’s article: {title}. Unlock to publish",
    lockedBody: "Your content plan continues. A plan unlocks publishing.",
  },
};

const es: Dec12S2Copy = {
  flow: {
    waiting: "Publique primero su artículo en espera. Con Free, el siguiente artículo se escribe el día después de que el anterior esté publicado en su web. ¿Ya lo ha publicado? Pegue su enlace en la página del artículo.",
    tomorrow: "Su último artículo se publicó hoy. Con Free, el siguiente se escribe mañana.",
    usedUp: "Ya se han escrito todos sus artículos gratuitos. Active un plan para seguir publicando su plan de contenidos.",
  },
  page: {
    eyebrow: "Contenido y SEO",
    title: "Artículos planificados",
    subtitle: "Sus próximos pasos de publicación, en un solo lugar.",
    readyOne: "Su próximo artículo está listo.",
    readyMany: "{count} artículos listos para publicar.",
    plannedNext: "Su próximo artículo está planificado.",
    upToDate: "Está al día.",
    subReady: "Revíselo y publíquelo cuando quiera.",
    subPlanned: "Escriba su próximo artículo cuando quiera.",
    subDone: "Se han publicado todos los artículos disponibles.",
    subWaiting: "Publíquelo en su web: su próximo artículo gratuito se escribe el día después de que esté publicado.",
    subTeam: "El equipo de RepGet está preparando su artículo. Cuando esté listo, publíquelo en su web: su próximo artículo gratuito se escribe el día después de que esté publicado.",
    subTomorrow: "Su último artículo está publicado. Su próximo artículo gratuito se escribe mañana.",
    subUsedUp: "Sus artículos gratuitos ya están escritos. Desbloquee más para seguir publicando su plan.",
    reviewPublish: "Revisar y publicar",
    writeArticle: "Escribir artículo",
    unlockMore: "Desbloquear más",
    quotaTitle: "Espacios de publicación gratuitos",
    allocated: "asignados",
    quotaAria: "{used} de {total} espacios de artículos gratuitos asignados",
    quotaSummary: "{published} publicados · {ready} listos · {planned} planificados",
    metricPublished: "Publicados",
    metricReady: "Listos para publicar",
    metricPlanned: "Planificados",
    viewsLabel: "Vista del calendario",
    tabCalendar: "Calendario",
    tabList: "Lista",
    tabUpcoming: "Próximos",
    tabMonth: "Mes",
    research: "Investigación antes de escribir activada",
    calSub: "Su calendario de publicación",
    calendarAria: "Calendario mensual de publicación",
    previousMonth: "Mes anterior",
    nextMonth: "Mes siguiente",
    previousWeek: "Semana anterior",
    nextWeek: "Semana siguiente",
    today: "Hoy",
    labels: { published: "Publicado", ready: "Listo para publicar", planned: "Planificado", locked: "Bloqueado" },
    chips: { published: "Publicado", ready: "Listo", planned: "Planificado", locked: "Bloqueado" },
    slot: "Espacio de publicación",
    moreOnDay: "+{count} más",
    queueTitle: "Cola de publicación",
    queueAria: "Cronología de publicación",
    queueSubFree: "Sus artículos incluidos, seguidos de los espacios bloqueados",
    queueSubPaid: "Su calendario editorial completo",
    tagFree: "{count} espacios gratuitos",
    tagPaid: "{count} artículos",
    emptyTitle: "No hay nada planificado este mes",
    emptyBody: "Vuelva a este mes para ver su cola de publicación.",
    backToday: "Volver a hoy",
    dayToday: "Hoy",
    dayTomorrow: "Mañana",
    dayYesterday: "Ayer",
    viewArticle: "Ver artículo",
    writeNow: "Escribir ahora",
    heldWaiting: "Se escribe cuando su último artículo esté publicado en su web.",
    heldTomorrow: "Se escribe mañana, el día después de publicarse su último artículo.",
    comingUp: "Lo próximo",
    additional: "{count} temas más",
    additionalOne: "{count} tema más",
    seeAll: "Ver los {count} temas planificados",
    showFewer: "Mostrar menos artículos bloqueados",
    unlockAria: "Desbloquear artículo: {title}",
    moreActions: "Más acciones",
  },
  dialog: {
    eyebrow: "Acceso a la publicación",
    title: "Su próximo artículo le espera.",
    intro: "Sus {count} espacios de publicación gratuitos están asignados. Mejore su plan para seguir publicando su plan de contenidos.",
    topicMeta: "{date} · Artículo planificado",
    plannedForYou: "Ya planificado para usted",
    additional: "{count} temas de artículos más",
    additionalOne: "{count} tema de artículo más",
    benefits: ["Más espacios de publicación al mes", "Continúe con su plan de contenidos actual", "Conserve el acceso a sus artículos"],
    cta: "Desbloquear más artículos",
    dismiss: "Quizás más tarde",
    close: "Cerrar el diálogo",
    headerFull: "Desbloquee todo el potencial",
    headerShort: "Desbloquear",
    headerAria: "Desbloquee todo el potencial de RepGet",
  },
  notice: {
    waitingTitle: "Su artículo está listo para publicar",
    waitingBody: "Publique «{title}» en su web. Su próximo artículo gratuito se escribe el día después de que lo encontremos publicado. ¿Ya lo ha publicado? Pegue su enlace en la página del artículo.",
    waitingCta: "Abrir el artículo",
    tomorrowTitle: "Su próximo artículo llega mañana",
    tomorrowBody: "«{title}» está publicado, enhorabuena. Su próximo artículo gratuito se escribe mañana.",
    lockedTitle: "Artículo de mañana: {title}",
    lockedBody: "Sus artículos gratuitos ya están escritos. Desbloquee para publicar este y el resto de su plan de contenidos.",
    lockedCta: "Desbloquear para publicar",
  },
  bell: {
    waitingTitle: "Listo para publicar: {title}",
    waitingBody: "Publíquelo en su web para recibir su próximo artículo gratuito. ¿Ya lo ha publicado? Pegue su enlace en la página del artículo.",
    lockedTitle: "Artículo de mañana: {title}. Desbloquee para publicar",
    lockedBody: "Su plan de contenidos continúa. Un plan desbloquea la publicación.",
  },
};

const fr: Dec12S2Copy = {
  flow: {
    waiting: "Publiez d'abord votre article en attente. Avec Free, l'article suivant est rédigé le lendemain de la mise en ligne du précédent sur votre site. Déjà publié ? Collez son lien sur la page de l'article.",
    tomorrow: "Votre dernier article est en ligne depuis aujourd'hui. Avec Free, le suivant est rédigé demain.",
    usedUp: "Tous vos articles gratuits sont rédigés. Choisissez un forfait pour continuer à publier votre plan de contenu.",
  },
  page: {
    eyebrow: "Contenu et SEO",
    title: "Articles planifiés",
    subtitle: "Vos prochaines étapes de publication, au même endroit.",
    readyOne: "Votre prochain article est prêt.",
    readyMany: "{count} articles prêts à publier.",
    plannedNext: "Votre prochain article est planifié.",
    upToDate: "Vous êtes à jour.",
    subReady: "Relisez-le et publiez-le quand vous le souhaitez.",
    subPlanned: "Rédigez votre prochain article quand vous le souhaitez.",
    subDone: "Tous les articles disponibles ont été publiés.",
    subWaiting: "Publiez-le sur votre site : votre prochain article gratuit est rédigé le lendemain de sa mise en ligne.",
    subTeam: "L’équipe RepGet prépare votre article. Une fois prêt, publiez-le sur votre site : votre prochain article gratuit est rédigé le lendemain de sa mise en ligne.",
    subTomorrow: "Votre dernier article est en ligne. Votre prochain article gratuit est rédigé demain.",
    subUsedUp: "Vos articles gratuits sont rédigés. Débloquez-en plus pour continuer à publier votre plan.",
    reviewPublish: "Relire et publier",
    writeArticle: "Rédiger l'article",
    unlockMore: "Débloquer plus",
    quotaTitle: "Créneaux de publication gratuits",
    allocated: "attribués",
    quotaAria: "{used} créneaux d'articles gratuits sur {total} sont attribués",
    quotaSummary: "{published} publiés · {ready} prêts · {planned} planifiés",
    metricPublished: "Publiés",
    metricReady: "Prêts à publier",
    metricPlanned: "Planifiés",
    viewsLabel: "Vue du planning",
    tabCalendar: "Calendrier",
    tabList: "Liste",
    tabUpcoming: "À venir",
    tabMonth: "Mois",
    research: "Recherche avant rédaction activée",
    calSub: "Votre calendrier de publication",
    calendarAria: "Calendrier mensuel de publication",
    previousMonth: "Mois précédent",
    nextMonth: "Mois suivant",
    previousWeek: "Semaine précédente",
    nextWeek: "Semaine suivante",
    today: "Aujourd'hui",
    labels: { published: "Publié", ready: "Prêt à publier", planned: "Planifié", locked: "Verrouillé" },
    chips: { published: "Publié", ready: "Prêt", planned: "Planifié", locked: "Verrouillé" },
    slot: "Créneau de publication",
    moreOnDay: "+{count} de plus",
    queueTitle: "File de publication",
    queueAria: "Chronologie de publication",
    queueSubFree: "Vos articles inclus, suivis des créneaux verrouillés",
    queueSubPaid: "Votre calendrier éditorial complet",
    tagFree: "{count} créneaux gratuits",
    tagPaid: "{count} articles",
    emptyTitle: "Rien de planifié ce mois-ci",
    emptyBody: "Revenez à ce mois-ci pour voir votre file de publication.",
    backToday: "Revenir à aujourd'hui",
    dayToday: "Aujourd'hui",
    dayTomorrow: "Demain",
    dayYesterday: "Hier",
    viewArticle: "Voir l'article",
    writeNow: "Rédiger maintenant",
    heldWaiting: "Rédigé dès que votre dernier article est en ligne sur votre site.",
    heldTomorrow: "Rédigé demain, le lendemain de la mise en ligne de votre dernier article.",
    comingUp: "Prochainement",
    additional: "{count} sujets supplémentaires",
    additionalOne: "{count} sujet supplémentaire",
    seeAll: "Voir les {count} sujets planifiés",
    showFewer: "Afficher moins d'articles verrouillés",
    unlockAria: "Débloquer l'article : {title}",
    moreActions: "Plus d'actions",
  },
  dialog: {
    eyebrow: "Accès à la publication",
    title: "Votre prochain article vous attend.",
    intro: "Vos {count} créneaux de publication gratuits sont attribués. Passez à un forfait pour continuer à publier votre plan de contenu.",
    topicMeta: "{date} · Article planifié",
    plannedForYou: "Déjà planifié pour vous",
    additional: "{count} sujets d'articles supplémentaires",
    additionalOne: "{count} sujet d'article supplémentaire",
    benefits: ["Plus de créneaux de publication chaque mois", "Poursuivez votre plan de contenu actuel", "Gardez l'accès à vos articles"],
    cta: "Débloquer plus d'articles",
    dismiss: "Plus tard",
    close: "Fermer la fenêtre",
    headerFull: "Libérez toute la puissance",
    headerShort: "Débloquer",
    headerAria: "Libérez toute la puissance de RepGet",
  },
  notice: {
    waitingTitle: "Votre article est prêt à publier",
    waitingBody: "Publiez « {title} » sur votre site. Votre prochain article gratuit est rédigé le lendemain du jour où nous le trouvons en ligne. Déjà publié ? Collez son lien sur la page de l'article.",
    waitingCta: "Ouvrir l'article",
    tomorrowTitle: "Votre prochain article arrive demain",
    tomorrowBody: "« {title} » est en ligne, bravo. Votre prochain article gratuit est rédigé demain.",
    lockedTitle: "L'article de demain : {title}",
    lockedBody: "Vos articles gratuits sont rédigés. Débloquez pour publier celui-ci et le reste de votre plan de contenu.",
    lockedCta: "Débloquer pour publier",
  },
  bell: {
    waitingTitle: "Prêt à publier : {title}",
    waitingBody: "Publiez-le sur votre site pour recevoir votre prochain article gratuit. Déjà publié ? Collez son lien sur la page de l'article.",
    lockedTitle: "L'article de demain : {title}. Débloquez pour publier",
    lockedBody: "Votre plan de contenu continue. Un forfait débloque la publication.",
  },
};

const it: Dec12S2Copy = {
  flow: {
    waiting: "Pubblichi prima l'articolo in attesa. Con il piano Free, l'articolo successivo viene scritto il giorno dopo che il precedente è online sul suo sito. L'ha già pubblicato? Incolli il link nella pagina dell'articolo.",
    tomorrow: "Il suo ultimo articolo è andato online oggi. Con il piano Free, il prossimo viene scritto domani.",
    usedUp: "I suoi articoli gratuiti sono stati tutti scritti. Attivi un piano per continuare a pubblicare il suo piano editoriale.",
  },
  page: {
    eyebrow: "Contenuti e SEO",
    title: "Articoli pianificati",
    subtitle: "I suoi prossimi passi di pubblicazione, in un unico posto.",
    readyOne: "Il suo prossimo articolo è pronto.",
    readyMany: "{count} articoli pronti da pubblicare.",
    plannedNext: "Il suo prossimo articolo è pianificato.",
    upToDate: "È tutto aggiornato.",
    subReady: "Lo rilegga e lo pubblichi quando vuole.",
    subPlanned: "Scriva il prossimo articolo quando vuole.",
    subDone: "Tutti gli articoli disponibili sono stati pubblicati.",
    subWaiting: "Lo pubblichi sul suo sito: il prossimo articolo gratuito viene scritto il giorno dopo che è online.",
    subTeam: "Il team RepGet sta preparando il suo articolo. Quando è pronto, lo pubblichi sul suo sito: il prossimo articolo gratuito viene scritto il giorno dopo che è online.",
    subTomorrow: "Il suo ultimo articolo è online. Il prossimo articolo gratuito viene scritto domani.",
    subUsedUp: "I suoi articoli gratuiti sono stati scritti. Ne sblocchi altri per continuare a pubblicare il suo piano.",
    reviewPublish: "Rivedi e pubblica",
    writeArticle: "Scrivi articolo",
    unlockMore: "Sblocca di più",
    quotaTitle: "Spazi di pubblicazione gratuiti",
    allocated: "assegnati",
    quotaAria: "{used} spazi per articoli gratuiti su {total} sono assegnati",
    quotaSummary: "{published} pubblicati · {ready} pronti · {planned} pianificati",
    metricPublished: "Pubblicati",
    metricReady: "Pronti da pubblicare",
    metricPlanned: "Pianificati",
    viewsLabel: "Vista del calendario",
    tabCalendar: "Calendario",
    tabList: "Elenco",
    tabUpcoming: "In arrivo",
    tabMonth: "Mese",
    research: "Ricerca prima della scrittura attiva",
    calSub: "Il suo calendario di pubblicazione",
    calendarAria: "Calendario mensile di pubblicazione",
    previousMonth: "Mese precedente",
    nextMonth: "Mese successivo",
    previousWeek: "Settimana precedente",
    nextWeek: "Settimana successiva",
    today: "Oggi",
    labels: { published: "Pubblicato", ready: "Pronto da pubblicare", planned: "Pianificato", locked: "Bloccato" },
    chips: { published: "Pubblicato", ready: "Pronto", planned: "Pianificato", locked: "Bloccato" },
    slot: "Spazio di pubblicazione",
    moreOnDay: "+{count} altri",
    queueTitle: "Coda di pubblicazione",
    queueAria: "Cronologia di pubblicazione",
    queueSubFree: "I suoi articoli inclusi, seguiti dagli spazi bloccati",
    queueSubPaid: "Il suo calendario editoriale completo",
    tagFree: "{count} spazi gratuiti",
    tagPaid: "{count} articoli",
    emptyTitle: "Nulla di pianificato questo mese",
    emptyBody: "Torni a questo mese per vedere la sua coda di pubblicazione.",
    backToday: "Torna a oggi",
    dayToday: "Oggi",
    dayTomorrow: "Domani",
    dayYesterday: "Ieri",
    viewArticle: "Vedi articolo",
    writeNow: "Scrivi ora",
    heldWaiting: "Viene scritto quando il suo ultimo articolo è online sul suo sito.",
    heldTomorrow: "Viene scritto domani, il giorno dopo che il suo ultimo articolo è andato online.",
    comingUp: "Prossimamente",
    additional: "{count} argomenti in più",
    additionalOne: "{count} argomento in più",
    seeAll: "Vedi tutti i {count} argomenti pianificati",
    showFewer: "Mostra meno articoli bloccati",
    unlockAria: "Sblocca l'articolo: {title}",
    moreActions: "Altre azioni",
  },
  dialog: {
    eyebrow: "Accesso alla pubblicazione",
    title: "Il suo prossimo articolo la aspetta.",
    intro: "I suoi {count} spazi di pubblicazione gratuiti sono assegnati. Passi a un piano per continuare a pubblicare il suo piano editoriale.",
    topicMeta: "{date} · Articolo pianificato",
    plannedForYou: "Già pianificato per lei",
    additional: "{count} argomenti di articoli in più",
    additionalOne: "{count} argomento di articolo in più",
    benefits: ["Più spazi di pubblicazione al mese", "Continui con il suo piano editoriale attuale", "Mantenga l'accesso ai suoi articoli"],
    cta: "Sblocca più articoli",
    dismiss: "Forse più tardi",
    close: "Chiudi la finestra",
    headerFull: "Sblocchi tutto il potenziale",
    headerShort: "Sblocca",
    headerAria: "Sblocchi tutto il potenziale di RepGet",
  },
  notice: {
    waitingTitle: "Il suo articolo è pronto da pubblicare",
    waitingBody: "Pubblichi «{title}» sul suo sito. Il prossimo articolo gratuito viene scritto il giorno dopo che lo troviamo online. L'ha già pubblicato? Incolli il link nella pagina dell'articolo.",
    waitingCta: "Apri l'articolo",
    tomorrowTitle: "Il suo prossimo articolo arriva domani",
    tomorrowBody: "«{title}» è online, complimenti. Il prossimo articolo gratuito viene scritto domani.",
    lockedTitle: "L'articolo di domani: {title}",
    lockedBody: "I suoi articoli gratuiti sono stati scritti. Sblocchi per pubblicare questo e il resto del suo piano editoriale.",
    lockedCta: "Sblocca per pubblicare",
  },
  bell: {
    waitingTitle: "Pronto da pubblicare: {title}",
    waitingBody: "Lo pubblichi sul suo sito per ricevere il prossimo articolo gratuito. L'ha già pubblicato? Incolli il link nella pagina dell'articolo.",
    lockedTitle: "L'articolo di domani: {title}. Sblocchi per pubblicare",
    lockedBody: "Il suo piano editoriale continua. Un piano sblocca la pubblicazione.",
  },
};

const de: Dec12S2Copy = {
  flow: {
    waiting: "Veröffentlichen Sie zuerst Ihren wartenden Artikel. Im Free-Plan wird der nächste Artikel am Tag, nachdem der vorherige auf Ihrer Website live ist, geschrieben. Schon veröffentlicht? Fügen Sie den Link auf der Seite des Artikels ein.",
    tomorrow: "Ihr letzter Artikel ist heute live gegangen. Im Free-Plan wird der nächste morgen geschrieben.",
    usedUp: "Ihre kostenlosen Artikel sind alle geschrieben. Wählen Sie einen Tarif, um Ihren Inhaltsplan weiter zu veröffentlichen.",
  },
  page: {
    eyebrow: "Inhalte & SEO",
    title: "Geplante Artikel",
    subtitle: "Ihre nächsten Veröffentlichungsschritte an einem Ort.",
    readyOne: "Ihr nächster Artikel ist fertig.",
    readyMany: "{count} Artikel bereit zur Veröffentlichung.",
    plannedNext: "Ihr nächster Artikel ist geplant.",
    upToDate: "Sie sind auf dem neuesten Stand.",
    subReady: "Prüfen Sie ihn und veröffentlichen Sie ihn, wann Sie möchten.",
    subPlanned: "Schreiben Sie Ihren nächsten Artikel, wann Sie möchten.",
    subDone: "Alle verfügbaren Artikel wurden veröffentlicht.",
    subWaiting: "Veröffentlichen Sie ihn auf Ihrer Website: Ihr nächster kostenloser Artikel wird am Tag nach dem Livegang geschrieben.",
    subTeam: "Das RepGet-Team bereitet Ihren Artikel vor. Sobald er fertig ist, veröffentlichen Sie ihn auf Ihrer Website: Ihr nächster kostenloser Artikel wird am Tag nach dem Livegang geschrieben.",
    subTomorrow: "Ihr letzter Artikel ist live. Ihr nächster kostenloser Artikel wird morgen geschrieben.",
    subUsedUp: "Ihre kostenlosen Artikel sind geschrieben. Schalten Sie mehr frei, um Ihren Plan weiter zu veröffentlichen.",
    reviewPublish: "Prüfen & veröffentlichen",
    writeArticle: "Artikel schreiben",
    unlockMore: "Mehr freischalten",
    quotaTitle: "Kostenlose Veröffentlichungsplätze",
    allocated: "vergeben",
    quotaAria: "{used} von {total} kostenlosen Artikelplätzen sind vergeben",
    quotaSummary: "{published} veröffentlicht · {ready} bereit · {planned} geplant",
    metricPublished: "Veröffentlicht",
    metricReady: "Bereit zur Veröffentlichung",
    metricPlanned: "Geplant",
    viewsLabel: "Planansicht",
    tabCalendar: "Kalender",
    tabList: "Listenansicht",
    tabUpcoming: "Demnächst",
    tabMonth: "Monat",
    research: "Recherche vor dem Schreiben aktiviert",
    calSub: "Ihr Veröffentlichungsplan",
    calendarAria: "Monatlicher Veröffentlichungskalender",
    previousMonth: "Vorheriger Monat",
    nextMonth: "Nächster Monat",
    previousWeek: "Vorherige Woche",
    nextWeek: "Nächste Woche",
    today: "Heute",
    labels: { published: "Veröffentlicht", ready: "Bereit zur Veröffentlichung", planned: "Geplant", locked: "Gesperrt" },
    chips: { published: "Veröffentlicht", ready: "Bereit", planned: "Geplant", locked: "Gesperrt" },
    slot: "Veröffentlichungsplatz",
    moreOnDay: "+{count} weitere",
    queueTitle: "Veröffentlichungswarteschlange",
    queueAria: "Veröffentlichungszeitachse",
    queueSubFree: "Ihre enthaltenen Artikel, gefolgt von gesperrten Plätzen",
    queueSubPaid: "Ihr vollständiger Redaktionsplan",
    tagFree: "{count} kostenlose Plätze",
    tagPaid: "{count} Artikel",
    emptyTitle: "In diesem Monat ist nichts geplant",
    emptyBody: "Kehren Sie zum aktuellen Monat zurück, um Ihre Warteschlange zu sehen.",
    backToday: "Zurück zu heute",
    dayToday: "Heute",
    dayTomorrow: "Morgen",
    dayYesterday: "Gestern",
    viewArticle: "Artikel ansehen",
    writeNow: "Jetzt schreiben",
    heldWaiting: "Wird geschrieben, sobald Ihr letzter Artikel auf Ihrer Website live ist.",
    heldTomorrow: "Wird morgen geschrieben, am Tag nach dem Livegang Ihres letzten Artikels.",
    comingUp: "Als Nächstes",
    additional: "{count} weitere Themen",
    additionalOne: "{count} weiteres Thema",
    seeAll: "Alle {count} geplanten Themen ansehen",
    showFewer: "Weniger gesperrte Artikel anzeigen",
    unlockAria: "Artikel freischalten: {title}",
    moreActions: "Weitere Aktionen",
  },
  dialog: {
    eyebrow: "Zugang zur Veröffentlichung",
    title: "Ihr nächster Artikel wartet.",
    intro: "Ihre {count} kostenlosen Veröffentlichungsplätze sind vergeben. Wechseln Sie zu einem Tarif, um Ihren Inhaltsplan weiter zu veröffentlichen.",
    topicMeta: "{date} · Geplanter Artikel",
    plannedForYou: "Bereits für Sie geplant",
    additional: "{count} weitere Artikelthemen",
    additionalOne: "{count} weiteres Artikelthema",
    benefits: ["Mehr Veröffentlichungsplätze pro Monat", "Machen Sie mit Ihrem bestehenden Inhaltsplan weiter", "Behalten Sie den Zugriff auf Ihre Artikel"],
    cta: "Mehr Artikel freischalten",
    dismiss: "Vielleicht später",
    close: "Dialog schließen",
    headerFull: "Volle Leistung freischalten",
    headerShort: "Freischalten",
    headerAria: "Die volle Leistung von RepGet freischalten",
  },
  notice: {
    waitingTitle: "Ihr Artikel ist bereit zur Veröffentlichung",
    waitingBody: "Veröffentlichen Sie „{title}“ auf Ihrer Website. Ihr nächster kostenloser Artikel wird am Tag, nachdem wir ihn live finden, geschrieben. Schon veröffentlicht? Fügen Sie den Link auf der Seite des Artikels ein.",
    waitingCta: "Artikel öffnen",
    tomorrowTitle: "Ihr nächster Artikel kommt morgen",
    tomorrowBody: "„{title}“ ist live, gut gemacht. Ihr nächster kostenloser Artikel wird morgen geschrieben.",
    lockedTitle: "Der Artikel von morgen: {title}",
    lockedBody: "Ihre kostenlosen Artikel sind geschrieben. Schalten Sie frei, um diesen und den Rest Ihres Inhaltsplans zu veröffentlichen.",
    lockedCta: "Zum Veröffentlichen freischalten",
  },
  bell: {
    waitingTitle: "Bereit zur Veröffentlichung: {title}",
    waitingBody: "Veröffentlichen Sie ihn auf Ihrer Website, um Ihren nächsten kostenlosen Artikel zu erhalten. Schon veröffentlicht? Fügen Sie den Link auf der Seite des Artikels ein.",
    lockedTitle: "Der Artikel von morgen: {title}. Zum Veröffentlichen freischalten",
    lockedBody: "Ihr Inhaltsplan geht weiter. Ein Tarif schaltet die Veröffentlichung frei.",
  },
};

const ro: Dec12S2Copy = {
  flow: {
    waiting: "Publicați mai întâi articolul care așteaptă. În planul Free, următorul articol se scrie a doua zi după ce cel anterior este live pe site-ul dumneavoastră. L-ați publicat deja? Lipiți linkul lui pe pagina articolului.",
    tomorrow: "Ultimul dumneavoastră articol a devenit live astăzi. În planul Free, următorul se scrie mâine.",
    usedUp: "Articolele gratuite au fost scrise toate. Alegeți un plan pentru a continua să publicați planul de conținut.",
  },
  page: {
    eyebrow: "Conținut și SEO",
    title: "Articole planificate",
    subtitle: "Următorii pași de publicare, într-un singur loc.",
    readyOne: "Următorul articol este gata.",
    readyMany: "{count} articole gata de publicat.",
    plannedNext: "Următorul articol este planificat.",
    upToDate: "Sunteți la zi.",
    subReady: "Verificați-l și publicați-l când doriți.",
    subPlanned: "Scrieți următorul articol când doriți.",
    subDone: "Toate articolele disponibile au fost publicate.",
    subWaiting: "Publicați-l pe site: următorul articol gratuit se scrie a doua zi după ce este live.",
    subTeam: "Echipa RepGet vă pregătește articolul. Când este gata, publicați-l pe site: următorul articol gratuit se scrie a doua zi după ce este live.",
    subTomorrow: "Ultimul articol este live. Următorul articol gratuit se scrie mâine.",
    subUsedUp: "Articolele gratuite au fost scrise. Deblocați mai multe pentru a continua să publicați planul.",
    reviewPublish: "Verificați și publicați",
    writeArticle: "Scrieți articolul",
    unlockMore: "Deblocați mai multe",
    quotaTitle: "Locuri de publicare gratuite",
    allocated: "alocate",
    quotaAria: "{used} din {total} locuri pentru articole gratuite sunt alocate",
    quotaSummary: "{published} publicate · {ready} gata · {planned} planificate",
    metricPublished: "Publicate",
    metricReady: "Gata de publicat",
    metricPlanned: "Planificate",
    viewsLabel: "Vizualizarea planului",
    tabCalendar: "Calendar",
    tabList: "Listă",
    tabUpcoming: "Urmează",
    tabMonth: "Lună",
    research: "Cercetarea înainte de scriere este activată",
    calSub: "Calendarul dumneavoastră de publicare",
    calendarAria: "Calendar lunar de publicare",
    previousMonth: "Luna anterioară",
    nextMonth: "Luna următoare",
    previousWeek: "Săptămâna anterioară",
    nextWeek: "Săptămâna următoare",
    today: "Astăzi",
    labels: { published: "Publicat", ready: "Gata de publicat", planned: "Planificat", locked: "Blocat" },
    chips: { published: "Publicat", ready: "Gata", planned: "Planificat", locked: "Blocat" },
    slot: "Loc de publicare",
    moreOnDay: "+încă {count}",
    queueTitle: "Coada de publicare",
    queueAria: "Cronologia publicării",
    queueSubFree: "Articolele incluse, urmate de locurile blocate",
    queueSubPaid: "Calendarul editorial complet",
    tagFree: "{count} locuri gratuite",
    tagPaid: "{count} articole",
    emptyTitle: "Nimic planificat luna aceasta",
    emptyBody: "Reveniți la luna curentă pentru a vedea coada de publicare.",
    backToday: "Înapoi la astăzi",
    dayToday: "Astăzi",
    dayTomorrow: "Mâine",
    dayYesterday: "Ieri",
    viewArticle: "Vedeți articolul",
    writeNow: "Scrieți acum",
    heldWaiting: "Se scrie după ce ultimul articol este live pe site-ul dumneavoastră.",
    heldTomorrow: "Se scrie mâine, a doua zi după ce ultimul articol a devenit live.",
    comingUp: "Urmează",
    additional: "încă {count} subiecte",
    additionalOne: "încă {count} subiect",
    additionalMany: "încă {count} de subiecte",
    seeAll: "Vedeți toate cele {count} subiecte planificate",
    showFewer: "Afișați mai puține articole blocate",
    unlockAria: "Deblocați articolul: {title}",
    moreActions: "Mai multe acțiuni",
  },
  dialog: {
    eyebrow: "Acces la publicare",
    title: "Următorul articol vă așteaptă.",
    intro: "Cele {count} locuri de publicare gratuite sunt alocate. Treceți la un plan pentru a continua să publicați planul de conținut.",
    topicMeta: "{date} · Articol planificat",
    plannedForYou: "Deja planificat pentru dumneavoastră",
    additional: "încă {count} subiecte de articole",
    additionalOne: "încă {count} subiect de articol",
    additionalMany: "încă {count} de subiecte de articole",
    benefits: ["Mai multe locuri de publicare pe lună", "Continuați cu planul de conținut existent", "Păstrați accesul la articolele existente"],
    cta: "Deblocați mai multe articole",
    dismiss: "Poate mai târziu",
    close: "Închideți fereastra",
    headerFull: "Deblocați toată puterea",
    headerShort: "Deblocați",
    headerAria: "Deblocați toată puterea RepGet",
  },
  notice: {
    waitingTitle: "Articolul este gata de publicat",
    waitingBody: "Publicați „{title}” pe site-ul dumneavoastră. Următorul articol gratuit se scrie a doua zi după ce îl găsim live. L-ați publicat deja? Lipiți linkul lui pe pagina articolului.",
    waitingCta: "Deschideți articolul",
    tomorrowTitle: "Următorul articol vine mâine",
    tomorrowBody: "„{title}” este live, felicitări. Următorul articol gratuit se scrie mâine.",
    lockedTitle: "Articolul de mâine: {title}",
    lockedBody: "Articolele gratuite au fost scrise. Deblocați pentru a publica acest articol și restul planului de conținut.",
    lockedCta: "Deblocați pentru a publica",
  },
  bell: {
    waitingTitle: "Gata de publicat: {title}",
    waitingBody: "Publicați-l pe site pentru a primi următorul articol gratuit. L-ați publicat deja? Lipiți linkul lui pe pagina articolului.",
    lockedTitle: "Articolul de mâine: {title}. Deblocați pentru a publica",
    lockedBody: "Planul de conținut continuă. Un plan deblochează publicarea.",
  },
};

export const DEC12_S2_COPY: Record<Locale, Dec12S2Copy> = { en, es, fr, it, de, ro };

/** The flow's two lifecycle emails, merged into LIFECYCLE_COPY (lib/email/lifecycle-copy.ts). */
export const FREE_FLOW_EMAIL_COPY: Record<Locale, FreeFlowEmailCopy> = {
  en: {
    free_flow_ready: {
      subject0: "Your article is ready to publish: {title}",
      subject1: "Reminder: your article for {domain} is waiting",
      subject3: "Your next free article is waiting on this one",
      subject7: "Last reminder: publish your article to get the next one",
      heading: "Your article is ready to publish",
      preheader: "Publish “{title}” to get your next free article.",
      body: "Your article “{title}” for {domain} is written and ready to publish.",
      how: "Publish it on your website: copy it from the article page, or connect your website to publish it with one click. As soon as we find it live, your next free article is written the following day.",
      paste: "Already published it? Paste its link on the article page and we check it straight away.",
      next: "Nothing new is written for your website until this article is live.",
      button: "Open the article",
    },
    free_flow_unlock: {
      subject: "Tomorrow’s article for {domain}: {title}",
      heading: "Your next article is planned",
      preheader: "Unlock to publish “{title}” and the rest of your plan.",
      body: "Your free articles for {domain} are written. Your content plan continues with “{title}”.",
      more: "{count} more topics are already planned for your website.",
      plan: "A plan unlocks them: articles written and published for you every day, from the plan you already have.",
      button: "Unlock to publish",
    },
  },
  es: {
    free_flow_ready: {
      subject0: "Su artículo está listo para publicar: {title}",
      subject1: "Recordatorio: su artículo para {domain} le espera",
      subject3: "Su próximo artículo gratuito espera a este",
      subject7: "Último recordatorio: publique su artículo para recibir el siguiente",
      heading: "Su artículo está listo para publicar",
      preheader: "Publique «{title}» para recibir su próximo artículo gratuito.",
      body: "Su artículo «{title}» para {domain} está escrito y listo para publicar.",
      how: "Publíquelo en su web: cópielo desde la página del artículo o conecte su web para publicarlo con un clic. En cuanto lo encontremos publicado, su próximo artículo gratuito se escribe al día siguiente.",
      paste: "¿Ya lo ha publicado? Pegue su enlace en la página del artículo y lo comprobamos al momento.",
      next: "No se escribe nada nuevo para su web hasta que este artículo esté publicado.",
      button: "Abrir el artículo",
    },
    free_flow_unlock: {
      subject: "Artículo de mañana para {domain}: {title}",
      heading: "Su próximo artículo está planificado",
      preheader: "Desbloquee para publicar «{title}» y el resto de su plan.",
      body: "Sus artículos gratuitos para {domain} ya están escritos. Su plan de contenidos continúa con «{title}».",
      more: "Ya hay {count} temas más planificados para su web.",
      plan: "Un plan los desbloquea: artículos escritos y publicados para usted cada día, a partir del plan que ya tiene.",
      button: "Desbloquear para publicar",
    },
  },
  fr: {
    free_flow_ready: {
      subject0: "Votre article est prêt à publier : {title}",
      subject1: "Rappel : votre article pour {domain} vous attend",
      subject3: "Votre prochain article gratuit attend celui-ci",
      subject7: "Dernier rappel : publiez votre article pour recevoir le suivant",
      heading: "Votre article est prêt à publier",
      preheader: "Publiez « {title} » pour recevoir votre prochain article gratuit.",
      body: "Votre article « {title} » pour {domain} est rédigé et prêt à publier.",
      how: "Publiez-le sur votre site : copiez-le depuis la page de l'article, ou connectez votre site pour le publier en un clic. Dès que nous le trouvons en ligne, votre prochain article gratuit est rédigé le lendemain.",
      paste: "Déjà publié ? Collez son lien sur la page de l'article et nous le vérifions aussitôt.",
      next: "Rien de nouveau n'est rédigé pour votre site tant que cet article n'est pas en ligne.",
      button: "Ouvrir l'article",
    },
    free_flow_unlock: {
      subject: "L'article de demain pour {domain} : {title}",
      heading: "Votre prochain article est planifié",
      preheader: "Débloquez pour publier « {title} » et le reste de votre plan.",
      body: "Vos articles gratuits pour {domain} sont rédigés. Votre plan de contenu continue avec « {title} ».",
      more: "{count} sujets supplémentaires sont déjà planifiés pour votre site.",
      plan: "Un forfait les débloque : des articles rédigés et publiés pour vous chaque jour, à partir du plan que vous avez déjà.",
      button: "Débloquer pour publier",
    },
  },
  it: {
    free_flow_ready: {
      subject0: "Il suo articolo è pronto da pubblicare: {title}",
      subject1: "Promemoria: il suo articolo per {domain} la aspetta",
      subject3: "Il prossimo articolo gratuito aspetta questo",
      subject7: "Ultimo promemoria: pubblichi l'articolo per ricevere il prossimo",
      heading: "Il suo articolo è pronto da pubblicare",
      preheader: "Pubblichi «{title}» per ricevere il prossimo articolo gratuito.",
      body: "Il suo articolo «{title}» per {domain} è scritto e pronto da pubblicare.",
      how: "Lo pubblichi sul suo sito: lo copi dalla pagina dell'articolo, oppure colleghi il sito per pubblicarlo con un clic. Appena lo troviamo online, il prossimo articolo gratuito viene scritto il giorno dopo.",
      paste: "L'ha già pubblicato? Incolli il link nella pagina dell'articolo e lo verifichiamo subito.",
      next: "Non viene scritto nulla di nuovo per il suo sito finché questo articolo non è online.",
      button: "Apri l'articolo",
    },
    free_flow_unlock: {
      subject: "L'articolo di domani per {domain}: {title}",
      heading: "Il suo prossimo articolo è pianificato",
      preheader: "Sblocchi per pubblicare «{title}» e il resto del suo piano.",
      body: "I suoi articoli gratuiti per {domain} sono stati scritti. Il suo piano editoriale continua con «{title}».",
      more: "Altri {count} argomenti sono già pianificati per il suo sito.",
      plan: "Un piano li sblocca: articoli scritti e pubblicati per lei ogni giorno, dal piano che ha già.",
      button: "Sblocca per pubblicare",
    },
  },
  de: {
    free_flow_ready: {
      subject0: "Ihr Artikel ist bereit zur Veröffentlichung: {title}",
      subject1: "Erinnerung: Ihr Artikel für {domain} wartet",
      subject3: "Ihr nächster kostenloser Artikel wartet auf diesen",
      subject7: "Letzte Erinnerung: Veröffentlichen Sie Ihren Artikel, um den nächsten zu erhalten",
      heading: "Ihr Artikel ist bereit zur Veröffentlichung",
      preheader: "Veröffentlichen Sie „{title}“, um Ihren nächsten kostenlosen Artikel zu erhalten.",
      body: "Ihr Artikel „{title}“ für {domain} ist geschrieben und bereit zur Veröffentlichung.",
      how: "Veröffentlichen Sie ihn auf Ihrer Website: Kopieren Sie ihn von der Seite des Artikels, oder verbinden Sie Ihre Website, um ihn mit einem Klick zu veröffentlichen. Sobald wir ihn live finden, wird Ihr nächster kostenloser Artikel am Tag darauf geschrieben.",
      paste: "Schon veröffentlicht? Fügen Sie den Link auf der Seite des Artikels ein, und wir prüfen ihn sofort.",
      next: "Für Ihre Website wird nichts Neues geschrieben, bis dieser Artikel live ist.",
      button: "Artikel öffnen",
    },
    free_flow_unlock: {
      subject: "Der Artikel von morgen für {domain}: {title}",
      heading: "Ihr nächster Artikel ist geplant",
      preheader: "Schalten Sie frei, um „{title}“ und den Rest Ihres Plans zu veröffentlichen.",
      body: "Ihre kostenlosen Artikel für {domain} sind geschrieben. Ihr Inhaltsplan geht mit „{title}“ weiter.",
      more: "{count} weitere Themen sind bereits für Ihre Website geplant.",
      plan: "Ein Tarif schaltet sie frei: Artikel, die jeden Tag für Sie geschrieben und veröffentlicht werden, aus dem Plan, den Sie schon haben.",
      button: "Zum Veröffentlichen freischalten",
    },
  },
  ro: {
    free_flow_ready: {
      subject0: "Articolul este gata de publicat: {title}",
      subject1: "Memento: articolul pentru {domain} vă așteaptă",
      subject3: "Următorul articol gratuit îl așteaptă pe acesta",
      subject7: "Ultimul memento: publicați articolul pentru a-l primi pe următorul",
      heading: "Articolul este gata de publicat",
      preheader: "Publicați „{title}” pentru a primi următorul articol gratuit.",
      body: "Articolul „{title}” pentru {domain} este scris și gata de publicat.",
      how: "Publicați-l pe site: copiați-l de pe pagina articolului sau conectați site-ul pentru a-l publica cu un clic. Imediat ce îl găsim live, următorul articol gratuit se scrie a doua zi.",
      paste: "L-ați publicat deja? Lipiți linkul lui pe pagina articolului și îl verificăm imediat.",
      next: "Nu se scrie nimic nou pentru site-ul dumneavoastră până când acest articol nu este live.",
      button: "Deschideți articolul",
    },
    free_flow_unlock: {
      subject: "Articolul de mâine pentru {domain}: {title}",
      heading: "Următorul articol este planificat",
      preheader: "Deblocați pentru a publica „{title}” și restul planului.",
      body: "Articolele gratuite pentru {domain} au fost scrise. Planul de conținut continuă cu „{title}”.",
      more: "Încă {count} subiecte sunt deja planificate pentru site-ul dumneavoastră.",
      plan: "Un plan le deblochează: articole scrise și publicate pentru dumneavoastră în fiecare zi, din planul pe care îl aveți deja.",
      button: "Deblocați pentru a publica",
    },
  },
};

/**
 * "{count} additional topics" in the right form for the number: one, the
 * plural, or the language's third form where it has one (Romanian: 20 and
 * up take "de", which Intl.PluralRules calls "other" and its 2-19 "few").
 */
export function countForm(locale: Locale, count: number, forms: { additional: string; additionalOne: string; additionalMany?: string }): string {
  const category = new Intl.PluralRules(locale).select(count);
  if (category === "one") return forms.additionalOne;
  if (category === "other" && forms.additionalMany) return forms.additionalMany;
  return forms.additional;
}
