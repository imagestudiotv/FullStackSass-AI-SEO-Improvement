import type { Locale } from "@/lib/i18n/config";

/**
 * Two homepage sections of the client's step-34 design (2026-12-08,
 * repget-step-34-graphite-backlink.html), in every language:
 *
 *  - "How does RepGet compare?" (`costComparison`): RepGet Grow against the
 *    separate tools it replaces. The Grow price and its numbers are NOT here:
 *    they are the plans table's (sections/compare.tsx). `{articles}`,
 *    `{posts}` and `{terms}` are filled from the Grow row. The seven tools'
 *    monthly costs are the design's figures (client, 2026-12-08: "the figures
 *    are right"), set once in compare.tsx.
 *  - "Connect to the tools you already use." (`integrationMotionSection`):
 *    the moving wall of logos.
 *
 * English is the design's own wording.
 */
export type CompareCopy = {
  kicker: string;
  /** "How does RepGet" + the accent word(s) "compare?". */
  title: string;
  accent: string;
  sub: string;
  /** The small tag beside the RepGet logo. */
  tag: string;
  /** "RepGet {plan}": the Grow row's name. */
  planTitle: string;
  perMonth: string;
  /** Under the price while the launch price is on. */
  offerNote: string;
  /** Under the price without it. */
  regularNote: string;
  ownCaption: string;
  /** Seven rows: [title, detail]. `{articles}`, `{posts}`, `{terms}` come from the Grow row. */
  included: [string, string][];
  explore: string;
  othersTitle: string;
  othersCaption: string;
  /** The seven separate tools, in the design's order (their costs are in compare.tsx). */
  tools: [string, string, string, string, string, string, string];
};

export type IntegrationsCopy = {
  title: string;
  /** The text's two lines (the break goes on a phone). */
  lines: [string, string];
  cta: string;
  /** The wall's accessible name; `{count}` is the number of website and data connections. */
  wallLabel: string;
  pause: string;
  resume: string;
  pauseLabel: string;
  resumeLabel: string;
};

export type CompareIntegrationsCopy = { compare: CompareCopy; integrations: IntegrationsCopy };

const en: CompareIntegrationsCopy = {
  compare: {
    kicker: "One platform. Fewer subscriptions.",
    title: "How does RepGet",
    accent: "compare?",
    sub: "Why manage multiple tools and production budgets when you can bring your growth workflow together in RepGet?",
    tag: "All-in-one workspace",
    planTitle: "RepGet {plan}",
    perMonth: "/ month",
    offerNote: "Current monthly offer",
    regularNote: "Monthly price",
    ownCaption: "Your growth workflow, connected",
    included: [
      ["{articles} AI-assisted SEO articles", "Each month, with CMS publishing"],
      ["Backlinks & authority", "Partner network access; credits and rules apply"],
      ["AI video creation", "Available on paid plans; usage and credits apply"],
      ["AI visibility", "Weekly checks across AI assistants"],
      ["{posts} social posts", "Each month, across supported platforms"],
      ["SEO & website health", "{terms} researched search terms and site audits"],
      ["Growth Copilot", "Guidance connected to your website data"],
    ],
    explore: "Explore pricing",
    othersTitle: "Separate tools & services",
    othersCaption: "Estimated monthly costs",
    tools: ["SEO research & audits", "Content optimization", "Article writing", "Backlink outreach", "AI video creation", "AI visibility", "Social publishing"],
  },
  integrations: {
    title: "Connect to the tools you already use.",
    lines: ["Create for social channels. Connect your website and data tools.", "Bring your entire growth workflow together in RepGet."],
    cta: "See all integrations",
    wallLabel: "Social channels and {count} website and data connections",
    pause: "Pause animation",
    resume: "Resume animation",
    pauseLabel: "Pause logo animation",
    resumeLabel: "Resume logo animation",
  },
};

