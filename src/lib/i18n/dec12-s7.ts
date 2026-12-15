import type { AuditCategory, ScanStep } from "@/lib/audit/interactive/types";
import type { Locale } from "@/lib/i18n/config";

/**
 * The interactive audit's words (Dec 12 ticket, stream S7), in all six
 * languages: the live scan, the category report, the locked findings and
 * their unlock dialog, sharing and the print view, plus the label, detail
 * and fix of each check the classic audit did not make (the classic ones
 * keep the Website health page's words, messages.ts app.health).
 *
 * Formal address like the rest of the site (usted / vous / Lei / Sie /
 * dumneavoastră; live test 15 Dec found es/it/ro mixing tú, tu and Lei).
 * Short buttons follow each language's site convention (Spanish infinitive,
 * Italian "Riprova", Romanian "Încercați"). Italian says "IA", as the
 * Italian site does.
 *
 * Placeholders: {domain} {count} {score} {date} {pages} {max} {crawled}
 * {seconds} {cls} {ms} {names} {headings} {name}. Plurals are "one|many";
 * Romanian "one|few|other" (lib/i18n/format.ts plural).
 */

export type FindingCopy = { label: string; detail: string; fix: string };

export type InteractiveAuditCopy = {
  scan: {
    eyebrow: string;
    title: string;
    intro: string;
    steps: Record<ScanStep, string>;
    pagesProgress: string;
    progressLabel: string;
    elapsed: string;
    done: string;
    running: string;
    waiting: string;
    cached: string;
    opening: string;
    errorTitle: string;
    retry: string;
    noscript: string;
    errors: { invalid_url: string; rate_limited: string; unreachable: string; disabled: string; failed: string };
  };
  report: {
    eyebrow: string;
    checked: string;
    pages: string;
    overall: string;
    dialLabel: string;
    outOf: string;
    bands: { good: string; fair: string; poor: string };
    bandText: { good: string; fair: string; poor: string };
    categoriesTitle: string;
    categoriesIntro: string;
    categories: Record<AuditCategory, { name: string; about: string }>;
    severity: { critical: string; warning: string; info: string };
    /** The area cards' counts: "{count} Warning|{count} Warnings" (Romanian: one|few|other). */
    severityCount: { critical: string; warning: string; info: string };
    notScored: string;
    speedUnavailableTitle: string;
    speedUnavailableBody: string;
    speedMetrics: { performance: string; lcp: string; cls: string; tbt: string; inp: string; measured: string };
    showFindings: string;
    /** An area with nothing found: its panel still has the checks' details. */
    showDetails: string;
    hideFindings: string;
    noFindings: string;
    pageCount: string;
    andMore: string;
    homepage: string;
    howToFix: string;
    fixCta: string;
    lockedFinding: string;
    lockedSummary: string;
    unlock: string;
    unlockAll: string;
    unlockedNote: string;
    dialog: {
      anonTitle: string;
      anonBody: string;
      anonCta: string;
      freeTitle: string;
      freeBody: string;
      freeCta: string;
      close: string;
      perks: [string, string, string];
    };
    share: { title: string; body: string; copy: string; copied: string; label: string };
    print: string;
    printBrand: string;
    printFooter: string;
    notAssessed: string;
    ai: { title: string; crawlers: string; llms: string; schema: string; yes: string; no: string; none: string };
    checkAnother: string;
    metaTitle: string;
    metaDescription: string;
    shareSummary: string;
  };
  findings: Record<string, FindingCopy>;
};

const EN: InteractiveAuditCopy = {
  scan: {
    eyebrow: "Live website check",
    title: "Checking {domain}",
    intro: "Every step below is real work on your website. It usually takes 20 to 60 seconds.",
    steps: {
      homepage: "Fetching your homepage",
      pages: "Reading your pages",
      technical: "Checking technical SEO",
      content: "Checking your content",
      onpage: "Checking on-page SEO",
      speed: "Testing speed",
      ai: "Checking AI search readiness",
      local: "Checking local presence",
      report: "Building your report",
    },
    pagesProgress: "{crawled} of {max} pages read",
    progressLabel: "Check progress",
    elapsed: "{seconds} s",
    done: "Done",
    running: "In progress",
    waiting: "Waiting",
    cached: "We checked this website in the last 24 hours, so you get that result straight away.",
    opening: "Opening your report…",
    errorTitle: "We could not finish the check",
    retry: "Try again",
    noscript: "The live check needs JavaScript. Turn it on and reload this page.",
    errors: {
      invalid_url: "Enter a valid website address.",
      rate_limited: "Too many checks right now. Wait a few minutes and try again.",
      unreachable: "We could not read that website. Check the address, or it may be blocking automated visitors.",
      disabled: "The live check is not available right now.",
      failed: "Something went wrong while checking. Try again.",
    },
  },
  report: {
    eyebrow: "Website audit",
    checked: "Checked {date}",
    pages: "{count} page read|{count} pages read",
    overall: "Overall score",
    dialLabel: "Overall score: {score} out of 100",
    outOf: "out of 100",
    bands: { good: "Good", fair: "Needs work", poor: "Poor" },
    bandText: {
      good: "A solid base. The findings below are what stands between you and the top results.",
      fair: "Search engines can find you, but several problems hold your pages back.",
      poor: "Serious problems are keeping this website out of search results.",
    },
    categoriesTitle: "Score by area",
    categoriesIntro: "Open an area to see what we found and how to fix it.",
    categories: {
      technical: { name: "Technical", about: "Can search engines reach, read and index the site." },
      onpage: { name: "On-page", about: "Titles, descriptions and headings shown in search results." },
      content: { name: "Content", about: "How much each page says, and how pages link together." },
      speed: { name: "Speed", about: "How fast the site loads on a phone." },
      ai: { name: "AI search", about: "Whether ChatGPT, Gemini and other assistants can read and quote you." },
      local: { name: "Local", about: "Name, address, phone and map details for local searches." },
    },
    severity: { critical: "Critical", warning: "Warning", info: "Suggestion" },
    severityCount: { critical: "{count} Critical|{count} Critical", warning: "{count} Warning|{count} Warnings", info: "{count} Suggestion|{count} Suggestions" },
    notScored: "Not scored",
    speedUnavailableTitle: "Speed test not available yet",
    speedUnavailableBody: "A full mobile speed test is coming to this report. Page weight is still checked below.",
    speedMetrics: {
      performance: "Performance",
      lcp: "Largest content shown",
      cls: "Layout shift",
      tbt: "Blocking time",
      inp: "Response to taps",
      measured: "Measured {date} on mobile",
    },
    showFindings: "Show findings ({count})",
    showDetails: "See details",
    hideFindings: "Hide findings",
    noFindings: "Nothing to fix in this area.",
    pageCount: "{count} page|{count} pages",
    andMore: "and {count} more",
    homepage: "homepage",
    howToFix: "How to fix",
    fixCta: "Fix it with RepGet",
    lockedFinding: "Locked finding",
    lockedSummary: "{count} more finding is locked|{count} more findings are locked",
    unlock: "Unlock",
    unlockAll: "Unlock the full report",
    unlockedNote: "Full report: every finding is shown.",
    dialog: {
      anonTitle: "See every finding, free",
      anonBody: "Create your free RepGet account to unlock the full report for {domain} and start fixing it.",
      anonCta: "Create free account",
      freeTitle: "Unlock the full report",
      freeBody: "Your current plan shows the top findings. A paid plan unlocks every finding, a deeper check of your site and the PDF report.",
      freeCta: "See plans",
      close: "Not now",
      perks: ["Every finding, with how to fix it", "A deeper check of up to 25 pages", "Articles and fixes that raise your score"],
    },
    share: {
      title: "Share this report",
      body: "Anyone with the link sees this report. It is not listed on search engines.",
      copy: "Copy link",
      copied: "Link copied",
      label: "Report link",
    },
    print: "Download PDF",
    printBrand: "Website audit by RepGet",
    printFooter: "Prepared with RepGet · repget.com",
    notAssessed: "Not assessed on this check: {list}.",
    ai: {
      title: "AI search at a glance",
      crawlers: "AI crawlers allowed",
      llms: "llms.txt",
      schema: "Structured data",
      yes: "Found",
      no: "Missing",
      none: "None found",
    },
    checkAnother: "Check another website",
    metaTitle: "{domain} website audit: {score}/100",
    metaDescription: "SEO and AI search audit of {domain}: score {score}/100 across technical, on-page, content, speed, AI search and local.",
    shareSummary: "{domain} scored {score}/100 on the RepGet website audit.",
  },
  findings: {
    no_https: {
      label: "Site is not secure (no HTTPS)",
      detail: "The site opens without HTTPS, so browsers mark it as not secure.",
      fix: "Turn on HTTPS with a free certificate from your host, then redirect every http:// address to https://.",
    },
    no_robots_txt: {
      label: "No robots.txt file",
      detail: "No robots.txt file was found.",
      fix: "Add a robots.txt file at the root of your site that allows search engines in and points to your sitemap.",
    },
    no_sitemap_declared: {
      label: "Sitemap not announced",
      detail: "robots.txt does not point search engines to a sitemap.",
      fix: "Add a line \"Sitemap: https://your-site/sitemap.xml\" to robots.txt so every search engine finds all your pages.",
    },
    no_viewport: {
      label: "Not set up for phones",
      detail: "No mobile viewport tag, so phones show the desktop layout shrunk down.",
      fix: "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"> to the page head. Most modern themes include it.",
    },
    ai_crawlers_blocked: {
      label: "AI assistants are blocked",
      detail: "robots.txt blocks {count} AI crawler(s): {names}.",
      fix: "Remove the Disallow rules for these crawlers from robots.txt, unless you blocked them on purpose. Until then they cannot cite you.",
    },
    no_structured_data: {
      label: "No structured data",
      detail: "No structured data (schema.org) on any page checked.",
      fix: "Add schema.org markup (Organization or LocalBusiness, plus Article or Product where relevant). SEO plugins add it in a few clicks.",
    },
    no_llms_txt: {
      label: "No llms.txt file",
      detail: "No llms.txt file guiding AI assistants to the site's key pages.",
      fix: "Publish an llms.txt file listing your most important pages in plain words. RepGet's free llms.txt generator writes one for you.",
    },
    few_answer_headings: {
      label: "Headings do not answer questions",
      detail: "None of the {headings} headings checked is phrased as a question people ask.",
      fix: "Add sections headed with the questions customers ask (\"How much does … cost?\") and answer each in the first sentence below it.",
    },
    entity_unclear: {
      label: "Business name not machine-readable",
      detail: "The site never states its business name in a machine-readable way.",
      fix: "Declare your business with Organization markup (name, logo, website) and set og:site_name, so AI and search engines know who you are.",
    },
    entity_no_sameas: {
      label: "Business not linked to its profiles",
      detail: "{name} is declared, but not linked to its profiles elsewhere.",
      fix: "Add sameAs links to your social profiles and Google Business profile in your Organization markup, so assistants can confirm it is you.",
    },
    local_no_business_schema: {
      label: "No LocalBusiness markup",
      detail: "No LocalBusiness structured data, so search engines cannot confirm your name, address and hours.",
      fix: "Add LocalBusiness markup with your name, address, phone, opening hours and map link. Skip this if you do not serve a local area.",
    },
    local_no_phone: {
      label: "No clickable phone number",
      detail: "No clickable phone number on the pages checked.",
      fix: "Show your phone number as a tel: link in the header or footer, so mobile visitors can call in one tap.",
    },
    local_no_address: {
      label: "No address marked up",
      detail: "No postal address marked up on the pages checked.",
      fix: "Show your full address in the footer or contact page, inside an <address> tag or LocalBusiness markup.",
    },
    local_no_maps_link: {
      label: "No Google Maps link",
      detail: "No link to the business's Google Maps or Google Business profile.",
      fix: "Link to (or embed) your Google Business profile map on the contact page, and add it to sameAs in your markup.",
    },
    local_nap_mismatch: {
      label: "Phone numbers do not match",
      detail: "The phone number in the structured data differs from the one visitors can tap.",
      fix: "Use one phone number everywhere: on the page, in your markup and on your Google Business profile.",
    },
    slow_lcp: {
      label: "Main content loads slowly",
      detail: "The main content takes {seconds} s to appear on a phone.",
      fix: "Compress and resize the largest image above the fold, serve it as WebP, and avoid sliders at the top of the page.",
    },
    layout_shift: {
      label: "Layout jumps while loading",
      detail: "The layout jumps while loading (shift {cls}).",
      fix: "Give images, videos and ads a fixed width and height, and load fonts so text does not reflow.",
    },
    blocking_time: {
      label: "Page is slow to respond",
      detail: "The page is unresponsive for {ms} ms while loading.",
      fix: "Remove unused plugins and scripts, and delay chat widgets and trackers until after the page has loaded.",
    },
  },
};

