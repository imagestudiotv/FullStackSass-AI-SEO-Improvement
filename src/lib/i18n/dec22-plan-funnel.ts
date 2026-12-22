import type { Locale } from "./config";

/**
 * The words of the 30-day plan funnel at /plan (client, 22 Dec 2026, design
 * RepGet-Website-Funnel.html; app/(funnel)/plan). The plans' names, prices and
 * figures are not here: they come from /pricing's rows and words
 * (app/(funnel)/start/start-plans.ts). {placeholders} are filled with format();
 * a Plural is chosen with Intl.PluralRules ("few" only where the language has it).
 */

export type Plural = { one: string; other: string; few?: string };

export type PlanQuestion = { title: string; why: string; options: [string, string, string, string] };

export type PlanFunnelCopy = {
  metaTitle: string;
  metaDescription: string;
  brandHome: string;
  back: string;
  /** In the header on the questions: "2 of 5". */
  stepOf: string;
  stepNames: { pace: string; website: string; results: string; plans: string; plan: string };
  progress: string;
  hero: { title: string; highlight: string; lede: string; cta: string; note: string };
  calendar: {
    /** Read out for the calendar: it is an example. {month}: "January 2027". */
    label: string;
    sample: string;
    active: Plural;
    articles: Plural;
    posts: Plural;
    mentions: Plural;
    article: string;
    mention: string;
    /** {network}: Instagram, LinkedIn, ... */
    post: string;
    /** {day}, {days}. */
    day: string;
    pause: string;
    resume: string;
    now: string;
    tips: string;
    articleName: string;
    mentionName: string;
  };
  questions: [PlanQuestion, PlanQuestion, PlanQuestion, PlanQuestion];
  pick: string;
  time: { title: string; lede: string; amount: string; label: string; min: string; max: string; cta: string };
  /** The goal (question 2) in a few words. */
  focus: [string, string, string, string];
  pace: {
    title: string;
    highlight: string;
    /** {focus}, {n}. */
    sub: Plural;
    total: Plural;
    chart: string;
    week: string;
    each: Plural;
    /** By question 4: rarely, once a week, more. */
    cadence: [string, string, string];
    cta: string;
  };
  website: { title: string; highlight: string; lede: string; label: string; placeholder: string; error: string; cta: string; note: string };
  proof: {
    eyebrow: string;
    title: string;
    photoAlt: string;
    visits: string;
    shown: string;
    before: string;
    latest: string;
    /** {days}, {date}. */
    fine: string;
    read: string;
    cta: string;
  };
  summary: {
    eyebrow: string;
    title: string;
    /** Before the website: "for". */
    forSite: string;
    goals: [string, string, string, string];
    drafts: string;
    business: [string, string, string, string];
    view: string;
    confirm: string;
    change: string;
  };
  plan: {
    title: string;
    highlight: string;
    titleEnd: string;
    planned: Plural;
    hours: string;
    /** {n}: the week; {pieces}: "3 pieces". */
    week: string;
    pieces: Plural;
    /** By question 1, put into first[]. */
    topics: [string, string, string, string];
    /** By question 2; {topic}. */
    first: [string, string, string, string];
    fresh: string;
    refresh: string;
    publish: [string, string, string, string];
    /** By question 3. */
    habit: [string, string, string, string];
    metric: [string, string, string, string];
    /** {metric}. */
    review: string;
    adapt: Plural;
    single: string;
    tail: string;
    print: string;
    explore: string;
    again: string;
  };
};

