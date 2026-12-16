import type { Effort, PlanBucket } from "@/lib/audit/interactive/plan";
import type { Locale } from "@/lib/i18n/config";

/**
 * The words the 16 Dec ticket adds to the interactive audit ("more engaging
 * and interactive, with options to unlock"), in all six languages: the two
 * dials, the fix-first plan, the numbers counted on the site, the Google and
 * sharing previews, setting a finding aside, what each kind of account opens,
 * and the tips shown while a scan runs. The steps of each fix are in
 * dec16-audit-steps.ts; the report's older words stay in dec12-s7.ts.
 *
 * Formal address, short sentences, no promise the product does not keep: a
 * free account sees the same findings of this report as a visitor; the free
 * trial and the paid plans open all of them (lib/audit/interactive/viewer.ts).
 *
 * Placeholders are {name}. Plurals are "one|many", Romanian "one|few|other"
 * (lib/i18n/format.ts plural).
 */

export type AuditReportExtraCopy = {
  dials: {
    now: string;
    estimate: string;
    estimateAria: string;
    /** Under the second dial. */
    after: string;
    note: string;
    speedNote: string;
    fixesTitle: string;
    fixesHint: string;
  };
  jump: { label: string; plan: string; areas: string; google: string; share: string };
  plan: { title: string; intro: string; buckets: Record<PlanBucket, string>; locked: string; empty: string; open: string };
  steps: { title: string; show: string; hide: string; check: string };
  effort: Record<Effort, string>;
  aside: { set: string; title: string; note: string; back: string; done: string; restored: string; card: string; print: string };
  locked: { title: string; body: string; counted: string; areaTitle: string; more: string; print: string };
  google: {
    title: string;
    intro: string;
    tabs: string;
    computer: string;
    phone: string;
    titleLabel: string;
    descriptionLabel: string;
    length: string;
    cut: string;
    noTitle: string;
    noDescription: string;
    verdict: { good: string; long: string; short: string; missing: string };
  };
  sharing: {
    title: string;
    intro: string;
    tabs: string;
    chat: string;
    post: string;
    x: string;
    noPicture: string;
    pictureFailed: string;
    noTitle: string;
    noTitleAtAll: string;
    noDescription: string;
    allSet: string;
  };
  speed: { phone: string; computer: string; measured: string };
  dialog: {
    title: string;
    anonBody: string;
    freeBody: string;
    /** The free account's, when it has had its trial (or no trial is offered). */
    usedBody: string;
    planTitle: string;
    accountTitle: string;
    accountPoints: [string, string, string];
    accountCta: string;
    trialTitle: string;
    trialPoints: [string, string, string];
    /** The trial's length, for {days}. */
    days: string;
    trialCta: string;
    freeCta: string;
    link: string;
  };
  print: string;
  /** Teasers: a number from the report, for findings still locked. One sentence per check, plural by {count}. */
  counted: Record<string, string>;
};

export type AuditScanExtraCopy = { title: string; next: string; tips: string[] };

export type Dec16AuditCopy = { report: AuditReportExtraCopy; scan: AuditScanExtraCopy };

const EN: Dec16AuditCopy = {
  report: {
    dials: {
      now: "Score now",
      estimate: "Estimate",
      estimateAria: "Estimated score: {score} out of 100",
      after: "after {count} fix|after {count} fixes",
      note: "An estimate: your score worked out again as if the ticked fixes were done. It is not a promise about your place in Google.",
      speedNote: "Speed is measured by a test, so a speed fix only counts once it is measured again.",
      fixesTitle: "Start here",
      fixesHint: "Untick a fix to see the score without it.",
    },
    jump: { label: "Go to", plan: "Plan", areas: "Areas", google: "Google", share: "Sharing" },
    plan: {
      title: "What to fix first",
      intro: "Ordered by how serious each problem is and how long the fix usually takes.",
      buckets: { week: "This week", weeks: "Next two weeks", month: "This month", later: "Later" },
      locked: "{count} more, locked|{count} more, locked",
      empty: "Nothing here",
      open: "Open: {name}",
    },
    steps: { title: "Step by step", show: "Show the steps", hide: "Hide the steps", check: "How you will know it worked" },
    effort: { minutes: "A few minutes", hour: "About an hour", longer: "Takes longer" },
    aside: {
      set: "This is intentional",
      title: "Set aside by you ({count})",
      note: "These are out of the list and the estimate. The choice is saved in this browser only, also when you are signed in. Other people still see them.",
      back: "Bring back",
      done: "Set aside: {name}",
      restored: "Back in the list: {name}",
      card: "{count} set aside|{count} set aside",
      print: "{count} finding was set aside and is not listed here.|{count} findings were set aside and are not listed here.",
    },
    locked: {
      title: "{count} more finding on this website|{count} more findings on this website",
      body: "Found in the same check. The free trial and the paid plans open the full report.",
      counted: "Counted on this website",
      areaTitle: "{count} more in this area|{count} more in this area",
      more: "and {count} more|and {count} more",
      print: "{count} more finding is locked.|{count} more findings are locked.",
    },
    google: {
      title: "Your homepage in Google",
      intro: "This is how the result can look. Google sometimes chooses other words from the page.",
      tabs: "Device",
      computer: "Computer",
      phone: "Phone",
      titleLabel: "Title",
      descriptionLabel: "Description",
      length: "{count} character, about {max} fit|{count} characters, about {max} fit",
      cut: "Cut off:",
      noTitle: "The page has no title, so Google makes one up.",
      noDescription: "The page has no description, so Google picks a sentence from the page.",
      verdict: { good: "Good length", long: "Too long", short: "Short", missing: "Missing" },
    },
    sharing: {
      title: "Your link when people share it",
      intro: "Read from your homepage's sharing tags. Each app draws it in its own way.",
      tabs: "Where it is shared",
      chat: "Chat",
      post: "Social post",
      x: "X",
      noPicture: "No picture is set (og:image), so the link is shared without one.",
      pictureFailed: "A picture is set, but it did not load here. Check that its address opens.",
      noTitle: "No sharing title is set (og:title), so the page title is used.",
      noTitleAtAll: "There is no title at all, so only the address is shown.",
      noDescription: "No sharing description is set (og:description). Some apps show none.",
      allSet: "Picture, title and description are all set.",
    },
    speed: { phone: "Phone", computer: "Computer", measured: "Measured {date}" },
    dialog: {
      title: "See the rest of this report",
      anonBody: "{count} more finding about {domain} is ready. The free trial or any paid plan opens it.|{count} more findings about {domain} are ready. The free trial or any paid plan opens them.",
      freeBody:
        "Your free account shows the same findings as this page. {count} more about {domain} opens with the free trial or a paid plan.|Your free account shows the same findings as this page. {count} more about {domain} open with the free trial or a paid plan.",
      usedBody:
        "Your free account shows the same findings as this page. {count} more about {domain} opens with a paid plan.|Your free account shows the same findings as this page. {count} more about {domain} open with a paid plan.",
      planTitle: "Paid plan",
      accountTitle: "Free account",
      accountPoints: ["This report as you see it now", "One check a month of your own website, up to {freePages} pages", "No card needed"],
      accountCta: "Create a free account",
      trialTitle: "Free trial or paid plan",
      trialPoints: ["Every finding in this report, with its pages and steps", "A check of up to {pages} pages of your website", "Trial: {days} free. Card or PayPal needed; the plan then starts unless you cancel"],
      days: "{count} day|{count} days",
      trialCta: "Start the free trial",
      freeCta: "See the plans",
      link: "Keep this link. With the trial or a plan, the full report opens right here.",
    },
    print: "Save as PDF",
    counted: {
      broken_page: "{count} linked page that does not open|{count} linked pages that do not open",
      noindex: "{count} page hidden from Google|{count} pages hidden from Google",
      images_missing_alt: "{count} picture without a description|{count} pictures without a description",
      missing_title: "{count} page without a title|{count} pages without a title",
      title_too_long: "{count} page title too long for Google|{count} page titles too long for Google",
      title_too_short: "{count} very short page title|{count} very short page titles",
      missing_meta_description: "{count} page without a search description|{count} pages without a search description",
      meta_description_too_long: "{count} search description too long|{count} search descriptions too long",
      meta_description_too_short: "{count} very short search description|{count} very short search descriptions",
      missing_h1: "{count} page without a main heading|{count} pages without a main heading",
      multiple_h1: "{count} page with several main headings|{count} pages with several main headings",
      thin_content: "{count} page with very little text|{count} pages with very little text",
      missing_lang: "{count} page that does not say its language|{count} pages that do not say their language",
      missing_canonical: "{count} page without a main address set|{count} pages without a main address set",
      no_viewport: "{count} page not set up for phones|{count} pages not set up for phones",
      ai_crawlers_blocked: "{count} AI crawler blocked|{count} AI crawlers blocked",
    },
  },
  scan: {
    title: "While you wait",
    next: "Next tip",
    tips: [
      "Google shows about 60 characters of a page title. Put the most important words first.",
      "Write each page's description for a person: what they find there and why to open it.",
      "Answer one question per section, and put the answer in the first sentence below the heading.",
      "Give every picture a short description. Screen readers read it aloud and image search uses it.",
      "Use the same name, address and phone number on your website and on your Google Business profile.",
      "Large pictures often make a page slow on a phone. Resize them before you upload them.",
    ],
  },
};