const ES: InteractiveAuditCopy = {
  scan: {
    eyebrow: "Revisión web en directo",
    title: "Revisando {domain}",
    intro: "Cada paso de abajo es trabajo real sobre su web. Suele tardar entre 20 y 60 segundos.",
    steps: {
      homepage: "Abriendo su página de inicio",
      pages: "Leyendo sus páginas",
      technical: "Revisando el SEO técnico",
      content: "Revisando su contenido",
      onpage: "Revisando el SEO on-page",
      speed: "Midiendo la velocidad",
      ai: "Revisando si su web está lista para la búsqueda con IA",
      local: "Revisando su presencia local",
      report: "Preparando su informe",
    },
    pagesProgress: "{crawled} de {max} páginas leídas",
    progressLabel: "Progreso de la revisión",
    elapsed: "{seconds} s",
    done: "Hecho",
    running: "En curso",
    waiting: "En espera",
    cached: "Revisamos esta web en las últimas 24 horas, así que tiene ese resultado al instante.",
    opening: "Abriendo su informe…",
    errorTitle: "No pudimos terminar la revisión",
    retry: "Intentar de nuevo",
    noscript: "La revisión en directo necesita JavaScript. Actívelo y recargue esta página.",
    errors: {
      invalid_url: "Escriba una dirección web válida.",
      rate_limited: "Demasiadas revisiones ahora mismo. Espere unos minutos y vuelva a intentarlo.",
      unreachable: "No pudimos leer esa web. Revise la dirección; puede que bloquee a los visitantes automáticos.",
      disabled: "La revisión en directo no está disponible ahora mismo.",
      failed: "Algo salió mal durante la revisión. Inténtelo de nuevo.",
    },
  },
  report: {
    eyebrow: "Auditoría web",
    checked: "Revisada el {date}",
    pages: "{count} página leída|{count} páginas leídas",
    overall: "Puntuación global",
    dialLabel: "Puntuación global: {score} de 100",
    outOf: "de 100",
    bands: { good: "Buena", fair: "Mejorable", poor: "Baja" },
    bandText: {
      good: "Una base sólida. Lo que ve abajo es lo que le separa de los primeros resultados.",
      fair: "Los buscadores le encuentran, pero varios problemas frenan sus páginas.",
      poor: "Hay problemas graves que dejan esta web fuera de los resultados de búsqueda.",
    },
    categoriesTitle: "Puntuación por área",
    categoriesIntro: "Abra un área para ver qué encontramos y cómo arreglarlo.",
    categories: {
      technical: { name: "Técnico", about: "Si los buscadores pueden llegar a la web, leerla e indexarla." },
      onpage: { name: "On-page", about: "Títulos, descripciones y encabezados que se ven en los resultados." },
      content: { name: "Contenido", about: "Cuánto dice cada página y cómo se enlazan entre sí." },
      speed: { name: "Velocidad", about: "Lo rápido que carga la web en un móvil." },
      ai: { name: "Búsqueda con IA", about: "Si ChatGPT, Gemini y otros asistentes pueden leerle y citarle." },
      local: { name: "Local", about: "Nombre, dirección, teléfono y mapa para las búsquedas locales." },
    },
    severity: { critical: "Crítico", warning: "Aviso", info: "Sugerencia" },
    severityCount: { critical: "{count} Crítico|{count} Críticos", warning: "{count} Aviso|{count} Avisos", info: "{count} Sugerencia|{count} Sugerencias" },
    notScored: "Sin puntuar",
    speedUnavailableTitle: "La prueba de velocidad aún no está disponible",
    speedUnavailableBody: "Pronto este informe incluirá una prueba completa de velocidad en móvil. El peso de las páginas sí se revisa abajo.",
    speedMetrics: {
      performance: "Rendimiento",
      lcp: "Contenido principal visible",
      cls: "Saltos de diseño",
      tbt: "Tiempo de bloqueo",
      inp: "Respuesta al tocar",
      measured: "Medido el {date} en móvil",
    },
    showFindings: "Ver hallazgos ({count})",
    showDetails: "Ver detalles",
    hideFindings: "Ocultar hallazgos",
    noFindings: "Nada que arreglar en esta área.",
    pageCount: "{count} página|{count} páginas",
    andMore: "y {count} más",
    homepage: "página de inicio",
    howToFix: "Cómo arreglarlo",
    fixCta: "Arreglarlo con RepGet",
    lockedFinding: "Hallazgo bloqueado",
    lockedSummary: "{count} hallazgo más está bloqueado|{count} hallazgos más están bloqueados",
    unlock: "Desbloquear",
    unlockAll: "Desbloquear el informe completo",
    unlockedNote: "Informe completo: se muestran todos los hallazgos.",
    dialog: {
      anonTitle: "Vea todos los hallazgos, gratis",
      anonBody: "Cree su cuenta gratuita de RepGet para desbloquear el informe completo de {domain} y empezar a arreglarlo.",
      anonCta: "Crear cuenta gratis",
      freeTitle: "Desbloquee el informe completo",
      freeBody: "Su plan actual muestra los hallazgos principales. Un plan de pago desbloquea todos, una revisión más profunda de su web y el informe en PDF.",
      freeCta: "Ver planes",
      close: "Ahora no",
      perks: ["Todos los hallazgos, con cómo arreglarlos", "Una revisión más profunda de hasta 25 páginas", "Artículos y arreglos que suben su puntuación"],
    },
    share: {
      title: "Comparta este informe",
      body: "Cualquiera con el enlace ve este informe. No aparece en los buscadores.",
      copy: "Copiar enlace",
      copied: "Enlace copiado",
      label: "Enlace del informe",
    },
    print: "Descargar PDF",
    printBrand: "Auditoría web de RepGet",
    printFooter: "Preparado con RepGet · repget.com",
    notAssessed: "No evaluado en esta revisión: {list}.",
    ai: {
      title: "Búsqueda con IA de un vistazo",
      crawlers: "Rastreadores de IA permitidos",
      llms: "llms.txt",
      schema: "Datos estructurados",
      yes: "Encontrado",
      no: "Falta",
      none: "Ninguno",
    },
    checkAnother: "Revisar otra web",
    metaTitle: "Auditoría web de {domain}: {score}/100",
    metaDescription: "Auditoría SEO y de búsqueda con IA de {domain}: {score}/100 en técnico, on-page, contenido, velocidad, búsqueda con IA y local.",
    shareSummary: "{domain} obtuvo {score}/100 en la auditoría web de RepGet.",
  },
  findings: {
    no_https: {
      label: "La web no es segura (sin HTTPS)",
      detail: "La web abre sin HTTPS, así que los navegadores la marcan como no segura.",
      fix: "Active HTTPS con un certificado gratuito de su hosting y redirija cada dirección http:// a https://.",
    },
    no_robots_txt: {
      label: "No hay archivo robots.txt",
      detail: "No encontramos ningún archivo robots.txt.",
      fix: "Añada un robots.txt en la raíz de su web que deje entrar a los buscadores y señale su sitemap.",
    },
    no_sitemap_declared: {
      label: "El sitemap no está anunciado",
      detail: "El robots.txt no indica a los buscadores dónde está el sitemap.",
      fix: "Añada la línea \"Sitemap: https://su-web/sitemap.xml\" al robots.txt para que todos los buscadores encuentren todas sus páginas.",
    },
    no_viewport: {
      label: "No está preparada para móviles",
      detail: "Falta la etiqueta viewport, así que los móviles muestran el diseño de escritorio en pequeño.",
      fix: "Añada <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"> en el head. La mayoría de las plantillas modernas ya la incluyen.",
    },
    ai_crawlers_blocked: {
      label: "Los asistentes de IA están bloqueados",
      detail: "El robots.txt bloquea {count} rastreador(es) de IA: {names}.",
      fix: "Quite del robots.txt las reglas Disallow de estos rastreadores, salvo que los bloqueara a propósito. Mientras tanto no pueden citarle.",
    },
    no_structured_data: {
      label: "Sin datos estructurados",
      detail: "Ninguna de las páginas revisadas tiene datos estructurados (schema.org).",
      fix: "Añada marcado schema.org (Organization o LocalBusiness, y Article o Product donde toque). Los plugins de SEO lo hacen en pocos clics.",
    },
    no_llms_txt: {
      label: "No hay archivo llms.txt",
      detail: "No hay un llms.txt que guíe a los asistentes de IA hacia sus páginas clave.",
      fix: "Publique un llms.txt con sus páginas más importantes en palabras sencillas. El generador gratuito de llms.txt de RepGet lo escribe por usted.",
    },
    few_answer_headings: {
      label: "Los encabezados no responden preguntas",
      detail: "Ninguno de los {headings} encabezados revisados está escrito como una pregunta que la gente hace.",
      fix: "Añada secciones con las preguntas de sus clientes (\"¿Cuánto cuesta…?\") y respóndalas en la primera frase debajo.",
    },
    entity_unclear: {
      label: "El nombre del negocio no es legible por máquinas",
      detail: "La web no indica en ningún sitio su nombre comercial de forma legible por máquinas.",
      fix: "Declare su negocio con marcado Organization (nombre, logo, web) y defina og:site_name para que la IA y los buscadores sepan quién es usted.",
    },
    entity_no_sameas: {
      label: "El negocio no está enlazado a sus perfiles",
      detail: "{name} está declarado, pero no enlazado a sus perfiles en otros sitios.",
      fix: "Añada enlaces sameAs a sus redes sociales y a su perfil de Google Business en el marcado Organization para que los asistentes confirmen que es usted.",
    },
    local_no_business_schema: {
      label: "Sin marcado LocalBusiness",
      detail: "Sin datos estructurados LocalBusiness, los buscadores no pueden confirmar su nombre, dirección y horario.",
      fix: "Añada marcado LocalBusiness con nombre, dirección, teléfono, horario y enlace al mapa. Omítalo si no atiende una zona local.",
    },
    local_no_phone: {
      label: "Sin teléfono clicable",
      detail: "No hay ningún teléfono clicable en las páginas revisadas.",
      fix: "Muestre su teléfono como enlace tel: en la cabecera o el pie para que quien le visite desde el móvil llame con un toque.",
    },
    local_no_address: {
      label: "La dirección no está marcada",
      detail: "No hay ninguna dirección postal marcada en las páginas revisadas.",
      fix: "Muestre su dirección completa en el pie o en la página de contacto, dentro de una etiqueta <address> o de marcado LocalBusiness.",
    },
    local_no_maps_link: {
      label: "Sin enlace a Google Maps",
      detail: "No hay enlace al perfil de Google Maps o Google Business del negocio.",
      fix: "Enlace (o inserte) el mapa de su perfil de Google Business en la página de contacto y añádalo a sameAs en su marcado.",
    },
    local_nap_mismatch: {
      label: "Los teléfonos no coinciden",
      detail: "El teléfono de los datos estructurados no es el mismo que el que los visitantes pueden pulsar.",
      fix: "Use un único teléfono en todas partes: en la página, en el marcado y en su perfil de Google Business.",
    },
    slow_lcp: {
      label: "El contenido principal tarda en cargar",
      detail: "El contenido principal tarda {seconds} s en aparecer en un móvil.",
      fix: "Comprima y redimensione la imagen más grande de la parte superior, sírvala en WebP y evite los sliders al principio de la página.",
    },
    layout_shift: {
      label: "El diseño salta al cargar",
      detail: "El diseño salta mientras carga (desplazamiento {cls}).",
      fix: "Dé a imágenes, vídeos y anuncios un ancho y alto fijos, y cargue las fuentes de forma que el texto no se recoloque.",
    },
    blocking_time: {
      label: "La página tarda en responder",
      detail: "La página no responde durante {ms} ms mientras carga.",
      fix: "Quite plugins y scripts que no use, y retrase los chats y rastreadores hasta que la página haya cargado.",
    },
  },
};