const es: CompareIntegrationsCopy = {
  compare: {
    kicker: "Una plataforma. Menos suscripciones.",
    title: "¿Cómo se compara",
    accent: "RepGet?",
    sub: "¿Por qué gestionar varias herramientas y presupuestos de producción cuando puede reunir todo su flujo de crecimiento en RepGet?",
    tag: "Espacio todo en uno",
    planTitle: "RepGet {plan}",
    perMonth: "/ mes",
    offerNote: "Oferta mensual actual",
    regularNote: "Precio mensual",
    ownCaption: "Su flujo de crecimiento, conectado",
    included: [
      ["{articles} artículos SEO asistidos por IA", "Cada mes, con publicación en su CMS"],
      ["Backlinks y autoridad", "Acceso a la red de socios; se aplican créditos y normas"],
      ["Creación de vídeo con IA", "Disponible en los planes de pago; se aplican uso y créditos"],
      ["Visibilidad en IA", "Comprobaciones semanales en asistentes de IA"],
      ["{posts} publicaciones sociales", "Cada mes, en las plataformas compatibles"],
      ["SEO y salud del sitio web", "{terms} términos de búsqueda investigados y auditorías del sitio"],
      ["Growth Copilot", "Orientación conectada a los datos de su sitio web"],
    ],
    explore: "Ver precios",
    othersTitle: "Herramientas y servicios por separado",
    othersCaption: "Costes mensuales estimados",
    tools: ["Investigación y auditorías SEO", "Optimización de contenido", "Redacción de artículos", "Captación de backlinks", "Creación de vídeo con IA", "Visibilidad en IA", "Publicación en redes sociales"],
  },
  integrations: {
    title: "Conéctese con las herramientas que ya utiliza.",
    lines: ["Cree para sus canales sociales. Conecte su sitio web y sus herramientas de datos.", "Reúna todo su flujo de crecimiento en RepGet."],
    cta: "Ver todas las integraciones",
    wallLabel: "Canales sociales y {count} conexiones de sitio web y datos",
    pause: "Pausar animación",
    resume: "Reanudar animación",
    pauseLabel: "Pausar la animación de logotipos",
    resumeLabel: "Reanudar la animación de logotipos",
  },
};

const fr: CompareIntegrationsCopy = {
  compare: {
    kicker: "Une plateforme. Moins d’abonnements.",
    title: "Comment se situe",
    accent: "RepGet ?",
    sub: "Pourquoi gérer plusieurs outils et budgets de production quand vous pouvez réunir toute votre croissance dans RepGet ?",
    tag: "Espace tout-en-un",
    planTitle: "RepGet {plan}",
    perMonth: "/ mois",
    offerNote: "Offre mensuelle actuelle",
    regularNote: "Prix mensuel",
    ownCaption: "Votre croissance, connectée",
    included: [
      ["{articles} articles SEO assistés par l’IA", "Chaque mois, avec publication sur votre CMS"],
      ["Backlinks et autorité", "Accès au réseau de partenaires ; crédits et règles applicables"],
      ["Création vidéo par IA", "Disponible avec les offres payantes ; usage et crédits applicables"],
      ["Visibilité IA", "Vérifications hebdomadaires auprès des assistants IA"],
      ["{posts} publications sociales", "Chaque mois, sur les plateformes prises en charge"],
      ["SEO et santé du site", "{terms} termes de recherche étudiés et audits du site"],
      ["Growth Copilot", "Des conseils reliés aux données de votre site"],
    ],
    explore: "Voir les tarifs",
    othersTitle: "Outils et services séparés",
    othersCaption: "Coûts mensuels estimés",
    tools: ["Recherche et audits SEO", "Optimisation du contenu", "Rédaction d’articles", "Prospection de backlinks", "Création vidéo par IA", "Visibilité IA", "Publication sur les réseaux"],
  },
  integrations: {
    title: "Connectez les outils que vous utilisez déjà.",
    lines: ["Créez pour vos réseaux sociaux. Connectez votre site et vos outils de données.", "Réunissez toute votre croissance dans RepGet."],
    cta: "Voir toutes les intégrations",
    wallLabel: "Réseaux sociaux et {count} connexions de site et de données",
    pause: "Mettre l’animation en pause",
    resume: "Reprendre l’animation",
    pauseLabel: "Mettre en pause l’animation des logos",
    resumeLabel: "Reprendre l’animation des logos",
  },
};