const ES: Dec16AuditCopy = {
  report: {
    dials: {
      now: "Puntuación actual",
      estimate: "Estimación",
      estimateAria: "Puntuación estimada: {score} de 100",
      after: "tras {count} arreglo|tras {count} arreglos",
      note: "Es una estimación: su puntuación calculada de nuevo como si los arreglos marcados estuvieran hechos. No es una promesa sobre su posición en Google.",
      speedNote: "La velocidad se mide con una prueba: un arreglo de velocidad solo cuenta cuando se vuelve a medir.",
      fixesTitle: "Empiece por aquí",
      fixesHint: "Desmarque un arreglo para ver la puntuación sin él.",
    },
    jump: { label: "Ir a", plan: "Plan", areas: "Áreas", google: "Google", share: "Compartir" },
    plan: {
      title: "Qué arreglar primero",
      intro: "Ordenado por la gravedad de cada problema y por el tiempo que suele llevar el arreglo.",
      buckets: { week: "Esta semana", weeks: "Próximas dos semanas", month: "Este mes", later: "Más adelante" },
      locked: "{count} más, bloqueado|{count} más, bloqueados",
      empty: "Nada aquí",
      open: "Abrir: {name}",
    },
    steps: { title: "Paso a paso", show: "Ver los pasos", hide: "Ocultar los pasos", check: "Cómo sabrá que ha funcionado" },
    effort: { minutes: "Unos minutos", hour: "Alrededor de una hora", longer: "Lleva más tiempo" },
    aside: {
      set: "Es intencionado",
      title: "Apartados por usted ({count})",
      note: "Quedan fuera de la lista y de la estimación. La elección se guarda solo en este navegador, también si ha iniciado sesión. Las demás personas los siguen viendo.",
      back: "Recuperar",
      done: "Apartado: {name}",
      restored: "De nuevo en la lista: {name}",
      card: "{count} apartado|{count} apartados",
      print: "Se apartó {count} hallazgo, que no aparece aquí.|Se apartaron {count} hallazgos, que no aparecen aquí.",
    },
    locked: {
      title: "{count} hallazgo más en esta web|{count} hallazgos más en esta web",
      body: "Encontrados en la misma revisión. La prueba gratuita y los planes de pago abren el informe completo.",
      counted: "Contado en esta web",
      areaTitle: "{count} más en esta área|{count} más en esta área",
      more: "y {count} más|y {count} más",
      print: "{count} hallazgo más está bloqueado.|{count} hallazgos más están bloqueados.",
    },
    google: {
      title: "Su página de inicio en Google",
      intro: "Así puede verse el resultado. A veces Google elige otras palabras de la página.",
      tabs: "Dispositivo",
      computer: "Ordenador",
      phone: "Móvil",
      titleLabel: "Título",
      descriptionLabel: "Descripción",
      length: "{count} carácter, caben unos {max}|{count} caracteres, caben unos {max}",
      cut: "Se corta:",
      noTitle: "La página no tiene título, así que Google inventa uno.",
      noDescription: "La página no tiene descripción, así que Google elige una frase de la página.",
      verdict: { good: "Buena longitud", long: "Demasiado texto", short: "Poco texto", missing: "Falta" },
    },
    sharing: {
      title: "Su enlace cuando alguien lo comparte",
      intro: "Leído de las etiquetas para compartir de su página de inicio. Cada aplicación lo muestra a su manera.",
      tabs: "Dónde se comparte",
      chat: "Chat",
      post: "Publicación",
      x: "X",
      noPicture: "No hay imagen definida (og:image), así que el enlace se comparte sin ella.",
      pictureFailed: "Hay una imagen definida, pero aquí no se cargó. Compruebe que su dirección se abre.",
      noTitle: "No hay título para compartir (og:title), así que se usa el título de la página.",
      noTitleAtAll: "No hay ningún título, así que solo se muestra la dirección.",
      noDescription: "No hay descripción para compartir (og:description). Algunas aplicaciones no muestran ninguna.",
      allSet: "La imagen, el título y la descripción están definidos.",
    },
    speed: { phone: "Móvil", computer: "Ordenador", measured: "Medido el {date}" },
    dialog: {
      title: "Vea el resto de este informe",
      anonBody:
        "Hay {count} hallazgo más sobre {domain}. Lo abre la prueba gratuita o cualquier plan de pago.|Hay {count} hallazgos más sobre {domain}. Los abre la prueba gratuita o cualquier plan de pago.",
      freeBody:
        "Su cuenta gratuita muestra los mismos hallazgos que esta página. Hay {count} más sobre {domain}: se abre con la prueba gratuita o con un plan de pago.|Su cuenta gratuita muestra los mismos hallazgos que esta página. Hay {count} más sobre {domain}: se abren con la prueba gratuita o con un plan de pago.",
      usedBody:
        "Su cuenta gratuita muestra los mismos hallazgos que esta página. Hay {count} más sobre {domain}: se abre con un plan de pago.|Su cuenta gratuita muestra los mismos hallazgos que esta página. Hay {count} más sobre {domain}: se abren con un plan de pago.",
      planTitle: "Plan de pago",
      accountTitle: "Cuenta gratuita",
      accountPoints: ["Este informe tal como lo ve ahora", "Una revisión al mes de su propia web, hasta {freePages} páginas", "Sin tarjeta"],
      accountCta: "Crear una cuenta gratuita",
      trialTitle: "Prueba gratuita o plan de pago",
      trialPoints: ["Todos los hallazgos de este informe, con sus páginas y pasos", "Una revisión de hasta {pages} páginas de su web", "Prueba: {days} gratis. Requiere tarjeta o PayPal; después empieza el plan salvo que cancele"],
      days: "{count} día|{count} días",
      trialCta: "Empezar la prueba gratuita",
      freeCta: "Ver los planes",
      link: "Guarde este enlace. Con la prueba o un plan, el informe completo se abre aquí mismo.",
    },
    print: "Guardar como PDF",
    counted: {
      broken_page: "{count} página enlazada que no se abre|{count} páginas enlazadas que no se abren",
      noindex: "{count} página oculta para Google|{count} páginas ocultas para Google",
      images_missing_alt: "{count} imagen sin descripción|{count} imágenes sin descripción",
      missing_title: "{count} página sin título|{count} páginas sin título",
      title_too_long: "{count} título demasiado largo para Google|{count} títulos demasiado largos para Google",
      title_too_short: "{count} título muy corto|{count} títulos muy cortos",
      missing_meta_description: "{count} página sin descripción para buscadores|{count} páginas sin descripción para buscadores",
      meta_description_too_long: "{count} descripción demasiado larga|{count} descripciones demasiado largas",
      meta_description_too_short: "{count} descripción muy corta|{count} descripciones muy cortas",
      missing_h1: "{count} página sin encabezado principal|{count} páginas sin encabezado principal",
      multiple_h1: "{count} página con varios encabezados principales|{count} páginas con varios encabezados principales",
      thin_content: "{count} página con muy poco texto|{count} páginas con muy poco texto",
      missing_lang: "{count} página que no indica su idioma|{count} páginas que no indican su idioma",
      missing_canonical: "{count} página sin dirección principal definida|{count} páginas sin dirección principal definida",
      no_viewport: "{count} página sin preparar para móviles|{count} páginas sin preparar para móviles",
      ai_crawlers_blocked: "{count} rastreador de IA bloqueado|{count} rastreadores de IA bloqueados",
    },
  },
  scan: {
    title: "Mientras espera",
    next: "Siguiente consejo",
    tips: [
      "Google muestra unos 60 caracteres del título de una página. Ponga primero las palabras más importantes.",
      "Escriba la descripción de cada página para una persona: qué encontrará y por qué abrirla.",
      "Responda a una pregunta por sección y ponga la respuesta en la primera frase bajo el encabezado.",
      "Dé a cada imagen una descripción breve. Los lectores de pantalla la leen y la búsqueda de imágenes la usa.",
      "Use el mismo nombre, dirección y teléfono en su web y en su perfil de empresa de Google.",
      "Las imágenes grandes suelen hacer lenta una página en el móvil. Reduzca su tamaño antes de subirlas.",
    ],
  },
};