const en: PlanFunnelCopy = {
  metaTitle: "Your 30 day growth plan | RepGet",
  metaDescription: "Answer 5 quick questions and get a 30 day plan of articles and social posts for your business.",
  brandHome: "RepGet home",
  back: "Back",
  stepOf: "{n} of 5",
  stepNames: { pace: "Pace", website: "Website", results: "Results", plans: "Plans", plan: "Plan" },
  progress: "Progress",
  hero: {
    title: "A month of marketing.",
    highlight: "Already planned.",
    lede: "Plan your articles and social posts. Track brand mentions as they happen.",
    cta: "Build my free plan",
    note: "5 quick questions · No credit card needed",
  },
  calendar: {
    label: "Sample calendar for {month}",
    sample: "Sample",
    active: { one: "{n} active day", other: "{n} active days" },
    articles: { one: "{n} article", other: "{n} articles" },
    posts: { one: "{n} social post", other: "{n} social posts" },
    mentions: { one: "{n} mention", other: "{n} mentions" },
    article: "Article published",
    mention: "New brand mention received",
    post: "{network} post published",
    day: "Day {day} of {days} · Sample activity",
    pause: "Pause animation",
    resume: "Resume animation",
    now: "NOW",
    tips: "5 tips",
    articleName: "Article",
    mentionName: "Mention",
  },
  questions: [
    { title: "What kind of business do you run?", why: "We’ll tailor your content ideas to your business.", options: ["Local business", "Service business or agency", "Online store", "Software company"] },
    { title: "What would you like to improve first?", why: "Choose one goal for your first 30 days.", options: ["Rank higher on Google", "Get mentioned in AI answers", "Grow my social audience", "Get more enquiries"] },
    { title: "What slows you down most?", why: "We’ll build a weekly routine around this.", options: ["Finding time to publish", "Knowing what to write", "Earning backlinks", "Knowing what works"] },
    { title: "How often do you post new content?", why: "Count both articles and social posts.", options: ["Rarely or never", "Once a week", "A few times a week", "Almost every day"] },
  ],
  pick: "Select one to continue",
  time: { title: "How much time can you spend on marketing?", lede: "We’ll fit the plan to your week.", amount: "{n} h / week", label: "Hours per week", min: "1 hour", max: "10 hours", cta: "Preview my plan" },
  focus: ["Google search", "AI search", "Social reach", "Enquiries"],
  pace: {
    title: "Here’s your",
    highlight: "weekly pace.",
    sub: { one: "{focus} · {n} hour per week", other: "{focus} · {n} hours per week" },
    total: { one: "{n} piece in 30 days", other: "{n} pieces in 30 days" },
    chart: "Cumulative publishing targets",
    week: "W{n}",
    each: { one: "{n} piece each week.", other: "{n} pieces each week." },
    cadence: ["Start with one repeatable format.", "Build from your weekly post.", "Reuse your strongest existing content."],
    cta: "Personalize my plan",
  },
  website: {
    title: "Which website do you want to",
    highlight: "grow?",
    lede: "Enter your website to see a real example and review plans for your business.",
    label: "Your website",
    placeholder: "yourbusiness.com",
    error: "Enter a website like example.com or https://example.com.",
    cta: "Continue",
    note: "No account needed to preview your plan.",
  },
  proof: {
    eyebrow: "A real website on RepGet",
    title: "Image Studio, a film and photo studio in Italy",
    photoAlt: "A couple on a wooden boat on Lake Como",
    visits: "Visits from Google search",
    shown: "Times shown in Google search",
    before: "Before RepGet",
    latest: "Latest report",
    fine: "Google Search Console · {days} days · Report dated {date}. Image Studio and RepGet share an owner. These changes occurred while Image Studio used RepGet. The data cannot establish how much RepGet contributed. Results vary.",
    read: "Read the full case study",
    cta: "Continue",
  },
  summary: {
    eyebrow: "Your plan",
    title: "What RepGet will do",
    forSite: "for",
    goals: [
      "Find Google searches worth targeting and draft articles that answer them.",
      "Track how AI answers mention your business and uncover missing topics.",
      "Turn articles into posts for your social channels.",
      "Create content that answers questions customers ask before getting in touch.",
    ],
    drafts: "Write complete drafts you can review and edit before publishing.",
    business: [
      "Choose topics relevant to your city or region.",
      "Explain your services with examples from client work.",
      "Help shoppers compare products and make a choice.",
      "Show customers how to solve problems with your software.",
    ],
    view: "View my 30 day plan",
    confirm: "Confirm your billing period and final total during signup.",
    change: "Change website",
  },
  plan: {
    title: "Your",
    highlight: "30 day",
    titleEnd: "plan",
    planned: { one: "{n} planned piece", other: "{n} planned pieces" },
    hours: "{n} h / week",
    week: "Week {n} · {pieces}",
    pieces: { one: "{n} piece", other: "{n} pieces" },
    topics: ["a service in your city", "a client problem you solve", "a product comparison", "a common setup question"],
    first: ["Find a search phrase about {topic}.", "Collect buyer questions about {topic}.", "Write three opening lines about {topic}.", "Choose a customer success story about {topic}."],
    fresh: "Draft a short post and publish it.",
    refresh: "Refresh an existing post on that topic.",
    publish: [
      "Publish a guide with the search phrase in the title. Link to it from a related page.",
      "Publish a concise answer with a worked example and a named source.",
      "Turn the strongest opening line into a carousel with one tip per slide.",
      "Publish the story with a clear invitation to request a quote or demo.",
    ],
    habit: [
      "Batch your drafts in one sitting and schedule them together.",
      "Use a real customer question as the title of your next post.",
      "Send your best resource to a relevant industry publisher and explain why it helps their readers.",
      "Tag your campaign links and compare visits by source.",
    ],
    metric: ["search clicks in Google Search Console", "brand citations for your original questions", "saves and shares per post", "completed enquiry forms"],
    review: "Review {metric}. Repeat the topic that earned the strongest response.",
    adapt: { one: "Each week, adapt the main piece into {n} shorter social post.", other: "Each week, adapt the main piece into {n} shorter social posts." },
    single: "Focus on one useful post per week.",
    tail: "Use days 29 and 30 to plan next month.",
    print: "Print or save as PDF",
    explore: "Explore RepGet",
    again: "Start again",
  },
};

