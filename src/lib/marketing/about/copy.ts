import type { Locale } from "@/lib/i18n/config";

/**
 * The public /about page (client's design, repget-about-redesign-v3.html,
 * 2026-12-04: "Our about page is weak, improve it"), in every language.
 *
 * THE FIGURES ARE NOT HERE. The Image Studio numbers (keywords researched on
 * day one, articles written in the first two weeks) come from the case study's
 * own record (lib/marketing/case-study-image-studio.ts IMAGE_STUDIO), so the
 * two pages can never disagree. The founder's name is not translated and
 * lives in the page.
 */
export type AboutCopy = {
  metaTitle: string;
  metaDescription: string;
  hero: {
    kicker: string;
    title: string;
    titleEm: string;
    lead: string;
    discover: string;
    story: string;
    foot: string;
  };
  art: {
    /** The picture's description for screen readers. */
    label: string;
    top: string;
    search: { title: string; sub: string };
    ai: { title: string; sub: string };
    content: { title: string; sub: string };
    social: { title: string; sub: string };
    links: { title: string; sub: string };
  };
  mission: {
    kicker: string;
    title: string;
    paragraphs: [string, string];
    strong: string;
    bottom: string;
  };
  platform: {
    kicker: string;
    title: [string, string];
    intro: string;
    /** Articles, backlinks, AI visibility, social, website health, then the Network (the dark card). */
    features: [Feature, Feature, Feature, Feature, Feature, Feature];
    tail: string;
    link: string;
  };
  values: {
    kicker: string;
    title: [string, string];
    intro: string;
    items: [Feature, Feature, Feature, Feature];
  };
  founder: {
    tag: string;
    /** The portrait's alternative text. */
    alt: string;
    /** Under the initials while the portrait loads. */
    fallback: string;
    kicker: string;
    title: string;
    paragraphs: [string, string];
    role: string;
    contact: string;
  };
  proof: {
    kicker: string;
    title: [string, string];
    body: string;
    link: string;
    keywords: string;
    articles: string;
    note: string;
  };
  audience: {
    kicker: string;
    title: [string, string];
    intro: string;
    cards: [Feature, Feature, Feature];
    community: { title: string; body: string; link: string };
  };
  cta: {
    kicker: string;
    title: [string, string];
    body: string;
    start: string;
    network: string;
  };
};

type Feature = { title: string; body: string };

const en: AboutCopy = {
  metaTitle: "About RepGet | Great businesses deserve to be discovered",
  metaDescription:
    "Meet RepGet, the AI growth platform connecting SEO, content, backlinks, social media and AI visibility. Discover our mission, founder and approach to online growth.",
  hero: {
    kicker: "About RepGet",
    title: "Great businesses deserve",
    titleEm: "to be discovered.",
    lead: "We're building a future where every business, regardless of its size, has the tools, intelligence and opportunities to grow online.",
    discover: "Discover RepGet",
    story: "Our story",
    foot: "Built around real businesses, not just algorithms.",
  },
  art: {
    label: "RepGet connecting search, AI visibility, content, social and backlinks.",
    top: "One connected growth engine",
    search: { title: "Search", sub: "Be found" },
    ai: { title: "AI visibility", sub: "Be mentioned" },
    content: { title: "Content", sub: "Be relevant" },
    social: { title: "Social", sub: "Be seen" },
    links: { title: "Backlinks", sub: "Build authority" },
  },
  mission: {
    kicker: "Why we exist",
    title: "Visibility shouldn't be reserved for businesses with bigger budgets.",
    paragraphs: [
      "Building a great business is already hard enough. Getting discovered shouldn't require an entire marketing department, a collection of expensive subscriptions or years of technical expertise.",
      "We created RepGet to close that gap. By bringing strategy, content, search and distribution into a connected platform, we help businesses make better decisions and turn them into consistent action.",
    ],
    strong: "Our mission is to make meaningful online growth more accessible, more understandable and more achievable.",
    bottom: "Less complexity. More opportunity.",
  },
  platform: {
    kicker: "What we're building",
    title: ["One platform.", "More ways to be found."],
    intro:
      "Discovery no longer happens in one place. RepGet connects the work that helps businesses show up across search engines, social platforms and AI-powered answers.",
    features: [
      { title: "Articles & content", body: "Find relevant topics, build a publishing plan and create content that serves real customer questions." },
      { title: "Backlinks & authority", body: "Discover relevant opportunities to earn references and build a more connected online presence." },
      { title: "AI visibility", body: "Understand how AI assistants describe your market, which brands they mention and where opportunities exist." },
      { title: "Social media", body: "Turn brand ideas into platform-ready content and build a more consistent presence where audiences spend time." },
      { title: "Website health", body: "Understand technical issues and search performance, and focus on improvements that matter." },
      { title: "RepGet Network", body: "A connected space where businesses can discover each other, build visibility and create meaningful growth opportunities." },
    ],
    tail: "Five tools. One connected growth workspace.",
    link: "Explore the Network",
  },
  values: {
    kicker: "What we believe",
    title: ["Growth should be", "built on the right things."],
    intro: "Our principles guide how we develop RepGet and how we think businesses should approach their online presence.",
    items: [
      {
        title: "Relevance over volume.",
        body: "The right audience matters more than a bigger audience. We prioritize useful topics and realistic search opportunities over numbers that look impressive but mean little.",
      },
      {
        title: "AI with human direction.",
        body: "Technology should give people more time and clarity, not take away their judgment. Your expertise and your brand should remain at the center.",
      },
      {
        title: "Progress you can understand.",
        body: "Growth isn't about filling a dashboard. It's about knowing what was done, what changed and where to focus next. We value evidence over promises.",
      },
      {
        title: "Better growth, together.",
        body: "Relationships, useful content and relevant recommendations create opportunities for everyone. We believe a connected business ecosystem can be more valuable than isolated tools.",
      },
    ],
  },
  founder: {
    tag: "Founder-led. Human-first.",
    alt: "Dumitru Culiuc, founder of RepGet",
    fallback: "Founder portrait",
    kicker: "From the founder",
    title: "Built from the challenges of building a business.",
    paragraphs: [
      "After more than 20 years in creative production and building digital projects, I saw how much time businesses spend trying to get noticed, often with fragmented tools and without a clear direction.",
      "As the founder of Image Studio, I've experienced that challenge firsthand. I started RepGet to bring the work of growing online into one practical place, so business owners can focus more on what they do best.",
    ],
    role: "Founder, RepGet & Image Studio",
    contact: "Get in touch",
  },
  proof: {
    kicker: "Building in the open",
    title: ["Real businesses.", "Real work. Real progress."],
    body: "We use RepGet on real websites, including Image Studio, a creative business founded by RepGet's founder. We document the starting point, the work and the results, including the challenges along the way.",
    link: "Read the Image Studio story",
    keywords: "Keywords researched at the start",
    articles: "Articles written in the first two weeks",
    note: "Image Studio case study, October 2026. These are recorded activity milestones, not guaranteed traffic or ranking increases.",
  },
  audience: {
    kicker: "Who we build for",
    title: ["For the people", "building what's next."],
    intro: "Whether you're getting your first business online or strengthening an established brand, growth should feel like something you can act on.",
    cards: [
      { title: "Businesses & local brands", body: "Reach people looking for the products, services and expertise you offer." },
      { title: "Founders & creators", body: "Build your audience, share your ideas and turn your expertise into discoverable content." },
      { title: "Agencies & publishers", body: "Organize growth activities and support a more consistent content strategy." },
    ],
    community: {
      title: "Growth is better together.",
      body: "Meet the businesses building with RepGet and discover the people behind their brands.",
      link: "Discover businesses",
    },
  },
  cta: {
    kicker: "Your next chapter",
    title: ["The world is searching.", "Give it a reason to find you."],
    body: "Start building a more discoverable business with RepGet. One platform, a clearer direction and more ways to grow.",
    start: "Get Started",
    network: "The network",
  },
};

