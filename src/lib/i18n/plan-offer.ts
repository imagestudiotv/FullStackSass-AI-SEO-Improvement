import type { Locale } from "@/lib/i18n/config";

/**
 * The plans on sale, in words (client, 2026-12-19, RepGet-Pricing-v4.html), in
 * every language: the pricing page, the homepage's pricing section, /start,
 * the growth plan, the onboarding plan step and Billing all read these, so a
 * plan is described the same wherever someone meets it.
 *
 * English is the design's text. The other languages use the formal address
 * (usted / vous / Lei / Sie / dumneavoastră). Plan names stay in English: they
 * are product names.
 *
 * NO FIGURE OF A PLAN IS WRITTEN HERE: {price}, {articles}, {posts}, {terms}
 * are the plan row's (scripts/plan-catalog.mjs) and {questions} is what the AI
 * visibility check really asks on the plan (lib/geo). What Starter leaves to
 * Grow is enforced (lib/plans/starter.ts), so a dash in the table is true.
 */

export type SaleTier = "starter" | "grow" | "scale";

export type CompareKey =
  | "price"
  | "articles"
  | "posts"
  | "terms"
  | "websites"
  | "copilot"
  | "social"
  | "cms"
  | "scheduling"
  | "audits"
  | "meta"
  | "visibility"
  | "credits"
  | "partners"
  | "repurposing"
  | "clustering"
  | "calendar"
  | "reports"
  | "impact"
  | "blog"
  | "channels"
  | "email"
  | "custom";

export type PlanOfferCopy = {
  eyebrow: string;
  titleLead: string;
  titleAccent: string;
  /** {price}: the cheapest plan's monthly price as charged. */
  body: string;
  popular: string;
  off: string;
  perMonth: string;
  /** Short, for the dialog's title: "Starter · €49/mo". */
  perMonthShort: string;
  choose: string;
  /** A trial plan's card button (client, 22 Dec 2026): "Start 3-day free trial". {days}: TRIAL_DAYS. */
  trialCta: string;
  statArticles: string;
  statPosts: string;
  /** "Included in Starter" / "Everything in Grow, plus" / "Everything in Grow". */
  includedIn: string;
  everythingPlus: string;
  everything: string;
  tiers: Record<SaleTier, { tagline: string; bullets: string[] }>;
  bundle: { kicker: string; body: string; tagline: string; bullets: string[]; cta: string };
  dialog: { start: string; startNote: string; buy: string; buyNote: string; back: string };
  compare: {
    title: string;
    tableLabel: string;
    included: string;
    rows: Record<CompareKey, { label: string; sub?: string }>;
    onePerMonth: string;
    snapshot: string;
    weekly: string;
    weeklyUpTo: string;
    priority: string;
    yes: string;
    no: string;
    note: string;
  };
};