const FR: Dec16AuditCopy = {
  report: {
    dials: {
      now: "Score actuel",
      estimate: "Estimation",
      estimateAria: "Score estimé : {score} sur 100",
      after: "après {count} correction|après {count} corrections",
      note: "C'est une estimation : votre score recalculé comme si les corrections cochées étaient faites. Ce n'est pas une promesse sur votre place dans Google.",
      speedNote: "La vitesse est mesurée par un test : une correction de vitesse ne compte qu'après une nouvelle mesure.",
      fixesTitle: "Commencez ici",
      fixesHint: "Décochez une correction pour voir le score sans elle.",
    },
    jump: { label: "Aller à", plan: "Plan", areas: "Domaines", google: "Google", share: "Partage" },
    plan: {
      title: "Que corriger en premier",
      intro: "Classé selon la gravité de chaque problème et le temps que demande en général la correction.",
      buckets: { week: "Cette semaine", weeks: "Les deux prochaines semaines", month: "Ce mois-ci", later: "Plus tard" },
      locked: "{count} autre, verrouillé|{count} autres, verrouillés",
      empty: "Rien ici",
      open: "Ouvrir : {name}",
    },
    steps: { title: "Étape par étape", show: "Voir les étapes", hide: "Masquer les étapes", check: "Comment savoir que c'est réglé" },
    effort: { minutes: "Quelques minutes", hour: "Environ une heure", longer: "Plus long" },
    aside: {
      set: "C'est voulu",
      title: "Mis de côté par vous ({count})",
      note: "Ils ne comptent plus dans la liste ni dans l'estimation. Ce choix est enregistré dans ce navigateur uniquement, même si vous êtes connecté. Les autres personnes les voient toujours.",
      back: "Remettre",
      done: "Mis de côté : {name}",
      restored: "De retour dans la liste : {name}",
      card: "{count} mis de côté|{count} mis de côté",
      print: "{count} constat a été mis de côté et n'apparaît pas ici.|{count} constats ont été mis de côté et n'apparaissent pas ici.",
    },
    locked: {
      title: "{count} autre constat sur ce site|{count} autres constats sur ce site",
      body: "Relevés lors de la même analyse. L'essai gratuit et les offres payantes ouvrent le rapport complet.",
      counted: "Compté sur ce site",
      areaTitle: "{count} autre dans ce domaine|{count} autres dans ce domaine",
      more: "et {count} autre|et {count} autres",
      print: "{count} autre constat est verrouillé.|{count} autres constats sont verrouillés.",
    },
    google: {
      title: "Votre page d'accueil dans Google",
      intro: "Voici à quoi le résultat peut ressembler. Google choisit parfois d'autres mots de la page.",
      tabs: "Appareil",
      computer: "Ordinateur",
      phone: "Téléphone",
      titleLabel: "Titre",
      descriptionLabel: "Description",
      length: "{count} caractère, environ {max} affichés|{count} caractères, environ {max} affichés",
      cut: "Partie coupée :",
      noTitle: "La page n'a pas de titre : Google en invente un.",
      noDescription: "La page n'a pas de description : Google choisit une phrase de la page.",
      verdict: { good: "Bonne longueur", long: "Trop de texte", short: "Peu de texte", missing: "Absent" },
    },
    sharing: {
      title: "Votre lien quand on le partage",
      intro: "Lu dans les balises de partage de votre page d'accueil. Chaque application l'affiche à sa façon.",
      tabs: "Où il est partagé",
      chat: "Messagerie",
      post: "Publication",
      x: "X",
      noPicture: "Aucune image n'est définie (og:image) : le lien est partagé sans image.",
      pictureFailed: "Une image est définie, mais elle ne s'est pas chargée ici. Vérifiez que son adresse s'ouvre.",
      noTitle: "Aucun titre de partage n'est défini (og:title) : le titre de la page est utilisé.",
      noTitleAtAll: "Il n'y a aucun titre : seule l'adresse est affichée.",
      noDescription: "Aucune description de partage n'est définie (og:description). Certaines applications n'en affichent pas.",
      allSet: "L'image, le titre et la description sont tous définis.",
    },
    speed: { phone: "Téléphone", computer: "Ordinateur", measured: "Mesuré le {date}" },
    dialog: {
      title: "Voir le reste de ce rapport",
      anonBody:
        "{count} autre constat sur {domain} est prêt. L'essai gratuit ou une offre payante l'ouvre.|{count} autres constats sur {domain} sont prêts. L'essai gratuit ou une offre payante les ouvre.",
      freeBody:
        "Votre compte gratuit affiche les mêmes constats que cette page. {count} autre sur {domain} s'ouvre avec l'essai gratuit ou une offre payante.|Votre compte gratuit affiche les mêmes constats que cette page. {count} autres sur {domain} s'ouvrent avec l'essai gratuit ou une offre payante.",
      usedBody:
        "Votre compte gratuit affiche les mêmes constats que cette page. {count} autre sur {domain} s'ouvre avec une offre payante.|Votre compte gratuit affiche les mêmes constats que cette page. {count} autres sur {domain} s'ouvrent avec une offre payante.",
      planTitle: "Offre payante",
      accountTitle: "Compte gratuit",
      accountPoints: ["Ce rapport tel que vous le voyez", "Une analyse par mois de votre propre site, jusqu'à {freePages} pages", "Sans carte bancaire"],
      accountCta: "Créer un compte gratuit",
      trialTitle: "Essai gratuit ou offre payante",
      trialPoints: ["Tous les constats de ce rapport, avec leurs pages et leurs étapes", "Une analyse de votre site jusqu'à {pages} pages", "Essai : {days} sans frais. Carte ou PayPal requis ; l'offre démarre ensuite, sauf résiliation"],
      days: "{count} jour|{count} jours",
      trialCta: "Commencer l'essai gratuit",
      freeCta: "Voir les offres",
      link: "Gardez ce lien. Avec l'essai ou une offre, le rapport complet s'ouvre ici même.",
    },
    print: "Enregistrer en PDF",
    counted: {
      broken_page: "{count} page liée qui ne s'ouvre pas|{count} pages liées qui ne s'ouvrent pas",
      noindex: "{count} page cachée à Google|{count} pages cachées à Google",
      images_missing_alt: "{count} image sans description|{count} images sans description",
      missing_title: "{count} page sans titre|{count} pages sans titre",
      title_too_long: "{count} titre trop long pour Google|{count} titres trop longs pour Google",
      title_too_short: "{count} titre très court|{count} titres très courts",
      missing_meta_description: "{count} page sans description de recherche|{count} pages sans description de recherche",
      meta_description_too_long: "{count} description trop longue|{count} descriptions trop longues",
      meta_description_too_short: "{count} description très courte|{count} descriptions très courtes",
      missing_h1: "{count} page sans titre principal|{count} pages sans titre principal",
      multiple_h1: "{count} page avec plusieurs titres principaux|{count} pages avec plusieurs titres principaux",
      thin_content: "{count} page avec très peu de texte|{count} pages avec très peu de texte",
      missing_lang: "{count} page qui n'indique pas sa langue|{count} pages qui n'indiquent pas leur langue",
      missing_canonical: "{count} page sans adresse principale définie|{count} pages sans adresse principale définie",
      no_viewport: "{count} page non adaptée aux téléphones|{count} pages non adaptées aux téléphones",
      ai_crawlers_blocked: "{count} robot d'IA bloqué|{count} robots d'IA bloqués",
    },
  },
  scan: {
    title: "Pendant que vous patientez",
    next: "Conseil suivant",
    tips: [
      "Google affiche environ 60 caractères du titre d'une page. Placez les mots importants au début.",
      "Écrivez la description de chaque page pour une personne : ce qu'elle y trouve et pourquoi l'ouvrir.",
      "Répondez à une question par section, avec la réponse dans la première phrase sous le titre.",
      "Donnez une courte description à chaque image. Les lecteurs d'écran la lisent et la recherche d'images l'utilise.",
      "Utilisez le même nom, la même adresse et le même téléphone sur votre site et sur votre fiche d'établissement Google.",
      "De grandes images ralentissent souvent une page sur téléphone. Réduisez-les avant de les mettre en ligne.",
    ],
  },
};

