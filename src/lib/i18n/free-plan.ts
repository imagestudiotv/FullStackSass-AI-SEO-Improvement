import type { Locale } from "@/lib/i18n/config";

/**
 * The Free Forever plan (Daniel, 2026-11-19: "REPGET / NEW PLAN Free
 * Forever. Discover what your growth team can do. €0 No credit card."), in
 * every language: its card (free-plan-card.png, word for word in English),
 * the launch counter, and the in-app words - the plan indicator, the upgrade
 * prompts on locked features and spent allowances, and why Free generation
 * paused.
 *
 * The figures are NOT written here: `{articles}`, `{posts}`, `{terms}`,
 * `{copilot}`, `{taken}`, `{cap}`, `{left}`, `{days}` are filled in from
 * lib/plans/free-plan.ts FREE_PLAN, the numbers the allowances enforce.
 * `**words**` are bold. Formal address in every language; plan names (Free,
 * Grow, Scale) stay in English, as on the pricing page.
 */
/** Someone still pressing "Start Free" (an old tab) after Free closed for new customers (lib/plans/free-plan.ts FREE_PLAN_CLOSED). */
export const FREE_CLOSED_COPY: Record<Locale, string> = {
  en: "The Free plan is closed for new accounts. Every plan starts with a {days}-day free trial.",
  es: "El plan Free está cerrado para cuentas nuevas. Todos los planes empiezan con una prueba gratuita de {days} días.",
  fr: "Le forfait Free est fermé aux nouveaux comptes. Chaque forfait commence par un essai gratuit de {days} jours.",
  it: "Il piano Free è chiuso per i nuovi account. Ogni piano inizia con una prova gratuita di {days} giorni.",
  de: "Der Free-Tarif ist für neue Konten geschlossen. Jeder Tarif beginnt mit einer kostenlosen Testphase von {days} Tagen.",
  ro: "Planul Free este închis pentru conturile noi. Fiecare plan începe cu o perioadă de probă gratuită de {days} zile.",
};

export type FreePlanCopy = {
  card: {
    name: string;
    desc: string;
    badge: string;
    perMonth: string;
    caption: string;
    cta: string;
    ctaLabel: string;
    includedLabel: string;
    /** In the card's order: articles, posts, terms, website, audit, snapshot, copilot. */
    features: string[];
    /** Greyed lines: what needs an upgrade. */
    locked: string[];
    more: string;
    /** "430 / 500 free spots taken". */
    counter: string;
    counterLabel: string;
    /** When the cap is reached. */
    full: string;
    fullNote: string;
    fullCta: string;
  };
  /** The comparison table's Free column and the rows only Free fills in differently. */
  compare: {
    audits: string;
    snapshot: string;
    copilotPerDay: string;
  };
  app: {
    /** "Free plan · 3 of 4 articles left" */
    indicator: string;
    indicatorNone: string;
    /** With the Free 3-article flow on (lib/plans/free-flow.ts): the website's lifetime free articles, not the month's. */
    indicatorFlow: string;
    indicatorFlowNone: string;
    upgrade: string;
    upgradeTitle: string;
    /** Locked features, each a full sentence. */
    lockedVideos: string;
    lockedAutomation: string;
    /** An allowance used up for the month (or the day, for Copilot). */
    articlesUsed: string;
    postsUsed: string;
    auditUsed: string;
    /** The Website health button's price on Free: "Check again · free monthly check" (its audit costs no credits). */
    auditFreeLabel: string;
    /** Free's monthly check used: when the next one opens, {date} the first of next month. */
    auditNextFree: string;
    snapshotUsed: string;
    copilotUsed: string;
    termsUsed: string;
    /** This website's monthly AI cost cap reached (paused), or the day's budget of every Free website (pausedToday). */
    paused: string;
    pausedToday: string;
    /** Free's waiting articles (lib/plans/free-publish-hold.ts): no new one until one of them is live. */
    publishFirst: string;
    /** Rewriting an article that was written: Free may only try again one whose writing failed. */
    rewriteLocked: string;
    verifyEmail: string;
    domainTaken: string;
    oneWebsite: string;
    trialHint: string;
    buyCredits: string;
    /** The onboarding plan step: its heading on Free, the link to the paid plans, and the offer of Free beside a paid plan. */
    stepTitle: string;
    seePaid: string;
    preferFree: string;
    /** The launch dashboard's and the indicator's words for a paused Free workspace. */
    pausedShort: string;
    /** Billing, for a website on Free: what it has, above the plans to upgrade to. */
    onFree: string;
  };
};

