import type { Locale } from "@/lib/i18n/config";
import type { ShowcaseArticleId } from "@/lib/marketing/article-showcase";

/**
 * "Written in your voice. Built for search." on the homepage, in every
 * language. English is the client's design (RepGet-Article-Showcase-v3.html,
 * 2026-12-19) word for word. The articles' own words (title, summary,
 * keyword, question) are not here: they stay in the language they were
 * published in (lib/marketing/article-showcase.ts).
 */

type ExampleCopy = {
  /** The kind of article, in the pill. */
  type: string;
  imageAlt: string;
  tones: string[];
  topics: string[];
  audience: string;
  why: string;
  checks: string[];
};

export type ArticleShowcaseCopy = {
  kicker: string;
  title: string;
  titleAccent: string;
  /** The introduction for one, two and three articles shown. */
  intro: [string, string, string];
  /** Names the group of publisher buttons for a screen reader. */
  choose: string;
  languages: { en: string; ro: string };
  minRead: string;
  published: string;
  read: string;
  opensInNewTab: string;
  profile: string;
  palette: string;
  voice: string;
  topics: string;
  audience: string;
  keyword: string;
  whyKeyword: string;
  question: string;
  readingTime: string;
  minutes: string;
  tables: string;
  faqs: string;
  examples: Record<ShowcaseArticleId, ExampleCopy>;
};

const en: ArticleShowcaseCopy = {
  kicker: "Published with RepGet",
  title: "Written in your voice.",
  titleAccent: "Built for search.",
  intro: [
    "Explore a published article and see how the brand answers a question its customers ask.",
    "Explore two published articles and see how each brand answers a question its customers ask.",
    "Explore three published articles and see how each brand answers a question its customers ask.",
  ],
  choose: "Choose a publisher",
  languages: { en: "English", ro: "Romanian" },
  minRead: "{n} min read",
  published: "Published",
  read: "Read full article",
  opensInNewTab: "(opens in a new tab)",
  profile: "Brand profile",
  palette: "Brand palette",
  voice: "Voice and tone",
  topics: "Core topics",
  audience: "Audience",
  keyword: "Example keyword",
  whyKeyword: "Why this keyword?",
  question: "Reader’s question",
  readingTime: "Reading time",
  minutes: "{n} min",
  tables: "Tables",
  faqs: "FAQs",
  examples: {
    "image-studio": {
      type: "Pricing guide",
      imageAlt: "Newlyweds kissing as guests celebrate outside the ceremony",
      tones: ["Editorial", "Personal"],
      topics: ["Photography", "Film", "Tuscany"],
      audience: "Couples planning a wedding in Italy",
      why: "Couples who include “cost” are already comparing options. Image Studio uses two wedding examples to show how coverage, travel and team size change a quote.",
      checks: ["Package breakdown", "Two example weddings", "Quote comparison", "FAQs"],
    },
    alexamedia: {
      type: "Launch guide",
      imageAlt: "Shop owner testing a mobile order beside packed parcels",
      tones: ["Practical", "Direct"],
      topics: ["Online stores", "WooCommerce", "Shopify"],
      audience: "Romanian entrepreneurs",
      why: "This Romanian phrase means “creating an online store.” It reaches founders before they choose a platform, when AlexaMedia can help them compare WooCommerce and Shopify.",
      checks: ["Launch checklist", "Platform comparison", "Cost factors", "FAQs"],
    },
    "pyrexx-ai": {
      type: "Setup guide",
      imageAlt: "Patient speaking with a receptionist at a dental office",
      tones: ["Clear", "Technical"],
      topics: ["AI reception", "Call routing", "Booking"],
      audience: "Dental practice managers",
      why: "“Dental office calls” narrows a broad AI topic to one front desk problem. Pyrexx AI shows practice managers how to cover missed calls and book appointments.",
      checks: ["Coverage options", "Setup instructions", "Vendor questions", "FAQs"],
    },
  },
};