const en: PlanOfferCopy = {
  eyebrow: "Simple, transparent growth",
  titleLead: "One platform.",
  titleAccent: "Everything to grow.",
  body: "SEO articles, backlinks, AI search visibility, and social content creation and distribution. Start at {price} a month and increase your publishing volume as you grow.",
  popular: "Most popular",
  off: "40% off",
  perMonth: "/ month",
  perMonthShort: "/mo",
  choose: "Choose {plan}",
  trialCta: "Start {days}-day free trial",
  statArticles: "SEO articles / mo",
  statPosts: "Social posts / mo",
  includedIn: "Included in {plan}",
  everythingPlus: "Everything in {plan}, plus",
  everything: "Everything in {plan}",
  tiers: {
    starter: {
      tagline: "Publish twice a week on your blog and show up daily on social media.",
      bullets: [
        "1 connected website",
        "SEO planning and CMS publishing",
        "Social post creation and scheduling",
        "Monthly SEO audit",
        "Monthly AI visibility snapshot",
        "AI Growth Copilot",
        "Backlink credits and partner network",
      ],
    },
    grow: {
      tagline: "Publish daily articles and turn each one into social posts across channels.",
      bullets: [
        "Automatic content repurposing",
        "Keyword research and clustering",
        "Weekly AI answer checks",
        "{terms} search terms per month",
        "Campaign calendar",
        "Growth reports",
        "More backlink credits",
      ],
    },
    scale: {
      tagline: "Run multiple campaigns with twice the publishing volume of Grow.",
      bullets: [
        "Expanded keyword research",
        "Topic planning for authority building",
        "Cross channel social distribution",
        "More backlink outreach opportunities",
        "AI checks for up to {questions} questions",
        "{terms} search terms per month",
        "Priority blog, social and email features",
      ],
    },
  },
  bundle: {
    kicker: "Featured offer",
    body: "Get {articles} articles, {posts} social posts and {terms} search terms each month, plus exposure through RepGet's blog, social channels, newsletter and business network.",
    tagline: "Reach RepGet's audience as well as your own.",
    bullets: ["Everything in Grow", "{terms} search terms per month", "Exposure on the RepGet blog and social channels", "Newsletter and business network exposure"],
    cta: "Explore offer",
  },
  dialog: {
    start: "Start your {days}-day free trial",
    startNote: "Nothing is charged today. Cancel before the trial ends and you pay nothing.",
    buy: "Buy {plan}",
    buyNote: "Direct purchase: {price} is charged at checkout, then every month. There is no free trial for this offer.",
    back: "Back to plans",
  },
  compare: {
    title: "Compare monthly plans",
    tableLabel: "Monthly plan comparison",
    included: "Included",
    rows: {
      price: { label: "Monthly price" },
      articles: { label: "Branded SEO articles per month" },
      posts: { label: "Social posts per month" },
      terms: { label: "Search terms researched per month" },
      websites: { label: "Websites per subscription" },
      copilot: { label: "AI Growth Copilot", sub: "Get website insights, recommendations and actions you can approve." },
      social: { label: "AI Social Opportunities", sub: "Find discussions, draft replies and approve them before publishing." },
      cms: { label: "CMS auto publishing" },
      scheduling: { label: "Social post scheduling" },
      audits: { label: "SEO site audits" },
      meta: { label: "Article meta descriptions" },
      visibility: { label: "AI answer checks with web search" },
      credits: { label: "Backlink credits" },
      partners: { label: "Backlink partner network" },
      repurposing: { label: "Automatic content repurposing" },
      clustering: { label: "Keyword clustering" },
      calendar: { label: "Campaign calendar" },
      reports: { label: "Growth reports" },
      impact: { label: "RepGet Impact projects" },
      blog: { label: "RepGet blog feature", sub: "Featured placement on the RepGet blog" },
      channels: { label: "RepGet social channel feature", sub: "Promotion through RepGet's social channels" },
      email: { label: "Email spotlight", sub: "Promotion to RepGet subscribers" },
      custom: { label: "Custom feature requests" },
    },
    onePerMonth: "1 per month",
    snapshot: "Monthly snapshot",
    weekly: "Weekly",
    weeklyUpTo: "Weekly, up to {questions} questions",
    priority: "Priority",
    yes: "Included",
    no: "Not included",
    note: "AI Growth Copilot includes five messages per day in your current workspace. Additional messages use credits. Some social publishing and engagement actions also use credits. Available actions depend on your connected channels.",
  },
};