const en: FreePlanCopy = {
  card: {
    name: "Free",
    desc: "Experience RepGet with real AI content and social publishing. No credit card required.",
    badge: "FREE FOREVER · NO CREDIT CARD",
    perMonth: "/ month",
    caption: "Always free · upgrade anytime",
    cta: "Start Free · No card required",
    ctaLabel: "Start the Free plan, no credit card required",
    includedLabel: "Everything you need to get started",
    features: [
      "**{articles} AI SEO articles** per month",
      "**{posts} social posts** per month",
      "**{terms} search terms**",
      "**1 connected website**",
      "**1 limited SEO audit** per month",
      "**1 AI visibility snapshot**",
      "**{copilot} Growth Copilot requests** per day",
    ],
    locked: ["**AI video production** available on paid plans"],
    more: "See full comparison",
    counter: "{taken} / {cap} free spots taken",
    counterLabel: "{taken} of {cap} free spots taken",
    full: "All {cap} free spots are taken",
    fullNote: "Free is full for now. Grow and Scale still start with a {days}-day free trial.",
    fullCta: "Start a {days}-day free trial",
  },
  compare: {
    audits: "1 limited / month",
    snapshot: "1 snapshot",
    copilotPerDay: "{copilot} / day",
  },
  app: {
    indicator: "Free plan · {left} of {articles} articles left",
    indicatorNone: "Free plan · all {articles} articles used this month",
    indicatorFlow: "Free plan · {left} of {articles} free articles left",
    indicatorFlowNone: "Free plan · all {articles} free articles written",
    upgrade: "Upgrade",
    upgradeTitle: "Available on paid plans",
    lockedVideos: "AI video production is available on paid plans. Upgrade to turn your ideas into videos.",
    lockedAutomation: "Automatic article translations and fast Google indexing are available on paid plans. Upgrade to switch them on.",
    articlesUsed: "You have used the {articles} free articles of this month. Upgrade for more, or wait for next month.",
    postsUsed: "You have used the {posts} free social posts of this month. Upgrade to post more, or wait for next month.",
    auditUsed: "Your free SEO audit of this month has been used. Upgrade for full audits whenever you need them.",
    auditFreeLabel: "free monthly check",
    auditNextFree: "Your free check of this month has been used. The next one is available on {date}, or upgrade for full audits whenever you need them.",
    snapshotUsed: "Your free AI visibility snapshot of this month has been used. Upgrade for weekly checks.",
    copilotUsed: "You have used today's {copilot} free Growth Copilot requests. Upgrade, or ask again tomorrow.",
    termsUsed: "Free includes {terms} search terms. Upgrade to research more.",
    paused: "Free AI generation is paused for now - this month's free AI budget is used. Upgrade to keep going, or wait for next month.",
    pausedToday: "Free AI generation is paused for now - today's AI budget for Free accounts is used. Upgrade to keep going, or try again later.",
    publishFirst: "Publish one of your waiting articles to get the next ones. On Free, new articles are written once one of them is live on your website. Already published? Paste its link on the article page.",
    rewriteLocked: "Rewriting a written article is available on paid plans. On Free, an article whose writing failed can be tried again. Upgrade to rewrite articles.",
    verifyEmail: "Confirm your email address first - Free starts once it is confirmed.",
    domainTaken: "This website is already on a Free account. Each website can be on Free once.",
    oneWebsite: "Free includes 1 connected website. Upgrade to add another.",
    trialHint: "Grow and Scale start with a {days}-day free trial.",
    buyCredits: "Buy credits",
    stepTitle: "Start growing, free",
    seePaid: "See Grow and Scale, with a {days}-day free trial",
    preferFree: "Prefer to start free? Start Free, no card required",
    pausedShort: "Free AI paused",
    onFree: "This website is on the Free plan: {articles} AI SEO articles and {posts} social posts a month. Choose a plan below to grow faster.",
  },
};

