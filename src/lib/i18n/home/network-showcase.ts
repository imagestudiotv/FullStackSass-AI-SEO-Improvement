import type { Locale } from "@/lib/i18n/config";

/**
 * The homepage's two 3D showcases after "Growth from every direction"
 * (client's step-34 design, 2026-12-08, repget-step-34-graphite-backlink.html,
 * `rg30NetworkShowcases`): RepGet Network and Backlink Exchange, in every
 * language. English is the design's own wording.
 *
 * Backlink Exchange is on every plan, Free included: nothing here may say
 * otherwise.
 */
export type NetworkShowcaseCopy = {
  /** The section's accessible name (it has no heading of its own: each row has its h2). */
  label: string;
  network: {
    kicker: string;
    title: string;
    /** The title's second line, in the accent colour. */
    accent: string;
    body: [string, string];
    link: string;
    /** The drawing, for a screen reader. */
    artLabel: string;
    /** The small caption under the drawing. */
    caption: string;
    /** The dark profile card in the middle of the drawing. */
    profileTop: string;
    profileName: string;
    profileSub: string;
  };
  backlinks: {
    kicker: string;
    title: string;
    accent: string;
    body: [string, string];
    link: string;
    artLabel: string;
    yourSite: string;
    partnerSite: string;
  };
};

const en: NetworkShowcaseCopy = {
  label: "RepGet Network and Backlink Exchange",
  network: {
    kicker: "RepGet Network",
    title: "Get discovered.",
    accent: "Grow together.",
    body: [
      "Give your business a place to be seen. Build a public profile, share what you do and discover businesses, creators and founders in the RepGet community.",
      "Make meaningful connections, explore new opportunities and put your brand in front of people beyond your own website.",
    ],
    link: "Explore the Network",
    artLabel: "Animated 3D business profile surrounded by connected business and creator tiles",
    caption: "Business discovery · Connections",
    profileTop: "RepGet Network",
    profileName: "Your business",
    profileSub: "Public business profile",
  },
  backlinks: {
    kicker: "Backlink Exchange",
    title: "Build authority.",
    accent: "One link at a time.",
    body: [
      "Find relevant websites and discover contextual backlink opportunities through RepGet’s partner network.",
      "Review potential placements and monitor your backlinks in one workspace. Build connections that make sense for your business.",
    ],
    link: "Explore Backlink Exchange",
    artLabel: "Animated sculptural chain linking two website tiles, illustrating contextual backlink exchange",
    yourSite: "Your website",
    partnerSite: "Partner website",
  },
};

const es: NetworkShowcaseCopy = {
  label: "RepGet Network y Backlink Exchange",
  network: {
    kicker: "RepGet Network",
    title: "Hágase visible.",
    accent: "Crezcamos juntos.",
    body: [
      "Dé a su negocio un lugar donde ser visto. Cree un perfil público, comparta lo que hace y descubra negocios, creadores y fundadores de la comunidad RepGet.",
      "Establezca conexiones valiosas, explore nuevas oportunidades y presente su marca a personas más allá de su propio sitio web.",
    ],
    link: "Explorar la Network",
    artLabel: "Perfil de empresa animado en 3D rodeado de fichas conectadas de empresas y creadores",
    caption: "Descubrimiento de empresas · Conexiones",
    profileTop: "RepGet Network",
    profileName: "Su negocio",
    profileSub: "Perfil público de empresa",
  },
  backlinks: {
    kicker: "Backlink Exchange",
    title: "Gane autoridad.",
    accent: "Enlace a enlace.",
    body: [
      "Encuentre sitios web relevantes y descubra oportunidades de backlinks contextuales a través de la red de socios de RepGet.",
      "Revise las posibles colocaciones y supervise sus backlinks en un solo espacio de trabajo. Cree conexiones que tengan sentido para su negocio.",
    ],
    link: "Explorar Backlink Exchange",
    artLabel: "Cadena escultórica animada que une dos fichas de sitios web e ilustra el intercambio de backlinks contextuales",
    yourSite: "Su sitio web",
    partnerSite: "Sitio web socio",
  },
};

const fr: NetworkShowcaseCopy = {
  label: "RepGet Network et Backlink Exchange",
  network: {
    kicker: "RepGet Network",
    title: "Faites-vous découvrir.",
    accent: "Grandissons ensemble.",
    body: [
      "Offrez à votre entreprise un lieu où être vue. Créez un profil public, présentez ce que vous faites et découvrez les entreprises, créateurs et fondateurs de la communauté RepGet.",
      "Nouez des liens utiles, explorez de nouvelles opportunités et présentez votre marque à un public au-delà de votre propre site.",
    ],
    link: "Découvrir le Network",
    artLabel: "Profil d’entreprise animé en 3D entouré de tuiles connectées d’entreprises et de créateurs",
    caption: "Découverte d’entreprises · Connexions",
    profileTop: "RepGet Network",
    profileName: "Votre entreprise",
    profileSub: "Profil public d’entreprise",
  },
  backlinks: {
    kicker: "Backlink Exchange",
    title: "Gagnez en autorité.",
    accent: "Un lien à la fois.",
    body: [
      "Trouvez des sites pertinents et découvrez des opportunités de backlinks contextuels grâce au réseau de partenaires de RepGet.",
      "Examinez les emplacements possibles et suivez vos backlinks dans un seul espace de travail. Créez des liens qui ont du sens pour votre entreprise.",
    ],
    link: "Découvrir Backlink Exchange",
    artLabel: "Chaîne sculpturale animée reliant deux tuiles de sites web, illustrant l’échange de backlinks contextuels",
    yourSite: "Votre site web",
    partnerSite: "Site partenaire",
  },
};