const es: PlanOfferCopy = {
  eyebrow: "Crecimiento sencillo y transparente",
  titleLead: "Una plataforma.",
  titleAccent: "Todo para crecer.",
  body: "Artículos SEO, backlinks, visibilidad en búsquedas con IA y creación y distribución de contenido para redes sociales. Empiece desde {price} al mes y aumente su volumen de publicación a medida que crece.",
  popular: "Más popular",
  off: "40 % dto.",
  perMonth: "/ mes",
  perMonthShort: "/mes",
  choose: "Elegir {plan}",
  trialCta: "Empezar prueba gratis de {days} días",
  statArticles: "Artículos SEO / mes",
  statPosts: "Publicaciones en redes / mes",
  includedIn: "Incluido en {plan}",
  everythingPlus: "Todo lo de {plan}, y además",
  everything: "Todo lo de {plan}",
  tiers: {
    starter: {
      tagline: "Publique dos veces por semana en su blog y esté presente cada día en redes sociales.",
      bullets: [
        "1 sitio web conectado",
        "Planificación SEO y publicación en su CMS",
        "Creación y programación de publicaciones en redes",
        "Auditoría SEO mensual",
        "Instantánea mensual de visibilidad en IA",
        "AI Growth Copilot",
        "Créditos para backlinks y red de socios",
      ],
    },
    grow: {
      tagline: "Publique artículos a diario y convierta cada uno en publicaciones para sus redes.",
      bullets: [
        "Reutilización automática del contenido",
        "Investigación y agrupación de palabras clave",
        "Comprobaciones semanales de respuestas de IA",
        "{terms} términos de búsqueda al mes",
        "Calendario de campañas",
        "Informes de crecimiento",
        "Más créditos para backlinks",
      ],
    },
    scale: {
      tagline: "Gestione varias campañas con el doble de volumen de publicación que Grow.",
      bullets: [
        "Investigación de palabras clave ampliada",
        "Planificación de temas para ganar autoridad",
        "Distribución social en varios canales",
        "Más oportunidades de contacto para backlinks",
        "Comprobaciones de IA de hasta {questions} preguntas",
        "{terms} términos de búsqueda al mes",
        "Presencia prioritaria en blog, redes y email",
      ],
    },
  },
  bundle: {
    kicker: "Oferta destacada",
    body: "{articles} artículos, {posts} publicaciones en redes y {terms} términos de búsqueda cada mes, además de visibilidad en el blog, las redes sociales, el boletín y la red de empresas de RepGet.",
    tagline: "Llegue a la audiencia de RepGet además de a la suya.",
    bullets: ["Todo lo de Grow", "{terms} términos de búsqueda al mes", "Visibilidad en el blog y las redes sociales de RepGet", "Visibilidad en el boletín y la red de empresas"],
    cta: "Ver la oferta",
  },
  dialog: {
    start: "Empezar la prueba gratuita de {days} días",
    startNote: "Hoy no se cobra nada. Si cancela antes de que termine la prueba, no paga nada.",
    buy: "Comprar {plan}",
    buyNote: "Compra directa: se cobran {price} al contratar y después cada mes. Esta oferta no tiene prueba gratuita.",
    back: "Volver a los planes",
  },
  compare: {
    title: "Comparar los planes mensuales",
    tableLabel: "Comparación de los planes mensuales",
    included: "Incluido",
    rows: {
      price: { label: "Precio mensual" },
      articles: { label: "Artículos SEO de marca al mes" },
      posts: { label: "Publicaciones en redes al mes" },
      terms: { label: "Términos de búsqueda investigados al mes" },
      websites: { label: "Sitios web por suscripción" },
      copilot: { label: "AI Growth Copilot", sub: "Información sobre su sitio web, recomendaciones y acciones que usted aprueba." },
      social: { label: "AI Social Opportunities", sub: "Encuentre conversaciones, prepare respuestas y apruébelas antes de publicar." },
      cms: { label: "Publicación automática en su CMS" },
      scheduling: { label: "Programación de publicaciones en redes" },
      audits: { label: "Auditorías SEO del sitio" },
      meta: { label: "Metadescripciones de los artículos" },
      visibility: { label: "Comprobación de respuestas de IA con búsqueda web" },
      credits: { label: "Créditos para backlinks" },
      partners: { label: "Red de socios de backlinks" },
      repurposing: { label: "Reutilización automática del contenido" },
      clustering: { label: "Agrupación de palabras clave" },
      calendar: { label: "Calendario de campañas" },
      reports: { label: "Informes de crecimiento" },
      impact: { label: "Proyectos de RepGet Impact" },
      blog: { label: "Aparición en el blog de RepGet", sub: "Espacio destacado en el blog de RepGet" },
      channels: { label: "Aparición en las redes de RepGet", sub: "Promoción en las redes sociales de RepGet" },
      email: { label: "Mención por email", sub: "Promoción ante los suscriptores de RepGet" },
      custom: { label: "Solicitudes de funciones a medida" },
    },
    onePerMonth: "1 al mes",
    snapshot: "Instantánea mensual",
    weekly: "Semanal",
    weeklyUpTo: "Semanal, hasta {questions} preguntas",
    priority: "Prioridad",
    yes: "Incluido",
    no: "No incluido",
    note: "AI Growth Copilot incluye cinco mensajes al día en su espacio de trabajo actual. Los mensajes adicionales usan créditos. Algunas acciones de publicación e interacción en redes también usan créditos. Las acciones disponibles dependen de los canales que haya conectado.",
  },
};