const es: PlanFunnelCopy = {
  metaTitle: "Tu plan de crecimiento de 30 días | RepGet",
  metaDescription: "Responde 5 preguntas rápidas y recibe un plan de 30 días de artículos y publicaciones sociales para tu negocio.",
  brandHome: "Inicio de RepGet",
  back: "Atrás",
  stepOf: "{n} de 5",
  stepNames: { pace: "Ritmo", website: "Sitio web", results: "Resultados", plans: "Planes", plan: "Plan" },
  progress: "Progreso",
  hero: {
    title: "Un mes de marketing.",
    highlight: "Ya planificado.",
    lede: "Planifica tus artículos y publicaciones sociales. Sigue las menciones de tu marca en cuanto aparecen.",
    cta: "Crear mi plan gratis",
    note: "5 preguntas rápidas · Sin tarjeta de crédito",
  },
  calendar: {
    label: "Calendario de ejemplo de {month}",
    sample: "Ejemplo",
    active: { one: "{n} día activo", other: "{n} días activos" },
    articles: { one: "{n} artículo", other: "{n} artículos" },
    posts: { one: "{n} publicación social", other: "{n} publicaciones sociales" },
    mentions: { one: "{n} mención", other: "{n} menciones" },
    article: "Artículo publicado",
    mention: "Nueva mención de tu marca",
    post: "Publicación en {network}",
    day: "Día {day} de {days} · Actividad de ejemplo",
    pause: "Pausar la animación",
    resume: "Reanudar la animación",
    now: "YA",
    tips: "5 ideas",
    articleName: "Artículo",
    mentionName: "Mención",
  },
  questions: [
    { title: "¿Qué tipo de negocio tienes?", why: "Adaptaremos las ideas de contenido a tu negocio.", options: ["Negocio local", "Empresa de servicios o agencia", "Tienda online", "Empresa de software"] },
    { title: "¿Qué te gustaría mejorar primero?", why: "Elige un objetivo para tus primeros 30 días.", options: ["Posicionar mejor en Google", "Aparecer en las respuestas de la IA", "Hacer crecer mi audiencia social", "Recibir más consultas"] },
    { title: "¿Qué es lo que más te frena?", why: "Crearemos una rutina semanal en torno a esto.", options: ["Encontrar tiempo para publicar", "Saber qué escribir", "Conseguir backlinks", "Saber qué funciona"] },
    { title: "¿Con qué frecuencia publicas contenido nuevo?", why: "Cuenta los artículos y las publicaciones sociales.", options: ["Casi nunca", "Una vez a la semana", "Varias veces a la semana", "Casi todos los días"] },
  ],
  pick: "Elige una para continuar",
  time: { title: "¿Cuánto tiempo puedes dedicar al marketing?", lede: "Ajustaremos el plan a tu semana.", amount: "{n} h / semana", label: "Horas por semana", min: "1 hora", max: "10 horas", cta: "Ver mi plan" },
  focus: ["Búsqueda en Google", "Búsqueda con IA", "Alcance en redes", "Consultas"],
  pace: {
    title: "Este es tu",
    highlight: "ritmo semanal.",
    sub: { one: "{focus} · {n} hora por semana", other: "{focus} · {n} horas por semana" },
    total: { one: "{n} pieza en 30 días", other: "{n} piezas en 30 días" },
    chart: "Objetivos de publicación acumulados",
    week: "S{n}",
    each: { one: "{n} pieza cada semana.", other: "{n} piezas cada semana." },
    cadence: ["Empieza con un formato que puedas repetir.", "Parte de tu publicación semanal.", "Reutiliza tu mejor contenido."],
    cta: "Personalizar mi plan",
  },
  website: {
    title: "¿Qué sitio web quieres hacer",
    highlight: "crecer?",
    lede: "Escribe tu sitio web para ver un ejemplo real y los planes para tu negocio.",
    label: "Tu sitio web",
    placeholder: "tunegocio.com",
    error: "Escribe un sitio web como ejemplo.com o https://ejemplo.com.",
    cta: "Continuar",
    note: "No necesitas una cuenta para ver tu plan.",
  },
  proof: {
    eyebrow: "Un sitio web real en RepGet",
    title: "Image Studio, un estudio de vídeo y fotografía en Italia",
    photoAlt: "Una pareja en un barco de madera en el lago de Como",
    visits: "Visitas desde la búsqueda de Google",
    shown: "Veces mostrado en la búsqueda de Google",
    before: "Antes de RepGet",
    latest: "Último informe",
    fine: "Google Search Console · {days} días · Informe del {date}. Image Studio y RepGet tienen el mismo propietario. Estos cambios ocurrieron mientras Image Studio usaba RepGet. Los datos no pueden demostrar cuánto aportó RepGet. Los resultados varían.",
    read: "Leer el caso completo",
    cta: "Continuar",
  },
  summary: {
    eyebrow: "Tu plan",
    title: "Lo que RepGet hará",
    forSite: "por",
    goals: [
      "Encontrar búsquedas de Google que valga la pena trabajar y redactar artículos que las respondan.",
      "Seguir cómo te mencionan las respuestas de la IA y descubrir los temas que faltan.",
      "Convertir los artículos en publicaciones para tus redes sociales.",
      "Crear contenido que responda a lo que preguntan los clientes antes de contactarte.",
    ],
    drafts: "Escribir borradores completos que puedes revisar y editar antes de publicar.",
    business: [
      "Elegir temas relevantes para tu ciudad o región.",
      "Explicar tus servicios con ejemplos de trabajos con clientes.",
      "Ayudar a los compradores a comparar productos y decidirse.",
      "Mostrar a los clientes cómo resolver problemas con tu software.",
    ],
    view: "Ver mi plan de 30 días",
    confirm: "Confirmarás el periodo de facturación y el total final al registrarte.",
    change: "Cambiar el sitio web",
  },
  plan: {
    title: "Tu plan de",
    highlight: "30 días",
    titleEnd: "",
    planned: { one: "{n} pieza planificada", other: "{n} piezas planificadas" },
    hours: "{n} h / semana",
    week: "Semana {n} · {pieces}",
    pieces: { one: "{n} pieza", other: "{n} piezas" },
    topics: ["un servicio en tu ciudad", "un problema de clientes que resuelves", "una comparación de productos", "una duda frecuente de configuración"],
    first: ["Busca una frase de búsqueda sobre {topic}.", "Reúne preguntas de compradores sobre {topic}.", "Escribe tres frases de apertura sobre {topic}.", "Elige una historia de éxito de un cliente sobre {topic}."],
    fresh: "Redacta una publicación corta y publícala.",
    refresh: "Actualiza una publicación que ya tengas sobre ese tema.",
    publish: [
      "Publica una guía con la frase de búsqueda en el título. Enlázala desde una página relacionada.",
      "Publica una respuesta breve con un ejemplo práctico y una fuente con nombre.",
      "Convierte la mejor frase de apertura en un carrusel con una idea por diapositiva.",
      "Publica la historia con una invitación clara a pedir presupuesto o una demo.",
    ],
    habit: [
      "Prepara tus borradores de una sola vez y prográmalos juntos.",
      "Usa una pregunta real de un cliente como título de tu próxima publicación.",
      "Envía tu mejor recurso a un medio de tu sector y explica por qué ayuda a sus lectores.",
      "Etiqueta los enlaces de tus campañas y compara las visitas por origen.",
    ],
    metric: ["los clics de búsqueda en Google Search Console", "las citas de tu marca en tus preguntas", "los guardados y compartidos por publicación", "los formularios de consulta enviados"],
    review: "Revisa {metric}. Repite el tema que mejor respuesta tuvo.",
    adapt: { one: "Cada semana, adapta la pieza principal en {n} publicación social más corta.", other: "Cada semana, adapta la pieza principal en {n} publicaciones sociales más cortas." },
    single: "Céntrate en una publicación útil por semana.",
    tail: "Usa los días 29 y 30 para planificar el mes siguiente.",
    print: "Imprimir o guardar en PDF",
    explore: "Descubrir RepGet",
    again: "Empezar de nuevo",
  },
};