const FR: InteractiveAuditCopy = {
  scan: {
    eyebrow: "Analyse du site en direct",
    title: "Analyse de {domain}",
    intro: "Chaque étape ci-dessous est un vrai travail sur votre site. Comptez en général 20 à 60 secondes.",
    steps: {
      homepage: "Ouverture de votre page d'accueil",
      pages: "Lecture de vos pages",
      technical: "Vérification du SEO technique",
      content: "Vérification de votre contenu",
      onpage: "Vérification du SEO on-page",
      speed: "Test de vitesse",
      ai: "Vérification de la préparation à la recherche IA",
      local: "Vérification de votre présence locale",
      report: "Création de votre rapport",
    },
    pagesProgress: "{crawled} pages lues sur {max}",
    progressLabel: "Avancement de l'analyse",
    elapsed: "{seconds} s",
    done: "Terminé",
    running: "En cours",
    waiting: "En attente",
    cached: "Nous avons analysé ce site au cours des dernières 24 heures : vous obtenez ce résultat tout de suite.",
    opening: "Ouverture de votre rapport…",
    errorTitle: "Nous n'avons pas pu terminer l'analyse",
    retry: "Réessayer",
    noscript: "L'analyse en direct a besoin de JavaScript. Activez-le puis rechargez cette page.",
    errors: {
      invalid_url: "Saisissez une adresse de site valide.",
      rate_limited: "Trop d'analyses en ce moment. Patientez quelques minutes puis réessayez.",
      unreachable: "Nous n'avons pas pu lire ce site. Vérifiez l'adresse ; il bloque peut-être les visiteurs automatisés.",
      disabled: "L'analyse en direct n'est pas disponible pour le moment.",
      failed: "Un problème est survenu pendant l'analyse. Réessayez.",
    },
  },
  report: {
    eyebrow: "Audit du site",
    checked: "Analysé le {date}",
    pages: "{count} page lue|{count} pages lues",
    overall: "Score global",
    dialLabel: "Score global : {score} sur 100",
    outOf: "sur 100",
    bands: { good: "Bon", fair: "À améliorer", poor: "Faible" },
    bandText: {
      good: "Une base solide. Les points ci-dessous vous séparent des premiers résultats.",
      fair: "Les moteurs vous trouvent, mais plusieurs problèmes freinent vos pages.",
      poor: "De graves problèmes empêchent ce site d'apparaître dans les résultats.",
    },
    categoriesTitle: "Score par domaine",
    categoriesIntro: "Ouvrez un domaine pour voir ce que nous avons trouvé et comment le corriger.",
    categories: {
      technical: { name: "Technique", about: "Les moteurs peuvent-ils atteindre, lire et indexer le site." },
      onpage: { name: "On-page", about: "Titres, descriptions et intertitres affichés dans les résultats." },
      content: { name: "Contenu", about: "Ce que dit chaque page, et comment les pages sont reliées." },
      speed: { name: "Vitesse", about: "La rapidité de chargement du site sur mobile." },
      ai: { name: "Recherche IA", about: "ChatGPT, Gemini et les autres assistants peuvent-ils vous lire et vous citer." },
      local: { name: "Local", about: "Nom, adresse, téléphone et carte pour les recherches locales." },
    },
    severity: { critical: "Critique", warning: "Avertissement", info: "Suggestion" },
    severityCount: { critical: "{count} Critique|{count} Critiques", warning: "{count} Avertissement|{count} Avertissements", info: "{count} Suggestion|{count} Suggestions" },
    notScored: "Non noté",
    speedUnavailableTitle: "Test de vitesse pas encore disponible",
    speedUnavailableBody: "Un test complet de vitesse mobile arrive dans ce rapport. Le poids des pages est déjà vérifié ci-dessous.",
    speedMetrics: {
      performance: "Performance",
      lcp: "Affichage du contenu principal",
      cls: "Décalage de mise en page",
      tbt: "Temps de blocage",
      inp: "Réaction au toucher",
      measured: "Mesuré le {date} sur mobile",
    },
    showFindings: "Voir les constats ({count})",
    showDetails: "Voir les détails",
    hideFindings: "Masquer les constats",
    noFindings: "Rien à corriger dans ce domaine.",
    pageCount: "{count} page|{count} pages",
    andMore: "et {count} de plus",
    homepage: "page d'accueil",
    howToFix: "Comment corriger",
    fixCta: "Corrigez-le avec RepGet",
    lockedFinding: "Constat verrouillé",
    lockedSummary: "{count} autre constat est verrouillé|{count} autres constats sont verrouillés",
    unlock: "Déverrouiller",
    unlockAll: "Déverrouiller le rapport complet",
    unlockedNote: "Rapport complet : tous les constats sont affichés.",
    dialog: {
      anonTitle: "Voyez tous les constats, gratuitement",
      anonBody: "Créez votre compte RepGet gratuit pour déverrouiller le rapport complet de {domain} et commencer à le corriger.",
      anonCta: "Créer un compte gratuit",
      freeTitle: "Déverrouillez le rapport complet",
      freeBody: "Votre offre actuelle affiche les principaux constats. Une offre payante les déverrouille tous, avec une analyse plus poussée de votre site et le rapport PDF.",
      freeCta: "Voir les offres",
      close: "Plus tard",
      perks: ["Tous les constats, avec la façon de les corriger", "Une analyse plus poussée, jusqu'à 25 pages", "Des articles et corrections qui font monter votre score"],
    },
    share: {
      title: "Partager ce rapport",
      body: "Toute personne ayant le lien voit ce rapport. Il n'est pas référencé par les moteurs de recherche.",
      copy: "Copier le lien",
      copied: "Lien copié",
      label: "Lien du rapport",
    },
    print: "Télécharger le PDF",
    printBrand: "Audit de site par RepGet",
    printFooter: "Préparé avec RepGet · repget.com",
    notAssessed: "Non évalué lors de cette analyse : {list}.",
    ai: {
      title: "La recherche IA en un coup d'œil",
      crawlers: "Robots IA autorisés",
      llms: "llms.txt",
      schema: "Données structurées",
      yes: "Trouvé",
      no: "Absent",
      none: "Aucune",
    },
    checkAnother: "Analyser un autre site",
    metaTitle: "Audit du site {domain} : {score}/100",
    metaDescription: "Audit SEO et recherche IA de {domain} : {score}/100 en technique, on-page, contenu, vitesse, recherche IA et local.",
    shareSummary: "{domain} obtient {score}/100 à l'audit de site RepGet.",
  },
  findings: {
    no_https: {
      label: "Site non sécurisé (sans HTTPS)",
      detail: "Le site s'ouvre sans HTTPS, les navigateurs l'indiquent donc comme non sécurisé.",
      fix: "Activez HTTPS avec un certificat gratuit de votre hébergeur, puis redirigez chaque adresse http:// vers https://.",
    },
    no_robots_txt: {
      label: "Pas de fichier robots.txt",
      detail: "Aucun fichier robots.txt n'a été trouvé.",
      fix: "Ajoutez à la racine du site un robots.txt qui laisse entrer les moteurs et indique votre sitemap.",
    },
    no_sitemap_declared: {
      label: "Sitemap non déclaré",
      detail: "Le robots.txt n'indique pas de sitemap aux moteurs de recherche.",
      fix: "Ajoutez la ligne \"Sitemap: https://votre-site/sitemap.xml\" au robots.txt pour que chaque moteur trouve toutes vos pages.",
    },
    no_viewport: {
      label: "Pas adapté aux mobiles",
      detail: "Pas de balise viewport : les téléphones affichent la version ordinateur en réduit.",
      fix: "Ajoutez <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"> dans le head. La plupart des thèmes récents l'incluent.",
    },
    ai_crawlers_blocked: {
      label: "Les assistants IA sont bloqués",
      detail: "Le robots.txt bloque {count} robot(s) IA : {names}.",
      fix: "Retirez du robots.txt les règles Disallow visant ces robots, sauf blocage volontaire. D'ici là, ils ne peuvent pas vous citer.",
    },
    no_structured_data: {
      label: "Aucune donnée structurée",
      detail: "Aucune donnée structurée (schema.org) sur les pages analysées.",
      fix: "Ajoutez un balisage schema.org (Organization ou LocalBusiness, et Article ou Product selon le cas). Les extensions SEO le font en quelques clics.",
    },
    no_llms_txt: {
      label: "Pas de fichier llms.txt",
      detail: "Aucun fichier llms.txt ne guide les assistants IA vers vos pages clés.",
      fix: "Publiez un llms.txt qui liste vos pages les plus importantes en termes simples. Le générateur llms.txt gratuit de RepGet l'écrit pour vous.",
    },
    few_answer_headings: {
      label: "Les intertitres ne répondent à aucune question",
      detail: "Aucun des {headings} intertitres analysés n'est formulé comme une question que l'on se pose.",
      fix: "Ajoutez des sections titrées avec les questions de vos clients (« Combien coûte… ? ») et répondez dès la première phrase.",
    },
    entity_unclear: {
      label: "Nom de l'entreprise illisible pour les machines",
      detail: "Le site n'indique nulle part le nom de l'entreprise sous une forme lisible par les machines.",
      fix: "Déclarez votre entreprise avec un balisage Organization (nom, logo, site) et renseignez og:site_name, pour que l'IA et les moteurs sachent qui vous êtes.",
    },
    entity_no_sameas: {
      label: "Entreprise non reliée à ses profils",
      detail: "{name} est déclarée, mais pas reliée à ses profils ailleurs.",
      fix: "Ajoutez des liens sameAs vers vos réseaux sociaux et votre fiche Google Business dans le balisage Organization, pour que les assistants confirment que c'est vous.",
    },
    local_no_business_schema: {
      label: "Pas de balisage LocalBusiness",
      detail: "Sans données structurées LocalBusiness, les moteurs ne peuvent pas confirmer vos nom, adresse et horaires.",
      fix: "Ajoutez un balisage LocalBusiness avec nom, adresse, téléphone, horaires et lien vers la carte. Ignorez ce point si vous ne servez pas une zone locale.",
    },
    local_no_phone: {
      label: "Pas de numéro cliquable",
      detail: "Aucun numéro de téléphone cliquable sur les pages analysées.",
      fix: "Affichez votre numéro sous forme de lien tel: dans l'en-tête ou le pied de page, pour un appel en un geste sur mobile.",
    },
    local_no_address: {
      label: "Adresse non balisée",
      detail: "Aucune adresse postale balisée sur les pages analysées.",
      fix: "Affichez votre adresse complète dans le pied de page ou la page contact, dans une balise <address> ou un balisage LocalBusiness.",
    },
    local_no_maps_link: {
      label: "Pas de lien Google Maps",
      detail: "Aucun lien vers la fiche Google Maps ou Google Business de l'entreprise.",
      fix: "Ajoutez un lien vers (ou intégrez) la carte de votre fiche Google Business sur la page contact, et ajoutez-la à sameAs dans votre balisage.",
    },
    local_nap_mismatch: {
      label: "Les numéros ne correspondent pas",
      detail: "Le numéro des données structurées diffère de celui que les visiteurs peuvent toucher.",
      fix: "Utilisez un seul numéro partout : sur la page, dans le balisage et sur votre fiche Google Business.",
    },
    slow_lcp: {
      label: "Le contenu principal charge lentement",
      detail: "Le contenu principal met {seconds} s à s'afficher sur un téléphone.",
      fix: "Compressez et redimensionnez la plus grande image en haut de page, servez-la en WebP et évitez les carrousels en tête de page.",
    },
    layout_shift: {
      label: "La mise en page saute au chargement",
      detail: "La mise en page bouge pendant le chargement (décalage {cls}).",
      fix: "Donnez une largeur et une hauteur fixes aux images, vidéos et publicités, et chargez les polices sans que le texte ne se recompose.",
    },
    blocking_time: {
      label: "La page réagit lentement",
      detail: "La page ne réagit pas pendant {ms} ms lors du chargement.",
      fix: "Supprimez les extensions et scripts inutiles, et différez chats et traceurs jusqu'à la fin du chargement.",
    },
  },
};