const es: FreePlanCopy = {
  card: {
    name: "Free",
    desc: "Descubra RepGet con contenido real creado con IA y publicación en redes sociales. Sin tarjeta de crédito.",
    badge: "GRATIS PARA SIEMPRE · SIN TARJETA",
    perMonth: "/ mes",
    caption: "Siempre gratis · mejore su plan cuando quiera",
    cta: "Empezar gratis · Sin tarjeta",
    ctaLabel: "Empezar el plan Free, sin tarjeta de crédito",
    includedLabel: "Todo lo necesario para empezar",
    features: [
      "**{articles} artículos SEO con IA** al mes",
      "**{posts} publicaciones sociales** al mes",
      "**{terms} términos de búsqueda**",
      "**1 sitio web conectado**",
      "**1 auditoría SEO limitada** al mes",
      "**1 instantánea de visibilidad en IA**",
      "**{copilot} consultas a Growth Copilot** al día",
    ],
    locked: ["**Producción de vídeo con IA** disponible en los planes de pago"],
    more: "Ver la comparación completa",
    counter: "{taken} / {cap} plazas gratuitas ocupadas",
    counterLabel: "{taken} de {cap} plazas gratuitas ocupadas",
    full: "Las {cap} plazas gratuitas están ocupadas",
    fullNote: "Free está completo por ahora. Grow y Scale siguen empezando con {days} días de prueba gratuita.",
    fullCta: "Empezar {days} días de prueba gratuita",
  },
  compare: {
    audits: "1 limitada / mes",
    snapshot: "1 instantánea",
    copilotPerDay: "{copilot} / día",
  },
  app: {
    indicator: "Plan Free · le quedan {left} de {articles} artículos",
    indicatorNone: "Plan Free · ha usado los {articles} artículos de este mes",
    indicatorFlow: "Plan Free · le quedan {left} de {articles} artículos gratuitos",
    indicatorFlowNone: "Plan Free · sus {articles} artículos gratuitos ya están escritos",
    upgrade: "Mejorar plan",
    upgradeTitle: "Disponible en los planes de pago",
    lockedVideos: "La producción de vídeo con IA está disponible en los planes de pago. Mejore su plan para convertir sus ideas en vídeos.",
    lockedAutomation: "Las traducciones automáticas de artículos y la indexación rápida en Google están disponibles en los planes de pago. Mejore su plan para activarlas.",
    articlesUsed: "Ha usado los {articles} artículos gratuitos de este mes. Mejore su plan para escribir más, o espere al mes que viene.",
    postsUsed: "Ha usado las {posts} publicaciones sociales gratuitas de este mes. Mejore su plan para publicar más, o espere al mes que viene.",
    auditUsed: "Ya ha usado la auditoría SEO gratuita de este mes. Mejore su plan para auditorías completas cuando las necesite.",
    auditFreeLabel: "revisión mensual gratuita",
    auditNextFree: "Ya ha usado la revisión gratuita de este mes. La próxima estará disponible el {date}, o mejore su plan para auditorías completas cuando las necesite.",
    snapshotUsed: "Ya ha usado la instantánea de visibilidad en IA de este mes. Mejore su plan para comprobaciones semanales.",
    copilotUsed: "Ha usado las {copilot} consultas gratuitas de hoy a Growth Copilot. Mejore su plan o vuelva a preguntar mañana.",
    termsUsed: "Free incluye {terms} términos de búsqueda. Mejore su plan para investigar más.",
    paused: "La generación con IA de Free está en pausa: el presupuesto de IA gratuito de este mes se ha agotado. Mejore su plan para continuar, o espere al mes que viene.",
    pausedToday: "La generación con IA de Free está en pausa: el presupuesto de IA de hoy para las cuentas Free se ha agotado. Mejore su plan para continuar, o vuelva a intentarlo más tarde.",
    publishFirst: "Publique uno de sus artículos en espera para recibir los siguientes. Con Free, se escriben artículos nuevos en cuanto uno de ellos está publicado en su web. ¿Ya lo ha publicado? Pegue su enlace en la página del artículo.",
    rewriteLocked: "Reescribir un artículo ya escrito está disponible en los planes de pago. En Free puede volver a intentar un artículo cuya redacción falló. Mejore su plan para reescribir artículos.",
    verifyEmail: "Confirme primero su dirección de correo: Free empieza en cuanto esté confirmada.",
    domainTaken: "Este sitio web ya está en una cuenta Free. Cada sitio web puede estar en Free una sola vez.",
    oneWebsite: "Free incluye 1 sitio web conectado. Mejore su plan para añadir otro.",
    trialHint: "Grow y Scale empiezan con {days} días de prueba gratuita.",
    buyCredits: "Comprar créditos",
    stepTitle: "Empiece a crecer, gratis",
    seePaid: "Ver Grow y Scale, con {days} días de prueba gratuita",
    preferFree: "¿Prefiere empezar gratis? Empiece con Free, sin tarjeta",
    pausedShort: "IA de Free en pausa",
    onFree: "Este sitio web está en el plan Free: {articles} artículos SEO con IA y {posts} publicaciones sociales al mes. Elija un plan abajo para crecer más rápido.",
  },
};