const es: ArticleShowcaseCopy = {
  kicker: "Publicado con RepGet",
  title: "Escrito con su voz.",
  titleAccent: "Pensado para buscadores.",
  intro: [
    "Explore un artículo publicado y vea cómo la marca responde a una pregunta de sus clientes.",
    "Explore dos artículos publicados y vea cómo cada marca responde a una pregunta de sus clientes.",
    "Explore tres artículos publicados y vea cómo cada marca responde a una pregunta de sus clientes.",
  ],
  choose: "Elija una marca",
  languages: { en: "Inglés", ro: "Rumano" },
  minRead: "{n} min de lectura",
  published: "Publicado",
  read: "Leer el artículo completo",
  opensInNewTab: "(se abre en una pestaña nueva)",
  profile: "Perfil de marca",
  palette: "Paleta de la marca",
  voice: "Voz y tono",
  topics: "Temas principales",
  audience: "Público",
  keyword: "Palabra clave de ejemplo",
  whyKeyword: "¿Por qué esta palabra clave?",
  question: "La pregunta del lector",
  readingTime: "Lectura",
  minutes: "{n} min",
  tables: "Tablas",
  faqs: "Preguntas",
  examples: {
    "image-studio": {
      type: "Guía de precios",
      imageAlt: "Recién casados besándose mientras los invitados celebran a la salida de la ceremonia",
      tones: ["Editorial", "Personal"],
      topics: ["Fotografía", "Vídeo", "Toscana"],
      audience: "Parejas que organizan una boda en Italia",
      why: "Las parejas que escriben «cost» (precio) ya están comparando opciones. Image Studio usa dos bodas de ejemplo para mostrar cómo la cobertura, los viajes y el tamaño del equipo cambian un presupuesto.",
      checks: ["Desglose del paquete", "Dos bodas de ejemplo", "Comparación de presupuestos", "Preguntas frecuentes"],
    },
    alexamedia: {
      type: "Guía de lanzamiento",
      imageAlt: "Dueña de una tienda probando un pedido en el móvil junto a paquetes preparados",
      tones: ["Práctico", "Directo"],
      topics: ["Tiendas online", "WooCommerce", "Shopify"],
      audience: "Emprendedores rumanos",
      why: "Esta frase rumana significa «crear una tienda online». Llega a los fundadores antes de que elijan una plataforma, cuando AlexaMedia puede ayudarles a comparar WooCommerce y Shopify.",
      checks: ["Lista de pasos para el lanzamiento", "Comparación de plataformas", "Factores de coste", "Preguntas frecuentes"],
    },
    "pyrexx-ai": {
      type: "Guía de configuración",
      imageAlt: "Paciente hablando con una recepcionista en una clínica dental",
      tones: ["Claro", "Técnico"],
      topics: ["Recepción con IA", "Desvío de llamadas", "Reservas"],
      audience: "Responsables de clínicas dentales",
      why: "«Dental office calls» (llamadas a la clínica dental) reduce un tema amplio de IA a un solo problema de recepción. Pyrexx AI muestra a los responsables cómo atender las llamadas perdidas y reservar citas.",
      checks: ["Opciones de cobertura", "Instrucciones de configuración", "Preguntas al proveedor", "Preguntas frecuentes"],
    },
  },
};