const fr: PlanFunnelCopy = {
  metaTitle: "Votre plan de croissance sur 30 jours | RepGet",
  metaDescription: "Répondez à 5 questions rapides et recevez un plan de 30 jours d'articles et de publications pour votre entreprise.",
  brandHome: "Accueil RepGet",
  back: "Retour",
  stepOf: "{n} sur 5",
  stepNames: { pace: "Rythme", website: "Site web", results: "Résultats", plans: "Offres", plan: "Plan" },
  progress: "Progression",
  hero: {
    title: "Un mois de marketing.",
    highlight: "Déjà planifié.",
    lede: "Planifiez vos articles et vos publications. Suivez les mentions de votre marque dès qu'elles apparaissent.",
    cta: "Créer mon plan gratuit",
    note: "5 questions rapides · Sans carte bancaire",
  },
  calendar: {
    label: "Calendrier d'exemple pour {month}",
    sample: "Exemple",
    active: { one: "{n} jour actif", other: "{n} jours actifs" },
    articles: { one: "{n} article", other: "{n} articles" },
    posts: { one: "{n} publication", other: "{n} publications" },
    mentions: { one: "{n} mention", other: "{n} mentions" },
    article: "Article publié",
    mention: "Nouvelle mention de votre marque",
    post: "Publication {network} en ligne",
    day: "Jour {day} sur {days} · Activité d'exemple",
    pause: "Mettre l'animation en pause",
    resume: "Reprendre l'animation",
    now: "TOP",
    tips: "5 astuces",
    articleName: "Article",
    mentionName: "Mention",
  },
  questions: [
    { title: "Quel type d'entreprise avez-vous ?", why: "Nous adaptons les idées de contenu à votre activité.", options: ["Commerce local", "Entreprise de services ou agence", "Boutique en ligne", "Éditeur de logiciels"] },
    { title: "Que voulez-vous améliorer en premier ?", why: "Choisissez un objectif pour vos 30 premiers jours.", options: ["Mieux se classer sur Google", "Être cité dans les réponses de l'IA", "Développer mon audience sociale", "Recevoir plus de demandes"] },
    { title: "Qu'est-ce qui vous freine le plus ?", why: "Nous bâtirons une routine hebdomadaire autour de cela.", options: ["Trouver le temps de publier", "Savoir quoi écrire", "Obtenir des backlinks", "Savoir ce qui marche"] },
    { title: "À quelle fréquence publiez-vous du contenu ?", why: "Comptez les articles et les publications.", options: ["Rarement ou jamais", "Une fois par semaine", "Plusieurs fois par semaine", "Presque tous les jours"] },
  ],
  pick: "Choisissez une réponse pour continuer",
  time: { title: "Combien de temps pouvez-vous consacrer au marketing ?", lede: "Nous adaptons le plan à votre semaine.", amount: "{n} h / semaine", label: "Heures par semaine", min: "1 heure", max: "10 heures", cta: "Voir mon plan" },
  focus: ["Recherche Google", "Recherche IA", "Portée sociale", "Demandes"],
  pace: {
    title: "Voici votre",
    highlight: "rythme hebdomadaire.",
    sub: { one: "{focus} · {n} heure par semaine", other: "{focus} · {n} heures par semaine" },
    total: { one: "{n} contenu en 30 jours", other: "{n} contenus en 30 jours" },
    chart: "Objectifs de publication cumulés",
    week: "S{n}",
    each: { one: "{n} contenu par semaine.", other: "{n} contenus par semaine." },
    cadence: ["Commencez par un format facile à répéter.", "Partez de votre publication hebdomadaire.", "Réutilisez vos meilleurs contenus."],
    cta: "Personnaliser mon plan",
  },
  website: {
    title: "Quel site voulez-vous faire",
    highlight: "grandir ?",
    lede: "Saisissez votre site pour voir un exemple réel et les offres pour votre entreprise.",
    label: "Votre site web",
    placeholder: "votreentreprise.fr",
    error: "Saisissez un site comme exemple.com ou https://exemple.com.",
    cta: "Continuer",
    note: "Aucun compte nécessaire pour voir votre plan.",
  },
  proof: {
    eyebrow: "Un vrai site sur RepGet",
    title: "Image Studio, un studio vidéo et photo en Italie",
    photoAlt: "Un couple sur un bateau en bois sur le lac de Côme",
    visits: "Visites depuis la recherche Google",
    shown: "Affichages dans la recherche Google",
    before: "Avant RepGet",
    latest: "Dernier rapport",
    fine: "Google Search Console · {days} jours · Rapport du {date}. Image Studio et RepGet ont le même propriétaire. Ces changements ont eu lieu pendant qu'Image Studio utilisait RepGet. Les données ne permettent pas de dire quelle part revient à RepGet. Les résultats varient.",
    read: "Lire l'étude de cas complète",
    cta: "Continuer",
  },
  summary: {
    eyebrow: "Votre plan",
    title: "Ce que RepGet fera",
    forSite: "pour",
    goals: [
      "Trouver les recherches Google qui valent la peine et rédiger des articles qui y répondent.",
      "Suivre comment les réponses de l'IA citent votre entreprise et repérer les sujets manquants.",
      "Transformer les articles en publications pour vos réseaux sociaux.",
      "Créer des contenus qui répondent aux questions des clients avant qu'ils ne vous contactent.",
    ],
    drafts: "Rédiger des brouillons complets que vous relisez et modifiez avant publication.",
    business: [
      "Choisir des sujets liés à votre ville ou votre région.",
      "Expliquer vos services avec des exemples de missions clients.",
      "Aider les acheteurs à comparer les produits et à choisir.",
      "Montrer aux clients comment résoudre leurs problèmes avec votre logiciel.",
    ],
    view: "Voir mon plan sur 30 jours",
    confirm: "Vous confirmerez la période de facturation et le total à l'inscription.",
    change: "Changer de site",
  },
  plan: {
    title: "Votre plan sur",
    highlight: "30 jours",
    titleEnd: "",
    planned: { one: "{n} contenu prévu", other: "{n} contenus prévus" },
    hours: "{n} h / semaine",
    week: "Semaine {n} · {pieces}",
    pieces: { one: "{n} contenu", other: "{n} contenus" },
    topics: ["un service dans votre ville", "un problème client que vous résolvez", "une comparaison de produits", "une question de configuration fréquente"],
    first: ["Trouvez une expression de recherche sur {topic}.", "Rassemblez les questions des acheteurs sur {topic}.", "Écrivez trois phrases d'accroche sur {topic}.", "Choisissez un succès client sur {topic}."],
    fresh: "Rédigez un court article et publiez-le.",
    refresh: "Mettez à jour un contenu existant sur ce sujet.",
    publish: [
      "Publiez un guide avec l'expression de recherche dans le titre. Faites-y un lien depuis une page proche.",
      "Publiez une réponse courte avec un exemple concret et une source nommée.",
      "Transformez la meilleure accroche en carrousel, une astuce par diapositive.",
      "Publiez l'histoire avec une invitation claire à demander un devis ou une démo.",
    ],
    habit: [
      "Rédigez vos brouillons en une seule fois et programmez-les ensemble.",
      "Prenez une vraie question de client comme titre de votre prochain contenu.",
      "Envoyez votre meilleure ressource à un média de votre secteur en expliquant pourquoi elle aide ses lecteurs.",
      "Balisez les liens de vos campagnes et comparez les visites par source.",
    ],
    metric: ["les clics de recherche dans Google Search Console", "les citations de votre marque sur vos questions", "les enregistrements et partages par publication", "les formulaires de demande envoyés"],
    review: "Analysez {metric}. Reprenez le sujet qui a le mieux marché.",
    adapt: { one: "Chaque semaine, adaptez le contenu principal en {n} publication plus courte.", other: "Chaque semaine, adaptez le contenu principal en {n} publications plus courtes." },
    single: "Concentrez-vous sur une publication utile par semaine.",
    tail: "Utilisez les jours 29 et 30 pour préparer le mois suivant.",
    print: "Imprimer ou enregistrer en PDF",
    explore: "Découvrir RepGet",
    again: "Recommencer",
  },
};