const fr: FreePlanCopy = {
  card: {
    name: "Free",
    desc: "Découvrez RepGet avec de vrais contenus créés par l'IA et la publication sur les réseaux sociaux. Sans carte bancaire.",
    badge: "GRATUIT POUR TOUJOURS · SANS CARTE",
    perMonth: "/ mois",
    caption: "Toujours gratuit · passez à un plan supérieur à tout moment",
    cta: "Commencer gratuitement · Sans carte",
    ctaLabel: "Commencer le plan Free, sans carte bancaire",
    includedLabel: "Tout ce qu'il faut pour commencer",
    features: [
      "**{articles} articles SEO rédigés par l'IA** par mois",
      "**{posts} publications sociales** par mois",
      "**{terms} termes de recherche**",
      "**1 site web connecté**",
      "**1 audit SEO limité** par mois",
      "**1 instantané de visibilité IA**",
      "**{copilot} demandes à Growth Copilot** par jour",
    ],
    locked: ["**Production vidéo par l'IA** disponible avec les plans payants"],
    more: "Voir la comparaison complète",
    counter: "{taken} / {cap} places gratuites prises",
    counterLabel: "{taken} places gratuites prises sur {cap}",
    full: "Les {cap} places gratuites sont prises",
    fullNote: "Free est complet pour le moment. Grow et Scale commencent toujours par {days} jours d'essai gratuit.",
    fullCta: "Commencer {days} jours d'essai gratuit",
  },
  compare: {
    audits: "1 limité / mois",
    snapshot: "1 instantané",
    copilotPerDay: "{copilot} / jour",
  },
  app: {
    indicator: "Plan Free · {left} articles sur {articles} restants",
    indicatorNone: "Plan Free · les {articles} articles du mois sont utilisés",
    indicatorFlow: "Plan Free · {left} articles gratuits sur {articles} restants",
    indicatorFlowNone: "Plan Free · vos {articles} articles gratuits sont rédigés",
    upgrade: "Passer à un plan supérieur",
    upgradeTitle: "Disponible avec les plans payants",
    lockedVideos: "La production vidéo par l'IA est disponible avec les plans payants. Passez à un plan supérieur pour transformer vos idées en vidéos.",
    lockedAutomation: "Les traductions automatiques d'articles et l'indexation rapide sur Google sont disponibles avec les plans payants. Passez à un plan supérieur pour les activer.",
    articlesUsed: "Vous avez utilisé les {articles} articles gratuits de ce mois. Passez à un plan supérieur pour en écrire davantage, ou attendez le mois prochain.",
    postsUsed: "Vous avez utilisé les {posts} publications sociales gratuites de ce mois. Passez à un plan supérieur pour publier davantage, ou attendez le mois prochain.",
    auditUsed: "L'audit SEO gratuit de ce mois a été utilisé. Passez à un plan supérieur pour des audits complets quand vous en avez besoin.",
    auditFreeLabel: "analyse mensuelle gratuite",
    auditNextFree: "L'analyse gratuite de ce mois a été utilisée. La prochaine sera disponible le {date}, ou passez à un plan supérieur pour des audits complets quand vous en avez besoin.",
    snapshotUsed: "L'instantané de visibilité IA de ce mois a été utilisé. Passez à un plan supérieur pour des vérifications chaque semaine.",
    copilotUsed: "Vous avez utilisé les {copilot} demandes gratuites du jour à Growth Copilot. Passez à un plan supérieur, ou revenez demain.",
    termsUsed: "Free comprend {terms} termes de recherche. Passez à un plan supérieur pour en rechercher davantage.",
    paused: "La génération par l'IA de Free est en pause : le budget IA gratuit de ce mois est épuisé. Passez à un plan supérieur pour continuer, ou attendez le mois prochain.",
    pausedToday: "La génération par l'IA de Free est en pause : le budget IA du jour pour les comptes Free est épuisé. Passez à un plan supérieur pour continuer, ou réessayez plus tard.",
    publishFirst: "Publiez l'un de vos articles en attente pour recevoir les suivants. Avec Free, de nouveaux articles sont écrits dès que l'un d'eux est en ligne sur votre site. Déjà publié ? Collez son lien sur la page de l'article.",
    rewriteLocked: "Réécrire un article déjà rédigé est disponible avec les plans payants. Avec Free, un article dont la rédaction a échoué peut être relancé. Passez à un plan supérieur pour réécrire des articles.",
    verifyEmail: "Confirmez d'abord votre adresse e-mail : Free commence dès qu'elle est confirmée.",
    domainTaken: "Ce site web est déjà sur un compte Free. Chaque site web ne peut être sur Free qu'une seule fois.",
    oneWebsite: "Free comprend 1 site web connecté. Passez à un plan supérieur pour en ajouter un autre.",
    trialHint: "Grow et Scale commencent par {days} jours d'essai gratuit.",
    buyCredits: "Acheter des crédits",
    stepTitle: "Commencez à grandir, gratuitement",
    seePaid: "Voir Grow et Scale, avec {days} jours d'essai gratuit",
    preferFree: "Vous préférez commencer gratuitement ? Démarrez Free, sans carte",
    pausedShort: "IA de Free en pause",
    onFree: "Ce site web est sur le plan Free : {articles} articles SEO rédigés par l'IA et {posts} publications sociales par mois. Choisissez un plan ci-dessous pour grandir plus vite.",
  },
};