const IT: InteractiveAuditCopy = {
  scan: {
    eyebrow: "Controllo del sito in diretta",
    title: "Stiamo controllando {domain}",
    intro: "Ogni passaggio qui sotto è lavoro reale sul suo sito. Di solito servono da 20 a 60 secondi.",
    steps: {
      homepage: "Apertura della sua homepage",
      pages: "Lettura delle sue pagine",
      technical: "Controllo della SEO tecnica",
      content: "Controllo dei contenuti",
      onpage: "Controllo della SEO on-page",
      speed: "Test di velocità",
      ai: "Controllo della preparazione alla ricerca IA",
      local: "Controllo della presenza locale",
      report: "Preparazione del report",
    },
    pagesProgress: "{crawled} pagine lette su {max}",
    progressLabel: "Avanzamento del controllo",
    elapsed: "{seconds} s",
    done: "Fatto",
    running: "In corso",
    waiting: "In attesa",
    cached: "Abbiamo controllato questo sito nelle ultime 24 ore, quindi riceve subito quel risultato.",
    opening: "Apertura del report…",
    errorTitle: "Non siamo riusciti a completare il controllo",
    retry: "Riprova",
    noscript: "Il controllo in diretta richiede JavaScript. Lo attivi e ricarichi la pagina.",
    errors: {
      invalid_url: "Inserisca un indirizzo web valido.",
      rate_limited: "Troppi controlli in questo momento. Attenda qualche minuto e riprovi.",
      unreachable: "Non siamo riusciti a leggere quel sito. Controlli l'indirizzo: potrebbe bloccare i visitatori automatici.",
      disabled: "Il controllo in diretta non è disponibile al momento.",
      failed: "Qualcosa è andato storto durante il controllo. Riprovi.",
    },
  },
  report: {
    eyebrow: "Audit del sito",
    checked: "Controllato il {date}",
    pages: "{count} pagina letta|{count} pagine lette",
    overall: "Punteggio complessivo",
    dialLabel: "Punteggio complessivo: {score} su 100",
    outOf: "su 100",
    bands: { good: "Buono", fair: "Da migliorare", poor: "Scarso" },
    bandText: {
      good: "Una base solida. Quello che trova qui sotto la separa dai primi risultati.",
      fair: "I motori di ricerca la trovano, ma diversi problemi frenano le sue pagine.",
      poor: "Problemi gravi tengono questo sito fuori dai risultati di ricerca.",
    },
    categoriesTitle: "Punteggio per area",
    categoriesIntro: "Apra un'area per vedere cosa abbiamo trovato e come risolverlo.",
    categories: {
      technical: { name: "Tecnica", about: "Se i motori di ricerca possono raggiungere, leggere e indicizzare il sito." },
      onpage: { name: "On-page", about: "Titoli, descrizioni e intestazioni mostrati nei risultati." },
      content: { name: "Contenuti", about: "Quanto dice ogni pagina e come le pagine sono collegate." },
      speed: { name: "Velocità", about: "Quanto velocemente si carica il sito su smartphone." },
      ai: { name: "Ricerca IA", about: "Se ChatGPT, Gemini e gli altri assistenti possono leggere il suo sito e citarla." },
      local: { name: "Locale", about: "Nome, indirizzo, telefono e mappa per le ricerche locali." },
    },
    severity: { critical: "Critico", warning: "Avviso", info: "Suggerimento" },
    severityCount: { critical: "{count} Critico|{count} Critici", warning: "{count} Avviso|{count} Avvisi", info: "{count} Suggerimento|{count} Suggerimenti" },
    notScored: "Senza punteggio",
    speedUnavailableTitle: "Test di velocità non ancora disponibile",
    speedUnavailableBody: "Presto questo report includerà un test completo della velocità su mobile. Il peso delle pagine è già controllato qui sotto.",
    speedMetrics: {
      performance: "Prestazioni",
      lcp: "Contenuto principale visibile",
      cls: "Spostamenti del layout",
      tbt: "Tempo di blocco",
      inp: "Risposta al tocco",
      measured: "Misurato il {date} su mobile",
    },
    showFindings: "Mostra i problemi ({count})",
    showDetails: "Vedi i dettagli",
    hideFindings: "Nascondi i problemi",
    noFindings: "Niente da sistemare in quest'area.",
    pageCount: "{count} pagina|{count} pagine",
    andMore: "e altre {count}",
    homepage: "homepage",
    howToFix: "Come risolvere",
    fixCta: "Lo risolva con RepGet",
    lockedFinding: "Problema bloccato",
    lockedSummary: "Un altro problema è bloccato|Altri {count} problemi sono bloccati",
    unlock: "Sblocca",
    unlockAll: "Sblocca il report completo",
    unlockedNote: "Report completo: sono mostrati tutti i problemi.",
    dialog: {
      anonTitle: "Veda tutti i problemi, gratis",
      anonBody: "Crei il suo account RepGet gratuito per sbloccare il report completo di {domain} e iniziare a sistemarlo.",
      anonCta: "Crea un account gratis",
      freeTitle: "Sblocchi il report completo",
      freeBody: "Il suo piano attuale mostra i problemi principali. Un piano a pagamento li sblocca tutti, con un controllo più approfondito del sito e il report in PDF.",
      freeCta: "Vedi i piani",
      close: "Non ora",
      perks: ["Tutti i problemi, con come risolverli", "Un controllo più approfondito fino a 25 pagine", "Articoli e correzioni che alzano il punteggio"],
    },
    share: {
      title: "Condivida questo report",
      body: "Chiunque abbia il link vede questo report. Non compare sui motori di ricerca.",
      copy: "Copia link",
      copied: "Link copiato",
      label: "Link del report",
    },
    print: "Scarica PDF",
    printBrand: "Audit del sito di RepGet",
    printFooter: "Preparato con RepGet · repget.com",
    notAssessed: "Non valutato in questo controllo: {list}.",
    ai: {
      title: "La ricerca IA in sintesi",
      crawlers: "Crawler IA ammessi",
      llms: "llms.txt",
      schema: "Dati strutturati",
      yes: "Trovato",
      no: "Mancante",
      none: "Nessuno",
    },
    checkAnother: "Controlla un altro sito",
    metaTitle: "Audit del sito {domain}: {score}/100",
    metaDescription: "Audit SEO e ricerca IA di {domain}: {score}/100 tra tecnica, on-page, contenuti, velocità, ricerca IA e locale.",
    shareSummary: "{domain} ha ottenuto {score}/100 nell'audit del sito di RepGet.",
  },
  findings: {
    no_https: {
      label: "Il sito non è sicuro (senza HTTPS)",
      detail: "Il sito si apre senza HTTPS, quindi i browser lo segnalano come non sicuro.",
      fix: "Attivi HTTPS con un certificato gratuito del suo hosting e reindirizzi ogni indirizzo http:// a https://.",
    },
    no_robots_txt: {
      label: "Nessun file robots.txt",
      detail: "Non è stato trovato alcun file robots.txt.",
      fix: "Aggiunga nella radice del sito un robots.txt che lasci entrare i motori di ricerca e indichi la sua sitemap.",
    },
    no_sitemap_declared: {
      label: "Sitemap non dichiarata",
      detail: "Il robots.txt non indica una sitemap ai motori di ricerca.",
      fix: "Aggiunga la riga \"Sitemap: https://suo-sito/sitemap.xml\" al robots.txt, così ogni motore trova tutte le sue pagine.",
    },
    no_viewport: {
      label: "Non ottimizzato per smartphone",
      detail: "Manca il tag viewport, quindi gli smartphone mostrano il layout desktop rimpicciolito.",
      fix: "Aggiunga <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"> nell'head. La maggior parte dei temi moderni lo include già.",
    },
    ai_crawlers_blocked: {
      label: "Gli assistenti IA sono bloccati",
      detail: "Il robots.txt blocca {count} crawler IA: {names}.",
      fix: "Rimuova dal robots.txt le regole Disallow per questi crawler, a meno che non li abbia bloccati di proposito. Finché restano, non possono citarla.",
    },
    no_structured_data: {
      label: "Nessun dato strutturato",
      detail: "Nessun dato strutturato (schema.org) nelle pagine controllate.",
      fix: "Aggiunga il markup schema.org (Organization o LocalBusiness, più Article o Product dove serve). I plugin SEO lo fanno in pochi clic.",
    },
    no_llms_txt: {
      label: "Nessun file llms.txt",
      detail: "Nessun llms.txt guida gli assistenti IA verso le pagine principali del sito.",
      fix: "Pubblichi un llms.txt con le sue pagine più importanti in parole semplici. Il generatore gratuito di llms.txt di RepGet lo scrive per lei.",
    },
    few_answer_headings: {
      label: "Le intestazioni non rispondono a domande",
      detail: "Nessuna delle {headings} intestazioni controllate è formulata come una domanda che le persone fanno.",
      fix: "Aggiunga sezioni intitolate con le domande dei clienti (\"Quanto costa…?\") e risponda nella prima frase sotto.",
    },
    entity_unclear: {
      label: "Nome dell'attività non leggibile dalle macchine",
      detail: "Il sito non indica mai il nome dell'attività in forma leggibile dalle macchine.",
      fix: "Dichiari la sua attività con il markup Organization (nome, logo, sito) e imposti og:site_name, così IA e motori di ricerca sanno chi è.",
    },
    entity_no_sameas: {
      label: "Attività non collegata ai suoi profili",
      detail: "{name} è dichiarata, ma non collegata ai suoi profili altrove.",
      fix: "Aggiunga link sameAs ai suoi profili social e al profilo Google Business nel markup Organization, così gli assistenti confermano che è lei.",
    },
    local_no_business_schema: {
      label: "Nessun markup LocalBusiness",
      detail: "Senza dati strutturati LocalBusiness i motori non possono confermare nome, indirizzo e orari.",
      fix: "Aggiunga il markup LocalBusiness con nome, indirizzo, telefono, orari e link alla mappa. Può saltare questo passaggio se non opera in una zona locale.",
    },
    local_no_phone: {
      label: "Nessun numero cliccabile",
      detail: "Nessun numero di telefono cliccabile nelle pagine controllate.",
      fix: "Mostri il numero come link tel: nell'header o nel footer, così da smartphone si chiama con un tocco.",
    },
    local_no_address: {
      label: "Indirizzo non marcato",
      detail: "Nessun indirizzo postale marcato nelle pagine controllate.",
      fix: "Mostri l'indirizzo completo nel footer o nella pagina contatti, dentro un tag <address> o nel markup LocalBusiness.",
    },
    local_no_maps_link: {
      label: "Nessun link a Google Maps",
      detail: "Nessun link al profilo Google Maps o Google Business dell'attività.",
      fix: "Colleghi (o incorpori) la mappa del suo profilo Google Business nella pagina contatti e la aggiunga a sameAs nel markup.",
    },
    local_nap_mismatch: {
      label: "I numeri di telefono non coincidono",
      detail: "Il numero nei dati strutturati è diverso da quello che i visitatori possono toccare.",
      fix: "Usi un solo numero ovunque: nella pagina, nel markup e nel profilo Google Business.",
    },
    slow_lcp: {
      label: "Il contenuto principale si carica lentamente",
      detail: "Il contenuto principale impiega {seconds} s a comparire su smartphone.",
      fix: "Comprima e ridimensioni l'immagine più grande in alto, la serva in WebP ed eviti gli slider in cima alla pagina.",
    },
    layout_shift: {
      label: "Il layout salta durante il caricamento",
      detail: "Il layout si sposta durante il caricamento (spostamento {cls}).",
      fix: "Dia a immagini, video e annunci larghezza e altezza fisse, e carichi i font in modo che il testo non si ricomponga.",
    },
    blocking_time: {
      label: "La pagina risponde lentamente",
      detail: "La pagina non risponde per {ms} ms durante il caricamento.",
      fix: "Rimuova plugin e script inutilizzati e rimandi chat e tracker a dopo il caricamento della pagina.",
    },
  },
};