const fr: ArticleShowcaseCopy = {
  kicker: "Publié avec RepGet",
  title: "Écrit avec votre voix.",
  titleAccent: "Conçu pour la recherche.",
  intro: [
    "Découvrez un article publié et voyez comment la marque répond à une question de ses clients.",
    "Découvrez deux articles publiés et voyez comment chaque marque répond à une question de ses clients.",
    "Découvrez trois articles publiés et voyez comment chaque marque répond à une question de ses clients.",
  ],
  choose: "Choisissez une marque",
  languages: { en: "Anglais", ro: "Roumain" },
  minRead: "{n} min de lecture",
  published: "Publié",
  read: "Lire l’article complet",
  opensInNewTab: "(s’ouvre dans un nouvel onglet)",
  profile: "Profil de marque",
  palette: "Palette de la marque",
  voice: "Voix et ton",
  topics: "Sujets principaux",
  audience: "Public",
  keyword: "Exemple de mot-clé",
  whyKeyword: "Pourquoi ce mot-clé ?",
  question: "La question du lecteur",
  readingTime: "Lecture",
  minutes: "{n} min",
  tables: "Tableaux",
  faqs: "FAQ",
  examples: {
    "image-studio": {
      type: "Guide des prix",
      imageAlt: "Jeunes mariés qui s’embrassent pendant que les invités célèbrent à la sortie de la cérémonie",
      tones: ["Éditorial", "Personnel"],
      topics: ["Photographie", "Film", "Toscane"],
      audience: "Couples qui préparent un mariage en Italie",
      why: "Les couples qui ajoutent « cost » (prix) comparent déjà les offres. Image Studio s’appuie sur deux exemples de mariages pour montrer comment la durée, les déplacements et la taille de l’équipe font varier un devis.",
      checks: ["Détail du forfait", "Deux exemples de mariages", "Comparaison de devis", "FAQ"],
    },
    alexamedia: {
      type: "Guide de lancement",
      imageAlt: "Commerçante testant une commande sur mobile à côté de colis prêts à partir",
      tones: ["Pratique", "Direct"],
      topics: ["Boutiques en ligne", "WooCommerce", "Shopify"],
      audience: "Entrepreneurs roumains",
      why: "Cette expression roumaine signifie « créer une boutique en ligne ». Elle touche les fondateurs avant le choix d’une plateforme, quand AlexaMedia peut les aider à comparer WooCommerce et Shopify.",
      checks: ["Étapes du lancement", "Comparaison des plateformes", "Facteurs de coût", "FAQ"],
    },
    "pyrexx-ai": {
      type: "Guide d’installation",
      imageAlt: "Patiente parlant avec une réceptionniste dans un cabinet dentaire",
      tones: ["Clair", "Technique"],
      topics: ["Accueil par IA", "Routage des appels", "Prise de rendez-vous"],
      audience: "Responsables de cabinets dentaires",
      why: "« Dental office calls » (appels au cabinet dentaire) ramène un vaste sujet d’IA à un seul problème d’accueil. Pyrexx AI montre aux responsables comment couvrir les appels manqués et prendre des rendez-vous.",
      checks: ["Options de couverture", "Instructions d’installation", "Questions au fournisseur", "FAQ"],
    },
  },
};

const it: ArticleShowcaseCopy = {
  kicker: "Pubblicato con RepGet",
  title: "Scritto con la Sua voce.",
  titleAccent: "Pensato per la ricerca.",
  intro: [
    "Esplori un articolo pubblicato e veda come il brand risponde a una domanda dei suoi clienti.",
    "Esplori due articoli pubblicati e veda come ogni brand risponde a una domanda dei suoi clienti.",
    "Esplori tre articoli pubblicati e veda come ogni brand risponde a una domanda dei suoi clienti.",
  ],
  choose: "Scelga un brand",
  languages: { en: "Inglese", ro: "Rumeno" },
  minRead: "{n} min di lettura",
  published: "Pubblicato",
  read: "Leggi l’articolo completo",
  opensInNewTab: "(si apre in una nuova scheda)",
  profile: "Profilo del brand",
  palette: "Palette del brand",
  voice: "Voce e tono",
  topics: "Temi principali",
  audience: "Pubblico",
  keyword: "Parola chiave di esempio",
  whyKeyword: "Perché questa parola chiave?",
  question: "La domanda del lettore",
  readingTime: "Lettura",
  minutes: "{n} min",
  tables: "Tabelle",
  faqs: "FAQ",
  examples: {
    "image-studio": {
      type: "Guida ai prezzi",
      imageAlt: "Sposi che si baciano mentre gli invitati festeggiano all’uscita dalla cerimonia",
      tones: ["Editoriale", "Personale"],
      topics: ["Fotografia", "Film", "Toscana"],
      audience: "Coppie che organizzano un matrimonio in Italia",
      why: "Le coppie che aggiungono “cost” (prezzo) stanno già confrontando le opzioni. Image Studio usa due matrimoni di esempio per mostrare come copertura, viaggi e dimensione del team cambiano un preventivo.",
      checks: ["Dettaglio del pacchetto", "Due matrimoni di esempio", "Confronto dei preventivi", "FAQ"],
    },
    alexamedia: {
      type: "Guida al lancio",
      imageAlt: "Titolare di un negozio che prova un ordine dal telefono accanto a pacchi pronti",
      tones: ["Pratico", "Diretto"],
      topics: ["Negozi online", "WooCommerce", "Shopify"],
      audience: "Imprenditori rumeni",
      why: "Questa frase rumena significa “creare un negozio online”. Raggiunge i fondatori prima che scelgano una piattaforma, quando AlexaMedia può aiutarli a confrontare WooCommerce e Shopify.",
      checks: ["Passi per il lancio", "Confronto delle piattaforme", "Fattori di costo", "FAQ"],
    },
    "pyrexx-ai": {
      type: "Guida alla configurazione",
      imageAlt: "Paziente che parla con una receptionist in uno studio dentistico",
      tones: ["Chiaro", "Tecnico"],
      topics: ["Reception con IA", "Smistamento chiamate", "Prenotazioni"],
      audience: "Responsabili di studi dentistici",
      why: "“Dental office calls” (chiamate allo studio dentistico) restringe un tema ampio come l’IA a un solo problema della reception. Pyrexx AI mostra ai responsabili come gestire le chiamate perse e fissare appuntamenti.",
      checks: ["Opzioni di copertura", "Istruzioni di configurazione", "Domande al fornitore", "FAQ"],
    },
  },
};