const it: FreePlanCopy = {
  card: {
    name: "Free",
    desc: "Scopra RepGet con veri contenuti creati dall'IA e la pubblicazione sui social. Senza carta di credito.",
    badge: "GRATIS PER SEMPRE · SENZA CARTA",
    perMonth: "/ mese",
    caption: "Sempre gratis · passi a un piano superiore quando vuole",
    cta: "Inizi gratis · Senza carta",
    ctaLabel: "Inizi il piano Free, senza carta di credito",
    includedLabel: "Tutto il necessario per iniziare",
    features: [
      "**{articles} articoli SEO con IA** al mese",
      "**{posts} post social** al mese",
      "**{terms} termini di ricerca**",
      "**1 sito web collegato**",
      "**1 audit SEO limitato** al mese",
      "**1 istantanea di visibilità IA**",
      "**{copilot} richieste a Growth Copilot** al giorno",
    ],
    locked: ["**Produzione video con IA** disponibile con i piani a pagamento"],
    more: "Vedi il confronto completo",
    counter: "{taken} / {cap} posti gratuiti occupati",
    counterLabel: "{taken} posti gratuiti occupati su {cap}",
    full: "I {cap} posti gratuiti sono esauriti",
    fullNote: "Free è al completo per ora. Grow e Scale iniziano sempre con {days} giorni di prova gratuita.",
    fullCta: "Inizi {days} giorni di prova gratuita",
  },
  compare: {
    audits: "1 limitato / mese",
    snapshot: "1 istantanea",
    copilotPerDay: "{copilot} / giorno",
  },
  app: {
    indicator: "Piano Free · restano {left} articoli su {articles}",
    indicatorNone: "Piano Free · ha usato i {articles} articoli di questo mese",
    indicatorFlow: "Piano Free · restano {left} articoli gratuiti su {articles}",
    indicatorFlowNone: "Piano Free · i {articles} articoli gratuiti sono stati scritti",
    upgrade: "Passi a un piano superiore",
    upgradeTitle: "Disponibile con i piani a pagamento",
    lockedVideos: "La produzione video con IA è disponibile con i piani a pagamento. Passi a un piano superiore per trasformare le sue idee in video.",
    lockedAutomation: "Le traduzioni automatiche degli articoli e l'indicizzazione rapida su Google sono disponibili con i piani a pagamento. Passi a un piano superiore per attivarle.",
    articlesUsed: "Ha usato i {articles} articoli gratuiti di questo mese. Passi a un piano superiore per scriverne altri, o attenda il mese prossimo.",
    postsUsed: "Ha usato i {posts} post social gratuiti di questo mese. Passi a un piano superiore per pubblicarne altri, o attenda il mese prossimo.",
    auditUsed: "L'audit SEO gratuito di questo mese è stato usato. Passi a un piano superiore per audit completi quando servono.",
    auditFreeLabel: "controllo mensile gratuito",
    auditNextFree: "Il controllo gratuito di questo mese è stato usato. Il prossimo sarà disponibile il {date}, oppure passi a un piano superiore per audit completi quando servono.",
    snapshotUsed: "L'istantanea di visibilità IA di questo mese è stata usata. Passi a un piano superiore per controlli settimanali.",
    copilotUsed: "Ha usato le {copilot} richieste gratuite di oggi a Growth Copilot. Passi a un piano superiore, o chieda di nuovo domani.",
    termsUsed: "Free include {terms} termini di ricerca. Passi a un piano superiore per ricercarne altri.",
    paused: "La generazione con IA di Free è in pausa: il budget IA gratuito di questo mese è esaurito. Passi a un piano superiore per continuare, o attenda il mese prossimo.",
    pausedToday: "La generazione con IA di Free è in pausa: il budget IA di oggi per gli account Free è esaurito. Passi a un piano superiore per continuare, o riprovi più tardi.",
    publishFirst: "Pubblichi uno degli articoli in attesa per ricevere i prossimi. Con il piano Free, i nuovi articoli vengono scritti quando uno di questi è online sul suo sito. L'ha già pubblicato? Incolli il link nella pagina dell'articolo.",
    rewriteLocked: "Riscrivere un articolo già scritto è disponibile con i piani a pagamento. Con Free può riprovare un articolo la cui stesura non è riuscita. Passi a un piano superiore per riscrivere gli articoli.",
    verifyEmail: "Confermi prima il suo indirizzo email: Free inizia appena è confermato.",
    domainTaken: "Questo sito web è già su un account Free. Ogni sito web può essere su Free una sola volta.",
    oneWebsite: "Free include 1 sito web collegato. Passi a un piano superiore per aggiungerne un altro.",
    trialHint: "Grow e Scale iniziano con {days} giorni di prova gratuita.",
    buyCredits: "Acquista crediti",
    stepTitle: "Inizi a crescere, gratis",
    seePaid: "Vedi Grow e Scale, con {days} giorni di prova gratuita",
    preferFree: "Preferisce iniziare gratis? Inizi con Free, senza carta",
    pausedShort: "IA di Free in pausa",
    onFree: "Questo sito web è sul piano Free: {articles} articoli SEO con IA e {posts} post social al mese. Scelga un piano qui sotto per crescere più in fretta.",
  },
};