const es: AboutCopy = {
  metaTitle: "Sobre RepGet | Los grandes negocios merecen ser descubiertos",
  metaDescription:
    "Conozca RepGet, la plataforma de crecimiento con IA que conecta SEO, contenido, backlinks, redes sociales y visibilidad en IA. Descubra nuestra misión, a nuestro fundador y nuestra forma de entender el crecimiento online.",
  hero: {
    kicker: "Sobre RepGet",
    title: "Los grandes negocios merecen",
    titleEm: "ser descubiertos.",
    lead: "Construimos un futuro en el que cada negocio, sea cual sea su tamaño, tenga las herramientas, la información y las oportunidades para crecer en internet.",
    discover: "Descubra RepGet",
    story: "Nuestra historia",
    foot: "Pensado para negocios reales, no solo para algoritmos.",
  },
  art: {
    label: "RepGet conecta búsqueda, visibilidad en IA, contenido, redes sociales y backlinks.",
    top: "Un motor de crecimiento conectado",
    search: { title: "Búsqueda", sub: "Que le encuentren" },
    ai: { title: "Visibilidad en IA", sub: "Que le mencionen" },
    content: { title: "Contenido", sub: "Sea relevante" },
    social: { title: "Redes sociales", sub: "Que le vean" },
    links: { title: "Backlinks", sub: "Gane autoridad" },
  },
  mission: {
    kicker: "Por qué existimos",
    title: "La visibilidad no debería ser solo para los negocios con más presupuesto.",
    paragraphs: [
      "Crear un gran negocio ya es bastante difícil. Que le descubran no debería exigir todo un departamento de marketing, una colección de suscripciones caras ni años de conocimientos técnicos.",
      "Creamos RepGet para cerrar esa brecha. Al reunir estrategia, contenido, búsqueda y distribución en una plataforma conectada, ayudamos a los negocios a tomar mejores decisiones y a convertirlas en acciones constantes.",
    ],
    strong: "Nuestra misión es que el crecimiento online con sentido sea más accesible, más comprensible y más alcanzable.",
    bottom: "Menos complejidad. Más oportunidades.",
  },
  platform: {
    kicker: "Lo que estamos construyendo",
    title: ["Una plataforma.", "Más formas de que le encuentren."],
    intro:
      "Hoy no se descubre a un negocio en un solo lugar. RepGet conecta el trabajo que ayuda a los negocios a aparecer en buscadores, redes sociales y respuestas generadas por IA.",
    features: [
      { title: "Artículos y contenido", body: "Encuentre temas relevantes, prepare un plan de publicación y cree contenido que responda a preguntas reales de sus clientes." },
      { title: "Backlinks y autoridad", body: "Descubra oportunidades relevantes para conseguir menciones y construir una presencia online más conectada." },
      { title: "Visibilidad en IA", body: "Entienda cómo describen su mercado los asistentes de IA, qué marcas mencionan y dónde hay oportunidades." },
      { title: "Redes sociales", body: "Convierta las ideas de su marca en contenido listo para cada plataforma y mantenga una presencia más constante donde está su público." },
      { title: "Salud del sitio web", body: "Entienda los problemas técnicos y el rendimiento en búsqueda, y céntrese en las mejoras que importan." },
      { title: "Red de RepGet", body: "Un espacio conectado donde los negocios se descubren entre sí, ganan visibilidad y crean oportunidades de crecimiento con sentido." },
    ],
    tail: "Cinco herramientas. Un espacio de crecimiento conectado.",
    link: "Explore la red",
  },
  values: {
    kicker: "En qué creemos",
    title: ["El crecimiento debe", "basarse en lo que importa."],
    intro: "Nuestros principios guían cómo desarrollamos RepGet y cómo creemos que los negocios deberían cuidar su presencia online.",
    items: [
      {
        title: "Relevancia antes que volumen.",
        body: "El público adecuado importa más que un público más grande. Priorizamos temas útiles y oportunidades de búsqueda realistas frente a cifras que impresionan pero significan poco.",
      },
      {
        title: "IA con dirección humana.",
        body: "La tecnología debe dar a las personas más tiempo y claridad, no quitarles su criterio. Su experiencia y su marca deben seguir en el centro.",
      },
      {
        title: "Un progreso que se entiende.",
        body: "Crecer no consiste en llenar un panel. Consiste en saber qué se hizo, qué cambió y en qué centrarse después. Valoramos las pruebas por encima de las promesas.",
      },
      {
        title: "Crecer mejor, juntos.",
        body: "Las relaciones, el contenido útil y las recomendaciones relevantes crean oportunidades para todos. Creemos que un ecosistema de negocios conectado puede valer más que herramientas aisladas.",
      },
    ],
  },
  founder: {
    tag: "Dirigido por su fundador. Personas primero.",
    alt: "Dumitru Culiuc, fundador de RepGet",
    fallback: "Retrato del fundador",
    kicker: "Del fundador",
    title: "Nacido de los retos de crear un negocio.",
    paragraphs: [
      "Tras más de 20 años en producción creativa y en proyectos digitales, vi cuánto tiempo dedican los negocios a intentar hacerse notar, a menudo con herramientas dispersas y sin una dirección clara.",
      "Como fundador de Image Studio, he vivido ese reto en primera persona. Creé RepGet para reunir en un solo lugar práctico el trabajo de crecer online, para que los dueños de negocios puedan dedicarse más a lo que mejor saben hacer.",
    ],
    role: "Fundador de RepGet e Image Studio",
    contact: "Contacte con nosotros",
  },
  proof: {
    kicker: "Construimos a la vista",
    title: ["Negocios reales.", "Trabajo real. Progreso real."],
    body: "Usamos RepGet en sitios web reales, entre ellos Image Studio, un negocio creativo fundado por el fundador de RepGet. Documentamos el punto de partida, el trabajo y los resultados, también las dificultades del camino.",
    link: "Lea la historia de Image Studio",
    keywords: "Palabras clave analizadas al inicio",
    articles: "Artículos escritos en las dos primeras semanas",
    note: "Caso de estudio de Image Studio, octubre de 2026. Son hitos de actividad registrados, no aumentos garantizados de tráfico ni de posiciones.",
  },
  audience: {
    kicker: "Para quién construimos",
    title: ["Para quienes", "construyen lo que viene."],
    intro: "Tanto si lleva su primer negocio a internet como si refuerza una marca consolidada, el crecimiento debería ser algo sobre lo que pueda actuar.",
    cards: [
      { title: "Negocios y marcas locales", body: "Llegue a las personas que buscan los productos, servicios y conocimientos que usted ofrece." },
      { title: "Fundadores y creadores", body: "Haga crecer su audiencia, comparta sus ideas y convierta su experiencia en contenido que se encuentra." },
      { title: "Agencias y editores", body: "Organice las tareas de crecimiento y apoye una estrategia de contenido más constante." },
    ],
    community: {
      title: "Se crece mejor juntos.",
      body: "Conozca los negocios que crecen con RepGet y descubra a las personas que hay detrás de sus marcas.",
      link: "Descubra negocios",
    },
  },
  cta: {
    kicker: "Su próximo capítulo",
    title: ["El mundo está buscando.", "Dele un motivo para encontrarle."],
    body: "Empiece a construir un negocio más fácil de descubrir con RepGet. Una plataforma, una dirección más clara y más formas de crecer.",
    start: "Empezar",
    network: "La red",
  },
};

