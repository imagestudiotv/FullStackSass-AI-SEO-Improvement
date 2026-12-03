import type { Locale } from "@/lib/i18n/config";

/**
 * The free website check's words in five languages (client, 2026-10-13).
 *
 * Split by component: `progress` and `steps` are sent to the browser (their
 * components are client ones), so they take only the visitor's language.
 * Each finding's name, fix and detail come from the Website health page's
 * translations (messages.ts app.health), so the free check and the paid one
 * describe a problem the same way; English keeps its own wording below.
 *
 * Plurals are [one, other]; {placeholders} are filled in by the page.
 */

export type AuditProgressCopy = {
  assets: { label: string; lines: [string, string] }[];
  working: string;
  building: string;
  usually: string;
  progressAria: string;
};

export type AuditStepsCopy = {
  yourAssets: string;
  done: string;
  openAny: string;
  assetLabels: [string, string, string];
  pagesRead: [string, string];
  termPages: string;
  noteFive: string;
  platform: string;
  custom: string;
  platformDetected: string;
  platformNone: string;
  language: string;
  notSet: string;
  languageDeclared: string;
  languageNone: string;
  nothingWrong: [string, string];
  toFix: [string, string];
  /** {score}, {pages} */
  scoredOn: [string, string];
  nothingWrongBody: string;
  inOrder: string;
  pageCount: [string, string];
  moreWhenJoin: string;
  /** {allowed}, {total} */
  everyoneCanRead: string;
  assistantsBlocked: [string, string];
  robotsAllAllowed: string;
  robotsBlocks: string;
  profileNote: string;
  linkOutAlready: string;
};

export type AuditResultCopy = {
  outOf: string;
  critical: string;
  warnings: string;
  suggestions: string;
  nothingWrongShort: string;
  eyebrowAudit: string;
  notAssessedLabel: string;
  notAssessedOne: string;
  notAssessedMany: string;
  langNote: string;
  langMissing: string;
  platformNote: string;
  platformMissing: string;
  pagesNote: string;
  crawlersTitle: string;
  crawlersAll: string;
  issuesBefore: string;
  issuesAccent: string;
  noIssues: string;
  homepage: string;
  effort: { minutes: string; hour: string; longer: string };
  needsDev: string;
  linksOutTitle: string;
  linksOutBody: string;
  hidden: [string, string];
  seePricing: string;
  /** {price} */
  plansStart: string;
  cached: string;
};

export type AuditCopy = {
  metaTitle: string;
  metaDescription: string;
  eyebrow: string;
  titleBefore: string;
  titleAccent: string;
  titleAfter: string;
  intro: string;
  /** {domain} */
  srTitle: string;
  progress: AuditProgressCopy;
  steps: AuditStepsCopy;
  result: AuditResultCopy;
};