const fr: PlanOfferCopy = {
  eyebrow: "Une croissance simple et transparente",
  titleLead: "Une plateforme.",
  titleAccent: "Tout pour grandir.",
  body: "Articles SEO, backlinks, visibilité dans la recherche IA, création et diffusion de contenu pour les réseaux sociaux. Commencez à {price} par mois et augmentez votre volume de publication à mesure que vous grandissez.",
  popular: "Le plus choisi",
  off: "-40 %",
  perMonth: "/ mois",
  perMonthShort: "/mois",
  choose: "Choisir {plan}",
  trialCta: "Essai gratuit de {days} jours",
  statArticles: "Articles SEO / mois",
  statPosts: "Publications sociales / mois",
  includedIn: "Inclus dans {plan}",
  everythingPlus: "Tout {plan}, plus",
  everything: "Tout ce que comprend {plan}",
  tiers: {
    starter: {
      tagline: "Publiez deux fois par semaine sur votre blog et chaque jour sur les réseaux sociaux.",
      bullets: [
        "1 site web connecté",
        "Planification SEO et publication dans votre CMS",
        "Création et programmation de publications sociales",
        "Audit SEO mensuel",
        "Instantané mensuel de visibilité IA",
        "AI Growth Copilot",
        "Crédits de backlinks et réseau de partenaires",
      ],
    },
    grow: {
      tagline: "Publiez un article par jour et transformez chacun en publications pour vos réseaux.",
      bullets: [
        "Réutilisation automatique du contenu",
        "Recherche et regroupement de mots-clés",
        "Vérifications hebdomadaires des réponses IA",
        "{terms} termes de recherche par mois",
        "Calendrier de campagnes",
        "Rapports de croissance",
        "Davantage de crédits de backlinks",
      ],
    },
    scale: {
      tagline: "Menez plusieurs campagnes avec deux fois le volume de publication de Grow.",
      bullets: [
        "Recherche de mots-clés étendue",
        "Planification de sujets pour renforcer votre autorité",
        "Diffusion sociale sur plusieurs canaux",
        "Davantage d'opportunités de contact pour des backlinks",
        "Vérifications IA jusqu'à {questions} questions",
        "{terms} termes de recherche par mois",
        "Mises en avant prioritaires : blog, réseaux et e-mail",
      ],
    },
  },
  bundle: {
    kicker: "Offre à la une",
    body: "{articles} articles, {posts} publications sociales et {terms} termes de recherche chaque mois, plus une visibilité sur le blog, les réseaux sociaux, la newsletter et le réseau d'entreprises de RepGet.",
    tagline: "Touchez l'audience de RepGet en plus de la vôtre.",
    bullets: ["Tout ce que comprend Grow", "{terms} termes de recherche par mois", "Visibilité sur le blog et les réseaux sociaux de RepGet", "Visibilité dans la newsletter et le réseau d'entreprises"],
    cta: "Voir l'offre",
  },
  dialog: {
    start: "Commencer l'essai gratuit de {days} jours",
    startNote: "Rien n'est débité aujourd'hui. Si vous annulez avant la fin de l'essai, vous ne payez rien.",
    buy: "Acheter {plan}",
    buyNote: "Achat direct : {price} sont débités à la commande, puis chaque mois. Cette offre n'a pas d'essai gratuit.",
    back: "Retour aux formules",
  },
  compare: {
    title: "Comparer les formules mensuelles",
    tableLabel: "Comparaison des formules mensuelles",
    included: "Inclus",
    rows: {
      price: { label: "Prix mensuel" },
      articles: { label: "Articles SEO à votre marque par mois" },
      posts: { label: "Publications sociales par mois" },
      terms: { label: "Termes de recherche étudiés par mois" },
      websites: { label: "Sites web par abonnement" },
      copilot: { label: "AI Growth Copilot", sub: "Des informations sur votre site, des recommandations et des actions que vous approuvez." },
      social: { label: "AI Social Opportunities", sub: "Trouvez des discussions, préparez des réponses et approuvez-les avant publication." },
      cms: { label: "Publication automatique dans votre CMS" },
      scheduling: { label: "Programmation des publications sociales" },
      audits: { label: "Audits SEO du site" },
      meta: { label: "Méta-descriptions des articles" },
      visibility: { label: "Vérification des réponses IA avec recherche web" },
      credits: { label: "Crédits de backlinks" },
      partners: { label: "Réseau de partenaires backlinks" },
      repurposing: { label: "Réutilisation automatique du contenu" },
      clustering: { label: "Regroupement de mots-clés" },
      calendar: { label: "Calendrier de campagnes" },
      reports: { label: "Rapports de croissance" },
      impact: { label: "Projets RepGet Impact" },
      blog: { label: "Présence sur le blog RepGet", sub: "Mise en avant sur le blog RepGet" },
      channels: { label: "Présence sur les réseaux de RepGet", sub: "Promotion sur les réseaux sociaux de RepGet" },
      email: { label: "Mise en avant par e-mail", sub: "Promotion auprès des abonnés de RepGet" },
      custom: { label: "Demandes de fonctionnalités sur mesure" },
    },
    onePerMonth: "1 par mois",
    snapshot: "Instantané mensuel",
    weekly: "Chaque semaine",
    weeklyUpTo: "Chaque semaine, jusqu'à {questions} questions",
    priority: "Priorité",
    yes: "Inclus",
    no: "Non inclus",
    note: "AI Growth Copilot comprend cinq messages par jour dans votre espace de travail actuel. Les messages supplémentaires utilisent des crédits. Certaines actions de publication et d'interaction sur les réseaux utilisent aussi des crédits. Les actions disponibles dépendent des canaux que vous avez connectés.",
  },
};