const IT: Dec16AuditCopy = {
  report: {
    dials: {
      now: "Punteggio attuale",
      estimate: "Stima",
      estimateAria: "Punteggio stimato: {score} su 100",
      after: "dopo {count} correzione|dopo {count} correzioni",
      note: "È una stima: il suo punteggio ricalcolato come se le correzioni selezionate fossero fatte. Non è una promessa sulla posizione in Google.",
      speedNote: "La velocità si misura con un test: una correzione di velocità conta solo dopo una nuova misurazione.",
      fixesTitle: "Inizi da qui",
      fixesHint: "Tolga la spunta a una correzione per vedere il punteggio senza.",
    },
    jump: { label: "Vai a", plan: "Piano", areas: "Aree", google: "Google", share: "Condivisione" },
    plan: {
      title: "Cosa sistemare per primo",
      intro: "In ordine di gravità del problema e di tempo che la correzione richiede di solito.",
      buckets: { week: "Questa settimana", weeks: "Prossime due settimane", month: "Questo mese", later: "Più avanti" },
      locked: "{count} altro, bloccato|{count} altri, bloccati",
      empty: "Niente qui",
      open: "Apri: {name}",
    },
    steps: { title: "Passo per passo", show: "Mostra i passaggi", hide: "Nascondi i passaggi", check: "Come saprà che ha funzionato" },
    effort: { minutes: "Pochi minuti", hour: "Circa un'ora", longer: "Richiede più tempo" },
    aside: {
      set: "È voluto",
      title: "Messi da parte da lei ({count})",
      note: "Sono fuori dall'elenco e dalla stima. La scelta è salvata solo in questo browser, anche se ha effettuato l'accesso. Le altre persone li vedono ancora.",
      back: "Ripristina",
      done: "Messo da parte: {name}",
      restored: "Di nuovo nell'elenco: {name}",
      card: "{count} messo da parte|{count} messi da parte",
      print: "{count} problema è stato messo da parte e non compare qui.|{count} problemi sono stati messi da parte e non compaiono qui.",
    },
    locked: {
      title: "{count} altro problema su questo sito|{count} altri problemi su questo sito",
      body: "Trovati nello stesso controllo. La prova gratuita e i piani a pagamento aprono il report completo.",
      counted: "Contato su questo sito",
      areaTitle: "{count} altro in quest'area|{count} altri in quest'area",
      more: "e {count} altro|e {count} altri",
      print: "{count} altro problema è bloccato.|{count} altri problemi sono bloccati.",
    },
    google: {
      title: "La sua homepage su Google",
      intro: "Il risultato può apparire così. A volte Google sceglie altre parole dalla pagina.",
      tabs: "Dispositivo",
      computer: "Computer",
      phone: "Telefono",
      titleLabel: "Titolo",
      descriptionLabel: "Descrizione",
      length: "{count} carattere, ne entrano circa {max}|{count} caratteri, ne entrano circa {max}",
      cut: "Parte tagliata:",
      noTitle: "La pagina non ha un titolo, quindi Google ne inventa uno.",
      noDescription: "La pagina non ha una descrizione, quindi Google sceglie una frase dalla pagina.",
      verdict: { good: "Lunghezza giusta", long: "Troppo testo", short: "Poco testo", missing: "Manca" },
    },
    sharing: {
      title: "Il suo link quando viene condiviso",
      intro: "Letto dai tag di condivisione della homepage. Ogni app lo mostra a modo suo.",
      tabs: "Dove viene condiviso",
      chat: "Chat",
      post: "Post social",
      x: "X",
      noPicture: "Non è impostata un'immagine (og:image), quindi il link viene condiviso senza.",
      pictureFailed: "Un'immagine è impostata, ma qui non si è caricata. Controlli che il suo indirizzo si apra.",
      noTitle: "Non è impostato un titolo per la condivisione (og:title), quindi si usa il titolo della pagina.",
      noTitleAtAll: "Non c'è alcun titolo, quindi si vede solo l'indirizzo.",
      noDescription: "Non è impostata una descrizione per la condivisione (og:description). Alcune app non ne mostrano nessuna.",
      allSet: "Immagine, titolo e descrizione sono tutti impostati.",
    },
    speed: { phone: "Telefono", computer: "Computer", measured: "Misurato il {date}" },
    dialog: {
      title: "Veda il resto di questo report",
      anonBody:
        "C'è {count} altro problema su {domain}. Lo apre la prova gratuita o qualsiasi piano a pagamento.|Ci sono {count} altri problemi su {domain}. Li apre la prova gratuita o qualsiasi piano a pagamento.",
      freeBody:
        "Il suo account gratuito mostra gli stessi problemi di questa pagina. C'è {count} altro problema su {domain}: si apre con la prova gratuita o con un piano a pagamento.|Il suo account gratuito mostra gli stessi problemi di questa pagina. Ci sono {count} altri problemi su {domain}: si aprono con la prova gratuita o con un piano a pagamento.",
      usedBody:
        "Il suo account gratuito mostra gli stessi problemi di questa pagina. C'è {count} altro problema su {domain}: si apre con un piano a pagamento.|Il suo account gratuito mostra gli stessi problemi di questa pagina. Ci sono {count} altri problemi su {domain}: si aprono con un piano a pagamento.",
      planTitle: "Piano a pagamento",
      accountTitle: "Account gratuito",
      accountPoints: ["Questo report così come lo vede ora", "Un controllo al mese del suo sito, fino a {freePages} pagine", "Senza carta"],
      accountCta: "Crea un account gratuito",
      trialTitle: "Prova gratuita o piano a pagamento",
      trialPoints: ["Tutti i problemi di questo report, con pagine e passaggi", "Un controllo del suo sito fino a {pages} pagine", "Prova: {days} gratis. Serve una carta o PayPal; poi il piano parte, a meno che non disdica"],
      days: "{count} giorno|{count} giorni",
      trialCta: "Inizia la prova gratuita",
      freeCta: "Vedi i piani",
      link: "Conservi questo link. Con la prova o un piano, il report completo si apre proprio qui.",
    },
    print: "Salva come PDF",
    counted: {
      broken_page: "{count} pagina collegata che non si apre|{count} pagine collegate che non si aprono",
      noindex: "{count} pagina nascosta a Google|{count} pagine nascoste a Google",
      images_missing_alt: "{count} immagine senza descrizione|{count} immagini senza descrizione",
      missing_title: "{count} pagina senza titolo|{count} pagine senza titolo",
      title_too_long: "{count} titolo troppo lungo per Google|{count} titoli troppo lunghi per Google",
      title_too_short: "{count} titolo molto corto|{count} titoli molto corti",
      missing_meta_description: "{count} pagina senza descrizione per la ricerca|{count} pagine senza descrizione per la ricerca",
      meta_description_too_long: "{count} descrizione troppo lunga|{count} descrizioni troppo lunghe",
      meta_description_too_short: "{count} descrizione molto corta|{count} descrizioni molto corte",
      missing_h1: "{count} pagina senza titolo principale|{count} pagine senza titolo principale",
      multiple_h1: "{count} pagina con più titoli principali|{count} pagine con più titoli principali",
      thin_content: "{count} pagina con pochissimo testo|{count} pagine con pochissimo testo",
      missing_lang: "{count} pagina che non indica la lingua|{count} pagine che non indicano la lingua",
      missing_canonical: "{count} pagina senza indirizzo principale impostato|{count} pagine senza indirizzo principale impostato",
      no_viewport: "{count} pagina non adatta ai telefoni|{count} pagine non adatte ai telefoni",
      ai_crawlers_blocked: "{count} crawler IA bloccato|{count} crawler IA bloccati",
    },
  },
  scan: {
    title: "Mentre aspetta",
    next: "Prossimo consiglio",
    tips: [
      "Google mostra circa 60 caratteri del titolo di una pagina. Metta all'inizio le parole più importanti.",
      "Scriva la descrizione di ogni pagina per una persona: cosa ci trova e perché aprirla.",
      "Risponda a una domanda per sezione e metta la risposta nella prima frase sotto il titolo.",
      "Dia a ogni immagine una breve descrizione. Gli screen reader la leggono e la ricerca immagini la usa.",
      "Usi lo stesso nome, indirizzo e telefono sul sito e sul profilo dell'attività su Google.",
      "Le immagini grandi rendono spesso lenta una pagina sul telefono. Le ridimensioni prima di caricarle.",
    ],
  },
};