const it: CompareIntegrationsCopy = {
  compare: {
    kicker: "Una piattaforma. Meno abbonamenti.",
    title: "Come si confronta",
    accent: "RepGet?",
    sub: "Perché gestire più strumenti e budget di produzione quando può riunire tutto il Suo lavoro di crescita in RepGet?",
    tag: "Spazio tutto in uno",
    planTitle: "RepGet {plan}",
    perMonth: "/ mese",
    offerNote: "Offerta mensile attuale",
    regularNote: "Prezzo mensile",
    ownCaption: "La Sua crescita, tutta collegata",
    included: [
      ["{articles} articoli SEO assistiti dall’IA", "Ogni mese, con pubblicazione sul Suo CMS"],
      ["Backlink e autorevolezza", "Accesso alla rete di partner; si applicano crediti e regole"],
      ["Creazione video con IA", "Disponibile nei piani a pagamento; si applicano utilizzo e crediti"],
      ["Visibilità nell’IA", "Controlli settimanali sugli assistenti IA"],
      ["{posts} post social", "Ogni mese, sulle piattaforme supportate"],
      ["SEO e salute del sito", "{terms} termini di ricerca analizzati e audit del sito"],
      ["Growth Copilot", "Indicazioni collegate ai dati del Suo sito"],
    ],
    explore: "Vedere i prezzi",
    othersTitle: "Strumenti e servizi separati",
    othersCaption: "Costi mensili stimati",
    tools: ["Ricerca e audit SEO", "Ottimizzazione dei contenuti", "Scrittura di articoli", "Ricerca di backlink", "Creazione video con IA", "Visibilità nell’IA", "Pubblicazione social"],
  },
  integrations: {
    title: "Colleghi gli strumenti che usa già.",
    lines: ["Crei contenuti per i canali social. Colleghi il Suo sito e i Suoi strumenti di dati.", "Riunisca tutto il Suo lavoro di crescita in RepGet."],
    cta: "Vedere tutte le integrazioni",
    wallLabel: "Canali social e {count} collegamenti per sito web e dati",
    pause: "Metti in pausa l’animazione",
    resume: "Riprendi l’animazione",
    pauseLabel: "Metti in pausa l’animazione dei loghi",
    resumeLabel: "Riprendi l’animazione dei loghi",
  },
};