const it: PlanFunnelCopy = {
  metaTitle: "Il tuo piano di crescita di 30 giorni | RepGet",
  metaDescription: "Rispondi a 5 domande veloci e ricevi un piano di 30 giorni di articoli e post social per la tua attività.",
  brandHome: "Home di RepGet",
  back: "Indietro",
  stepOf: "{n} di 5",
  stepNames: { pace: "Ritmo", website: "Sito web", results: "Risultati", plans: "Piani", plan: "Piano" },
  progress: "Avanzamento",
  hero: {
    title: "Un mese di marketing.",
    highlight: "Già pianificato.",
    lede: "Pianifica articoli e post social. Segui le menzioni del tuo brand appena arrivano.",
    cta: "Crea il mio piano gratis",
    note: "5 domande veloci · Nessuna carta di credito",
  },
  calendar: {
    label: "Calendario di esempio per {month}",
    sample: "Esempio",
    active: { one: "{n} giorno attivo", other: "{n} giorni attivi" },
    articles: { one: "{n} articolo", other: "{n} articoli" },
    posts: { one: "{n} post social", other: "{n} post social" },
    mentions: { one: "{n} menzione", other: "{n} menzioni" },
    article: "Articolo pubblicato",
    mention: "Nuova menzione del brand",
    post: "Post su {network} pubblicato",
    day: "Giorno {day} di {days} · Attività di esempio",
    pause: "Metti in pausa l'animazione",
    resume: "Riprendi l'animazione",
    now: "ORA",
    tips: "5 consigli",
    articleName: "Articolo",
    mentionName: "Menzione",
  },
  questions: [
    { title: "Che tipo di attività gestisci?", why: "Adatteremo le idee di contenuto alla tua attività.", options: ["Attività locale", "Azienda di servizi o agenzia", "Negozio online", "Azienda di software"] },
    { title: "Cosa vorresti migliorare per primo?", why: "Scegli un obiettivo per i tuoi primi 30 giorni.", options: ["Posizionarmi meglio su Google", "Essere citato nelle risposte dell'IA", "Far crescere il mio pubblico social", "Ricevere più richieste"] },
    { title: "Cosa ti rallenta di più?", why: "Costruiremo una routine settimanale intorno a questo.", options: ["Trovare il tempo per pubblicare", "Sapere cosa scrivere", "Ottenere backlink", "Capire cosa funziona"] },
    { title: "Quanto spesso pubblichi contenuti nuovi?", why: "Conta sia gli articoli sia i post social.", options: ["Raramente o mai", "Una volta a settimana", "Qualche volta a settimana", "Quasi ogni giorno"] },
  ],
  pick: "Scegline una per continuare",
  time: { title: "Quanto tempo puoi dedicare al marketing?", lede: "Adatteremo il piano alla tua settimana.", amount: "{n} h / settimana", label: "Ore a settimana", min: "1 ora", max: "10 ore", cta: "Vedi il mio piano" },
  focus: ["Ricerca Google", "Ricerca con IA", "Portata social", "Richieste"],
  pace: {
    title: "Ecco il tuo",
    highlight: "ritmo settimanale.",
    sub: { one: "{focus} · {n} ora a settimana", other: "{focus} · {n} ore a settimana" },
    total: { one: "{n} contenuto in 30 giorni", other: "{n} contenuti in 30 giorni" },
    chart: "Obiettivi di pubblicazione cumulativi",
    week: "S{n}",
    each: { one: "{n} contenuto a settimana.", other: "{n} contenuti a settimana." },
    cadence: ["Inizia con un formato da ripetere.", "Parti dal tuo post settimanale.", "Riusa i tuoi contenuti migliori."],
    cta: "Personalizza il mio piano",
  },
  website: {
    title: "Quale sito vuoi far",
    highlight: "crescere?",
    lede: "Inserisci il tuo sito per vedere un esempio reale e i piani per la tua attività.",
    label: "Il tuo sito web",
    placeholder: "tuaazienda.it",
    error: "Inserisci un sito come esempio.com o https://esempio.com.",
    cta: "Continua",
    note: "Non serve un account per vedere il tuo piano.",
  },
  proof: {
    eyebrow: "Un sito reale su RepGet",
    title: "Image Studio, uno studio video e foto in Italia",
    photoAlt: "Una coppia su una barca di legno sul lago di Como",
    visits: "Visite dalla ricerca Google",
    shown: "Volte mostrato nella ricerca Google",
    before: "Prima di RepGet",
    latest: "Ultimo report",
    fine: "Google Search Console · {days} giorni · Report del {date}. Image Studio e RepGet hanno lo stesso proprietario. Questi cambiamenti sono avvenuti mentre Image Studio usava RepGet. I dati non possono stabilire quanto abbia contribuito RepGet. I risultati variano.",
    read: "Leggi il caso completo",
    cta: "Continua",
  },
  summary: {
    eyebrow: "Il tuo piano",
    title: "Cosa farà RepGet",
    forSite: "per",
    goals: [
      "Trovare le ricerche Google su cui puntare e scrivere articoli che rispondano.",
      "Seguire come le risposte dell'IA citano la tua attività e scoprire i temi mancanti.",
      "Trasformare gli articoli in post per i tuoi canali social.",
      "Creare contenuti che rispondano alle domande dei clienti prima che ti contattino.",
    ],
    drafts: "Scrivere bozze complete da rivedere e modificare prima di pubblicare.",
    business: [
      "Scegliere temi legati alla tua città o regione.",
      "Spiegare i tuoi servizi con esempi di lavori per i clienti.",
      "Aiutare chi compra a confrontare i prodotti e scegliere.",
      "Mostrare ai clienti come risolvere problemi con il tuo software.",
    ],
    view: "Vedi il mio piano di 30 giorni",
    confirm: "Confermerai il periodo di fatturazione e il totale durante la registrazione.",
    change: "Cambia sito",
  },
  plan: {
    title: "Il tuo piano di",
    highlight: "30 giorni",
    titleEnd: "",
    planned: { one: "{n} contenuto pianificato", other: "{n} contenuti pianificati" },
    hours: "{n} h / settimana",
    week: "Settimana {n} · {pieces}",
    pieces: { one: "{n} contenuto", other: "{n} contenuti" },
    topics: ["un servizio nella tua città", "un problema dei clienti che risolvi", "un confronto tra prodotti", "una domanda frequente di configurazione"],
    first: ["Trova una frase di ricerca su {topic}.", "Raccogli le domande dei clienti su {topic}.", "Scrivi tre frasi d'apertura su {topic}.", "Scegli una storia di successo di un cliente su {topic}."],
    fresh: "Scrivi un post breve e pubblicalo.",
    refresh: "Aggiorna un post che hai già su quel tema.",
    publish: [
      "Pubblica una guida con la frase di ricerca nel titolo. Collegala da una pagina affine.",
      "Pubblica una risposta breve con un esempio pratico e una fonte citata.",
      "Trasforma la frase d'apertura migliore in un carosello, un consiglio per slide.",
      "Pubblica la storia con un invito chiaro a chiedere un preventivo o una demo.",
    ],
    habit: [
      "Scrivi le bozze in una sola volta e programmale insieme.",
      "Usa una vera domanda di un cliente come titolo del prossimo post.",
      "Invia la tua risorsa migliore a una testata del settore e spiega perché aiuta i suoi lettori.",
      "Tagga i link delle campagne e confronta le visite per fonte.",
    ],
    metric: ["i clic di ricerca in Google Search Console", "le citazioni del brand per le tue domande", "i salvataggi e le condivisioni per post", "i moduli di richiesta inviati"],
    review: "Controlla {metric}. Ripeti il tema che ha funzionato meglio.",
    adapt: { one: "Ogni settimana, adatta il contenuto principale in {n} post social più breve.", other: "Ogni settimana, adatta il contenuto principale in {n} post social più brevi." },
    single: "Concentrati su un post utile a settimana.",
    tail: "Usa i giorni 29 e 30 per pianificare il mese dopo.",
    print: "Stampa o salva in PDF",
    explore: "Scopri RepGet",
    again: "Ricomincia",
  },
};