const de: ArticleShowcaseCopy = {
  kicker: "Veröffentlicht mit RepGet",
  title: "In Ihrer Stimme geschrieben.",
  titleAccent: "Für die Suche gemacht.",
  intro: [
    "Sehen Sie sich einen veröffentlichten Artikel an und wie die Marke eine Frage ihrer Kunden beantwortet.",
    "Sehen Sie sich zwei veröffentlichte Artikel an und wie jede Marke eine Frage ihrer Kunden beantwortet.",
    "Sehen Sie sich drei veröffentlichte Artikel an und wie jede Marke eine Frage ihrer Kunden beantwortet.",
  ],
  choose: "Marke auswählen",
  languages: { en: "Englisch", ro: "Rumänisch" },
  minRead: "{n} Min. Lesezeit",
  published: "Veröffentlicht",
  read: "Ganzen Artikel lesen",
  opensInNewTab: "(öffnet in einem neuen Tab)",
  profile: "Markenprofil",
  palette: "Markenfarben",
  voice: "Stimme und Ton",
  topics: "Kernthemen",
  audience: "Zielgruppe",
  keyword: "Beispiel-Keyword",
  whyKeyword: "Warum dieses Keyword?",
  question: "Die Frage der Leser",
  readingTime: "Lesezeit",
  minutes: "{n} Min.",
  tables: "Tabellen",
  faqs: "FAQs",
  examples: {
    "image-studio": {
      type: "Preisratgeber",
      imageAlt: "Brautpaar küsst sich, während die Gäste nach der Trauung feiern",
      tones: ["Redaktionell", "Persönlich"],
      topics: ["Fotografie", "Film", "Toskana"],
      audience: "Paare, die eine Hochzeit in Italien planen",
      why: "Paare, die „cost“ (Kosten) eingeben, vergleichen bereits Angebote. Image Studio zeigt an zwei Beispielhochzeiten, wie Dauer, Anreise und Teamgröße ein Angebot verändern.",
      checks: ["Paket im Detail", "Zwei Beispielhochzeiten", "Angebotsvergleich", "FAQs"],
    },
    alexamedia: {
      type: "Startratgeber",
      imageAlt: "Ladeninhaberin testet neben gepackten Paketen eine Bestellung am Handy",
      tones: ["Praktisch", "Direkt"],
      topics: ["Onlineshops", "WooCommerce", "Shopify"],
      audience: "Rumänische Unternehmer",
      why: "Dieser rumänische Ausdruck bedeutet „einen Onlineshop erstellen“. Er erreicht Gründer, bevor sie eine Plattform wählen, wenn AlexaMedia ihnen beim Vergleich von WooCommerce und Shopify helfen kann.",
      checks: ["Schritte zum Start", "Plattformvergleich", "Kostenfaktoren", "FAQs"],
    },
    "pyrexx-ai": {
      type: "Einrichtungsratgeber",
      imageAlt: "Patientin spricht mit einer Empfangsmitarbeiterin in einer Zahnarztpraxis",
      tones: ["Klar", "Technisch"],
      topics: ["KI-Empfang", "Anrufweiterleitung", "Terminbuchung"],
      audience: "Praxismanager in Zahnarztpraxen",
      why: "„Dental office calls“ (Anrufe in der Zahnarztpraxis) grenzt ein breites KI-Thema auf ein einziges Problem am Empfang ein. Pyrexx AI zeigt Praxismanagern, wie sie verpasste Anrufe abdecken und Termine buchen.",
      checks: ["Möglichkeiten der Abdeckung", "Anleitung zur Einrichtung", "Fragen an Anbieter", "FAQs"],
    },
  },
};