const DE: Dec16AuditCopy = {
  report: {
    dials: {
      now: "Wert jetzt",
      estimate: "Schätzung",
      estimateAria: "Geschätzter Wert: {score} von 100",
      after: "nach {count} Korrektur|nach {count} Korrekturen",
      note: "Eine Schätzung: Ihr Wert, neu berechnet, als wären die angehakten Korrekturen erledigt. Sie ist kein Versprechen für Ihren Platz bei Google.",
      speedNote: "Die Geschwindigkeit wird gemessen: Eine Korrektur zählt hier erst nach einer neuen Messung.",
      fixesTitle: "Hier anfangen",
      fixesHint: "Entfernen Sie einen Haken, um den Wert ohne diese Korrektur zu sehen.",
    },
    jump: { label: "Gehe zu", plan: "Plan", areas: "Bereiche", google: "Google", share: "Teilen" },
    plan: {
      title: "Was Sie zuerst beheben sollten",
      intro: "Geordnet danach, wie ernst ein Problem ist und wie lange die Korrektur meist dauert.",
      buckets: { week: "Diese Woche", weeks: "Nächste zwei Wochen", month: "Diesen Monat", later: "Später" },
      locked: "{count} weiteres, gesperrt|{count} weitere, gesperrt",
      empty: "Nichts hier",
      open: "Öffnen: {name}",
    },
    steps: { title: "Schritt für Schritt", show: "Schritte anzeigen", hide: "Schritte ausblenden", check: "Daran erkennen Sie, dass es geklappt hat" },
    effort: { minutes: "Ein paar Minuten", hour: "Etwa eine Stunde", longer: "Dauert länger" },
    aside: {
      set: "Das ist Absicht",
      title: "Von Ihnen zurückgestellt ({count})",
      note: "Diese Ergebnisse zählen nicht mehr in der Liste und in der Schätzung. Die Auswahl ist nur in diesem Browser gespeichert, auch wenn Sie angemeldet sind. Andere sehen sie weiterhin.",
      back: "Zurückholen",
      done: "Zurückgestellt: {name}",
      restored: "Wieder in der Liste: {name}",
      card: "{count} zurückgestellt|{count} zurückgestellt",
      print: "{count} Ergebnis wurde zurückgestellt und steht nicht in dieser Liste.|{count} Ergebnisse wurden zurückgestellt und stehen nicht in dieser Liste.",
    },
    locked: {
      title: "{count} weiteres Ergebnis zu dieser Website|{count} weitere Ergebnisse zu dieser Website",
      body: "Bei derselben Prüfung gefunden. Die kostenlose Testphase und die bezahlten Tarife öffnen den vollständigen Bericht.",
      counted: "Auf dieser Website gezählt",
      areaTitle: "{count} weiteres in diesem Bereich|{count} weitere in diesem Bereich",
      more: "und {count} weiteres|und {count} weitere",
      print: "{count} weiteres Ergebnis ist gesperrt.|{count} weitere Ergebnisse sind gesperrt.",
    },
    google: {
      title: "Ihre Startseite bei Google",
      intro: "So kann das Ergebnis aussehen. Google wählt manchmal andere Worte von der Seite.",
      tabs: "Gerät",
      computer: "Computer",
      phone: "Smartphone",
      titleLabel: "Titel",
      descriptionLabel: "Beschreibung",
      length: "{count} Zeichen, etwa {max} passen|{count} Zeichen, etwa {max} passen",
      cut: "Abgeschnitten:",
      noTitle: "Die Seite hat keinen Titel, also erfindet Google einen.",
      noDescription: "Die Seite hat keine Beschreibung, also wählt Google einen Satz von der Seite.",
      verdict: { good: "Gute Länge", long: "Zu lang", short: "Kurz", missing: "Fehlt" },
    },
    sharing: {
      title: "Ihr Link, wenn ihn jemand teilt",
      intro: "Gelesen aus den Angaben zum Teilen auf Ihrer Startseite. Jede App stellt ihn anders dar.",
      tabs: "Wo er geteilt wird",
      chat: "Chat",
      post: "Social-Beitrag",
      x: "X",
      noPicture: "Es ist kein Bild festgelegt (og:image), der Link wird also ohne Bild geteilt.",
      pictureFailed: "Ein Bild ist festgelegt, wurde hier aber nicht geladen. Prüfen Sie, ob sich seine Adresse öffnet.",
      noTitle: "Es ist kein Titel zum Teilen festgelegt (og:title), also wird der Seitentitel verwendet.",
      noTitleAtAll: "Es gibt gar keinen Titel, also erscheint nur die Adresse.",
      noDescription: "Es ist keine Beschreibung zum Teilen festgelegt (og:description). Manche Apps zeigen dann keine.",
      allSet: "Bild, Titel und Beschreibung sind festgelegt.",
    },
    speed: { phone: "Smartphone", computer: "Computer", measured: "Gemessen am {date}" },
    dialog: {
      title: "Den Rest dieses Berichts sehen",
      anonBody:
        "{count} weiteres Ergebnis zu {domain} liegt bereit. Die kostenlose Testphase oder ein bezahlter Tarif öffnet es.|{count} weitere Ergebnisse zu {domain} liegen bereit. Die kostenlose Testphase oder ein bezahlter Tarif öffnet sie.",
      freeBody:
        "Ihr kostenloses Konto zeigt dieselben Ergebnisse wie diese Seite. {count} weiteres zu {domain} öffnet sich mit der kostenlosen Testphase oder einem bezahlten Tarif.|Ihr kostenloses Konto zeigt dieselben Ergebnisse wie diese Seite. {count} weitere zu {domain} öffnen sich mit der kostenlosen Testphase oder einem bezahlten Tarif.",
      usedBody:
        "Ihr kostenloses Konto zeigt dieselben Ergebnisse wie diese Seite. {count} weiteres zu {domain} öffnet sich mit einem bezahlten Tarif.|Ihr kostenloses Konto zeigt dieselben Ergebnisse wie diese Seite. {count} weitere zu {domain} öffnen sich mit einem bezahlten Tarif.",
      planTitle: "Bezahlter Tarif",
      accountTitle: "Kostenloses Konto",
      accountPoints: ["Dieser Bericht, wie Sie ihn jetzt sehen", "Eine Prüfung Ihrer eigenen Website pro Monat, bis zu {freePages} Seiten", "Ohne Karte"],
      accountCta: "Kostenloses Konto erstellen",
      trialTitle: "Kostenlose Testphase oder bezahlter Tarif",
      trialPoints: ["Alle Ergebnisse dieses Berichts, mit Seiten und Schritten", "Eine Prüfung von bis zu {pages} Seiten Ihrer Website", "Testphase: {days} kostenlos. Karte oder PayPal nötig; danach startet der Tarif, wenn Sie nicht kündigen"],
      days: "{count} Tag|{count} Tage",
      trialCta: "Kostenlose Testphase starten",
      freeCta: "Tarife ansehen",
      link: "Behalten Sie diesen Link. Mit Testphase oder Tarif öffnet sich der vollständige Bericht genau hier.",
    },
    print: "Als PDF speichern",
    counted: {
      broken_page: "{count} verlinkte Seite, die sich nicht öffnet|{count} verlinkte Seiten, die sich nicht öffnen",
      noindex: "{count} Seite vor Google verborgen|{count} Seiten vor Google verborgen",
      images_missing_alt: "{count} Bild ohne Beschreibung|{count} Bilder ohne Beschreibung",
      missing_title: "{count} Seite ohne Titel|{count} Seiten ohne Titel",
      title_too_long: "{count} Seitentitel zu lang für Google|{count} Seitentitel zu lang für Google",
      title_too_short: "{count} sehr kurzer Seitentitel|{count} sehr kurze Seitentitel",
      missing_meta_description: "{count} Seite ohne Suchbeschreibung|{count} Seiten ohne Suchbeschreibung",
      meta_description_too_long: "{count} Suchbeschreibung zu lang|{count} Suchbeschreibungen zu lang",
      meta_description_too_short: "{count} sehr kurze Suchbeschreibung|{count} sehr kurze Suchbeschreibungen",
      missing_h1: "{count} Seite ohne Hauptüberschrift|{count} Seiten ohne Hauptüberschrift",
      multiple_h1: "{count} Seite mit mehreren Hauptüberschriften|{count} Seiten mit mehreren Hauptüberschriften",
      thin_content: "{count} Seite mit sehr wenig Text|{count} Seiten mit sehr wenig Text",
      missing_lang: "{count} Seite ohne Sprachangabe|{count} Seiten ohne Sprachangabe",
      missing_canonical: "{count} Seite ohne festgelegte Hauptadresse|{count} Seiten ohne festgelegte Hauptadresse",
      no_viewport: "{count} Seite nicht für Smartphones eingerichtet|{count} Seiten nicht für Smartphones eingerichtet",
      ai_crawlers_blocked: "{count} KI-Crawler blockiert|{count} KI-Crawler blockiert",
    },
  },
  scan: {
    title: "Während Sie warten",
    next: "Nächster Tipp",
    tips: [
      "Google zeigt etwa 60 Zeichen eines Seitentitels. Stellen Sie die wichtigsten Wörter an den Anfang.",
      "Schreiben Sie die Beschreibung jeder Seite für Menschen: was sie dort finden und warum sich das Öffnen lohnt.",
      "Beantworten Sie pro Abschnitt eine Frage, und zwar im ersten Satz unter der Überschrift.",
      "Geben Sie jedem Bild eine kurze Beschreibung. Screenreader lesen sie vor und die Bildersuche nutzt sie.",
      "Verwenden Sie auf Ihrer Website und in Ihrem Google-Unternehmensprofil denselben Namen, dieselbe Adresse und Telefonnummer.",
      "Große Bilder machen eine Seite auf dem Smartphone oft langsam. Verkleinern Sie sie vor dem Hochladen.",
    ],
  },
};