const DE: InteractiveAuditCopy = {
  scan: {
    eyebrow: "Live-Website-Check",
    title: "{domain} wird geprüft",
    intro: "Jeder Schritt unten ist echte Arbeit an Ihrer Website. Das dauert meist 20 bis 60 Sekunden.",
    steps: {
      homepage: "Startseite wird abgerufen",
      pages: "Ihre Seiten werden gelesen",
      technical: "Technisches SEO wird geprüft",
      content: "Inhalte werden geprüft",
      onpage: "On-Page-SEO wird geprüft",
      speed: "Geschwindigkeit wird getestet",
      ai: "Bereitschaft für KI-Suche wird geprüft",
      local: "Lokale Präsenz wird geprüft",
      report: "Ihr Bericht wird erstellt",
    },
    pagesProgress: "{crawled} von {max} Seiten gelesen",
    progressLabel: "Fortschritt der Prüfung",
    elapsed: "{seconds} s",
    done: "Fertig",
    running: "Läuft",
    waiting: "Wartet",
    cached: "Wir haben diese Website in den letzten 24 Stunden geprüft, daher erhalten Sie dieses Ergebnis sofort.",
    opening: "Ihr Bericht wird geöffnet…",
    errorTitle: "Wir konnten die Prüfung nicht abschließen",
    retry: "Erneut versuchen",
    noscript: "Der Live-Check braucht JavaScript. Bitte aktivieren und die Seite neu laden.",
    errors: {
      invalid_url: "Geben Sie eine gültige Website-Adresse ein.",
      rate_limited: "Gerade laufen zu viele Prüfungen. Warten Sie ein paar Minuten und versuchen Sie es erneut.",
      unreachable: "Wir konnten diese Website nicht lesen. Prüfen Sie die Adresse – vielleicht blockiert sie automatische Besucher.",
      disabled: "Der Live-Check ist gerade nicht verfügbar.",
      failed: "Bei der Prüfung ist etwas schiefgelaufen. Bitte erneut versuchen.",
    },
  },
  report: {
    eyebrow: "Website-Audit",
    checked: "Geprüft am {date}",
    pages: "{count} Seite gelesen|{count} Seiten gelesen",
    overall: "Gesamtwert",
    dialLabel: "Gesamtwert: {score} von 100",
    outOf: "von 100",
    bands: { good: "Gut", fair: "Ausbaufähig", poor: "Schwach" },
    bandText: {
      good: "Eine solide Basis. Was unten steht, trennt Sie noch von den Top-Ergebnissen.",
      fair: "Suchmaschinen finden Sie, aber mehrere Probleme bremsen Ihre Seiten.",
      poor: "Schwere Probleme halten diese Website aus den Suchergebnissen heraus.",
    },
    categoriesTitle: "Wert nach Bereich",
    categoriesIntro: "Öffnen Sie einen Bereich, um zu sehen, was wir gefunden haben und wie Sie es beheben.",
    categories: {
      technical: { name: "Technik", about: "Können Suchmaschinen die Website erreichen, lesen und indexieren." },
      onpage: { name: "On-Page", about: "Titel, Beschreibungen und Überschriften in den Suchergebnissen." },
      content: { name: "Inhalt", about: "Wie viel jede Seite sagt und wie die Seiten verlinkt sind." },
      speed: { name: "Geschwindigkeit", about: "Wie schnell die Website auf dem Smartphone lädt." },
      ai: { name: "KI-Suche", about: "Ob ChatGPT, Gemini und andere Assistenten Sie lesen und zitieren können." },
      local: { name: "Lokal", about: "Name, Adresse, Telefon und Karte für lokale Suchen." },
    },
    severity: { critical: "Kritisch", warning: "Warnung", info: "Vorschlag" },
    severityCount: { critical: "{count} Kritisch|{count} Kritisch", warning: "{count} Warnung|{count} Warnungen", info: "{count} Vorschlag|{count} Vorschläge" },
    notScored: "Ohne Wertung",
    speedUnavailableTitle: "Geschwindigkeitstest noch nicht verfügbar",
    speedUnavailableBody: "Ein vollständiger Mobil-Geschwindigkeitstest kommt bald in diesen Bericht. Das Seitengewicht wird unten bereits geprüft.",
    speedMetrics: {
      performance: "Leistung",
      lcp: "Hauptinhalt sichtbar",
      cls: "Layout-Verschiebung",
      tbt: "Blockierzeit",
      inp: "Reaktion auf Tippen",
      measured: "Gemessen am {date} auf dem Smartphone",
    },
    showFindings: "Ergebnisse anzeigen ({count})",
    showDetails: "Details anzeigen",
    hideFindings: "Ergebnisse ausblenden",
    noFindings: "In diesem Bereich gibt es nichts zu beheben.",
    pageCount: "{count} Seite|{count} Seiten",
    andMore: "und {count} weitere",
    homepage: "Startseite",
    howToFix: "So beheben Sie es",
    fixCta: "Mit RepGet beheben",
    lockedFinding: "Gesperrtes Ergebnis",
    lockedSummary: "{count} weiteres Ergebnis ist gesperrt|{count} weitere Ergebnisse sind gesperrt",
    unlock: "Freischalten",
    unlockAll: "Vollständigen Bericht freischalten",
    unlockedNote: "Vollständiger Bericht: Alle Ergebnisse werden angezeigt.",
    dialog: {
      anonTitle: "Alle Ergebnisse sehen – kostenlos",
      anonBody: "Erstellen Sie Ihr kostenloses RepGet-Konto, um den vollständigen Bericht für {domain} freizuschalten und mit den Korrekturen zu beginnen.",
      anonCta: "Kostenloses Konto erstellen",
      freeTitle: "Vollständigen Bericht freischalten",
      freeBody: "Ihr aktueller Tarif zeigt die wichtigsten Ergebnisse. Ein bezahlter Tarif schaltet alle frei, dazu eine tiefere Prüfung Ihrer Website und den PDF-Bericht.",
      freeCta: "Tarife ansehen",
      close: "Nicht jetzt",
      perks: ["Alle Ergebnisse, jeweils mit Lösung", "Eine tiefere Prüfung von bis zu 25 Seiten", "Artikel und Korrekturen, die Ihren Wert steigern"],
    },
    share: {
      title: "Diesen Bericht teilen",
      body: "Jeder mit dem Link sieht diesen Bericht. Er wird nicht in Suchmaschinen aufgeführt.",
      copy: "Link kopieren",
      copied: "Link kopiert",
      label: "Link zum Bericht",
    },
    print: "PDF herunterladen",
    printBrand: "Website-Audit von RepGet",
    printFooter: "Erstellt mit RepGet · repget.com",
    notAssessed: "Bei dieser Prüfung nicht bewertet: {list}.",
    ai: {
      title: "KI-Suche auf einen Blick",
      crawlers: "Zugelassene KI-Crawler",
      llms: "llms.txt",
      schema: "Strukturierte Daten",
      yes: "Gefunden",
      no: "Fehlt",
      none: "Keine",
    },
    checkAnother: "Andere Website prüfen",
    metaTitle: "Website-Audit von {domain}: {score}/100",
    metaDescription: "SEO- und KI-Such-Audit von {domain}: {score}/100 in Technik, On-Page, Inhalt, Geschwindigkeit, KI-Suche und Lokal.",
    shareSummary: "{domain} erreicht {score}/100 im RepGet Website-Audit.",
  },
  findings: {
    no_https: {
      label: "Website ist nicht sicher (kein HTTPS)",
      detail: "Die Website öffnet ohne HTTPS, daher markieren Browser sie als nicht sicher.",
      fix: "Aktivieren Sie HTTPS mit einem kostenlosen Zertifikat Ihres Hosters und leiten Sie jede http://-Adresse auf https:// um.",
    },
    no_robots_txt: {
      label: "Keine robots.txt-Datei",
      detail: "Es wurde keine robots.txt-Datei gefunden.",
      fix: "Legen Sie im Hauptverzeichnis eine robots.txt an, die Suchmaschinen hereinlässt und auf Ihre Sitemap verweist.",
    },
    no_sitemap_declared: {
      label: "Sitemap nicht angegeben",
      detail: "Die robots.txt verweist Suchmaschinen auf keine Sitemap.",
      fix: "Ergänzen Sie in der robots.txt die Zeile \"Sitemap: https://ihre-website/sitemap.xml\", damit jede Suchmaschine alle Seiten findet.",
    },
    no_viewport: {
      label: "Nicht für Smartphones eingerichtet",
      detail: "Kein Viewport-Tag – Smartphones zeigen das Desktop-Layout verkleinert.",
      fix: "Fügen Sie <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"> in den Head ein. Die meisten modernen Themes haben es bereits.",
    },
    ai_crawlers_blocked: {
      label: "KI-Assistenten sind blockiert",
      detail: "Die robots.txt blockiert {count} KI-Crawler: {names}.",
      fix: "Entfernen Sie die Disallow-Regeln für diese Crawler aus der robots.txt, sofern sie nicht absichtlich gesperrt sind. Bis dahin können sie Sie nicht zitieren.",
    },
    no_structured_data: {
      label: "Keine strukturierten Daten",
      detail: "Keine strukturierten Daten (schema.org) auf den geprüften Seiten.",
      fix: "Ergänzen Sie schema.org-Markup (Organization oder LocalBusiness, dazu Article oder Product, wo passend). SEO-Plugins erledigen das mit wenigen Klicks.",
    },
    no_llms_txt: {
      label: "Keine llms.txt-Datei",
      detail: "Keine llms.txt führt KI-Assistenten zu den wichtigsten Seiten.",
      fix: "Veröffentlichen Sie eine llms.txt mit Ihren wichtigsten Seiten in einfachen Worten. Der kostenlose llms.txt-Generator von RepGet schreibt sie für Sie.",
    },
    few_answer_headings: {
      label: "Überschriften beantworten keine Fragen",
      detail: "Keine der {headings} geprüften Überschriften ist als Frage formuliert, die Menschen stellen.",
      fix: "Ergänzen Sie Abschnitte mit den Fragen Ihrer Kunden als Überschrift („Was kostet …?“) und beantworten Sie sie gleich im ersten Satz.",
    },
    entity_unclear: {
      label: "Firmenname nicht maschinenlesbar",
      detail: "Die Website nennt ihren Firmennamen nirgends in maschinenlesbarer Form.",
      fix: "Deklarieren Sie Ihr Unternehmen mit Organization-Markup (Name, Logo, Website) und setzen Sie og:site_name, damit KI und Suchmaschinen wissen, wer Sie sind.",
    },
    entity_no_sameas: {
      label: "Unternehmen nicht mit seinen Profilen verknüpft",
      detail: "{name} ist deklariert, aber nicht mit seinen Profilen anderswo verknüpft.",
      fix: "Ergänzen Sie im Organization-Markup sameAs-Links zu Ihren Social-Media-Profilen und Ihrem Google-Unternehmensprofil, damit Assistenten Sie eindeutig erkennen.",
    },
    local_no_business_schema: {
      label: "Kein LocalBusiness-Markup",
      detail: "Ohne LocalBusiness-Daten können Suchmaschinen Name, Adresse und Öffnungszeiten nicht bestätigen.",
      fix: "Ergänzen Sie LocalBusiness-Markup mit Name, Adresse, Telefon, Öffnungszeiten und Kartenlink. Überspringen Sie das, wenn Sie kein lokales Gebiet bedienen.",
    },
    local_no_phone: {
      label: "Keine anklickbare Telefonnummer",
      detail: "Keine anklickbare Telefonnummer auf den geprüften Seiten.",
      fix: "Zeigen Sie Ihre Nummer als tel:-Link im Header oder Footer, damit mobile Besucher mit einem Tipp anrufen können.",
    },
    local_no_address: {
      label: "Adresse nicht ausgezeichnet",
      detail: "Keine ausgezeichnete Postanschrift auf den geprüften Seiten.",
      fix: "Zeigen Sie Ihre vollständige Adresse im Footer oder auf der Kontaktseite, in einem <address>-Tag oder im LocalBusiness-Markup.",
    },
    local_no_maps_link: {
      label: "Kein Google-Maps-Link",
      detail: "Kein Link zum Google-Maps- oder Google-Unternehmensprofil.",
      fix: "Verlinken (oder einbetten) Sie die Karte Ihres Google-Unternehmensprofils auf der Kontaktseite und ergänzen Sie sie unter sameAs im Markup.",
    },
    local_nap_mismatch: {
      label: "Telefonnummern stimmen nicht überein",
      detail: "Die Nummer in den strukturierten Daten weicht von der ab, die Besucher antippen können.",
      fix: "Verwenden Sie überall dieselbe Nummer: auf der Seite, im Markup und im Google-Unternehmensprofil.",
    },
    slow_lcp: {
      label: "Hauptinhalt lädt langsam",
      detail: "Der Hauptinhalt braucht auf dem Smartphone {seconds} s, bis er erscheint.",
      fix: "Komprimieren und verkleinern Sie das größte Bild im sichtbaren Bereich, liefern Sie es als WebP aus und verzichten Sie oben auf Slider.",
    },
    layout_shift: {
      label: "Layout springt beim Laden",
      detail: "Das Layout verschiebt sich beim Laden (Verschiebung {cls}).",
      fix: "Geben Sie Bildern, Videos und Anzeigen feste Breiten und Höhen und laden Sie Schriften so, dass der Text nicht umbricht.",
    },
    blocking_time: {
      label: "Seite reagiert langsam",
      detail: "Die Seite reagiert beim Laden {ms} ms lang nicht.",
      fix: "Entfernen Sie ungenutzte Plugins und Skripte und laden Sie Chat-Widgets und Tracker erst nach dem Seitenaufbau.",
    },
  },
};