const ro: ArticleShowcaseCopy = {
  kicker: "Publicat cu RepGet",
  title: "Scris cu vocea dumneavoastră.",
  titleAccent: "Creat pentru căutare.",
  intro: [
    "Descoperiți un articol publicat și vedeți cum răspunde brandul la o întrebare a clienților săi.",
    "Descoperiți două articole publicate și vedeți cum răspunde fiecare brand la o întrebare a clienților săi.",
    "Descoperiți trei articole publicate și vedeți cum răspunde fiecare brand la o întrebare a clienților săi.",
  ],
  choose: "Alegeți un brand",
  languages: { en: "Engleză", ro: "Română" },
  minRead: "{n} min de citit",
  published: "Publicat",
  read: "Citiți articolul complet",
  opensInNewTab: "(se deschide într-o filă nouă)",
  profile: "Profilul brandului",
  palette: "Paleta brandului",
  voice: "Voce și ton",
  topics: "Subiecte principale",
  audience: "Public",
  keyword: "Exemplu de cuvânt cheie",
  whyKeyword: "De ce acest cuvânt cheie?",
  question: "Întrebarea cititorului",
  readingTime: "Timp de citire",
  minutes: "{n} min",
  tables: "Tabele",
  faqs: "Întrebări",
  examples: {
    "image-studio": {
      type: "Ghid de prețuri",
      imageAlt: "Miri care se sărută în timp ce invitații sărbătoresc la ieșirea de la ceremonie",
      tones: ["Editorial", "Personal"],
      topics: ["Fotografie", "Film", "Toscana"],
      audience: "Cupluri care planifică o nuntă în Italia",
      why: "Cuplurile care scriu „cost” compară deja ofertele. Image Studio folosește două nunți ca exemplu pentru a arăta cum durata, deplasarea și mărimea echipei schimbă o ofertă.",
      checks: ["Ce include pachetul", "Două nunți ca exemplu", "Compararea ofertelor", "Întrebări frecvente"],
    },
    alexamedia: {
      type: "Ghid de lansare",
      imageAlt: "Proprietară de magazin care testează o comandă pe telefon lângă colete pregătite",
      tones: ["Practic", "Direct"],
      topics: ["Magazine online", "WooCommerce", "Shopify"],
      audience: "Antreprenori români",
      why: "Expresia ajunge la antreprenori înainte să aleagă o platformă, atunci când AlexaMedia îi poate ajuta să compare WooCommerce și Shopify.",
      checks: ["Pașii lansării", "Compararea platformelor", "Factori de cost", "Întrebări frecvente"],
    },
    "pyrexx-ai": {
      type: "Ghid de configurare",
      imageAlt: "Pacientă care vorbește cu o recepționeră într-un cabinet stomatologic",
      tones: ["Clar", "Tehnic"],
      topics: ["Recepție cu AI", "Direcționarea apelurilor", "Programări"],
      audience: "Manageri de cabinete stomatologice",
      why: "„Dental office calls” (apeluri la cabinetul stomatologic) restrânge un subiect larg despre AI la o singură problemă a recepției. Pyrexx AI le arată managerilor cum să acopere apelurile pierdute și să facă programări.",
      checks: ["Opțiuni de acoperire", "Instrucțiuni de configurare", "Întrebări pentru furnizor", "Întrebări frecvente"],
    },
  },
};

const COPY: Record<Locale, ArticleShowcaseCopy> = { en, es, fr, it, de, ro };

export function articleShowcaseCopy(locale: Locale): ArticleShowcaseCopy {
  return COPY[locale] ?? en;
}