const fr: AboutCopy = {
  metaTitle: "À propos de RepGet | Les belles entreprises méritent d’être découvertes",
  metaDescription:
    "Découvrez RepGet, la plateforme de croissance par l’IA qui relie SEO, contenu, backlinks, réseaux sociaux et visibilité dans l’IA. Notre mission, notre fondateur et notre approche de la croissance en ligne.",
  hero: {
    kicker: "À propos de RepGet",
    title: "Les belles entreprises méritent",
    titleEm: "d’être découvertes.",
    lead: "Nous construisons un avenir où chaque entreprise, quelle que soit sa taille, dispose des outils, des informations et des opportunités pour grandir en ligne.",
    discover: "Découvrir RepGet",
    story: "Notre histoire",
    foot: "Pensé pour de vraies entreprises, pas seulement pour des algorithmes.",
  },
  art: {
    label: "RepGet relie la recherche, la visibilité dans l’IA, le contenu, les réseaux sociaux et les backlinks.",
    top: "Un moteur de croissance connecté",
    search: { title: "Recherche", sub: "Être trouvé" },
    ai: { title: "Visibilité IA", sub: "Être cité" },
    content: { title: "Contenu", sub: "Être pertinent" },
    social: { title: "Réseaux sociaux", sub: "Être vu" },
    links: { title: "Backlinks", sub: "Gagner en autorité" },
  },
  mission: {
    kicker: "Pourquoi nous existons",
    title: "La visibilité ne devrait pas être réservée aux entreprises qui ont les plus gros budgets.",
    paragraphs: [
      "Bâtir une belle entreprise est déjà assez difficile. Se faire découvrir ne devrait pas exiger tout un service marketing, une collection d’abonnements coûteux ou des années d’expertise technique.",
      "Nous avons créé RepGet pour combler cet écart. En réunissant stratégie, contenu, recherche et diffusion dans une plateforme connectée, nous aidons les entreprises à prendre de meilleures décisions et à les transformer en actions régulières.",
    ],
    strong: "Notre mission : rendre une croissance en ligne utile plus accessible, plus compréhensible et plus atteignable.",
    bottom: "Moins de complexité. Plus d’opportunités.",
  },
  platform: {
    kicker: "Ce que nous construisons",
    title: ["Une plateforme.", "Plus de façons d’être trouvé."],
    intro:
      "On ne découvre plus une entreprise à un seul endroit. RepGet relie le travail qui aide les entreprises à apparaître dans les moteurs de recherche, sur les réseaux sociaux et dans les réponses générées par l’IA.",
    features: [
      { title: "Articles et contenu", body: "Trouvez des sujets pertinents, établissez un plan de publication et créez du contenu qui répond aux vraies questions de vos clients." },
      { title: "Backlinks et autorité", body: "Repérez les bonnes occasions d’obtenir des mentions et construisez une présence en ligne mieux connectée." },
      { title: "Visibilité dans l’IA", body: "Comprenez comment les assistants IA décrivent votre marché, quelles marques ils citent et où se trouvent les opportunités." },
      { title: "Réseaux sociaux", body: "Transformez les idées de votre marque en contenus prêts pour chaque plateforme et soyez présent plus régulièrement là où se trouve votre public." },
      { title: "Santé du site", body: "Comprenez les problèmes techniques et les performances dans la recherche, et concentrez-vous sur les améliorations qui comptent." },
      { title: "Réseau RepGet", body: "Un espace connecté où les entreprises se découvrent, gagnent en visibilité et créent de vraies opportunités de croissance." },
    ],
    tail: "Cinq outils. Un espace de croissance connecté.",
    link: "Explorer le réseau",
  },
  values: {
    kicker: "Ce en quoi nous croyons",
    title: ["La croissance doit", "reposer sur les bonnes bases."],
    intro: "Nos principes guident la façon dont nous développons RepGet et la manière dont, selon nous, les entreprises devraient aborder leur présence en ligne.",
    items: [
      {
        title: "La pertinence avant le volume.",
        body: "Le bon public compte plus qu’un public plus large. Nous privilégions les sujets utiles et les opportunités de recherche réalistes plutôt que des chiffres impressionnants mais vides de sens.",
      },
      {
        title: "L’IA, guidée par l’humain.",
        body: "La technologie doit donner plus de temps et de clarté, pas retirer le jugement. Votre expertise et votre marque doivent rester au centre.",
      },
      {
        title: "Des progrès que l’on comprend.",
        body: "Grandir, ce n’est pas remplir un tableau de bord. C’est savoir ce qui a été fait, ce qui a changé et sur quoi se concentrer ensuite. Nous préférons les preuves aux promesses.",
      },
      {
        title: "Mieux grandir, ensemble.",
        body: "Les relations, les contenus utiles et les recommandations pertinentes créent des opportunités pour tous. Nous croyons qu’un écosystème d’entreprises connectées peut valoir plus que des outils isolés.",
      },
    ],
  },
  founder: {
    tag: "Porté par son fondateur. L’humain d’abord.",
    alt: "Dumitru Culiuc, fondateur de RepGet",
    fallback: "Portrait du fondateur",
    kicker: "Le mot du fondateur",
    title: "Né des défis de la création d’entreprise.",
    paragraphs: [
      "Après plus de 20 ans dans la production créative et la réalisation de projets numériques, j’ai vu combien de temps les entreprises passent à essayer de se faire remarquer, souvent avec des outils éparpillés et sans direction claire.",
      "En tant que fondateur d’Image Studio, j’ai vécu ce défi de près. J’ai lancé RepGet pour réunir en un seul endroit pratique le travail de la croissance en ligne, afin que les dirigeants puissent se consacrer davantage à ce qu’ils font de mieux.",
    ],
    role: "Fondateur de RepGet et d’Image Studio",
    contact: "Nous contacter",
  },
  proof: {
    kicker: "Nous avançons en toute transparence",
    title: ["De vraies entreprises.", "Du vrai travail. De vrais progrès."],
    body: "Nous utilisons RepGet sur de vrais sites, dont celui d’Image Studio, une entreprise créative fondée par le fondateur de RepGet. Nous documentons le point de départ, le travail et les résultats, difficultés comprises.",
    link: "Lire l’histoire d’Image Studio",
    keywords: "Mots-clés étudiés au départ",
    articles: "Articles rédigés les deux premières semaines",
    note: "Étude de cas Image Studio, octobre 2026. Ce sont des étapes d’activité enregistrées, pas des hausses garanties de trafic ou de positions.",
  },
  audience: {
    kicker: "Pour qui nous construisons",
    title: ["Pour celles et ceux", "qui construisent la suite."],
    intro: "Que vous mettiez votre première entreprise en ligne ou que vous renforciez une marque établie, la croissance devrait être quelque chose sur quoi vous pouvez agir.",
    cards: [
      { title: "Entreprises et marques locales", body: "Touchez les personnes qui recherchent les produits, les services et l’expertise que vous proposez." },
      { title: "Fondateurs et créateurs", body: "Développez votre audience, partagez vos idées et faites de votre expertise un contenu que l’on trouve." },
      { title: "Agences et éditeurs", body: "Organisez les actions de croissance et soutenez une stratégie de contenu plus régulière." },
    ],
    community: {
      title: "On grandit mieux ensemble.",
      body: "Rencontrez les entreprises qui grandissent avec RepGet et découvrez les personnes derrière leurs marques.",
      link: "Découvrir les entreprises",
    },
  },
  cta: {
    kicker: "Votre prochain chapitre",
    title: ["Le monde cherche.", "Donnez-lui une raison de vous trouver."],
    body: "Commencez à bâtir une entreprise plus facile à découvrir avec RepGet. Une plateforme, une direction plus claire et plus de façons de grandir.",
    start: "Commencer",
    network: "Le réseau",
  },
};