const it: PlanOfferCopy = {
  eyebrow: "Crescita semplice e trasparente",
  titleLead: "Una piattaforma.",
  titleAccent: "Tutto per crescere.",
  body: "Articoli SEO, backlink, visibilità nelle ricerche con IA, creazione e distribuzione di contenuti social. Inizi da {price} al mese e aumenti il volume di pubblicazione man mano che cresce.",
  popular: "Il più scelto",
  off: "-40%",
  perMonth: "/ mese",
  perMonthShort: "/mese",
  choose: "Scelga {plan}",
  trialCta: "Prova gratis per {days} giorni",
  statArticles: "Articoli SEO / mese",
  statPosts: "Post social / mese",
  includedIn: "Incluso in {plan}",
  everythingPlus: "Tutto {plan}, più",
  everything: "Tutto ciò che include {plan}",
  tiers: {
    starter: {
      tagline: "Pubblichi due volte a settimana sul suo blog e sia presente ogni giorno sui social.",
      bullets: [
        "1 sito web collegato",
        "Pianificazione SEO e pubblicazione nel CMS",
        "Creazione e programmazione di post social",
        "Audit SEO mensile",
        "Istantanea mensile della visibilità IA",
        "AI Growth Copilot",
        "Crediti per backlink e rete di partner",
      ],
    },
    grow: {
      tagline: "Pubblichi articoli ogni giorno e trasformi ciascuno in post per i suoi canali social.",
      bullets: [
        "Riutilizzo automatico dei contenuti",
        "Ricerca e raggruppamento delle parole chiave",
        "Controlli settimanali delle risposte IA",
        "{terms} termini di ricerca al mese",
        "Calendario delle campagne",
        "Report di crescita",
        "Più crediti per backlink",
      ],
    },
    scale: {
      tagline: "Gestisca più campagne con il doppio del volume di pubblicazione di Grow.",
      bullets: [
        "Ricerca ampliata delle parole chiave",
        "Pianificazione dei temi per costruire autorevolezza",
        "Distribuzione social su più canali",
        "Più opportunità di contatto per i backlink",
        "Controlli IA fino a {questions} domande",
        "{terms} termini di ricerca al mese",
        "Presenza prioritaria su blog, social ed email",
      ],
    },
  },
  bundle: {
    kicker: "Offerta in evidenza",
    body: "{articles} articoli, {posts} post social e {terms} termini di ricerca ogni mese, più visibilità sul blog, sui canali social, nella newsletter e nella rete di aziende di RepGet.",
    tagline: "Raggiunga il pubblico di RepGet oltre al suo.",
    bullets: ["Tutto ciò che include Grow", "{terms} termini di ricerca al mese", "Visibilità sul blog e sui canali social di RepGet", "Visibilità nella newsletter e nella rete di aziende"],
    cta: "Scopra l'offerta",
  },
  dialog: {
    start: "Inizi la prova gratuita di {days} giorni",
    startNote: "Oggi non viene addebitato nulla. Se annulla prima della fine della prova, non paga nulla.",
    buy: "Acquisti {plan}",
    buyNote: "Acquisto diretto: {price} vengono addebitati al pagamento e poi ogni mese. Questa offerta non ha la prova gratuita.",
    back: "Torni ai piani",
  },
  compare: {
    title: "Confronti i piani mensili",
    tableLabel: "Confronto dei piani mensili",
    included: "Incluso",
    rows: {
      price: { label: "Prezzo mensile" },
      articles: { label: "Articoli SEO con il suo marchio al mese" },
      posts: { label: "Post social al mese" },
      terms: { label: "Termini di ricerca analizzati al mese" },
      websites: { label: "Siti web per abbonamento" },
      copilot: { label: "AI Growth Copilot", sub: "Informazioni sul suo sito, consigli e azioni da approvare." },
      social: { label: "AI Social Opportunities", sub: "Trovi discussioni, prepari risposte e le approvi prima della pubblicazione." },
      cms: { label: "Pubblicazione automatica nel CMS" },
      scheduling: { label: "Programmazione dei post social" },
      audits: { label: "Audit SEO del sito" },
      meta: { label: "Meta description degli articoli" },
      visibility: { label: "Controllo delle risposte IA con ricerca web" },
      credits: { label: "Crediti per backlink" },
      partners: { label: "Rete di partner per i backlink" },
      repurposing: { label: "Riutilizzo automatico dei contenuti" },
      clustering: { label: "Raggruppamento delle parole chiave" },
      calendar: { label: "Calendario delle campagne" },
      reports: { label: "Report di crescita" },
      impact: { label: "Progetti RepGet Impact" },
      blog: { label: "Presenza sul blog di RepGet", sub: "Spazio in evidenza sul blog di RepGet" },
      channels: { label: "Presenza sui social di RepGet", sub: "Promozione sui canali social di RepGet" },
      email: { label: "In evidenza via email", sub: "Promozione agli iscritti di RepGet" },
      custom: { label: "Richieste di funzioni su misura" },
    },
    onePerMonth: "1 al mese",
    snapshot: "Istantanea mensile",
    weekly: "Settimanale",
    weeklyUpTo: "Settimanale, fino a {questions} domande",
    priority: "Priorità",
    yes: "Incluso",
    no: "Non incluso",
    note: "AI Growth Copilot include cinque messaggi al giorno nel suo spazio di lavoro attuale. I messaggi aggiuntivi usano crediti. Anche alcune azioni di pubblicazione e interazione sui social usano crediti. Le azioni disponibili dipendono dai canali che ha collegato.",
  },
};