const RO: InteractiveAuditCopy = {
  scan: {
    eyebrow: "Verificare live a site-ului",
    title: "Verificăm {domain}",
    intro: "Fiecare pas de mai jos este muncă reală pe site-ul dumneavoastră. De obicei durează între 20 și 60 de secunde.",
    steps: {
      homepage: "Deschidem pagina principală",
      pages: "Citim paginile site-ului",
      technical: "Verificăm SEO tehnic",
      content: "Verificăm conținutul",
      onpage: "Verificăm SEO on-page",
      speed: "Testăm viteza",
      ai: "Verificăm pregătirea pentru căutarea cu AI",
      local: "Verificăm prezența locală",
      report: "Pregătim raportul",
    },
    pagesProgress: "{crawled} din {max} pagini citite",
    progressLabel: "Progresul verificării",
    elapsed: "{seconds} s",
    done: "Gata",
    running: "În curs",
    waiting: "În așteptare",
    cached: "Am verificat acest site în ultimele 24 de ore, așa că primiți acel rezultat imediat.",
    opening: "Deschidem raportul…",
    errorTitle: "Nu am putut termina verificarea",
    retry: "Încercați din nou",
    noscript: "Verificarea live are nevoie de JavaScript. Activați-l și reîncărcați pagina.",
    errors: {
      invalid_url: "Introduceți o adresă web validă.",
      rate_limited: "Prea multe verificări acum. Așteptați câteva minute și încercați din nou.",
      unreachable: "Nu am putut citi acel site. Verificați adresa; poate blochează vizitatorii automați.",
      disabled: "Verificarea live nu este disponibilă acum.",
      failed: "Ceva n-a mers bine în timpul verificării. Încercați din nou.",
    },
  },
  report: {
    eyebrow: "Audit de site",
    checked: "Verificat pe {date}",
    pages: "{count} pagină citită|{count} pagini citite|{count} de pagini citite",
    overall: "Scor general",
    dialLabel: "Scor general: {score} din 100",
    outOf: "din 100",
    bands: { good: "Bun", fair: "De îmbunătățit", poor: "Slab" },
    bandText: {
      good: "O bază solidă. Ce găsiți mai jos vă desparte de primele rezultate.",
      fair: "Motoarele de căutare vă găsesc, dar mai multe probleme vă frânează paginile.",
      poor: "Probleme grave țin acest site în afara rezultatelor de căutare.",
    },
    categoriesTitle: "Scor pe zone",
    categoriesIntro: "Deschideți o zonă ca să vedeți ce am găsit și cum se rezolvă.",
    categories: {
      technical: { name: "Tehnic", about: "Dacă motoarele de căutare pot ajunge la site, îl pot citi și indexa." },
      onpage: { name: "On-page", about: "Titluri, descrieri și subtitluri afișate în rezultate." },
      content: { name: "Conținut", about: "Cât spune fiecare pagină și cum sunt legate paginile." },
      speed: { name: "Viteză", about: "Cât de repede se încarcă site-ul pe telefon." },
      ai: { name: "Căutare AI", about: "Dacă ChatGPT, Gemini și alți asistenți vă pot citi și cita." },
      local: { name: "Local", about: "Nume, adresă, telefon și hartă pentru căutările locale." },
    },
    severity: { critical: "Critic", warning: "Avertisment", info: "Sugestie" },
    severityCount: { critical: "{count} Critic|{count} Critice|{count} de Critice", warning: "{count} Avertisment|{count} Avertismente|{count} de Avertismente", info: "{count} Sugestie|{count} Sugestii|{count} de Sugestii" },
    notScored: "Fără scor",
    speedUnavailableTitle: "Testul de viteză nu este încă disponibil",
    speedUnavailableBody: "Un test complet de viteză pe mobil vine în curând în acest raport. Greutatea paginilor este deja verificată mai jos.",
    speedMetrics: {
      performance: "Performanță",
      lcp: "Conținutul principal afișat",
      cls: "Deplasarea aspectului",
      tbt: "Timp de blocare",
      inp: "Răspuns la atingere",
      measured: "Măsurat pe {date} pe mobil",
    },
    showFindings: "Vedeți problemele ({count})",
    showDetails: "Vedeți detaliile",
    hideFindings: "Ascundeți problemele",
    noFindings: "Nimic de rezolvat în această zonă.",
    pageCount: "{count} pagină|{count} pagini|{count} de pagini",
    andMore: "și încă {count}",
    homepage: "pagina principală",
    howToFix: "Cum se rezolvă",
    fixCta: "Rezolvați cu RepGet",
    lockedFinding: "Problemă blocată",
    lockedSummary: "Încă {count} problemă este blocată|Încă {count} probleme sunt blocate|Încă {count} de probleme sunt blocate",
    unlock: "Deblocați",
    unlockAll: "Deblocați raportul complet",
    unlockedNote: "Raport complet: sunt afișate toate problemele.",
    dialog: {
      anonTitle: "Vedeți toate problemele, gratuit",
      anonBody: "Creați-vă contul RepGet gratuit ca să deblocați raportul complet pentru {domain} și să începeți să-l rezolvați.",
      anonCta: "Creați cont gratuit",
      freeTitle: "Deblocați raportul complet",
      freeBody: "Planul dumneavoastră actual arată problemele principale. Un plan plătit le deblochează pe toate, plus o verificare mai amănunțită a site-ului și raportul PDF.",
      freeCta: "Vedeți planurile",
      close: "Nu acum",
      perks: ["Toate problemele, cu soluția fiecăreia", "O verificare mai amănunțită, de până la 25 de pagini", "Articole și remedieri care vă cresc scorul"],
    },
    share: {
      title: "Distribuiți acest raport",
      body: "Oricine are linkul vede acest raport. Nu apare în motoarele de căutare.",
      copy: "Copiați linkul",
      copied: "Link copiat",
      label: "Linkul raportului",
    },
    print: "Descărcați PDF",
    printBrand: "Audit de site realizat de RepGet",
    printFooter: "Pregătit cu RepGet · repget.com",
    notAssessed: "Neevaluat la această verificare: {list}.",
    ai: {
      title: "Căutarea AI pe scurt",
      crawlers: "Crawlere AI permise",
      llms: "llms.txt",
      schema: "Date structurate",
      yes: "Găsit",
      no: "Lipsește",
      none: "Niciunul",
    },
    checkAnother: "Verificați alt site",
    metaTitle: "Audit de site pentru {domain}: {score}/100",
    metaDescription: "Audit SEO și de căutare AI pentru {domain}: {score}/100 la tehnic, on-page, conținut, viteză, căutare AI și local.",
    shareSummary: "{domain} a obținut {score}/100 la auditul de site RepGet.",
  },
  findings: {
    no_https: {
      label: "Site-ul nu este securizat (fără HTTPS)",
      detail: "Site-ul se deschide fără HTTPS, așa că browserele îl marchează ca nesigur.",
      fix: "Activați HTTPS cu un certificat gratuit de la furnizorul de hosting și redirecționați fiecare adresă http:// către https://.",
    },
    no_robots_txt: {
      label: "Lipsește fișierul robots.txt",
      detail: "Nu am găsit niciun fișier robots.txt.",
      fix: "Adăugați în rădăcina site-ului un robots.txt care lasă motoarele de căutare să intre și indică sitemap-ul.",
    },
    no_sitemap_declared: {
      label: "Sitemap-ul nu este anunțat",
      detail: "robots.txt nu indică motoarelor de căutare un sitemap.",
      fix: "Adăugați linia \"Sitemap: https://adresa-site-ului/sitemap.xml\" în robots.txt, ca fiecare motor de căutare să găsească toate paginile.",
    },
    no_viewport: {
      label: "Nu este pregătit pentru telefoane",
      detail: "Lipsește eticheta viewport, așa că telefoanele arată varianta de desktop micșorată.",
      fix: "Adăugați <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\"> în head. Majoritatea temelor moderne o au deja.",
    },
    ai_crawlers_blocked: {
      label: "Asistenții AI sunt blocați",
      detail: "robots.txt blochează {count} crawler(e) AI: {names}.",
      fix: "Eliminați din robots.txt regulile Disallow pentru aceste crawlere, dacă nu le-ați blocat intenționat. Până atunci nu vă pot cita.",
    },
    no_structured_data: {
      label: "Lipsesc datele structurate",
      detail: "Nicio pagină verificată nu are date structurate (schema.org).",
      fix: "Adăugați marcaj schema.org (Organization sau LocalBusiness, plus Article sau Product unde e cazul). Pluginurile SEO fac asta în câteva clicuri.",
    },
    no_llms_txt: {
      label: "Lipsește fișierul llms.txt",
      detail: "Niciun llms.txt nu îndrumă asistenții AI spre paginile importante ale site-ului.",
      fix: "Publicați un llms.txt cu cele mai importante pagini, în cuvinte simple. Generatorul gratuit de llms.txt al RepGet îl scrie pentru dumneavoastră.",
    },
    few_answer_headings: {
      label: "Subtitlurile nu răspund la întrebări",
      detail: "Niciunul dintre cele {headings} subtitluri verificate nu este formulat ca o întrebare pe care o pun oamenii.",
      fix: "Adăugați secțiuni cu întrebările clienților ca subtitlu („Cât costă…?”) și răspundeți în prima propoziție de sub fiecare.",
    },
    entity_unclear: {
      label: "Numele firmei nu este citibil de mașini",
      detail: "Site-ul nu își declară nicăieri numele firmei într-o formă citibilă de mașini.",
      fix: "Declarați-vă firma cu marcaj Organization (nume, logo, site) și setați og:site_name, ca AI-ul și motoarele de căutare să știe cine sunteți.",
    },
    entity_no_sameas: {
      label: "Firma nu este legată de profilurile ei",
      detail: "{name} este declarată, dar nu este legată de profilurile ei din alte locuri.",
      fix: "Adăugați în marcajul Organization linkuri sameAs către profilurile sociale și profilul Google Business, ca asistenții să confirme că sunteți dumneavoastră.",
    },
    local_no_business_schema: {
      label: "Lipsește marcajul LocalBusiness",
      detail: "Fără date structurate LocalBusiness, motoarele de căutare nu vă pot confirma numele, adresa și programul.",
      fix: "Adăugați marcaj LocalBusiness cu nume, adresă, telefon, program și link spre hartă. Săriți peste acest pas dacă nu deserviți o zonă locală.",
    },
    local_no_phone: {
      label: "Lipsește un număr de telefon pe care se poate apăsa",
      detail: "Niciun număr de telefon pe care se poate apăsa în paginile verificate.",
      fix: "Afișați numărul ca link tel: în antet sau subsol, ca vizitatorii de pe mobil să sune cu o atingere.",
    },
    local_no_address: {
      label: "Adresa nu este marcată",
      detail: "Nicio adresă poștală marcată în paginile verificate.",
      fix: "Afișați adresa completă în subsol sau pe pagina de contact, într-o etichetă <address> sau în marcajul LocalBusiness.",
    },
    local_no_maps_link: {
      label: "Lipsește linkul spre Google Maps",
      detail: "Niciun link spre profilul Google Maps sau Google Business al firmei.",
      fix: "Puneți un link spre (sau încorporați) harta profilului Google Business pe pagina de contact și adăugați-o la sameAs în marcaj.",
    },
    local_nap_mismatch: {
      label: "Numerele de telefon nu se potrivesc",
      detail: "Numărul din datele structurate diferă de cel pe care vizitatorii îl pot apăsa.",
      fix: "Folosiți un singur număr peste tot: pe pagină, în marcaj și în profilul Google Business.",
    },
    slow_lcp: {
      label: "Conținutul principal se încarcă greu",
      detail: "Conținutul principal apare după {seconds} s pe telefon.",
      fix: "Comprimați și redimensionați cea mai mare imagine din partea de sus, serviți-o ca WebP și evitați sliderele în capul paginii.",
    },
    layout_shift: {
      label: "Aspectul sare la încărcare",
      detail: "Aspectul paginii se mișcă în timpul încărcării (deplasare {cls}).",
      fix: "Dați imaginilor, videoclipurilor și reclamelor lățime și înălțime fixe și încărcați fonturile astfel încât textul să nu se rearanjeze.",
    },
    blocking_time: {
      label: "Pagina răspunde greu",
      detail: "Pagina nu răspunde timp de {ms} ms în timpul încărcării.",
      fix: "Eliminați pluginurile și scripturile nefolosite și amânați chat-urile și trackerele până după încărcarea paginii.",
    },
  },
};

const COPY: Record<Locale, InteractiveAuditCopy> = {
  en: EN,
  es: ES,
  fr: FR,
  it: IT,
  de: DE,
  ro: RO,
};

export function interactiveAuditCopy(locale: Locale): InteractiveAuditCopy {
  return COPY[locale] ?? EN;
}

/** For the translations' type checks and the completeness test. */
export const DEC12_S7_EN = EN;