const it: AboutCopy = {
  metaTitle: "Chi siamo | Le grandi aziende meritano di essere scoperte",
  metaDescription:
    "Conosca RepGet, la piattaforma di crescita con l’IA che collega SEO, contenuti, backlink, social media e visibilità nell’IA. Scopra la nostra missione, il fondatore e il nostro approccio alla crescita online.",
  hero: {
    kicker: "Chi è RepGet",
    title: "Le grandi aziende meritano",
    titleEm: "di essere scoperte.",
    lead: "Stiamo costruendo un futuro in cui ogni azienda, di qualunque dimensione, abbia gli strumenti, le informazioni e le opportunità per crescere online.",
    discover: "Scopra RepGet",
    story: "La nostra storia",
    foot: "Pensato per aziende reali, non solo per gli algoritmi.",
  },
  art: {
    label: "RepGet collega ricerca, visibilità nell’IA, contenuti, social e backlink.",
    top: "Un unico motore di crescita connesso",
    search: { title: "Ricerca", sub: "Farsi trovare" },
    ai: { title: "Visibilità nell’IA", sub: "Essere citati" },
    content: { title: "Contenuti", sub: "Essere rilevanti" },
    social: { title: "Social", sub: "Farsi vedere" },
    links: { title: "Backlink", sub: "Costruire autorevolezza" },
  },
  mission: {
    kicker: "Perché esistiamo",
    title: "La visibilità non dovrebbe essere riservata alle aziende con budget più grandi.",
    paragraphs: [
      "Costruire una grande azienda è già abbastanza difficile. Farsi scoprire non dovrebbe richiedere un intero reparto marketing, una serie di abbonamenti costosi o anni di competenze tecniche.",
      "Abbiamo creato RepGet per colmare questa distanza. Riunendo strategia, contenuti, ricerca e distribuzione in un’unica piattaforma connessa, aiutiamo le aziende a prendere decisioni migliori e a trasformarle in azioni costanti.",
    ],
    strong: "La nostra missione è rendere una crescita online significativa più accessibile, più comprensibile e più raggiungibile.",
    bottom: "Meno complessità. Più opportunità.",
  },
  platform: {
    kicker: "Cosa stiamo costruendo",
    title: ["Una piattaforma.", "Più modi per farsi trovare."],
    intro:
      "Oggi un’azienda non si scopre in un solo posto. RepGet collega il lavoro che aiuta le aziende a comparire sui motori di ricerca, sui social e nelle risposte generate dall’IA.",
    features: [
      { title: "Articoli e contenuti", body: "Trovi argomenti rilevanti, costruisca un piano di pubblicazione e crei contenuti che rispondono alle vere domande dei clienti." },
      { title: "Backlink e autorevolezza", body: "Scopra le occasioni giuste per ottenere citazioni e costruire una presenza online più connessa." },
      { title: "Visibilità nell’IA", body: "Capisca come gli assistenti IA descrivono il Suo mercato, quali marchi citano e dove ci sono opportunità." },
      { title: "Social media", body: "Trasformi le idee del Suo marchio in contenuti pronti per ogni piattaforma e mantenga una presenza più costante dove si trova il Suo pubblico." },
      { title: "Salute del sito", body: "Comprenda i problemi tecnici e le prestazioni nella ricerca, e si concentri sui miglioramenti che contano." },
      { title: "Rete RepGet", body: "Uno spazio connesso in cui le aziende si scoprono a vicenda, guadagnano visibilità e creano vere opportunità di crescita." },
    ],
    tail: "Cinque strumenti. Un unico spazio di crescita connesso.",
    link: "Esplori la rete",
  },
  values: {
    kicker: "In cosa crediamo",
    title: ["La crescita deve", "poggiare sulle basi giuste."],
    intro: "I nostri principi guidano il modo in cui sviluppiamo RepGet e il modo in cui, secondo noi, le aziende dovrebbero curare la propria presenza online.",
    items: [
      {
        title: "Pertinenza prima del volume.",
        body: "Il pubblico giusto conta più di un pubblico più grande. Diamo priorità ad argomenti utili e a opportunità di ricerca realistiche, non a numeri che impressionano ma dicono poco.",
      },
      {
        title: "IA guidata dalle persone.",
        body: "La tecnologia deve dare alle persone più tempo e chiarezza, non togliere loro il giudizio. La Sua competenza e il Suo marchio devono restare al centro.",
      },
      {
        title: "Progressi comprensibili.",
        body: "Crescere non significa riempire una dashboard. Significa sapere cosa è stato fatto, cosa è cambiato e su cosa concentrarsi dopo. Preferiamo i fatti alle promesse.",
      },
      {
        title: "Crescere meglio, insieme.",
        body: "Relazioni, contenuti utili e consigli pertinenti creano opportunità per tutti. Crediamo che un ecosistema di aziende connesse possa valere più di strumenti isolati.",
      },
    ],
  },
  founder: {
    tag: "Guidata dal fondatore. Le persone prima di tutto.",
    alt: "Dumitru Culiuc, fondatore di RepGet",
    fallback: "Ritratto del fondatore",
    kicker: "Dal fondatore",
    title: "Nata dalle sfide di chi costruisce un’azienda.",
    paragraphs: [
      "Dopo oltre 20 anni nella produzione creativa e nella realizzazione di progetti digitali, ho visto quanto tempo le aziende passano a cercare di farsi notare, spesso con strumenti frammentati e senza una direzione chiara.",
      "Come fondatore di Image Studio, ho vissuto questa sfida in prima persona. Ho creato RepGet per riunire in un unico posto pratico il lavoro della crescita online, così che chi guida un’azienda possa dedicarsi di più a ciò che sa fare meglio.",
    ],
    role: "Fondatore di RepGet e Image Studio",
    contact: "Ci contatti",
  },
  proof: {
    kicker: "Costruiamo alla luce del sole",
    title: ["Aziende reali.", "Lavoro reale. Progressi reali."],
    body: "Usiamo RepGet su siti reali, tra cui Image Studio, un’azienda creativa fondata dal fondatore di RepGet. Documentiamo il punto di partenza, il lavoro e i risultati, comprese le difficoltà lungo il percorso.",
    link: "Legga la storia di Image Studio",
    keywords: "Parole chiave analizzate all’inizio",
    articles: "Articoli scritti nelle prime due settimane",
    note: "Caso di studio Image Studio, ottobre 2026. Sono traguardi di attività registrati, non aumenti garantiti di traffico o di posizionamento.",
  },
  audience: {
    kicker: "Per chi costruiamo",
    title: ["Per chi", "costruisce il futuro."],
    intro: "Che stia portando online la Sua prima attività o rafforzando un marchio affermato, la crescita dovrebbe essere qualcosa su cui può agire.",
    cards: [
      { title: "Aziende e attività locali", body: "Raggiunga chi cerca i prodotti, i servizi e le competenze che offre." },
      { title: "Fondatori e creator", body: "Faccia crescere il Suo pubblico, condivida le Sue idee e trasformi la Sua esperienza in contenuti che si trovano." },
      { title: "Agenzie ed editori", body: "Organizzi le attività di crescita e sostenga una strategia di contenuti più costante." },
    ],
    community: {
      title: "Si cresce meglio insieme.",
      body: "Conosca le aziende che crescono con RepGet e scopra le persone dietro i loro marchi.",
      link: "Scopra le aziende",
    },
  },
  cta: {
    kicker: "Il Suo prossimo capitolo",
    title: ["Il mondo sta cercando.", "Gli dia un motivo per trovarLa."],
    body: "Inizi a costruire un’azienda più facile da scoprire con RepGet. Una piattaforma, una direzione più chiara e più modi per crescere.",
    start: "Inizia ora",
    network: "La rete",
  },
};