const de: PlanOfferCopy = {
  eyebrow: "Einfaches, transparentes Wachstum",
  titleLead: "Eine Plattform.",
  titleAccent: "Alles für Ihr Wachstum.",
  body: "SEO-Artikel, Backlinks, Sichtbarkeit in der KI-Suche sowie Erstellung und Verbreitung von Social-Media-Inhalten. Starten Sie ab {price} im Monat und erhöhen Sie Ihr Veröffentlichungsvolumen, wenn Sie wachsen.",
  popular: "Am beliebtesten",
  off: "40 % Rabatt",
  perMonth: "/ Monat",
  perMonthShort: "/Monat",
  choose: "{plan} wählen",
  trialCta: "{days} Tage kostenlos testen",
  statArticles: "SEO-Artikel / Monat",
  statPosts: "Social-Beiträge / Monat",
  includedIn: "In {plan} enthalten",
  everythingPlus: "Alles aus {plan}, plus",
  everything: "Alles aus {plan}",
  tiers: {
    starter: {
      tagline: "Bloggen Sie zweimal pro Woche und zeigen Sie täglich Präsenz in den sozialen Medien.",
      bullets: [
        "1 verbundene Website",
        "SEO-Planung und Veröffentlichung im CMS",
        "Erstellung und Planung von Social-Beiträgen",
        "Monatliches SEO-Audit",
        "Monatliche Momentaufnahme der KI-Sichtbarkeit",
        "AI Growth Copilot",
        "Backlink-Credits und Partnernetzwerk",
      ],
    },
    grow: {
      tagline: "Veröffentlichen Sie täglich Artikel und machen Sie aus jedem Beiträge für Ihre Social-Media-Kanäle.",
      bullets: [
        "Automatische Wiederverwendung von Inhalten",
        "Keyword-Recherche und Themengruppen",
        "Wöchentliche Prüfung der KI-Antworten",
        "{terms} Suchbegriffe pro Monat",
        "Kampagnenkalender",
        "Wachstumsberichte",
        "Mehr Backlink-Credits",
      ],
    },
    scale: {
      tagline: "Führen Sie mehrere Kampagnen mit doppelt so vielen Artikeln und Beiträgen wie Grow.",
      bullets: [
        "Erweiterte Keyword-Recherche",
        "Themenplanung für mehr Autorität",
        "Verbreitung über mehrere Social-Media-Kanäle",
        "Mehr Kontaktmöglichkeiten für Backlinks",
        "KI-Prüfungen mit bis zu {questions} Fragen",
        "{terms} Suchbegriffe pro Monat",
        "Bevorzugte Präsenz in Blog, Social Media und E-Mail",
      ],
    },
  },
  bundle: {
    kicker: "Angebot im Fokus",
    body: "{articles} Artikel, {posts} Social-Beiträge und {terms} Suchbegriffe pro Monat, plus Präsenz in Blog, Social-Media-Kanälen, Newsletter und Unternehmensnetzwerk von RepGet.",
    tagline: "Erreichen Sie neben Ihrem eigenen auch das Publikum von RepGet.",
    bullets: ["Alles aus Grow", "{terms} Suchbegriffe pro Monat", "Präsenz im RepGet-Blog und in den Social-Media-Kanälen", "Präsenz in Newsletter und Unternehmensnetzwerk"],
    cta: "Angebot ansehen",
  },
  dialog: {
    start: "{days} Tage kostenlos testen",
    startNote: "Heute wird nichts berechnet. Wenn Sie vor Ende der Testphase kündigen, zahlen Sie nichts.",
    buy: "{plan} kaufen",
    buyNote: "Direktkauf: {price} werden beim Bezahlen berechnet, danach jeden Monat. Für dieses Angebot gibt es keine kostenlose Testphase.",
    back: "Zurück zu den Tarifen",
  },
  compare: {
    title: "Monatstarife vergleichen",
    tableLabel: "Vergleich der Monatstarife",
    included: "Enthalten",
    rows: {
      price: { label: "Monatlicher Preis" },
      articles: { label: "SEO-Artikel in Ihrer Marke pro Monat" },
      posts: { label: "Social-Beiträge pro Monat" },
      terms: { label: "Recherchierte Suchbegriffe pro Monat" },
      websites: { label: "Websites pro Abonnement" },
      copilot: { label: "AI Growth Copilot", sub: "Einblicke in Ihre Website, Empfehlungen und Aktionen, die Sie freigeben." },
      social: { label: "AI Social Opportunities", sub: "Finden Sie Diskussionen, entwerfen Sie Antworten und geben Sie diese vor der Veröffentlichung frei." },
      cms: { label: "Automatische Veröffentlichung im CMS" },
      scheduling: { label: "Planung von Social-Beiträgen" },
      audits: { label: "SEO-Audits der Website" },
      meta: { label: "Meta-Beschreibungen der Artikel" },
      visibility: { label: "Prüfung der KI-Antworten mit Websuche" },
      credits: { label: "Backlink-Credits" },
      partners: { label: "Backlink-Partnernetzwerk" },
      repurposing: { label: "Automatische Wiederverwendung von Inhalten" },
      clustering: { label: "Keyword-Themengruppen" },
      calendar: { label: "Kampagnenkalender" },
      reports: { label: "Wachstumsberichte" },
      impact: { label: "RepGet-Impact-Projekte" },
      blog: { label: "Vorstellung im RepGet-Blog", sub: "Hervorgehobene Platzierung im RepGet-Blog" },
      channels: { label: "Vorstellung auf den RepGet-Kanälen", sub: "Werbung auf den Social-Media-Kanälen von RepGet" },
      email: { label: "E-Mail-Empfehlung", sub: "Werbung bei den Abonnenten von RepGet" },
      custom: { label: "Individuelle Funktionswünsche" },
    },
    onePerMonth: "1 pro Monat",
    snapshot: "Monatliche Momentaufnahme",
    weekly: "Wöchentlich",
    weeklyUpTo: "Wöchentlich, bis zu {questions} Fragen",
    priority: "Priorität",
    yes: "Enthalten",
    no: "Nicht enthalten",
    note: "AI Growth Copilot umfasst fünf Nachrichten pro Tag in Ihrem aktuellen Arbeitsbereich. Weitere Nachrichten verbrauchen Credits. Auch einige Aktionen zum Veröffentlichen und Interagieren in sozialen Medien verbrauchen Credits. Welche Aktionen möglich sind, hängt von Ihren verbundenen Kanälen ab.",
  },
};