const RO: Dec16AuditCopy = {
  report: {
    dials: {
      now: "Scorul acum",
      estimate: "Estimare",
      estimateAria: "Scor estimat: {score} din 100",
      after: "după {count} remediere|după {count} remedieri|după {count} de remedieri",
      note: "Este o estimare: scorul recalculat ca și cum remedierile bifate ar fi făcute. Nu este o promisiune privind locul în Google.",
      speedNote: "Viteza se măsoară printr-un test: o remediere de viteză contează abia după o nouă măsurare.",
      fixesTitle: "Începeți de aici",
      fixesHint: "Debifați o remediere ca să vedeți scorul fără ea.",
    },
    jump: { label: "Mergeți la", plan: "Plan", areas: "Zone", google: "Google", share: "Distribuire" },
    plan: {
      title: "Ce să remediați întâi",
      intro: "În ordinea gravității fiecărei probleme și a timpului pe care îl cere de obicei remedierea.",
      buckets: { week: "Săptămâna aceasta", weeks: "Următoarele două săptămâni", month: "Luna aceasta", later: "Mai târziu" },
      locked: "încă {count}, blocată|încă {count}, blocate|încă {count}, blocate",
      empty: "Nimic aici",
      open: "Deschideți: {name}",
    },
    steps: { title: "Pas cu pas", show: "Arată pașii", hide: "Ascunde pașii", check: "Cum știți că a funcționat" },
    effort: { minutes: "Câteva minute", hour: "Aproximativ o oră", longer: "Durează mai mult" },
    aside: {
      set: "Este intenționat",
      title: "Puse deoparte de dumneavoastră ({count})",
      note: "Nu mai apar în listă și nu intră în estimare. Alegerea este salvată doar în acest browser, chiar dacă sunteți autentificat. Ceilalți le văd în continuare.",
      back: "Readuceți",
      done: "Pusă deoparte: {name}",
      restored: "Din nou în listă: {name}",
      card: "{count} pusă deoparte|{count} puse deoparte|{count} puse deoparte",
      print: "{count} problemă a fost pusă deoparte și nu apare aici.|{count} probleme au fost puse deoparte și nu apar aici.|{count} de probleme au fost puse deoparte și nu apar aici.",
    },
    locked: {
      title: "Încă {count} problemă pe acest site|Încă {count} probleme pe acest site|Încă {count} de probleme pe acest site",
      body: "Găsite la aceeași verificare. Perioada de probă gratuită și planurile plătite deschid raportul complet.",
      counted: "Numărat pe acest site",
      areaTitle: "Încă {count} în această zonă|Încă {count} în această zonă|Încă {count} în această zonă",
      more: "și încă {count}|și încă {count}|și încă {count}",
      print: "Încă {count} problemă este blocată.|Încă {count} probleme sunt blocate.|Încă {count} de probleme sunt blocate.",
    },
    google: {
      title: "Pagina principală în Google",
      intro: "Așa poate arăta rezultatul. Uneori Google alege alte cuvinte din pagină.",
      tabs: "Dispozitiv",
      computer: "Calculator",
      phone: "Telefon",
      titleLabel: "Titlu",
      descriptionLabel: "Descriere",
      length: "{count} caracter, încap cam {max}|{count} caractere, încap cam {max}|{count} de caractere, încap cam {max}",
      cut: "Se taie:",
      noTitle: "Pagina nu are titlu, așa că Google inventează unul.",
      noDescription: "Pagina nu are descriere, așa că Google alege o frază din pagină.",
      verdict: { good: "Lungime bună", long: "Prea mult text", short: "Puțin text", missing: "Lipsește" },
    },
    sharing: {
      title: "Linkul dumneavoastră când este distribuit",
      intro: "Citit din etichetele de distribuire ale paginii principale. Fiecare aplicație îl afișează în felul ei.",
      tabs: "Unde este distribuit",
      chat: "Chat",
      post: "Postare",
      x: "X",
      noPicture: "Nu este setată o imagine (og:image), așa că linkul se distribuie fără imagine.",
      pictureFailed: "Este setată o imagine, dar aici nu s-a încărcat. Verificați dacă adresa ei se deschide.",
      noTitle: "Nu este setat un titlu pentru distribuire (og:title), așa că se folosește titlul paginii.",
      noTitleAtAll: "Nu există niciun titlu, așa că apare doar adresa.",
      noDescription: "Nu este setată o descriere pentru distribuire (og:description). Unele aplicații nu afișează niciuna.",
      allSet: "Imaginea, titlul și descrierea sunt toate setate.",
    },
    speed: { phone: "Telefon", computer: "Calculator", measured: "Măsurat pe {date}" },
    dialog: {
      title: "Vedeți restul acestui raport",
      anonBody:
        "Mai este {count} problemă despre {domain}. O deschide perioada de probă gratuită sau orice plan plătit.|Mai sunt {count} probleme despre {domain}. Le deschide perioada de probă gratuită sau orice plan plătit.|Mai sunt {count} de probleme despre {domain}. Le deschide perioada de probă gratuită sau orice plan plătit.",
      freeBody:
        "Contul gratuit arată aceleași probleme ca această pagină. Mai este {count} despre {domain}: se deschide cu perioada de probă gratuită sau cu un plan plătit.|Contul gratuit arată aceleași probleme ca această pagină. Mai sunt {count} despre {domain}: se deschid cu perioada de probă gratuită sau cu un plan plătit.|Contul gratuit arată aceleași probleme ca această pagină. Mai sunt {count} despre {domain}: se deschid cu perioada de probă gratuită sau cu un plan plătit.",
      usedBody:
        "Contul gratuit arată aceleași probleme ca această pagină. Mai este {count} despre {domain}: se deschide cu un plan plătit.|Contul gratuit arată aceleași probleme ca această pagină. Mai sunt {count} despre {domain}: se deschid cu un plan plătit.|Contul gratuit arată aceleași probleme ca această pagină. Mai sunt {count} despre {domain}: se deschid cu un plan plătit.",
      planTitle: "Plan plătit",
      accountTitle: "Cont gratuit",
      accountPoints: ["Acest raport, așa cum îl vedeți acum", "O verificare pe lună a propriului site, până la {freePages} pagini", "Fără card"],
      accountCta: "Creați un cont gratuit",
      trialTitle: "Perioadă de probă gratuită sau plan plătit",
      trialPoints: ["Toate problemele din acest raport, cu pagini și pași", "O verificare de până la {pages} de pagini ale site-ului", "Probă: {days} gratuit. Este nevoie de card sau PayPal; apoi planul începe, dacă nu anulați"],
      days: "{count} zi|{count} zile|{count} de zile",
      trialCta: "Începeți perioada de probă",
      freeCta: "Vedeți planurile",
      link: "Păstrați acest link. Cu perioada de probă sau un plan, raportul complet se deschide chiar aici.",
    },
    print: "Salvați ca PDF",
    counted: {
      broken_page: "{count} pagină din linkuri care nu se deschide|{count} pagini din linkuri care nu se deschid|{count} de pagini din linkuri care nu se deschid",
      noindex: "{count} pagină ascunsă de Google|{count} pagini ascunse de Google|{count} de pagini ascunse de Google",
      images_missing_alt: "{count} imagine fără descriere|{count} imagini fără descriere|{count} de imagini fără descriere",
      missing_title: "{count} pagină fără titlu|{count} pagini fără titlu|{count} de pagini fără titlu",
      title_too_long: "{count} titlu prea lung pentru Google|{count} titluri prea lungi pentru Google|{count} de titluri prea lungi pentru Google",
      title_too_short: "{count} titlu foarte scurt|{count} titluri foarte scurte|{count} de titluri foarte scurte",
      missing_meta_description: "{count} pagină fără descriere pentru căutare|{count} pagini fără descriere pentru căutare|{count} de pagini fără descriere pentru căutare",
      meta_description_too_long: "{count} descriere prea lungă|{count} descrieri prea lungi|{count} de descrieri prea lungi",
      meta_description_too_short: "{count} descriere foarte scurtă|{count} descrieri foarte scurte|{count} de descrieri foarte scurte",
      missing_h1: "{count} pagină fără titlu principal|{count} pagini fără titlu principal|{count} de pagini fără titlu principal",
      multiple_h1: "{count} pagină cu mai multe titluri principale|{count} pagini cu mai multe titluri principale|{count} de pagini cu mai multe titluri principale",
      thin_content: "{count} pagină cu foarte puțin text|{count} pagini cu foarte puțin text|{count} de pagini cu foarte puțin text",
      missing_lang: "{count} pagină care nu își indică limba|{count} pagini care nu își indică limba|{count} de pagini care nu își indică limba",
      missing_canonical: "{count} pagină fără adresă principală setată|{count} pagini fără adresă principală setată|{count} de pagini fără adresă principală setată",
      no_viewport: "{count} pagină nepregătită pentru telefoane|{count} pagini nepregătite pentru telefoane|{count} de pagini nepregătite pentru telefoane",
      ai_crawlers_blocked: "{count} crawler AI blocat|{count} crawlere AI blocate|{count} de crawlere AI blocate",
    },
  },
  scan: {
    title: "Cât așteptați",
    next: "Următorul sfat",
    tips: [
      "Google afișează cam 60 de caractere din titlul unei pagini. Puneți primele cuvintele cele mai importante.",
      "Scrieți descrierea fiecărei pagini pentru un om: ce găsește acolo și de ce să o deschidă.",
      "Răspundeți la câte o întrebare pe secțiune și puneți răspunsul în prima frază de sub titlu.",
      "Dați fiecărei imagini o descriere scurtă. Cititoarele de ecran o citesc, iar căutarea de imagini o folosește.",
      "Folosiți același nume, aceeași adresă și același telefon pe site și în profilul companiei de pe Google.",
      "Imaginile mari încetinesc adesea o pagină pe telefon. Micșorați-le înainte de a le încărca.",
    ],
  },
};

const COPY: Record<Locale, Dec16AuditCopy> = { en: EN, es: ES, fr: FR, it: IT, de: DE, ro: RO };

export function dec16AuditCopy(locale: Locale): Dec16AuditCopy {
  return COPY[locale] ?? EN;
}