const de: AboutCopy = {
  metaTitle: "Über RepGet | Großartige Unternehmen verdienen es, entdeckt zu werden",
  metaDescription:
    "Lernen Sie RepGet kennen, die KI-Wachstumsplattform für SEO, Inhalte, Backlinks, Social Media und KI-Sichtbarkeit. Unsere Mission, unser Gründer und unser Ansatz für Wachstum im Netz.",
  hero: {
    kicker: "Über RepGet",
    title: "Großartige Unternehmen verdienen es,",
    titleEm: "entdeckt zu werden.",
    lead: "Wir bauen an einer Zukunft, in der jedes Unternehmen, egal wie groß, die Werkzeuge, das Wissen und die Chancen hat, online zu wachsen.",
    discover: "RepGet entdecken",
    story: "Unsere Geschichte",
    foot: "Für echte Unternehmen gebaut, nicht nur für Algorithmen.",
  },
  art: {
    label: "RepGet verbindet Suche, KI-Sichtbarkeit, Inhalte, Social Media und Backlinks.",
    top: "Ein vernetzter Wachstumsmotor",
    search: { title: "Suche", sub: "Gefunden werden" },
    ai: { title: "KI-Sichtbarkeit", sub: "Erwähnt werden" },
    content: { title: "Inhalte", sub: "Relevant sein" },
    social: { title: "Social Media", sub: "Gesehen werden" },
    links: { title: "Backlinks", sub: "Autorität aufbauen" },
  },
  mission: {
    kicker: "Warum es uns gibt",
    title: "Sichtbarkeit sollte nicht Unternehmen mit größeren Budgets vorbehalten sein.",
    paragraphs: [
      "Ein großartiges Unternehmen aufzubauen ist schon schwer genug. Entdeckt zu werden sollte keine ganze Marketingabteilung, keine Sammlung teurer Abos und keine jahrelange Technikerfahrung erfordern.",
      "Wir haben RepGet gegründet, um diese Lücke zu schließen. Indem wir Strategie, Inhalte, Suche und Verbreitung auf einer vernetzten Plattform zusammenbringen, helfen wir Unternehmen, bessere Entscheidungen zu treffen und daraus beständiges Handeln zu machen.",
    ],
    strong: "Unsere Mission: sinnvolles Wachstum im Netz zugänglicher, verständlicher und erreichbarer zu machen.",
    bottom: "Weniger Komplexität. Mehr Chancen.",
  },
  platform: {
    kicker: "Woran wir bauen",
    title: ["Eine Plattform.", "Mehr Wege, gefunden zu werden."],
    intro:
      "Unternehmen werden nicht mehr nur an einem Ort entdeckt. RepGet verbindet die Arbeit, die Unternehmen in Suchmaschinen, auf Social-Media-Plattformen und in KI-gestützten Antworten sichtbar macht.",
    features: [
      { title: "Artikel und Inhalte", body: "Finden Sie relevante Themen, erstellen Sie einen Veröffentlichungsplan und schaffen Sie Inhalte, die echte Kundenfragen beantworten." },
      { title: "Backlinks und Autorität", body: "Entdecken Sie passende Gelegenheiten für Erwähnungen und bauen Sie eine besser vernetzte Online-Präsenz auf." },
      { title: "KI-Sichtbarkeit", body: "Verstehen Sie, wie KI-Assistenten Ihren Markt beschreiben, welche Marken sie nennen und wo Chancen liegen." },
      { title: "Social Media", body: "Machen Sie aus Markenideen plattformgerechte Inhalte und zeigen Sie sich beständiger dort, wo Ihr Publikum unterwegs ist." },
      { title: "Website-Zustand", body: "Verstehen Sie technische Probleme und Ihre Leistung in der Suche, und konzentrieren Sie sich auf die Verbesserungen, die zählen." },
      { title: "RepGet-Netzwerk", body: "Ein vernetzter Ort, an dem Unternehmen einander entdecken, sichtbarer werden und echte Wachstumschancen schaffen." },
    ],
    tail: "Fünf Werkzeuge. Ein vernetzter Arbeitsbereich für Wachstum.",
    link: "Das Netzwerk entdecken",
  },
  values: {
    kicker: "Woran wir glauben",
    title: ["Wachstum sollte auf", "dem Richtigen aufbauen."],
    intro: "Unsere Grundsätze bestimmen, wie wir RepGet entwickeln und wie Unternehmen unserer Meinung nach ihre Online-Präsenz angehen sollten.",
    items: [
      {
        title: "Relevanz vor Masse.",
        body: "Das richtige Publikum zählt mehr als ein größeres. Wir setzen auf nützliche Themen und realistische Suchchancen statt auf Zahlen, die beeindrucken, aber wenig bedeuten.",
      },
      {
        title: "KI mit menschlicher Führung.",
        body: "Technik soll Menschen mehr Zeit und Klarheit geben, nicht ihr Urteilsvermögen ersetzen. Ihr Fachwissen und Ihre Marke bleiben im Mittelpunkt.",
      },
      {
        title: "Fortschritt, den man versteht.",
        body: "Bei Wachstum geht es nicht darum, ein Dashboard zu füllen, sondern zu wissen, was getan wurde, was sich verändert hat und worauf es als Nächstes ankommt. Belege zählen für uns mehr als Versprechen.",
      },
      {
        title: "Gemeinsam besser wachsen.",
        body: "Beziehungen, nützliche Inhalte und passende Empfehlungen schaffen Chancen für alle. Wir glauben, dass ein vernetztes Ökosystem von Unternehmen mehr wert sein kann als einzelne Werkzeuge.",
      },
    ],
  },
  founder: {
    tag: "Vom Gründer geführt. Der Mensch zuerst.",
    alt: "Dumitru Culiuc, Gründer von RepGet",
    fallback: "Porträt des Gründers",
    kicker: "Vom Gründer",
    title: "Entstanden aus den Herausforderungen, ein Unternehmen aufzubauen.",
    paragraphs: [
      "Nach mehr als 20 Jahren in der kreativen Produktion und mit digitalen Projekten habe ich gesehen, wie viel Zeit Unternehmen damit verbringen, wahrgenommen zu werden, oft mit verstreuten Werkzeugen und ohne klare Richtung.",
      "Als Gründer von Image Studio habe ich diese Herausforderung selbst erlebt. Ich habe RepGet gestartet, um die Arbeit am Online-Wachstum an einem praktischen Ort zu bündeln, damit sich Unternehmerinnen und Unternehmer mehr auf das konzentrieren können, was sie am besten können.",
    ],
    role: "Gründer von RepGet und Image Studio",
    contact: "Kontakt aufnehmen",
  },
  proof: {
    kicker: "Wir bauen offen",
    title: ["Echte Unternehmen.", "Echte Arbeit. Echter Fortschritt."],
    body: "Wir nutzen RepGet auf echten Websites, darunter Image Studio, ein Kreativunternehmen des RepGet-Gründers. Wir dokumentieren den Ausgangspunkt, die Arbeit und die Ergebnisse, auch die Schwierigkeiten auf dem Weg.",
    link: "Die Geschichte von Image Studio lesen",
    keywords: "Zu Beginn recherchierte Keywords",
    articles: "In den ersten zwei Wochen geschriebene Artikel",
    note: "Fallstudie Image Studio, Oktober 2026. Das sind erfasste Arbeitsschritte, keine garantierten Zuwächse bei Traffic oder Rankings.",
  },
  audience: {
    kicker: "Für wen wir bauen",
    title: ["Für alle, die", "das Nächste aufbauen."],
    intro: "Ob Sie Ihr erstes Unternehmen online bringen oder eine etablierte Marke stärken: Wachstum sollte sich wie etwas anfühlen, das Sie selbst in der Hand haben.",
    cards: [
      { title: "Unternehmen und lokale Marken", body: "Erreichen Sie Menschen, die nach Ihren Produkten, Leistungen und Ihrem Fachwissen suchen." },
      { title: "Gründer und Creator", body: "Bauen Sie Ihr Publikum auf, teilen Sie Ihre Ideen und machen Sie Ihr Fachwissen zu auffindbaren Inhalten." },
      { title: "Agenturen und Publisher", body: "Organisieren Sie Wachstumsaufgaben und unterstützen Sie eine beständigere Content-Strategie." },
    ],
    community: {
      title: "Gemeinsam wächst es sich besser.",
      body: "Lernen Sie die Unternehmen kennen, die mit RepGet wachsen, und entdecken Sie die Menschen hinter ihren Marken.",
      link: "Unternehmen entdecken",
    },
  },
  cta: {
    kicker: "Ihr nächstes Kapitel",
    title: ["Die Welt sucht.", "Geben Sie ihr einen Grund, Sie zu finden."],
    body: "Machen Sie Ihr Unternehmen mit RepGet leichter auffindbar. Eine Plattform, eine klarere Richtung und mehr Wege zu wachsen.",
    start: "Jetzt starten",
    network: "Das Netzwerk",
  },
};