const ro: PlanOfferCopy = {
  eyebrow: "Creștere simplă și transparentă",
  titleLead: "O singură platformă.",
  titleAccent: "Tot ce vă trebuie ca să creșteți.",
  body: "Articole SEO, backlinkuri, vizibilitate în căutările cu AI, plus crearea și distribuirea de conținut pentru rețelele sociale. Începeți de la {price} pe lună și creșteți volumul de publicare pe măsură ce vă dezvoltați.",
  popular: "Cel mai ales",
  off: "40% reducere",
  perMonth: "/ lună",
  perMonthShort: "/lună",
  choose: "Alegeți {plan}",
  trialCta: "Testați gratuit {days} zile",
  statArticles: "Articole SEO / lună",
  statPosts: "Postări sociale / lună",
  includedIn: "Inclus în {plan}",
  everythingPlus: "Tot ce include {plan}, plus",
  everything: "Tot ce include {plan}",
  tiers: {
    starter: {
      tagline: "Publicați de două ori pe săptămână pe blog și fiți prezent zilnic pe rețelele sociale.",
      bullets: [
        "1 site conectat",
        "Planificare SEO și publicare în CMS",
        "Crearea și programarea postărilor sociale",
        "Audit SEO lunar",
        "Instantaneu lunar al vizibilității în AI",
        "AI Growth Copilot",
        "Credite pentru backlinkuri și rețea de parteneri",
      ],
    },
    grow: {
      tagline: "Publicați articole zilnic și transformați fiecare articol în postări pentru canalele dumneavoastră sociale.",
      bullets: [
        "Reutilizarea automată a conținutului",
        "Cercetarea și gruparea cuvintelor cheie",
        "Verificări săptămânale ale răspunsurilor AI",
        "{terms} de termeni de căutare pe lună",
        "Calendar de campanii",
        "Rapoarte de creștere",
        "Mai multe credite pentru backlinkuri",
      ],
    },
    scale: {
      tagline: "Derulați mai multe campanii, cu un volum de publicare dublu față de Grow.",
      bullets: [
        "Cercetare extinsă de cuvinte cheie",
        "Planificarea subiectelor pentru autoritate",
        "Distribuire pe mai multe canale sociale",
        "Mai multe oportunități de contact pentru backlinkuri",
        "Verificări AI pentru până la {questions} de întrebări",
        "{terms} de termeni de căutare pe lună",
        "Prezență prioritară pe blog, rețele sociale și email",
      ],
    },
  },
  bundle: {
    kicker: "Ofertă specială",
    body: "{articles} de articole, {posts} de postări sociale și {terms} de termeni de căutare în fiecare lună, plus vizibilitate pe blogul, rețelele sociale, newsletterul și rețeaua de afaceri RepGet.",
    tagline: "Ajungeți și la publicul RepGet, nu doar la al dumneavoastră.",
    bullets: ["Tot ce include Grow", "{terms} de termeni de căutare pe lună", "Vizibilitate pe blogul și rețelele sociale RepGet", "Vizibilitate în newsletter și în rețeaua de afaceri"],
    cta: "Vedeți oferta",
  },
  dialog: {
    start: "Începeți perioada de probă gratuită de {days} zile",
    startNote: "Astăzi nu se încasează nimic. Dacă anulați înainte de finalul perioadei de probă, nu plătiți nimic.",
    buy: "Cumpărați {plan}",
    buyNote: "Cumpărare directă: {price} se încasează la comandă, apoi în fiecare lună. Această ofertă nu are perioadă de probă gratuită.",
    back: "Înapoi la planuri",
  },
  compare: {
    title: "Comparați planurile lunare",
    tableLabel: "Comparația planurilor lunare",
    included: "Inclus",
    rows: {
      price: { label: "Preț lunar" },
      articles: { label: "Articole SEO cu marca dumneavoastră pe lună" },
      posts: { label: "Postări sociale pe lună" },
      terms: { label: "Termeni de căutare cercetați pe lună" },
      websites: { label: "Site-uri per abonament" },
      copilot: { label: "AI Growth Copilot", sub: "Informații despre site, recomandări și acțiuni pe care le aprobați." },
      social: { label: "AI Social Opportunities", sub: "Găsiți discuții, pregătiți răspunsuri și aprobați-le înainte de publicare." },
      cms: { label: "Publicare automată în CMS" },
      scheduling: { label: "Programarea postărilor sociale" },
      audits: { label: "Audituri SEO ale site-ului" },
      meta: { label: "Meta descrieri pentru articole" },
      visibility: { label: "Verificarea răspunsurilor AI cu căutare web" },
      credits: { label: "Credite pentru backlinkuri" },
      partners: { label: "Rețea de parteneri pentru backlinkuri" },
      repurposing: { label: "Reutilizarea automată a conținutului" },
      clustering: { label: "Gruparea cuvintelor cheie" },
      calendar: { label: "Calendar de campanii" },
      reports: { label: "Rapoarte de creștere" },
      impact: { label: "Proiecte RepGet Impact" },
      blog: { label: "Prezență pe blogul RepGet", sub: "Poziție evidențiată pe blogul RepGet" },
      channels: { label: "Prezență pe canalele sociale RepGet", sub: "Promovare pe rețelele sociale RepGet" },
      email: { label: "Promovare prin email", sub: "Promovare către abonații RepGet" },
      custom: { label: "Solicitări de funcții personalizate" },
    },
    onePerMonth: "1 pe lună",
    snapshot: "Instantaneu lunar",
    weekly: "Săptămânal",
    weeklyUpTo: "Săptămânal, până la {questions} de întrebări",
    priority: "Prioritate",
    yes: "Inclus",
    no: "Nu este inclus",
    note: "AI Growth Copilot include cinci mesaje pe zi în spațiul de lucru curent. Mesajele suplimentare folosesc credite. Și unele acțiuni de publicare și interacțiune pe rețelele sociale folosesc credite. Acțiunile disponibile depind de canalele conectate.",
  },
};

const COPY: Record<Locale, PlanOfferCopy> = { en, es, fr, it, de, ro };

export function planOfferCopy(locale: Locale): PlanOfferCopy {
  return COPY[locale];
}
