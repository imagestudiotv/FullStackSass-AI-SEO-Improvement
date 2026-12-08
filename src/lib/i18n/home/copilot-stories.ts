import type { Locale } from "@/lib/i18n/config";

/**
 * Two step-34 homepage sections (client, 2026-12-08,
 * repget-step-34-graphite-backlink.html), in every language:
 *
 *  - the Growth Copilot band ("Not another dashboard. Your next move."), whose
 *    chat is the real guest Copilot (lib/i18n/guest-copilot.ts has its words);
 *  - "Growth worth documenting.", the two customer stories. Image Studio's
 *    figures and note are NOT here: they are edited in Admin -> Success
 *    stories -> Image Studio (lib/success-stories/image-studio-read.ts).
 *
 * English is the design's wording. Names (RepGet, Growth Copilot, Image
 * Studio, Dumitru Culiuc) stay as they are in every language.
 */
export type CopilotStoriesCopy = {
  band: {
    kicker: string;
    /** The title's two lines. */
    titleLead: string;
    titleRest: string;
    body: string;
    unlock: string;
    tryLive: string;
    /** Under the buttons. */
    note: string;
    /** Read after "Try the live tool" by a screen reader. */
    opensInNewTab: string;
  };
  stories: {
    eyebrow: string;
    title: string;
    sub: string;
    allStories: string;
    studio: { tag: string; title: string; body: string; cta: string; logoAlt: string };
    dumitru: { tag: string; title: string; body: string; cta: string };
  };
};

const en: CopilotStoriesCopy = {
  band: {
    kicker: "Your AI growth assistant",
    titleLead: "Not another dashboard.",
    titleRest: "Your next move.",
    body: "Ask what to fix, what to publish or where to grow next. Growth Copilot connects your strategy to the work that matters.",
    unlock: "Unlock full access",
    tryLive: "Try the live tool",
    note: "3 guest questions a day, here or on the live tool.",
    opensInNewTab: "(opens in a new tab)",
  },
  stories: {
    eyebrow: "Real businesses",
    title: "Growth worth documenting.",
    sub: "Actual customer stories, with context and measurable starting points.",
    allStories: "All success stories",
    studio: {
      tag: "Customer case study · Italy",
      title: "Building visibility beyond a creative portfolio.",
      body: "Follow Image Studio's published starting benchmarks, researched topics and publishing progress.",
      cta: "Read the case study",
      logoAlt: "Image Studio logo",
    },
    dumitru: {
      tag: "Website launch · Creative",
      title: "From a new website to a platform for creative work.",
      body: "A personal website built with RepGet, with a plan to publish about film, creativity and entrepreneurship.",
      cta: "Read the launch story",
    },
  },
};

const es: CopilotStoriesCopy = {
  band: {
    kicker: "Su asistente de crecimiento con IA",
    titleLead: "No es otro panel más.",
    titleRest: "Es su próximo paso.",
    body: "Pregunte qué corregir, qué publicar o dónde crecer a continuación. Growth Copilot conecta su estrategia con el trabajo que importa.",
    unlock: "Desbloquear el acceso completo",
    tryLive: "Probar la herramienta",
    note: "3 preguntas de invitado al día, aquí o en la herramienta.",
    opensInNewTab: "(se abre en una pestaña nueva)",
  },
  stories: {
    eyebrow: "Negocios reales",
    title: "Un crecimiento que vale la pena documentar.",
    sub: "Historias reales de clientes, con contexto y puntos de partida medibles.",
    allStories: "Todas las historias de éxito",
    studio: {
      tag: "Caso de cliente · Italia",
      title: "Visibilidad más allá de un portafolio creativo.",
      body: "Siga los datos de partida publicados de Image Studio, los temas investigados y el avance de sus publicaciones.",
      cta: "Leer el caso",
      logoAlt: "Logotipo de Image Studio",
    },
    dumitru: {
      tag: "Lanzamiento de sitio web · Creativo",
      title: "De un sitio web nuevo a una plataforma para el trabajo creativo.",
      body: "Un sitio web personal creado con RepGet, con un plan para publicar sobre cine, creatividad y emprendimiento.",
      cta: "Leer la historia del lanzamiento",
    },
  },
};

const fr: CopilotStoriesCopy = {
  band: {
    kicker: "Votre assistant de croissance IA",
    titleLead: "Pas un tableau de bord de plus.",
    titleRest: "Votre prochaine étape.",
    body: "Demandez quoi corriger, quoi publier ou où grandir ensuite. Growth Copilot relie votre stratégie au travail qui compte.",
    unlock: "Débloquer l’accès complet",
    tryLive: "Essayer l’outil",
    note: "3 questions invité par jour, ici ou dans l’outil.",
    opensInNewTab: "(s’ouvre dans un nouvel onglet)",
  },
  stories: {
    eyebrow: "De vraies entreprises",
    title: "Une croissance qui mérite d’être documentée.",
    sub: "De vraies histoires de clients, avec leur contexte et des points de départ mesurables.",
    allStories: "Toutes les réussites",
    studio: {
      tag: "Étude de cas client · Italie",
      title: "Gagner en visibilité au-delà d’un portfolio créatif.",
      body: "Suivez les repères de départ publiés d’Image Studio, les sujets étudiés et l’avancée de ses publications.",
      cta: "Lire l’étude de cas",
      logoAlt: "Logo d’Image Studio",
    },
    dumitru: {
      tag: "Lancement de site · Création",
      title: "D’un nouveau site à une plateforme pour le travail créatif.",
      body: "Un site personnel créé avec RepGet, avec un plan de publication sur le cinéma, la créativité et l’entrepreneuriat.",
      cta: "Lire l’histoire du lancement",
    },
  },
};