const ro: AboutCopy = {
  metaTitle: "Despre RepGet | Afacerile bune merită să fie descoperite",
  metaDescription:
    "Descoperiți RepGet, platforma de creștere cu AI care leagă SEO, conținutul, backlinkurile, rețelele sociale și vizibilitatea în AI. Misiunea noastră, fondatorul și felul în care abordăm creșterea online.",
  hero: {
    kicker: "Despre RepGet",
    title: "Afacerile bune merită",
    titleEm: "să fie descoperite.",
    lead: "Construim un viitor în care fiecare afacere, indiferent de mărime, are instrumentele, informațiile și oportunitățile de care are nevoie pentru a crește online.",
    discover: "Descoperiți RepGet",
    story: "Povestea noastră",
    foot: "Gândit pentru afaceri reale, nu doar pentru algoritmi.",
  },
  art: {
    label: "RepGet leagă căutarea, vizibilitatea în AI, conținutul, rețelele sociale și backlinkurile.",
    top: "Un motor de creștere conectat",
    search: { title: "Căutare", sub: "Să fiți găsit" },
    ai: { title: "Vizibilitate în AI", sub: "Să fiți menționat" },
    content: { title: "Conținut", sub: "Să fiți relevant" },
    social: { title: "Rețele sociale", sub: "Să fiți văzut" },
    links: { title: "Backlinkuri", sub: "Construiți autoritate" },
  },
  mission: {
    kicker: "De ce existăm",
    title: "Vizibilitatea nu ar trebui să fie doar pentru afacerile cu bugete mai mari.",
    paragraphs: [
      "Să construiești o afacere bună este deja destul de greu. Să fii descoperit nu ar trebui să ceară un departament întreg de marketing, o colecție de abonamente scumpe sau ani de cunoștințe tehnice.",
      "Am creat RepGet ca să închidem această diferență. Aducând strategia, conținutul, căutarea și distribuția într-o platformă conectată, ajutăm afacerile să ia decizii mai bune și să le transforme în acțiuni constante.",
    ],
    strong: "Misiunea noastră este să facem creșterea online cu adevărat utilă mai accesibilă, mai ușor de înțeles și mai ușor de atins.",
    bottom: "Mai puțină complexitate. Mai multe oportunități.",
  },
  platform: {
    kicker: "Ce construim",
    title: ["O singură platformă.", "Mai multe moduri de a fi găsit."],
    intro:
      "Descoperirea nu mai are loc într-un singur loc. RepGet leagă munca prin care afacerile apar în motoarele de căutare, pe rețelele sociale și în răspunsurile generate de AI.",
    features: [
      { title: "Articole și conținut", body: "Găsiți subiecte relevante, faceți un plan de publicare și creați conținut care răspunde la întrebările reale ale clienților." },
      { title: "Backlinkuri și autoritate", body: "Descoperiți oportunități relevante de a obține mențiuni și construiți o prezență online mai bine conectată." },
      { title: "Vizibilitate în AI", body: "Înțelegeți cum descriu asistenții AI piața dumneavoastră, ce mărci menționează și unde există oportunități." },
      { title: "Rețele sociale", body: "Transformați ideile mărcii în conținut gata pentru fiecare platformă și fiți prezent mai constant acolo unde își petrece timpul publicul." },
      { title: "Sănătatea site-ului", body: "Înțelegeți problemele tehnice și performanța în căutare și concentrați-vă pe îmbunătățirile care contează." },
      { title: "Rețeaua RepGet", body: "Un spațiu conectat în care afacerile se descoperă unele pe altele, câștigă vizibilitate și creează oportunități reale de creștere." },
    ],
    tail: "Cinci instrumente. Un singur spațiu de creștere conectat.",
    link: "Explorați rețeaua",
  },
  values: {
    kicker: "În ce credem",
    title: ["Creșterea trebuie", "clădită pe lucrurile potrivite."],
    intro: "Principiile noastre ghidează felul în care dezvoltăm RepGet și felul în care credem că afacerile ar trebui să își abordeze prezența online.",
    items: [
      {
        title: "Relevanță înaintea volumului.",
        body: "Publicul potrivit contează mai mult decât un public mai mare. Punem pe primul loc subiectele utile și oportunitățile de căutare realiste, nu cifrele care impresionează, dar spun puțin.",
      },
      {
        title: "AI ghidat de oameni.",
        body: "Tehnologia ar trebui să le dea oamenilor mai mult timp și claritate, nu să le ia judecata. Experiența și marca dumneavoastră trebuie să rămână în centru.",
      },
      {
        title: "Progres pe care îl înțelegeți.",
        body: "Creșterea nu înseamnă să umpli un panou de control. Înseamnă să știi ce s-a făcut, ce s-a schimbat și pe ce să te concentrezi în continuare. Prețuim dovezile mai mult decât promisiunile.",
      },
      {
        title: "Creștem mai bine, împreună.",
        body: "Relațiile, conținutul util și recomandările relevante creează oportunități pentru toți. Credem că un ecosistem de afaceri conectate poate valora mai mult decât niște instrumente izolate.",
      },
    ],
  },
  founder: {
    tag: "Condus de fondator. Oamenii pe primul loc.",
    alt: "Dumitru Culiuc, fondatorul RepGet",
    fallback: "Portretul fondatorului",
    kicker: "De la fondator",
    title: "Născut din provocările construirii unei afaceri.",
    paragraphs: [
      "După mai bine de 20 de ani în producția creativă și în proiecte digitale, am văzut cât timp petrec afacerile încercând să fie observate, adesea cu instrumente disparate și fără o direcție clară.",
      "Ca fondator al Image Studio, am trăit această provocare pe propria piele. Am pornit RepGet ca să adun într-un singur loc practic munca de creștere online, astfel încât proprietarii de afaceri să se poată concentra mai mult pe ceea ce fac cel mai bine.",
    ],
    role: "Fondator, RepGet și Image Studio",
    contact: "Luați legătura cu noi",
  },
  proof: {
    kicker: "Construim la vedere",
    title: ["Afaceri reale.", "Muncă reală. Progres real."],
    body: "Folosim RepGet pe site-uri reale, printre care Image Studio, o afacere creativă fondată de fondatorul RepGet. Documentăm punctul de plecare, munca și rezultatele, inclusiv greutățile de pe parcurs.",
    link: "Citiți povestea Image Studio",
    keywords: "Cuvinte cheie cercetate la început",
    articles: "Articole scrise în primele două săptămâni",
    note: "Studiu de caz Image Studio, octombrie 2026. Sunt etape de activitate înregistrate, nu creșteri garantate de trafic sau de poziții.",
  },
  audience: {
    kicker: "Pentru cine construim",
    title: ["Pentru cei care", "construiesc ce urmează."],
    intro: "Fie că vă aduceți prima afacere online, fie că întăriți o marcă cunoscută, creșterea ar trebui să fie ceva asupra căruia puteți acționa.",
    cards: [
      { title: "Afaceri și mărci locale", body: "Ajungeți la oamenii care caută produsele, serviciile și experiența pe care le oferiți." },
      { title: "Fondatori și creatori", body: "Vă construiți publicul, vă împărtășiți ideile și vă transformați experiența în conținut ușor de găsit." },
      { title: "Agenții și publicații", body: "Organizați activitățile de creștere și susțineți o strategie de conținut mai constantă." },
    ],
    community: {
      title: "Creștem mai bine împreună.",
      body: "Cunoașteți afacerile care cresc cu RepGet și descoperiți oamenii din spatele mărcilor lor.",
      link: "Descoperiți afacerile",
    },
  },
  cta: {
    kicker: "Următorul capitol",
    title: ["Lumea caută.", "Dați-i un motiv să vă găsească."],
    body: "Începeți să construiți cu RepGet o afacere mai ușor de descoperit. O singură platformă, o direcție mai clară și mai multe moduri de a crește.",
    start: "Începeți acum",
    network: "Rețeaua",
  },
};

export const ABOUT_COPY: Record<Locale, AboutCopy> = { en, es, fr, it, de, ro };