const de: FreePlanCopy = {
  card: {
    name: "Free",
    desc: "Erleben Sie RepGet mit echten KI-Inhalten und Social-Media-Veröffentlichung. Keine Kreditkarte nötig.",
    badge: "FÜR IMMER KOSTENLOS · KEINE KARTE",
    perMonth: "/ Monat",
    caption: "Immer kostenlos · jederzeit upgraden",
    cta: "Kostenlos starten · Keine Karte nötig",
    ctaLabel: "Den Free-Plan starten, keine Kreditkarte nötig",
    includedLabel: "Alles, was Sie für den Start brauchen",
    features: [
      "**{articles} KI-SEO-Artikel** pro Monat",
      "**{posts} Social-Media-Beiträge** pro Monat",
      "**{terms} Suchbegriffe**",
      "**1 verbundene Website**",
      "**1 eingeschränktes SEO-Audit** pro Monat",
      "**1 KI-Sichtbarkeits-Momentaufnahme**",
      "**{copilot} Growth-Copilot-Anfragen** pro Tag",
    ],
    locked: ["**KI-Videoproduktion** in den bezahlten Plänen verfügbar"],
    more: "Vollständigen Vergleich ansehen",
    counter: "{taken} / {cap} kostenlose Plätze vergeben",
    counterLabel: "{taken} von {cap} kostenlosen Plätzen vergeben",
    full: "Alle {cap} kostenlosen Plätze sind vergeben",
    fullNote: "Free ist vorerst ausgebucht. Grow und Scale starten weiterhin mit {days} Tagen kostenloser Testphase.",
    fullCta: "{days} Tage kostenlos testen",
  },
  compare: {
    audits: "1 eingeschränkt / Monat",
    snapshot: "1 Momentaufnahme",
    copilotPerDay: "{copilot} / Tag",
  },
  app: {
    indicator: "Free-Plan · noch {left} von {articles} Artikeln",
    indicatorNone: "Free-Plan · alle {articles} Artikel dieses Monats genutzt",
    indicatorFlow: "Free-Plan · noch {left} von {articles} kostenlosen Artikeln",
    indicatorFlowNone: "Free-Plan · alle {articles} kostenlosen Artikel geschrieben",
    upgrade: "Upgraden",
    upgradeTitle: "In den bezahlten Plänen verfügbar",
    lockedVideos: "KI-Videoproduktion ist in den bezahlten Plänen verfügbar. Upgraden Sie, um Ihre Ideen in Videos zu verwandeln.",
    lockedAutomation: "Automatische Artikelübersetzungen und die schnelle Google-Indexierung sind in den bezahlten Plänen verfügbar. Upgraden Sie, um sie einzuschalten.",
    articlesUsed: "Sie haben die {articles} kostenlosen Artikel dieses Monats genutzt. Upgraden Sie für mehr, oder warten Sie auf den nächsten Monat.",
    postsUsed: "Sie haben die {posts} kostenlosen Social-Media-Beiträge dieses Monats genutzt. Upgraden Sie, um mehr zu posten, oder warten Sie auf den nächsten Monat.",
    auditUsed: "Ihr kostenloses SEO-Audit dieses Monats wurde genutzt. Upgraden Sie für vollständige Audits, wann immer Sie sie brauchen.",
    auditFreeLabel: "kostenlose Monatsprüfung",
    auditNextFree: "Ihre kostenlose Prüfung dieses Monats wurde genutzt. Die nächste ist ab dem {date} verfügbar, oder upgraden Sie für vollständige Audits, wann immer Sie sie brauchen.",
    snapshotUsed: "Ihre kostenlose KI-Sichtbarkeits-Momentaufnahme dieses Monats wurde genutzt. Upgraden Sie für wöchentliche Prüfungen.",
    copilotUsed: "Sie haben die {copilot} kostenlosen Growth-Copilot-Anfragen von heute genutzt. Upgraden Sie, oder fragen Sie morgen wieder.",
    termsUsed: "Free umfasst {terms} Suchbegriffe. Upgraden Sie, um mehr zu recherchieren.",
    paused: "Die KI-Erstellung im Free-Plan ist pausiert: Das kostenlose KI-Budget dieses Monats ist aufgebraucht. Upgraden Sie, um weiterzumachen, oder warten Sie auf den nächsten Monat.",
    pausedToday: "Die KI-Erstellung im Free-Plan ist pausiert: Das heutige KI-Budget für Free-Konten ist aufgebraucht. Upgraden Sie, um weiterzumachen, oder versuchen Sie es später erneut.",
    publishFirst: "Veröffentlichen Sie einen Ihrer wartenden Artikel, um die nächsten zu erhalten. Im Free-Plan werden neue Artikel geschrieben, sobald einer davon auf Ihrer Website live ist. Schon veröffentlicht? Fügen Sie den Link auf der Seite des Artikels ein.",
    rewriteLocked: "Einen fertigen Artikel neu schreiben zu lassen, ist in den bezahlten Plänen verfügbar. Im Free-Plan kann ein Artikel, dessen Erstellung fehlgeschlagen ist, erneut versucht werden. Upgraden Sie, um Artikel neu schreiben zu lassen.",
    verifyEmail: "Bestätigen Sie zuerst Ihre E-Mail-Adresse - Free startet, sobald sie bestätigt ist.",
    domainTaken: "Diese Website ist bereits in einem Free-Konto. Jede Website kann nur einmal Free nutzen.",
    oneWebsite: "Free umfasst 1 verbundene Website. Upgraden Sie, um eine weitere hinzuzufügen.",
    trialHint: "Grow und Scale starten mit {days} Tagen kostenloser Testphase.",
    buyCredits: "Credits kaufen",
    stepTitle: "Kostenlos wachsen",
    seePaid: "Grow und Scale ansehen, mit {days} Tagen kostenloser Testphase",
    preferFree: "Lieber kostenlos starten? Free starten, keine Karte nötig",
    pausedShort: "Free-KI pausiert",
    onFree: "Diese Website nutzt den Free-Plan: {articles} KI-SEO-Artikel und {posts} Social-Media-Beiträge pro Monat. Wählen Sie unten einen Plan, um schneller zu wachsen.",
  },
};