const it: NetworkShowcaseCopy = {
  label: "RepGet Network e Backlink Exchange",
  network: {
    kicker: "RepGet Network",
    title: "Si faccia scoprire.",
    accent: "Cresciamo insieme.",
    body: [
      "Dia alla Sua attività un luogo in cui essere vista. Crei un profilo pubblico, racconti ciò che fa e scopra aziende, creator e fondatori della community RepGet.",
      "Crei connessioni di valore, esplori nuove opportunità e porti il Suo brand davanti a persone oltre il Suo sito web.",
    ],
    link: "Esplori il Network",
    artLabel: "Profilo aziendale animato in 3D circondato da riquadri collegati di aziende e creator",
    caption: "Scoperta di aziende · Connessioni",
    profileTop: "RepGet Network",
    profileName: "La Sua attività",
    profileSub: "Profilo aziendale pubblico",
  },
  backlinks: {
    kicker: "Backlink Exchange",
    title: "Costruisca autorevolezza.",
    accent: "Un link alla volta.",
    body: [
      "Trovi siti web pertinenti e scopra opportunità di backlink contestuali attraverso la rete di partner di RepGet.",
      "Valuti i possibili inserimenti e monitori i Suoi backlink in un unico spazio di lavoro. Crei collegamenti sensati per la Sua attività.",
    ],
    link: "Esplori Backlink Exchange",
    artLabel: "Catena scultorea animata che unisce due riquadri di siti web, a illustrare lo scambio di backlink contestuali",
    yourSite: "Il Suo sito web",
    partnerSite: "Sito partner",
  },
};

const de: NetworkShowcaseCopy = {
  label: "RepGet Network und Backlink Exchange",
  network: {
    kicker: "RepGet Network",
    title: "Werden Sie entdeckt.",
    accent: "Gemeinsam wachsen.",
    body: [
      "Geben Sie Ihrem Unternehmen einen Ort, an dem es gesehen wird. Erstellen Sie ein öffentliches Profil, zeigen Sie, was Sie tun, und entdecken Sie Unternehmen, Creator und Gründer der RepGet-Community.",
      "Knüpfen Sie wertvolle Kontakte, entdecken Sie neue Möglichkeiten und bringen Sie Ihre Marke zu Menschen über Ihre eigene Website hinaus.",
    ],
    link: "Network entdecken",
    artLabel: "Animiertes 3D-Unternehmensprofil, umgeben von verbundenen Kacheln für Unternehmen und Creator",
    caption: "Unternehmen entdecken · Kontakte",
    profileTop: "RepGet Network",
    profileName: "Ihr Unternehmen",
    profileSub: "Öffentliches Unternehmensprofil",
  },
  backlinks: {
    kicker: "Backlink Exchange",
    title: "Autorität aufbauen.",
    accent: "Link für Link.",
    body: [
      "Finden Sie relevante Websites und entdecken Sie kontextbezogene Backlink-Möglichkeiten über das Partnernetzwerk von RepGet.",
      "Prüfen Sie mögliche Platzierungen und behalten Sie Ihre Backlinks in einem Arbeitsbereich im Blick. Knüpfen Sie Verbindungen, die zu Ihrem Unternehmen passen.",
    ],
    link: "Backlink Exchange entdecken",
    artLabel: "Animierte Skulptur einer Kette, die zwei Website-Kacheln verbindet und den Austausch kontextbezogener Backlinks zeigt",
    yourSite: "Ihre Website",
    partnerSite: "Partner-Website",
  },
};

const ro: NetworkShowcaseCopy = {
  label: "RepGet Network și Backlink Exchange",
  network: {
    kicker: "RepGet Network",
    title: "Fii descoperit.",
    accent: "Creștem împreună.",
    body: [
      "Oferă-i afacerii tale un loc în care să fie văzută. Creează un profil public, arată ce faci și descoperă afaceri, creatori și fondatori din comunitatea RepGet.",
      "Creează conexiuni valoroase, explorează noi oportunități și adu-ți brandul în fața oamenilor dincolo de propriul site.",
    ],
    link: "Explorează Network",
    artLabel: "Profil de afacere animat 3D, înconjurat de plăci conectate cu afaceri și creatori",
    caption: "Descoperire de afaceri · Conexiuni",
    profileTop: "RepGet Network",
    profileName: "Afacerea ta",
    profileSub: "Profil public de afacere",
  },
  backlinks: {
    kicker: "Backlink Exchange",
    title: "Construiește autoritate.",
    accent: "Câte un link pe rând.",
    body: [
      "Găsește site-uri relevante și descoperă oportunități de backlinkuri contextuale prin rețeaua de parteneri RepGet.",
      "Analizează plasările posibile și urmărește-ți backlinkurile într-un singur spațiu de lucru. Creează conexiuni care au sens pentru afacerea ta.",
    ],
    link: "Explorează Backlink Exchange",
    artLabel: "Lanț sculptural animat care unește două plăci de site-uri, ilustrând schimbul de backlinkuri contextuale",
    yourSite: "Site-ul tău",
    partnerSite: "Site partener",
  },
};

const COPY: Record<Locale, NetworkShowcaseCopy> = { en, es, fr, it, de, ro };

export function networkShowcaseCopy(locale: Locale): NetworkShowcaseCopy {
  return COPY[locale] ?? en;
}