const de: PlanFunnelCopy = {
  metaTitle: "Dein 30-Tage-Wachstumsplan | RepGet",
  metaDescription: "Beantworte 5 kurze Fragen und erhalte einen 30-Tage-Plan mit Artikeln und Social-Posts für dein Unternehmen.",
  brandHome: "RepGet Startseite",
  back: "Zurück",
  stepOf: "{n} von 5",
  stepNames: { pace: "Tempo", website: "Website", results: "Ergebnisse", plans: "Tarife", plan: "Plan" },
  progress: "Fortschritt",
  hero: {
    title: "Ein Monat Marketing.",
    highlight: "Schon geplant.",
    lede: "Plane deine Artikel und Social-Posts. Verfolge Erwähnungen deiner Marke, sobald sie auftauchen.",
    cta: "Meinen kostenlosen Plan erstellen",
    note: "5 kurze Fragen · Keine Kreditkarte nötig",
  },
  calendar: {
    label: "Beispielkalender für {month}",
    sample: "Beispiel",
    active: { one: "{n} aktiver Tag", other: "{n} aktive Tage" },
    articles: { one: "{n} Artikel", other: "{n} Artikel" },
    posts: { one: "{n} Social-Post", other: "{n} Social-Posts" },
    mentions: { one: "{n} Erwähnung", other: "{n} Erwähnungen" },
    article: "Artikel veröffentlicht",
    mention: "Neue Erwähnung deiner Marke",
    post: "{network}-Post veröffentlicht",
    day: "Tag {day} von {days} · Beispielaktivität",
    pause: "Animation anhalten",
    resume: "Animation fortsetzen",
    now: "NEU",
    tips: "5 Tipps",
    articleName: "Artikel",
    mentionName: "Erwähnung",
  },
  questions: [
    { title: "Was für ein Unternehmen führst du?", why: "Wir passen die Content-Ideen an dein Unternehmen an.", options: ["Lokales Geschäft", "Dienstleister oder Agentur", "Onlineshop", "Softwarefirma"] },
    { title: "Was möchtest du zuerst verbessern?", why: "Wähle ein Ziel für deine ersten 30 Tage.", options: ["Besser bei Google ranken", "In KI-Antworten genannt werden", "Meine Social-Reichweite steigern", "Mehr Anfragen bekommen"] },
    { title: "Was bremst dich am meisten?", why: "Darauf bauen wir eine wöchentliche Routine auf.", options: ["Zeit zum Veröffentlichen finden", "Wissen, was ich schreiben soll", "Backlinks bekommen", "Wissen, was funktioniert"] },
    { title: "Wie oft veröffentlichst du neue Inhalte?", why: "Zähle Artikel und Social-Posts zusammen.", options: ["Selten oder nie", "Einmal pro Woche", "Mehrmals pro Woche", "Fast jeden Tag"] },
  ],
  pick: "Wähle eine Antwort, um weiterzumachen",
  time: { title: "Wie viel Zeit hast du für Marketing?", lede: "Wir passen den Plan an deine Woche an.", amount: "{n} Std. / Woche", label: "Stunden pro Woche", min: "1 Stunde", max: "10 Stunden", cta: "Meinen Plan ansehen" },
  focus: ["Google-Suche", "KI-Suche", "Social-Reichweite", "Anfragen"],
  pace: {
    title: "Das ist dein",
    highlight: "Wochentempo.",
    sub: { one: "{focus} · {n} Stunde pro Woche", other: "{focus} · {n} Stunden pro Woche" },
    total: { one: "{n} Inhalt in 30 Tagen", other: "{n} Inhalte in 30 Tagen" },
    chart: "Kumulierte Veröffentlichungsziele",
    week: "W{n}",
    each: { one: "{n} Inhalt pro Woche.", other: "{n} Inhalte pro Woche." },
    cadence: ["Starte mit einem Format, das du wiederholen kannst.", "Baue auf deinem wöchentlichen Post auf.", "Nutze deine stärksten Inhalte erneut."],
    cta: "Meinen Plan anpassen",
  },
  website: {
    title: "Welche Website möchtest du",
    highlight: "wachsen lassen?",
    lede: "Gib deine Website ein, um ein echtes Beispiel und die Tarife für dein Unternehmen zu sehen.",
    label: "Deine Website",
    placeholder: "deinunternehmen.de",
    error: "Gib eine Website wie beispiel.de oder https://beispiel.de ein.",
    cta: "Weiter",
    note: "Kein Konto nötig, um deinen Plan zu sehen.",
  },
  proof: {
    eyebrow: "Eine echte Website mit RepGet",
    title: "Image Studio, ein Film- und Fotostudio in Italien",
    photoAlt: "Ein Paar auf einem Holzboot auf dem Comer See",
    visits: "Besuche aus der Google-Suche",
    shown: "Einblendungen in der Google-Suche",
    before: "Vor RepGet",
    latest: "Letzter Bericht",
    fine: "Google Search Console · {days} Tage · Bericht vom {date}. Image Studio und RepGet haben denselben Inhaber. Diese Veränderungen geschahen, während Image Studio RepGet nutzte. Die Daten können nicht zeigen, wie viel RepGet dazu beigetragen hat. Ergebnisse variieren.",
    read: "Die ganze Fallstudie lesen",
    cta: "Weiter",
  },
  summary: {
    eyebrow: "Dein Plan",
    title: "Was RepGet tun wird",
    forSite: "für",
    goals: [
      "Google-Suchen finden, die sich lohnen, und Artikel schreiben, die sie beantworten.",
      "Verfolgen, wie KI-Antworten dein Unternehmen nennen, und fehlende Themen aufdecken.",
      "Artikel in Posts für deine Social-Kanäle verwandeln.",
      "Inhalte erstellen, die Fragen beantworten, die Kunden vor einer Anfrage stellen.",
    ],
    drafts: "Vollständige Entwürfe schreiben, die du vor dem Veröffentlichen prüfen und ändern kannst.",
    business: [
      "Themen wählen, die zu deiner Stadt oder Region passen.",
      "Deine Leistungen mit Beispielen aus Kundenprojekten erklären.",
      "Käufern helfen, Produkte zu vergleichen und sich zu entscheiden.",
      "Kunden zeigen, wie sie Probleme mit deiner Software lösen.",
    ],
    view: "Meinen 30-Tage-Plan ansehen",
    confirm: "Abrechnungszeitraum und Gesamtbetrag bestätigst du bei der Anmeldung.",
    change: "Website ändern",
  },
  plan: {
    title: "Dein",
    highlight: "30-Tage-Plan",
    titleEnd: "",
    planned: { one: "{n} geplanter Inhalt", other: "{n} geplante Inhalte" },
    hours: "{n} Std. / Woche",
    week: "Woche {n} · {pieces}",
    pieces: { one: "{n} Inhalt", other: "{n} Inhalte" },
    topics: ["eine Leistung in deiner Stadt", "ein Kundenproblem, das du löst", "einen Produktvergleich", "eine häufige Einrichtungsfrage"],
    first: ["Finde eine Suchphrase über {topic}.", "Sammle Käuferfragen über {topic}.", "Schreibe drei Einstiegssätze über {topic}.", "Wähle eine Erfolgsgeschichte eines Kunden über {topic}."],
    fresh: "Schreibe einen kurzen Post und veröffentliche ihn.",
    refresh: "Aktualisiere einen vorhandenen Post zu diesem Thema.",
    publish: [
      "Veröffentliche einen Ratgeber mit der Suchphrase im Titel. Verlinke ihn von einer passenden Seite.",
      "Veröffentliche eine kurze Antwort mit einem Praxisbeispiel und einer genannten Quelle.",
      "Mach aus dem stärksten Einstiegssatz ein Karussell mit einem Tipp pro Folie.",
      "Veröffentliche die Geschichte mit einer klaren Einladung, ein Angebot oder eine Demo anzufragen.",
    ],
    habit: [
      "Schreibe deine Entwürfe in einem Rutsch und plane sie zusammen ein.",
      "Nimm eine echte Kundenfrage als Titel deines nächsten Posts.",
      "Schicke deine beste Ressource an ein Fachmedium deiner Branche und erkläre, warum sie seinen Lesern hilft.",
      "Markiere deine Kampagnenlinks und vergleiche die Besuche nach Quelle.",
    ],
    metric: ["die Suchklicks in der Google Search Console", "die Nennungen deiner Marke bei deinen Fragen", "Speicherungen und Shares pro Post", "die abgeschickten Anfrageformulare"],
    review: "Prüfe {metric}. Wiederhole das Thema mit der stärksten Resonanz.",
    adapt: { one: "Mach jede Woche aus dem Hauptinhalt {n} kürzeren Social-Post.", other: "Mach jede Woche aus dem Hauptinhalt {n} kürzere Social-Posts." },
    single: "Konzentriere dich auf einen nützlichen Post pro Woche.",
    tail: "Nutze die Tage 29 und 30, um den nächsten Monat zu planen.",
    print: "Drucken oder als PDF speichern",
    explore: "RepGet entdecken",
    again: "Neu beginnen",
  },
};