const ro: FreePlanCopy = {
  card: {
    name: "Free",
    desc: "Descoperiți RepGet cu conținut AI real și publicare pe rețelele sociale. Fără card de credit.",
    badge: "GRATUIT PENTRU TOTDEAUNA · FĂRĂ CARD",
    perMonth: "/ lună",
    caption: "Mereu gratuit · treceți oricând la un plan superior",
    cta: "Începeți gratuit · Fără card",
    ctaLabel: "Începeți planul Free, fără card de credit",
    includedLabel: "Tot ce vă trebuie pentru început",
    features: [
      "**{articles} articole SEO cu AI** pe lună",
      "**{posts} postări sociale** pe lună",
      "**{terms} termeni de căutare**",
      "**1 site conectat**",
      "**1 audit SEO limitat** pe lună",
      "**1 instantaneu de vizibilitate în AI**",
      "**{copilot} solicitări Growth Copilot** pe zi",
    ],
    locked: ["**Producție video cu AI** disponibilă în planurile plătite"],
    more: "Vedeți comparația completă",
    counter: "{taken} / {cap} locuri gratuite ocupate",
    counterLabel: "Locuri gratuite ocupate: {taken} din {cap}",
    full: "Toate locurile gratuite ({cap}) sunt ocupate",
    fullNote: "Planul Free este complet deocamdată. Grow și Scale încep în continuare cu o perioadă de probă gratuită de {days} zile.",
    fullCta: "Începeți perioada de probă gratuită de {days} zile",
  },
  compare: {
    audits: "1 limitat / lună",
    snapshot: "1 instantaneu",
    copilotPerDay: "{copilot} / zi",
  },
  app: {
    indicator: "Planul Free · {left} din {articles} articole rămase",
    indicatorNone: "Planul Free · toate cele {articles} articole folosite luna aceasta",
    indicatorFlow: "Planul Free · {left} din {articles} articole gratuite rămase",
    indicatorFlowNone: "Planul Free · toate cele {articles} articole gratuite au fost scrise",
    upgrade: "Upgrade",
    upgradeTitle: "Disponibil în planurile plătite",
    lockedVideos: "Producția video cu AI este disponibilă în planurile plătite. Treceți la un plan superior pentru a vă transforma ideile în videoclipuri.",
    lockedAutomation: "Traducerile automate ale articolelor și indexarea rapidă în Google sunt disponibile în planurile plătite. Treceți la un plan superior pentru a le activa.",
    articlesUsed: "Ați folosit cele {articles} articole gratuite din această lună. Treceți la un plan superior pentru mai multe sau așteptați luna viitoare.",
    postsUsed: "Ați folosit cele {posts} postări sociale gratuite din această lună. Treceți la un plan superior pentru a posta mai mult sau așteptați luna viitoare.",
    auditUsed: "Auditul SEO gratuit din această lună a fost folosit. Treceți la un plan superior pentru audituri complete oricând aveți nevoie.",
    auditFreeLabel: "verificare lunară gratuită",
    auditNextFree: "Verificarea gratuită din această lună a fost folosită. Următoarea este disponibilă pe {date}; sau treceți la un plan superior pentru audituri complete oricând aveți nevoie.",
    snapshotUsed: "Instantaneul gratuit de vizibilitate în AI din această lună a fost folosit. Treceți la un plan superior pentru verificări săptămânale.",
    copilotUsed: "Ați folosit cele {copilot} solicitări gratuite Growth Copilot de azi. Treceți la un plan superior sau întrebați din nou mâine.",
    termsUsed: "Planul Free include {terms} termeni de căutare. Treceți la un plan superior pentru a cerceta mai mulți.",
    paused: "Generarea AI gratuită este oprită deocamdată: bugetul AI gratuit din această lună a fost folosit. Treceți la un plan superior pentru a continua sau așteptați luna viitoare.",
    pausedToday: "Generarea AI gratuită este oprită deocamdată: bugetul AI de azi pentru conturile Free a fost folosit. Treceți la un plan superior pentru a continua sau încercați din nou mai târziu.",
    publishFirst: "Publicați unul dintre articolele care așteaptă pentru a le primi pe următoarele. În planul Free, articolele noi se scriu după ce unul dintre ele este live pe site-ul dumneavoastră. L-ați publicat deja? Lipiți linkul lui pe pagina articolului.",
    rewriteLocked: "Rescrierea unui articol deja scris este disponibilă în planurile plătite. În planul Free, un articol a cărui scriere a eșuat poate fi încercat din nou. Treceți la un plan superior pentru a rescrie articole.",
    verifyEmail: "Confirmați mai întâi adresa de e-mail: planul Free pornește după confirmare.",
    domainTaken: "Acest site este deja într-un cont Free. Fiecare site poate fi în planul Free o singură dată.",
    oneWebsite: "Planul Free include 1 site conectat. Treceți la un plan superior pentru a adăuga altul.",
    trialHint: "Grow și Scale încep cu o perioadă de probă gratuită de {days} zile.",
    buyCredits: "Cumpărați credite",
    stepTitle: "Începeți să creșteți, gratuit",
    seePaid: "Vedeți Grow și Scale, cu o perioadă de probă gratuită de {days} zile",
    preferFree: "Preferați să începeți gratuit? Începeți cu Free, fără card",
    pausedShort: "AI gratuit oprit",
    onFree: "Acest site este pe planul Free: {articles} articole SEO cu AI și {posts} postări sociale pe lună. Alegeți un plan mai jos pentru a crește mai rapid.",
  },
};

export const FREE_PLAN_COPY: Record<Locale, FreePlanCopy> = { en, es, fr, it, de, ro };

export function freePlanCopy(locale: Locale): FreePlanCopy {
  return FREE_PLAN_COPY[locale] ?? en;
}