const it: CopilotStoriesCopy = {
  band: {
    kicker: "Il Suo assistente di crescita con IA",
    titleLead: "Non l’ennesima dashboard.",
    titleRest: "La Sua prossima mossa.",
    body: "Chieda cosa sistemare, cosa pubblicare o dove crescere. Growth Copilot collega la Sua strategia al lavoro che conta.",
    unlock: "Sblocchi l’accesso completo",
    tryLive: "Provi lo strumento",
    note: "3 domande ospite al giorno, qui o nello strumento.",
    opensInNewTab: "(si apre in una nuova scheda)",
  },
  stories: {
    eyebrow: "Aziende reali",
    title: "Una crescita da documentare.",
    sub: "Storie reali di clienti, con contesto e punti di partenza misurabili.",
    allStories: "Tutte le storie di successo",
    studio: {
      tag: "Caso cliente · Italia",
      title: "Visibilità oltre il portfolio creativo.",
      body: "Segua i dati di partenza pubblicati da Image Studio, i temi analizzati e l’avanzamento delle pubblicazioni.",
      cta: "Legga il caso",
      logoAlt: "Logo di Image Studio",
    },
    dumitru: {
      tag: "Lancio del sito · Creatività",
      title: "Da un nuovo sito a una piattaforma per il lavoro creativo.",
      body: "Un sito personale realizzato con RepGet, con un piano per pubblicare su cinema, creatività e imprenditoria.",
      cta: "Legga la storia del lancio",
    },
  },
};

const de: CopilotStoriesCopy = {
  band: {
    kicker: "Ihr KI-Wachstumsassistent",
    titleLead: "Kein weiteres Dashboard.",
    titleRest: "Ihr nächster Schritt.",
    body: "Fragen Sie, was Sie verbessern, was Sie veröffentlichen oder wo Sie als Nächstes wachsen sollten. Growth Copilot verbindet Ihre Strategie mit der Arbeit, die zählt.",
    unlock: "Vollen Zugang freischalten",
    tryLive: "Das Tool ausprobieren",
    note: "3 Gastfragen pro Tag, hier oder im Tool.",
    opensInNewTab: "(öffnet in einem neuen Tab)",
  },
  stories: {
    eyebrow: "Echte Unternehmen",
    title: "Wachstum, das sich zu dokumentieren lohnt.",
    sub: "Echte Kundengeschichten, mit Kontext und messbaren Ausgangspunkten.",
    allStories: "Alle Erfolgsgeschichten",
    studio: {
      tag: "Kunden-Fallstudie · Italien",
      title: "Sichtbarkeit über ein kreatives Portfolio hinaus.",
      body: "Verfolgen Sie die veröffentlichten Ausgangswerte von Image Studio, die recherchierten Themen und den Fortschritt der Veröffentlichungen.",
      cta: "Fallstudie lesen",
      logoAlt: "Logo von Image Studio",
    },
    dumitru: {
      tag: "Website-Start · Kreativ",
      title: "Von einer neuen Website zu einer Plattform für kreative Arbeit.",
      body: "Eine persönliche Website, mit RepGet erstellt, mit einem Plan für Beiträge über Film, Kreativität und Unternehmertum.",
      cta: "Die Geschichte zum Start lesen",
    },
  },
};

const ro: CopilotStoriesCopy = {
  band: {
    kicker: "Asistentul tău AI de creștere",
    titleLead: "Nu încă un dashboard.",
    titleRest: "Următorul tău pas.",
    body: "Întreabă ce să repari, ce să publici sau unde să crești mai departe. Growth Copilot leagă strategia ta de munca ce contează.",
    unlock: "Deblochează accesul complet",
    tryLive: "Încearcă instrumentul",
    note: "3 întrebări pentru vizitatori pe zi, aici sau în instrument.",
    opensInNewTab: "(se deschide într-o filă nouă)",
  },
  stories: {
    eyebrow: "Afaceri reale",
    title: "O creștere care merită documentată.",
    sub: "Povești reale ale clienților, cu context și puncte de plecare măsurabile.",
    allStories: "Toate poveștile de succes",
    studio: {
      tag: "Studiu de caz · Italia",
      title: "Vizibilitate dincolo de un portofoliu creativ.",
      body: "Urmărește reperele de pornire publicate de Image Studio, subiectele cercetate și progresul publicărilor.",
      cta: "Citește studiul de caz",
      logoAlt: "Logoul Image Studio",
    },
    dumitru: {
      tag: "Lansare de site · Creativ",
      title: "De la un site nou la o platformă pentru munca creativă.",
      body: "Un site personal construit cu RepGet, cu un plan de publicare despre film, creativitate și antreprenoriat.",
      cta: "Citește povestea lansării",
    },
  },
};

const COPY: Record<Locale, CopilotStoriesCopy> = { en, es, fr, it, de, ro };

export function copilotStoriesCopy(locale: Locale): CopilotStoriesCopy {
  return COPY[locale] ?? COPY.en;
}