const ro: PlanFunnelCopy = {
  metaTitle: "Planul tău de creștere pe 30 de zile | RepGet",
  metaDescription: "Răspunde la 5 întrebări rapide și primești un plan pe 30 de zile cu articole și postări sociale pentru afacerea ta.",
  brandHome: "Pagina principală RepGet",
  back: "Înapoi",
  stepOf: "{n} din 5",
  stepNames: { pace: "Ritm", website: "Site", results: "Rezultate", plans: "Planuri", plan: "Plan" },
  progress: "Progres",
  hero: {
    title: "O lună de marketing.",
    highlight: "Deja planificată.",
    lede: "Planifică articolele și postările sociale. Urmărește mențiunile brandului tău imediat ce apar.",
    cta: "Creează-mi planul gratuit",
    note: "5 întrebări rapide · Fără card bancar",
  },
  calendar: {
    label: "Calendar exemplu pentru {month}",
    sample: "Exemplu",
    active: { one: "{n} zi activă", few: "{n} zile active", other: "{n} de zile active" },
    articles: { one: "{n} articol", few: "{n} articole", other: "{n} de articole" },
    posts: { one: "{n} postare socială", few: "{n} postări sociale", other: "{n} de postări sociale" },
    mentions: { one: "{n} mențiune", few: "{n} mențiuni", other: "{n} de mențiuni" },
    article: "Articol publicat",
    mention: "Mențiune nouă a brandului",
    post: "Postare pe {network} publicată",
    day: "Ziua {day} din {days} · Activitate exemplu",
    pause: "Pune animația pe pauză",
    resume: "Pornește din nou animația",
    now: "NOU",
    tips: "5 sfaturi",
    articleName: "Articol",
    mentionName: "Mențiune",
  },
  questions: [
    { title: "Ce fel de afacere ai?", why: "Adaptăm ideile de conținut la afacerea ta.", options: ["Afacere locală", "Firmă de servicii sau agenție", "Magazin online", "Firmă de software"] },
    { title: "Ce ai vrea să îmbunătățești mai întâi?", why: "Alege un obiectiv pentru primele 30 de zile.", options: ["Poziții mai bune în Google", "Să fiu menționat în răspunsurile AI", "Să-mi cresc publicul pe social media", "Mai multe cereri de la clienți"] },
    { title: "Ce te încetinește cel mai mult?", why: "Construim o rutină săptămânală în jurul acestui lucru.", options: ["Timpul pentru publicare", "Ce să scriu", "Obținerea de backlinkuri", "Să știu ce funcționează"] },
    { title: "Cât de des publici conținut nou?", why: "Numără și articolele, și postările sociale.", options: ["Rar sau deloc", "O dată pe săptămână", "De câteva ori pe săptămână", "Aproape zilnic"] },
  ],
  pick: "Alege un răspuns ca să continui",
  time: { title: "Cât timp poți aloca marketingului?", lede: "Potrivim planul cu săptămâna ta.", amount: "{n} h / săptămână", label: "Ore pe săptămână", min: "1 oră", max: "10 ore", cta: "Vezi planul meu" },
  focus: ["Căutare Google", "Căutare AI", "Audiență socială", "Cereri"],
  pace: {
    title: "Acesta este",
    highlight: "ritmul tău săptămânal.",
    sub: { one: "{focus} · {n} oră pe săptămână", few: "{focus} · {n} ore pe săptămână", other: "{focus} · {n} de ore pe săptămână" },
    total: { one: "{n} material în 30 de zile", few: "{n} materiale în 30 de zile", other: "{n} de materiale în 30 de zile" },
    chart: "Obiective de publicare cumulate",
    week: "S{n}",
    each: { one: "{n} material pe săptămână.", few: "{n} materiale pe săptămână.", other: "{n} de materiale pe săptămână." },
    cadence: ["Începe cu un format pe care îl poți repeta.", "Pornește de la postarea ta săptămânală.", "Refolosește cel mai bun conținut pe care îl ai."],
    cta: "Personalizează-mi planul",
  },
  website: {
    title: "Ce site vrei să",
    highlight: "crești?",
    lede: "Scrie site-ul tău ca să vezi un exemplu real și planurile pentru afacerea ta.",
    label: "Site-ul tău",
    placeholder: "afacereata.ro",
    error: "Scrie un site precum exemplu.ro sau https://exemplu.ro.",
    cta: "Continuă",
    note: "Nu ai nevoie de cont ca să-ți vezi planul.",
  },
  proof: {
    eyebrow: "Un site real pe RepGet",
    title: "Image Studio, un studio foto și video din Italia",
    photoAlt: "Un cuplu într-o barcă de lemn pe lacul Como",
    visits: "Vizite din căutarea Google",
    shown: "Afișări în căutarea Google",
    before: "Înainte de RepGet",
    latest: "Ultimul raport",
    fine: "Google Search Console · {days} de zile · Raport din {date}. Image Studio și RepGet au același proprietar. Aceste schimbări au avut loc în timp ce Image Studio folosea RepGet. Datele nu pot arăta cât a contribuit RepGet. Rezultatele variază.",
    read: "Citește studiul de caz complet",
    cta: "Continuă",
  },
  summary: {
    eyebrow: "Planul tău",
    title: "Ce va face RepGet",
    forSite: "pentru",
    goals: [
      "Găsește căutările Google care merită țintite și scrie articole care le răspund.",
      "Urmărește cum te menționează răspunsurile AI și descoperă subiectele care lipsesc.",
      "Transformă articolele în postări pentru canalele tale sociale.",
      "Creează conținut care răspunde la întrebările clienților înainte să te contacteze.",
    ],
    drafts: "Scrie ciorne complete pe care le verifici și le modifici înainte de publicare.",
    business: [
      "Alege subiecte potrivite pentru orașul sau regiunea ta.",
      "Explică serviciile tale cu exemple din lucrări pentru clienți.",
      "Ajută cumpărătorii să compare produsele și să aleagă.",
      "Arată clienților cum își rezolvă problemele cu software-ul tău.",
    ],
    view: "Vezi planul meu pe 30 de zile",
    confirm: "Confirmi perioada de facturare și totalul final la înregistrare.",
    change: "Schimbă site-ul",
  },
  plan: {
    title: "Planul tău pe",
    highlight: "30 de zile",
    titleEnd: "",
    planned: { one: "{n} material planificat", few: "{n} materiale planificate", other: "{n} de materiale planificate" },
    hours: "{n} h / săptămână",
    week: "Săptămâna {n} · {pieces}",
    pieces: { one: "{n} material", few: "{n} materiale", other: "{n} de materiale" },
    topics: ["un serviciu din orașul tău", "o problemă a clienților pe care o rezolvi", "o comparație de produse", "o întrebare frecventă de configurare"],
    first: ["Găsește o expresie de căutare despre {topic}.", "Adună întrebările cumpărătorilor despre {topic}.", "Scrie trei fraze de început despre {topic}.", "Alege o poveste de succes a unui client despre {topic}."],
    fresh: "Scrie o postare scurtă și publică-o.",
    refresh: "Actualizează o postare pe care o ai deja pe acest subiect.",
    publish: [
      "Publică un ghid cu expresia de căutare în titlu. Pune un link spre el dintr-o pagină înrudită.",
      "Publică un răspuns scurt, cu un exemplu concret și o sursă numită.",
      "Transformă cea mai bună frază de început într-un carusel, un sfat pe slide.",
      "Publică povestea cu o invitație clară de a cere o ofertă sau o demonstrație.",
    ],
    habit: [
      "Scrie ciornele dintr-o singură ședință și programează-le împreună.",
      "Folosește o întrebare reală a unui client ca titlu pentru următoarea postare.",
      "Trimite cea mai bună resursă a ta unei publicații din domeniu și explică de ce îi ajută pe cititori.",
      "Etichetează linkurile campaniilor și compară vizitele după sursă.",
    ],
    metric: ["clicurile din căutare în Google Search Console", "mențiunile brandului la întrebările tale", "salvările și distribuirile pe postare", "formularele de cerere trimise"],
    review: "Verifică {metric}. Repetă subiectul care a avut cel mai bun răspuns.",
    adapt: { one: "În fiecare săptămână, adaptează materialul principal într-o postare socială mai scurtă.", few: "În fiecare săptămână, adaptează materialul principal în {n} postări sociale mai scurte.", other: "În fiecare săptămână, adaptează materialul principal în {n} de postări sociale mai scurte." },
    single: "Concentrează-te pe o postare utilă pe săptămână.",
    tail: "Folosește zilele 29 și 30 ca să planifici luna următoare.",
    print: "Tipărește sau salvează ca PDF",
    explore: "Descoperă RepGet",
    again: "Ia-o de la capăt",
  },
};

export const PLAN_FUNNEL_COPY: Record<Locale, PlanFunnelCopy> = { en, es, fr, it, de, ro };