export const AUDIT_COPY: Record<Locale, AuditCopy> = {
  en: {
    metaTitle: "Free website check",
    metaDescription: "See what is holding your website back on Google and whether AI assistants can read your site. No account needed.",
    eyebrow: "Free website check",
    titleBefore: "Your free",
    titleAccent: "growth plan",
    titleAfter: "",
    intro:
      "Enter your website and we will read your pages, score them, and show you what is holding you back on Google - and whether AI assistants can read your site at all.",
    srTitle: "Your free growth plan for {domain}",
    progress: {
      assets: [
        { label: "AI SEO Audit", lines: ["Opening {domain} and mapping the site…", "Crawling pages & detecting the platform behind {domain}"] },
        { label: "Personalized Growth Plan", lines: ["Scoring titles, headings, images and links", "Ordering what to fix by what it is worth"] },
        { label: "AI Crawler Access", lines: ["Checking which AI crawlers are allowed in", "Noting the sites {domain} links out to"] },
      ],
      working: "Working on it",
      building: "Building your 3 free assets…",
      usually: "Usually under a minute.",
      progressAria: "Checking your website",
    },
    steps: {
      yourAssets: "Your 3 free assets",
      done: "Done. Here is what each one found.",
      openAny: "Open any of them to see the detail.",
      assetLabels: ["AI SEO Audit", "Personalized Growth Plan", "AI Crawler Access"],
      pagesRead: ["{count} page read", "{count} pages read"],
      termPages: "Pages read",
      noteFive: "Free checks read up to five.",
      platform: "Platform",
      custom: "Custom",
      platformDetected: "Detected from the markup.",
      platformNone: "No common platform recognised.",
      language: "Language",
      notSet: "Not set",
      languageDeclared: "What the page declares.",
      languageNone: "No lang attribute - engines have to guess.",
      nothingWrong: ["Nothing wrong on the page we read", "Nothing wrong on the pages we read"],
      toFix: ["{count} thing to fix", "{count} things to fix"],
      scoredOn: ["scored {score} of 100 on {pages} page", "scored {score} of 100 on {pages} pages"],
      nothingWrongBody: "We found nothing wrong on the pages we read, which is rarer than it sounds.",
      inOrder: "In the order worth doing them. The full list is below, each with what to change.",
      pageCount: ["{count} page", "{count} pages"],
      moreWhenJoin: "{count} more you get when you join.",
      everyoneCanRead: "Every AI assistant can read you · {allowed}/{total}",
      assistantsBlocked: ["{count} AI assistant is blocked", "{count} AI assistants are blocked"],
      robotsAllAllowed: "Your robots.txt lets every major AI crawler through, so you can be cited in their answers.",
      robotsBlocks: "Your robots.txt blocks {count} of them. They cannot cite a site they are not allowed to read.",
      profileNote:
        "When you add your website to an account, we read it to fill in your business profile. Backlinks start with your plan: host an article for a business in a related field and earn a link back to your site.",
      linkOutAlready: "Sites you already link out to",
    },
    result: {
      outOf: "of 100",
      critical: "critical",
      warnings: "warnings",
      suggestions: "suggestions",
      nothingWrongShort: "Nothing wrong on the pages we read.",
      eyebrowAudit: "AI SEO audit",
      notAssessedLabel: "Not assessed:",
      notAssessedOne: "these need more than one page, and only one was read",
      notAssessedMany: "these need more pages than this check reads",
      langNote: "What the page declares.",
      langMissing: "No lang attribute - search engines have to guess.",
      platformNote: "What your site is built on.",
      platformMissing: "We could not recognise a common platform.",
      pagesNote: "Free checks read up to five pages.",
      crawlersTitle: "Can AI assistants read your site?",
      crawlersAll: "Your robots.txt lets every major AI crawler through.",
      issuesBefore: "Issues we",
      issuesAccent: "found",
      noIssues:
        "We found nothing wrong on the pages we read. Sign up and we will check your whole site, then start finding the searches your customers use.",
      homepage: "homepage",
      effort: { minutes: "minutes", hour: "an hour", longer: "longer" },
      needsDev: ", may need your developer",
      linksOutTitle: "Sites you link out to",
      linksOutBody: "Read from your own pages. Useful for spotting links you did not mean to give away.",
      hidden: ["{count} more thing to fix", "{count} more things to fix"],
      seePricing: "See pricing",
      plansStart: "Plans start at {price} a month. ",
      cached: "Showing a check from the last 24 hours.",
    },
  },
  es: {
    metaTitle: "Revisión gratuita de su web",
    metaDescription: "Vea qué frena a su web en Google y si los asistentes de IA pueden leerla. Sin necesidad de cuenta.",
    eyebrow: "Revisión gratuita de su web",
    titleBefore: "Su",
    titleAccent: "plan de crecimiento",
    titleAfter: "gratuito",
    intro:
      "Introduzca su web y leeremos sus páginas, las puntuaremos y le mostraremos qué le frena en Google, y si los asistentes de IA pueden siquiera leer su web.",
    srTitle: "Su plan de crecimiento gratuito para {domain}",
    progress: {
      assets: [
        { label: "Auditoría SEO con IA", lines: ["Abriendo {domain} y trazando el mapa de la web…", "Rastreando páginas y detectando la plataforma de {domain}"] },
        { label: "Plan de crecimiento personalizado", lines: ["Puntuando títulos, encabezados, imágenes y enlaces", "Ordenando qué arreglar según lo que vale"] },
        {
          label: "Acceso de rastreadores de IA",
          lines: ["Comprobando qué rastreadores de IA tienen acceso", "Anotando los sitios a los que enlaza {domain}"],
        },
      ],
      working: "Manos a la obra",
      building: "Preparando sus 3 recursos gratuitos…",
      usually: "Suele tardar menos de un minuto.",
      progressAria: "Comprobando su web",
    },
    steps: {
      yourAssets: "Sus 3 recursos gratuitos",
      done: "Listo. Esto es lo que ha encontrado cada uno.",
      openAny: "Abra cualquiera para ver el detalle.",
      assetLabels: ["Auditoría SEO con IA", "Plan de crecimiento personalizado", "Acceso de rastreadores de IA"],
      pagesRead: ["{count} página leída", "{count} páginas leídas"],
      termPages: "Páginas leídas",
      noteFive: "Las revisiones gratuitas leen hasta cinco.",
      platform: "Plataforma",
      custom: "A medida",
      platformDetected: "Detectada a partir del código.",
      platformNone: "No se reconoce ninguna plataforma habitual.",
      language: "Idioma",
      notSet: "Sin definir",
      languageDeclared: "Lo que declara la página.",
      languageNone: "Sin atributo lang: los buscadores tienen que adivinarlo.",
      nothingWrong: ["Nada que corregir en la página que leímos", "Nada que corregir en las páginas que leímos"],
      toFix: ["{count} cosa que arreglar", "{count} cosas que arreglar"],
      scoredOn: ["puntuación de {score} sobre 100 en {pages} página", "puntuación de {score} sobre 100 en {pages} páginas"],
      nothingWrongBody: "No encontramos nada que corregir en las páginas que leímos, algo más raro de lo que parece.",
      inOrder: "En el orden en que conviene hacerlas. La lista completa está más abajo, cada una con lo que hay que cambiar.",
      pageCount: ["{count} página", "{count} páginas"],
      moreWhenJoin: "{count} más cuando se une.",
      everyoneCanRead: "Todos los asistentes de IA pueden leerle · {allowed}/{total}",
      assistantsBlocked: ["{count} asistente de IA está bloqueado", "{count} asistentes de IA están bloqueados"],
      robotsAllAllowed: "Su robots.txt deja pasar a todos los grandes rastreadores de IA, así que pueden citarle en sus respuestas.",
      robotsBlocks: "Su robots.txt bloquea a {count} de ellos. No pueden citar una web que no se les permite leer.",
      profileNote:
        "Cuando añade su web a una cuenta, la leemos para rellenar su perfil de empresa. Los backlinks empiezan con su plan: aloje un artículo de un negocio de un sector relacionado y gane un enlace hacia su web.",
      linkOutAlready: "Webs a las que ya enlaza",
    },
    result: {
      outOf: "de 100",
      critical: "críticos",
      warnings: "avisos",
      suggestions: "sugerencias",
      nothingWrongShort: "Nada que corregir en las páginas que leímos.",
      eyebrowAudit: "Auditoría SEO con IA",
      notAssessedLabel: "Sin evaluar:",
      notAssessedOne: "necesitan más de una página, y solo se leyó una",
      notAssessedMany: "necesitan más páginas de las que lee esta revisión",
      langNote: "Lo que declara la página.",
      langMissing: "Sin atributo lang: los buscadores tienen que adivinarlo.",
      platformNote: "Sobre qué está construida su web.",
      platformMissing: "No pudimos reconocer ninguna plataforma habitual.",
      pagesNote: "Las revisiones gratuitas leen hasta cinco páginas.",
      crawlersTitle: "¿Pueden los asistentes de IA leer su web?",
      crawlersAll: "Su robots.txt deja pasar a todos los grandes rastreadores de IA.",
      issuesBefore: "Problemas que hemos",
      issuesAccent: "encontrado",
      noIssues:
        "No encontramos nada que corregir en las páginas que leímos. Regístrese y revisaremos toda su web, y empezaremos a encontrar las búsquedas que usan sus clientes.",
      homepage: "página de inicio",
      effort: { minutes: "unos minutos", hour: "una hora", longer: "más tiempo" },
      needsDev: ", puede necesitar a su desarrollador",
      linksOutTitle: "Webs a las que enlaza",
      linksOutBody: "Leídas de sus propias páginas. Útil para detectar enlaces que no quería regalar.",
      hidden: ["{count} cosa más que arreglar", "{count} cosas más que arreglar"],
      seePricing: "Ver precios",
      plansStart: "Planes desde {price} al mes. ",
      cached: "Mostrando una revisión de las últimas 24 horas.",
    },
  },
  fr: {
    metaTitle: "Vérification gratuite de votre site",
    metaDescription: "Découvrez ce qui freine votre site sur Google et si les assistants d’IA peuvent le lire. Sans compte.",
    eyebrow: "Vérification gratuite de votre site",
    titleBefore: "Votre",
    titleAccent: "plan de croissance",
    titleAfter: "gratuit",
    intro:
      "Saisissez votre site : nous lisons vos pages, leur attribuons un score et vous montrons ce qui vous freine sur Google, et si les assistants d’IA peuvent seulement lire votre site.",
    srTitle: "Votre plan de croissance gratuit pour {domain}",
    progress: {
      assets: [
        { label: "Audit SEO par IA", lines: ["Ouverture de {domain} et cartographie du site…", "Exploration des pages et détection de la plateforme de {domain}"] },
        {
          label: "Plan de croissance personnalisé",
          lines: ["Notation des titres, intertitres, images et liens", "Classement de ce qu’il faut corriger selon ce que cela rapporte"],
        },
        {
          label: "Accès des robots d’IA",
          lines: ["Vérification des robots d’IA autorisés", "Relevé des sites vers lesquels {domain} fait des liens"],
        },
      ],
      working: "C’est parti",
      building: "Préparation de vos 3 ressources gratuites…",
      usually: "En général moins d’une minute.",
      progressAria: "Vérification de votre site",
    },
    steps: {
      yourAssets: "Vos 3 ressources gratuites",
      done: "Terminé. Voici ce que chacune a trouvé.",
      openAny: "Ouvrez-en une pour voir le détail.",
      assetLabels: ["Audit SEO par IA", "Plan de croissance personnalisé", "Accès des robots d’IA"],
      pagesRead: ["{count} page lue", "{count} pages lues"],
      termPages: "Pages lues",
      noteFive: "Les vérifications gratuites en lisent jusqu’à cinq.",
      platform: "Plateforme",
      custom: "Sur mesure",
      platformDetected: "Détectée à partir du code.",
      platformNone: "Aucune plateforme courante reconnue.",
      language: "Langue",
      notSet: "Non définie",
      languageDeclared: "Ce que déclare la page.",
      languageNone: "Pas d’attribut lang : les moteurs doivent deviner.",
      nothingWrong: ["Rien à corriger sur la page lue", "Rien à corriger sur les pages lues"],
      toFix: ["{count} point à corriger", "{count} points à corriger"],
      scoredOn: ["score de {score} sur 100 sur {pages} page", "score de {score} sur 100 sur {pages} pages"],
      nothingWrongBody: "Nous n’avons rien trouvé à corriger sur les pages lues, ce qui est plus rare qu’on ne le croit.",
      inOrder: "Dans l’ordre où il vaut la peine de les traiter. La liste complète est plus bas, chacun avec ce qu’il faut changer.",
      pageCount: ["{count} page", "{count} pages"],
      moreWhenJoin: "{count} de plus en vous inscrivant.",
      everyoneCanRead: "Tous les assistants d’IA peuvent vous lire · {allowed}/{total}",
      assistantsBlocked: ["{count} assistant d’IA est bloqué", "{count} assistants d’IA sont bloqués"],
      robotsAllAllowed: "Votre robots.txt laisse passer tous les grands robots d’IA : vous pouvez être cité dans leurs réponses.",
      robotsBlocks: "Votre robots.txt en bloque {count}. Ils ne peuvent pas citer un site qu’ils n’ont pas le droit de lire.",
      profileNote:
        "Quand vous ajoutez votre site à un compte, nous le lisons pour remplir votre profil d’entreprise. Les backlinks commencent avec votre formule : hébergez un article pour une entreprise d’un secteur proche et gagnez un lien vers votre site.",
      linkOutAlready: "Sites vers lesquels vous faites déjà des liens",
    },
    result: {
      outOf: "sur 100",
      critical: "critiques",
      warnings: "avertissements",
      suggestions: "suggestions",
      nothingWrongShort: "Rien à corriger sur les pages lues.",
      eyebrowAudit: "Audit SEO par IA",
      notAssessedLabel: "Non évalué :",
      notAssessedOne: "ces vérifications demandent plus d’une page, et une seule a été lue",
      notAssessedMany: "ces vérifications demandent plus de pages que cette analyse n’en lit",
      langNote: "Ce que déclare la page.",
      langMissing: "Pas d’attribut lang : les moteurs de recherche doivent deviner.",
      platformNote: "Ce sur quoi votre site est construit.",
      platformMissing: "Nous n’avons reconnu aucune plateforme courante.",
      pagesNote: "Les vérifications gratuites lisent jusqu’à cinq pages.",
      crawlersTitle: "Les assistants d’IA peuvent-ils lire votre site ?",
      crawlersAll: "Votre robots.txt laisse passer tous les grands robots d’IA.",
      issuesBefore: "Problèmes",
      issuesAccent: "trouvés",
      noIssues:
        "Nous n’avons rien trouvé à corriger sur les pages lues. Inscrivez-vous : nous vérifierons tout votre site, puis commencerons à trouver les recherches que font vos clients.",
      homepage: "page d’accueil",
      effort: { minutes: "quelques minutes", hour: "une heure", longer: "plus longtemps" },
      needsDev: ", peut nécessiter votre développeur",
      linksOutTitle: "Sites vers lesquels vous faites des liens",
      linksOutBody: "Lus sur vos propres pages. Utile pour repérer des liens que vous ne vouliez pas offrir.",
      hidden: ["{count} autre point à corriger", "{count} autres points à corriger"],
      seePricing: "Voir les tarifs",
      plansStart: "Formules à partir de {price} par mois. ",
      cached: "Résultat d’une vérification des dernières 24 heures.",
    },
  },
  it: {
    metaTitle: "Controllo gratuito del sito",
    metaDescription: "Scopra cosa frena il suo sito su Google e se gli assistenti AI riescono a leggerlo. Senza account.",
    eyebrow: "Controllo gratuito del sito",
    titleBefore: "Il suo",
    titleAccent: "piano di crescita",
    titleAfter: "gratuito",
    intro:
      "Inserisca il suo sito: leggeremo le sue pagine, daremo loro un punteggio e le mostreremo cosa la frena su Google, e se gli assistenti AI riescono anche solo a leggere il suo sito.",
    srTitle: "Il suo piano di crescita gratuito per {domain}",
    progress: {
      assets: [
        { label: "Audit SEO con AI", lines: ["Apertura di {domain} e mappatura del sito…", "Scansione delle pagine e rilevamento della piattaforma di {domain}"] },
        { label: "Piano di crescita personalizzato", lines: ["Valutazione di titoli, intestazioni, immagini e link", "Ordinamento di cosa correggere in base a quanto vale"] },
        { label: "Accesso dei crawler AI", lines: ["Verifica dei crawler AI ammessi", "Annotazione dei siti a cui rimanda {domain}"] },
      ],
      working: "Al lavoro",
      building: "Stiamo preparando le sue 3 risorse gratuite…",
      usually: "Di solito meno di un minuto.",
      progressAria: "Controllo del suo sito",
    },
    steps: {
      yourAssets: "Le sue 3 risorse gratuite",
      done: "Fatto. Ecco cosa ha trovato ciascuna.",
      openAny: "Ne apra una per vedere i dettagli.",
      assetLabels: ["Audit SEO con AI", "Piano di crescita personalizzato", "Accesso dei crawler AI"],
      pagesRead: ["{count} pagina letta", "{count} pagine lette"],
      termPages: "Pagine lette",
      noteFive: "I controlli gratuiti ne leggono fino a cinque.",
      platform: "Piattaforma",
      custom: "Su misura",
      platformDetected: "Rilevata dal codice.",
      platformNone: "Nessuna piattaforma comune riconosciuta.",
      language: "Lingua",
      notSet: "Non impostata",
      languageDeclared: "Quella dichiarata dalla pagina.",
      languageNone: "Nessun attributo lang: i motori devono indovinare.",
      nothingWrong: ["Nulla da correggere nella pagina letta", "Nulla da correggere nelle pagine lette"],
      toFix: ["{count} cosa da correggere", "{count} cose da correggere"],
      scoredOn: ["punteggio {score} su 100 su {pages} pagina", "punteggio {score} su 100 su {pages} pagine"],
      nothingWrongBody: "Non abbiamo trovato nulla da correggere nelle pagine lette, ed è più raro di quanto sembri.",
      inOrder: "Nell’ordine in cui conviene affrontarle. L’elenco completo è qui sotto, ognuna con cosa cambiare.",
      pageCount: ["{count} pagina", "{count} pagine"],
      moreWhenJoin: "Altre {count} quando si iscrive.",
      everyoneCanRead: "Tutti gli assistenti AI possono leggerla · {allowed}/{total}",
      assistantsBlocked: ["{count} assistente AI è bloccato", "{count} assistenti AI sono bloccati"],
      robotsAllAllowed: "Il suo robots.txt lascia passare tutti i principali crawler AI, così può essere citato nelle loro risposte.",
      robotsBlocks: "Il suo robots.txt ne blocca {count}. Non possono citare un sito che non hanno il permesso di leggere.",
      profileNote:
        "Quando aggiunge il suo sito a un account, lo leggiamo per compilare il profilo aziendale. I backlink iniziano con il piano: ospiti un articolo per un’azienda di un settore affine e guadagni un link verso il suo sito.",
      linkOutAlready: "Siti a cui già rimanda con un link",
    },
    result: {
      outOf: "su 100",
      critical: "critici",
      warnings: "avvisi",
      suggestions: "suggerimenti",
      nothingWrongShort: "Nulla da correggere nelle pagine lette.",
      eyebrowAudit: "Audit SEO con AI",
      notAssessedLabel: "Non valutato:",
      notAssessedOne: "questi controlli richiedono più di una pagina, e ne è stata letta una sola",
      notAssessedMany: "questi controlli richiedono più pagine di quante ne legga questo controllo",
      langNote: "Quella dichiarata dalla pagina.",
      langMissing: "Nessun attributo lang: i motori di ricerca devono indovinare.",
      platformNote: "La base su cui è costruito il suo sito.",
      platformMissing: "Non abbiamo riconosciuto nessuna piattaforma comune.",
      pagesNote: "I controlli gratuiti leggono fino a cinque pagine.",
      crawlersTitle: "Gli assistenti AI possono leggere il suo sito?",
      crawlersAll: "Il suo robots.txt lascia passare tutti i principali crawler AI.",
      issuesBefore: "Problemi che abbiamo",
      issuesAccent: "trovato",
      noIssues:
        "Non abbiamo trovato nulla da correggere nelle pagine lette. Si iscriva e controlleremo tutto il suo sito, poi inizieremo a trovare le ricerche che fanno i suoi clienti.",
      homepage: "home page",
      effort: { minutes: "pochi minuti", hour: "un’ora", longer: "più tempo" },
      needsDev: ", potrebbe servire il suo sviluppatore",
      linksOutTitle: "Siti a cui rimanda con un link",
      linksOutBody: "Letti dalle sue pagine. Utile per individuare link che non intendeva regalare.",
      hidden: ["Ancora {count} cosa da correggere", "Ancora {count} cose da correggere"],
      seePricing: "Vedi i prezzi",
      plansStart: "Piani a partire da {price} al mese. ",
      cached: "Risultato di un controllo delle ultime 24 ore.",
    },
  },
  de: {
    metaTitle: "Kostenlose Website-Prüfung",
    metaDescription: "Sehen Sie, was Ihre Website bei Google bremst und ob KI-Assistenten sie lesen können. Ohne Konto.",
    eyebrow: "Kostenlose Website-Prüfung",
    titleBefore: "Ihr kostenloser",
    titleAccent: "Wachstumsplan",
    titleAfter: "",
    intro:
      "Geben Sie Ihre Website ein: Wir lesen Ihre Seiten, bewerten sie und zeigen Ihnen, was Sie bei Google bremst und ob KI-Assistenten Ihre Website überhaupt lesen können.",
    srTitle: "Ihr kostenloser Wachstumsplan für {domain}",
    progress: {
      assets: [
        { label: "KI-SEO-Audit", lines: ["{domain} wird geöffnet und erfasst…", "Seiten werden gecrawlt und die Plattform hinter {domain} erkannt"] },
        { label: "Persönlicher Wachstumsplan", lines: ["Titel, Überschriften, Bilder und Links werden bewertet", "Was zu beheben ist, wird nach seinem Wert sortiert"] },
        {
          label: "Zugriff von KI-Crawlern",
          lines: ["Es wird geprüft, welche KI-Crawler zugelassen sind", "Websites werden notiert, auf die {domain} verlinkt"],
        },
      ],
      working: "In Arbeit",
      building: "Ihre 3 kostenlosen Ergebnisse werden erstellt…",
      usually: "Meist unter einer Minute.",
      progressAria: "Ihre Website wird geprüft",
    },
    steps: {
      yourAssets: "Ihre 3 kostenlosen Ergebnisse",
      done: "Fertig. Das hat jedes davon gefunden.",
      openAny: "Öffnen Sie eines, um die Details zu sehen.",
      assetLabels: ["KI-SEO-Audit", "Persönlicher Wachstumsplan", "Zugriff von KI-Crawlern"],
      pagesRead: ["{count} Seite gelesen", "{count} Seiten gelesen"],
      termPages: "Gelesene Seiten",
      noteFive: "Kostenlose Prüfungen lesen bis zu fünf.",
      platform: "Plattform",
      custom: "Individuell",
      platformDetected: "Aus dem Code erkannt.",
      platformNone: "Keine gängige Plattform erkannt.",
      language: "Sprache",
      notSet: "Nicht gesetzt",
      languageDeclared: "Was die Seite angibt.",
      languageNone: "Kein lang-Attribut: Suchmaschinen müssen raten.",
      nothingWrong: ["Nichts zu beheben auf der gelesenen Seite", "Nichts zu beheben auf den gelesenen Seiten"],
      toFix: ["{count} Punkt zu beheben", "{count} Punkte zu beheben"],
      scoredOn: ["Score {score} von 100 auf {pages} Seite", "Score {score} von 100 auf {pages} Seiten"],
      nothingWrongBody: "Wir haben auf den gelesenen Seiten nichts zu beheben gefunden, und das ist seltener, als es klingt.",
      inOrder: "In der Reihenfolge, in der es sich lohnt. Die ganze Liste steht weiter unten, jeweils mit dem, was zu ändern ist.",
      pageCount: ["{count} Seite", "{count} Seiten"],
      moreWhenJoin: "{count} weitere, wenn Sie beitreten.",
      everyoneCanRead: "Alle KI-Assistenten können Sie lesen · {allowed}/{total}",
      assistantsBlocked: ["{count} KI-Assistent ist gesperrt", "{count} KI-Assistenten sind gesperrt"],
      robotsAllAllowed: "Ihre robots.txt lässt alle großen KI-Crawler durch, sodass Sie in ihren Antworten zitiert werden können.",
      robotsBlocks: "Ihre robots.txt sperrt {count} davon. Sie können keine Website zitieren, die sie nicht lesen dürfen.",
      profileNote:
        "Wenn Sie Ihre Website zu einem Konto hinzufügen, lesen wir sie, um Ihr Unternehmensprofil auszufüllen. Backlinks beginnen mit Ihrem Tarif: Hosten Sie einen Artikel für ein Unternehmen aus einer verwandten Branche und verdienen Sie einen Link zu Ihrer Website.",
      linkOutAlready: "Websites, auf die Sie bereits verlinken",
    },
    result: {
      outOf: "von 100",
      critical: "kritisch",
      warnings: "Warnungen",
      suggestions: "Vorschläge",
      nothingWrongShort: "Nichts zu beheben auf den gelesenen Seiten.",
      eyebrowAudit: "KI-SEO-Audit",
      notAssessedLabel: "Nicht bewertet:",
      notAssessedOne: "diese Prüfungen brauchen mehr als eine Seite, und nur eine wurde gelesen",
      notAssessedMany: "diese Prüfungen brauchen mehr Seiten, als diese Prüfung liest",
      langNote: "Was die Seite angibt.",
      langMissing: "Kein lang-Attribut: Suchmaschinen müssen raten.",
      platformNote: "Worauf Ihre Website aufgebaut ist.",
      platformMissing: "Wir konnten keine gängige Plattform erkennen.",
      pagesNote: "Kostenlose Prüfungen lesen bis zu fünf Seiten.",
      crawlersTitle: "Können KI-Assistenten Ihre Website lesen?",
      crawlersAll: "Ihre robots.txt lässt alle großen KI-Crawler durch.",
      issuesBefore: "Probleme, die wir",
      issuesAccent: "gefunden haben",
      noIssues:
        "Wir haben auf den gelesenen Seiten nichts zu beheben gefunden. Melden Sie sich an, dann prüfen wir Ihre ganze Website und finden die Suchanfragen, die Ihre Kunden verwenden.",
      homepage: "Startseite",
      effort: { minutes: "ein paar Minuten", hour: "eine Stunde", longer: "länger" },
      needsDev: ", braucht evtl. Ihren Webentwickler",
      linksOutTitle: "Websites, auf die Sie verlinken",
      linksOutBody: "Aus Ihren eigenen Seiten gelesen. Nützlich, um Links zu entdecken, die Sie nicht verschenken wollten.",
      hidden: ["{count} weiterer Punkt zu beheben", "{count} weitere Punkte zu beheben"],
      seePricing: "Preise ansehen",
      plansStart: "Tarife ab {price} im Monat. ",
      cached: "Ergebnis einer Prüfung aus den letzten 24 Stunden.",
    },
  },
  ro: {
    metaTitle: "Verificare gratuită a site-ului",
    metaDescription: "Vedeți ce vă frânează site-ul în Google și dacă asistenții AI îl pot citi. Fără să aveți nevoie de cont.",
    eyebrow: "Verificare gratuită a site-ului",
    titleBefore: "Planul dumneavoastră",
    titleAccent: "gratuit de creștere",
    titleAfter: "",
    intro:
      "Introduceți adresa site-ului, iar noi vă citim paginile, le acordăm un scor și vă arătăm ce vă frânează în Google - și dacă asistenții AI vă pot citi site-ul.",
    srTitle: "Planul dumneavoastră gratuit de creștere pentru {domain}",
    progress: {
      assets: [
        { label: "Audit SEO cu AI", lines: ["Se deschide {domain} și se cartografiază site-ul…", "Se citesc paginile și se detectează platforma din spatele {domain}"] },
        { label: "Plan de creștere personalizat", lines: ["Se evaluează titlurile, subtitlurile, imaginile și linkurile", "Se ordonează ce e de remediat după cât contează"] },
        { label: "Acces pentru crawlerele AI", lines: ["Se verifică ce crawlere AI au acces", "Se notează site-urile către care trimite {domain}"] },
      ],
      working: "Lucrăm la el",
      building: "Pregătim cele 3 rezultate gratuite…",
      usually: "De obicei, sub un minut.",
      progressAria: "Se verifică site-ul dumneavoastră",
    },
    steps: {
      yourAssets: "Cele 3 rezultate gratuite",
      done: "Gata. Iată ce a găsit fiecare.",
      openAny: "Deschideți oricare pentru a vedea detaliile.",
      assetLabels: ["Audit SEO cu AI", "Plan de creștere personalizat", "Acces pentru crawlerele AI"],
      pagesRead: ["{count} pagină citită", "{count} pagini citite"],
      termPages: "Pagini citite",
      noteFive: "Verificările gratuite citesc cel mult cinci.",
      platform: "Platformă",
      custom: "Personalizată",
      platformDetected: "Detectată din codul paginii.",
      platformNone: "Nu am recunoscut nicio platformă cunoscută.",
      language: "Limbă",
      notSet: "Nesetată",
      languageDeclared: "Ce declară pagina.",
      languageNone: "Fără atributul lang - motoarele de căutare trebuie să ghicească.",
      nothingWrong: ["Nicio problemă pe pagina citită", "Nicio problemă pe paginile citite"],
      toFix: ["{count} lucru de remediat", "De remediat: {count}"],
      scoredOn: ["scor {score} din 100 pe {pages} pagină", "scor {score} din 100 pe {pages} pagini"],
      nothingWrongBody: "Nu am găsit nicio problemă pe paginile citite, ceea ce e mai rar decât pare.",
      inOrder: "În ordinea în care merită rezolvate. Lista completă este mai jos, fiecare cu ce trebuie schimbat.",
      pageCount: ["{count} pagină", "{count} pagini"],
      moreWhenJoin: "Restul ({count}) le vedeți după ce vă creați cont.",
      everyoneCanRead: "Toți asistenții AI vă pot citi · {allowed}/{total}",
      assistantsBlocked: ["{count} asistent AI este blocat", "{count} asistenți AI sunt blocați"],
      robotsAllAllowed: "Fișierul robots.txt permite accesul tuturor crawlerelor AI importante, așa că puteți fi citat în răspunsurile lor.",
      robotsBlocks: "Fișierul robots.txt blochează {count} dintre ele. Acestea nu pot cita un site pe care nu au voie să îl citească.",
      profileNote:
        "Când adăugați site-ul într-un cont, îl citim pentru a completa profilul afacerii. Backlinkurile încep odată cu planul: găzduiți un articol pentru o afacere dintr-un domeniu apropiat și primiți în schimb un link către site-ul dumneavoastră.",
      linkOutAlready: "Site-uri către care aveți deja linkuri",
    },
    result: {
      outOf: "din 100",
      critical: "critice",
      warnings: "avertismente",
      suggestions: "sugestii",
      nothingWrongShort: "Nicio problemă pe paginile citite.",
      eyebrowAudit: "Audit SEO cu AI",
      notAssessedLabel: "Neevaluate:",
      notAssessedOne: "acestea necesită mai multe pagini, iar a fost citită doar una",
      notAssessedMany: "acestea necesită mai multe pagini decât citește această verificare",
      langNote: "Ce declară pagina.",
      langMissing: "Fără atributul lang - motoarele de căutare trebuie să ghicească.",
      platformNote: "Platforma pe care este construit site-ul.",
      platformMissing: "Nu am putut recunoaște o platformă cunoscută.",
      pagesNote: "Verificările gratuite citesc cel mult cinci pagini.",
      crawlersTitle: "Vă pot citi asistenții AI site-ul?",
      crawlersAll: "Fișierul robots.txt permite accesul tuturor crawlerelor AI importante.",
      issuesBefore: "Probleme",
      issuesAccent: "găsite",
      noIssues:
        "Nu am găsit nicio problemă pe paginile citite. Creați un cont și vă verificăm tot site-ul, apoi începem să găsim căutările pe care le folosesc clienții dumneavoastră.",
      homepage: "pagina principală",
      effort: { minutes: "câteva minute", hour: "o oră", longer: "mai mult" },
      needsDev: ", poate necesita un dezvoltator",
      linksOutTitle: "Site-uri către care aveți linkuri",
      linksOutBody: "Preluate din propriile pagini. Util pentru a observa linkuri pe care nu ați vrut să le oferiți.",
      hidden: ["Încă {count} lucru de remediat", "Încă de remediat: {count}"],
      seePricing: "Vedeți prețurile",
      plansStart: "Planurile încep de la {price} pe lună. ",
      cached: "Se afișează o verificare din ultimele 24 de ore.",
    },
  },
};