const de: CompareIntegrationsCopy = {
  compare: {
    kicker: "Eine Plattform. Weniger Abos.",
    title: "Wie schneidet RepGet",
    accent: "ab?",
    sub: "Warum mehrere Tools und Produktionsbudgets verwalten, wenn Sie Ihre gesamte Wachstumsarbeit in RepGet bündeln können?",
    tag: "Alles in einem Arbeitsbereich",
    planTitle: "RepGet {plan}",
    perMonth: "/ Monat",
    offerNote: "Aktuelles Monatsangebot",
    regularNote: "Monatspreis",
    ownCaption: "Ihr Wachstum, verbunden",
    included: [
      ["{articles} KI-gestützte SEO-Artikel", "Jeden Monat, mit Veröffentlichung im CMS"],
      ["Backlinks und Autorität", "Zugang zum Partnernetzwerk; Credits und Regeln gelten"],
      ["KI-Videoerstellung", "In den kostenpflichtigen Tarifen; Nutzung und Credits gelten"],
      ["KI-Sichtbarkeit", "Wöchentliche Prüfungen bei KI-Assistenten"],
      ["{posts} Social-Media-Beiträge", "Jeden Monat, auf den unterstützten Plattformen"],
      ["SEO und Website-Zustand", "{terms} recherchierte Suchbegriffe und Website-Audits"],
      ["Growth Copilot", "Empfehlungen auf Basis Ihrer Website-Daten"],
    ],
    explore: "Preise ansehen",
    othersTitle: "Einzelne Tools und Dienste",
    othersCaption: "Geschätzte monatliche Kosten",
    tools: ["SEO-Recherche und Audits", "Content-Optimierung", "Artikel schreiben", "Backlink-Akquise", "KI-Videoerstellung", "KI-Sichtbarkeit", "Social-Media-Veröffentlichung"],
  },
  integrations: {
    title: "Verbinden Sie die Tools, die Sie bereits nutzen.",
    lines: ["Erstellen Sie Inhalte für soziale Kanäle. Verbinden Sie Ihre Website und Ihre Daten-Tools.", "Bündeln Sie Ihre gesamte Wachstumsarbeit in RepGet."],
    cta: "Alle Integrationen ansehen",
    wallLabel: "Soziale Kanäle und {count} Website- und Datenverbindungen",
    pause: "Animation anhalten",
    resume: "Animation fortsetzen",
    pauseLabel: "Logo-Animation anhalten",
    resumeLabel: "Logo-Animation fortsetzen",
  },
};

const ro: CompareIntegrationsCopy = {
  compare: {
    kicker: "O singură platformă. Mai puține abonamente.",
    title: "Cum se compară",
    accent: "RepGet?",
    sub: "De ce să gestionezi mai multe instrumente și bugete de producție când poți aduna tot fluxul de creștere în RepGet?",
    tag: "Spațiu de lucru all-in-one",
    planTitle: "RepGet {plan}",
    perMonth: "/ lună",
    offerNote: "Oferta lunară actuală",
    regularNote: "Preț lunar",
    ownCaption: "Fluxul tău de creștere, conectat",
    included: [
      ["{articles} articole SEO asistate de AI", "În fiecare lună, cu publicare în CMS"],
      ["Backlinkuri și autoritate", "Acces la rețeaua de parteneri; se aplică credite și reguli"],
      ["Creare video cu AI", "Disponibilă în planurile plătite; se aplică utilizare și credite"],
      ["Vizibilitate în AI", "Verificări săptămânale în asistenții AI"],
      ["{posts} postări sociale", "În fiecare lună, pe platformele acceptate"],
      ["SEO și sănătatea site-ului", "{terms} termeni de căutare analizați și audituri de site"],
      ["Growth Copilot", "Recomandări conectate la datele site-ului tău"],
    ],
    explore: "Vezi prețurile",
    othersTitle: "Instrumente și servicii separate",
    othersCaption: "Costuri lunare estimate",
    tools: ["Cercetare și audituri SEO", "Optimizarea conținutului", "Scrierea articolelor", "Obținerea de backlinkuri", "Creare video cu AI", "Vizibilitate în AI", "Publicare pe social media"],
  },
  integrations: {
    title: "Conectează instrumentele pe care le folosești deja.",
    lines: ["Creează pentru canalele sociale. Conectează-ți site-ul și instrumentele de date.", "Adună tot fluxul de creștere în RepGet."],
    cta: "Vezi toate integrările",
    wallLabel: "Canale sociale și {count} conexiuni pentru site și date",
    pause: "Oprește animația",
    resume: "Reia animația",
    pauseLabel: "Oprește animația logourilor",
    resumeLabel: "Reia animația logourilor",
  },
};

const COPY: Record<Locale, CompareIntegrationsCopy> = { en, es, fr, it, de, ro };

export function compareIntegrationsCopy(locale: Locale): CompareIntegrationsCopy {
  return COPY[locale] ?? en;
}
