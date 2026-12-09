import type { Locale } from "@/lib/i18n/config";

/**
 * The homepage hero and the platform ribbon under it (client's design,
 * 2026-11-03: `rgx-hero` and `rgx-channel-ribbon`), in every language.
 *
 * English is the design's own wording (the owner asked for the design's
 * texts on 2026-11-04); above the field it is the step-34 headline of
 * 2026-12-08 (repget-step-34-graphite-backlink.html, ticket point 5), with
 * "Meet RepGet." after the ribbon. The ribbon's counter shows the real number of things RepGet has
 * made (lib/marketing/content-count.ts), so only its caption is here.
 *
 * Marks: `**words**` bold, `*words*` the accent colour (see _home/text.tsx).
 */
export type HeroCopy = {
  hero: {
    /** The small line above the title (step-34 design, 2026-12-08), shown in capitals by CSS. */
    positioning: string;
    /** The title's two lines (one heading); the second's last word in the accent colour (`*word*`). */
    lineOne: string;
    lineTwo: string;
    /** Under the title (`**bold**` allowed). */
    summary: string;
    websiteLabel: string;
    emailLabel: string;
    /** The examples the field's placeholder types out. */
    websitePlaceholder: string;
    emailPlaceholder: string;
    startTrial: string;
    useEmail: string;
    useWebsite: string;
    invalidWebsite: string;
    invalidEmail: string;
    /** Accessible name of the row under the field. */
    moreWays: string;
    noWebsite: string;
    buildOne: string;
    /**
     * Promises the product keeps. The third was "Results in seconds" while an
     * article can wait for the RepGet team's check (outside review,
     * 2026-11-27); what does take minutes is the site analysis after sign-up.
     */
    benefits: [string, string, string];
    joinGoogle: string;
    seeHow: string;
    /** Under the field, as in the design (repget-icon-motion (10).html): fades as the scroll starts. */
    scrollHint: string;
  };
  /** After the ribbon: "Meet [the gecko and the owl] RepGet." (client, 2026-11-24). */
  meet: {
    eyebrow: string;
    /** The title's first word(s), before the mascots and "RepGet." - short: the title is one line on a phone. */
    meet: string;
  };
  ribbon: {
    label: string;
    /** Under the real count, on one line. */
    counterLabel: string;
  };
};

const en: HeroCopy = {
  hero: {
    positioning: "The all-in-one AI growth platform",
    lineOne: "Grow your online visibility.",
    lineTwo: "Attract more *customers.*",
    summary: "Get discovered on **Google, social media and AI search** with powerful SEO, automated content and quality backlinks.",
    websiteLabel: "Your website address",
    emailLabel: "Your email address",
    websitePlaceholder: "yourwebsite.com",
    emailPlaceholder: "demo@gmail.com",
    startTrial: "Start free trial",
    useEmail: "Use your email instead",
    useWebsite: "Use your website instead",
    invalidWebsite: "Please enter a website address, like yourwebsite.com.",
    invalidEmail: "Please enter a valid email address.",
    moreWays: "More ways to get started",
    noWebsite: "Don't have a website?",
    buildOne: "We'll build one for you",
    benefits: ["Private and secure", "Real human support", "Site analysis in minutes"],
    joinGoogle: "Join with Google",
    seeHow: "See how it works",
    scrollHint: "Scroll to bring the channels together",
  },
  meet: {
    eyebrow: "Your AI growth team, in one place",
    meet: "Meet",
  },
  ribbon: {
    label: "Search, AI and social platforms",
    counterLabel: "Content created with RepGet",
  },
};

const es: HeroCopy = {
  hero: {
    positioning: "La plataforma de crecimiento con IA todo en uno",
    lineOne: "Aumente su visibilidad online.",
    lineTwo: "Atraiga más *clientes.*",
    summary: "Hágase visible en **Google, las redes sociales y la búsqueda con IA** con un SEO potente, contenido automatizado y backlinks de calidad.",
    websiteLabel: "La dirección de su sitio web",
    emailLabel: "Su correo electrónico",
    websitePlaceholder: "susitioweb.com",
    emailPlaceholder: "demo@gmail.com",
    startTrial: "Empezar la prueba gratis",
    useEmail: "Usar su correo en su lugar",
    useWebsite: "Usar su sitio web en su lugar",
    invalidWebsite: "Escriba la dirección de un sitio web, como susitioweb.com.",
    invalidEmail: "Escriba un correo electrónico válido.",
    moreWays: "Otras formas de empezar",
    noWebsite: "¿No tiene sitio web?",
    buildOne: "Le creamos uno",
    benefits: ["Privado y seguro", "Soporte humano real", "Análisis del sitio en minutos"],
    joinGoogle: "Entrar con Google",
    seeHow: "Vea cómo funciona",
    scrollHint: "Desplácese para reunir los canales",
  },
  meet: {
    eyebrow: "Su equipo de crecimiento con IA, en un solo lugar",
    meet: "Conozca a",
  },
  ribbon: {
    label: "Plataformas de búsqueda, IA y redes",
    counterLabel: "Contenido creado con RepGet",
  },
};

const fr: HeroCopy = {
  hero: {
    positioning: "La plateforme de croissance IA tout-en-un",
    lineOne: "Développez votre visibilité en ligne.",
    lineTwo: "Attirez plus de *clients.*",
    summary: "Soyez trouvé sur **Google, les réseaux sociaux et la recherche IA** grâce à un SEO puissant, du contenu automatisé et des backlinks de qualité.",
    websiteLabel: "L’adresse de votre site",
    emailLabel: "Votre adresse e-mail",
    websitePlaceholder: "votresite.com",
    emailPlaceholder: "demo@gmail.com",
    startTrial: "Commencer l’essai gratuit",
    useEmail: "Utiliser votre e-mail à la place",
    useWebsite: "Utiliser votre site à la place",
    invalidWebsite: "Saisissez l’adresse d’un site, par exemple votresite.com.",
    invalidEmail: "Saisissez une adresse e-mail valide.",
    moreWays: "Autres façons de commencer",
    noWebsite: "Pas encore de site ?",
    buildOne: "Nous vous en créons un",
    benefits: ["Privé et sécurisé", "Une vraie assistance humaine", "Analyse du site en quelques minutes"],
    joinGoogle: "Continuer avec Google",
    seeHow: "Voir comment ça marche",
    scrollHint: "Faites défiler pour réunir les canaux",
  },
  meet: {
    eyebrow: "Votre équipe de croissance IA, en un seul endroit",
    meet: "Découvrez",
  },
  ribbon: {
    label: "Plateformes de recherche, d’IA et de réseaux",
    counterLabel: "Contenus créés avec RepGet",
  },
};

const it: HeroCopy = {
  hero: {
    positioning: "La piattaforma di crescita con IA tutto in uno",
    lineOne: "Aumenti la Sua visibilità online.",
    lineTwo: "Attiri più *clienti.*",
    summary: "Si faccia trovare su **Google, sui social e nella ricerca con IA** con una SEO efficace, contenuti automatizzati e backlink di qualità.",
    websiteLabel: "L’indirizzo del Suo sito",
    emailLabel: "Il Suo indirizzo email",
    websitePlaceholder: "ilsuosito.com",
    emailPlaceholder: "demo@gmail.com",
    startTrial: "Inizi la prova gratuita",
    useEmail: "Usi l’email al suo posto",
    useWebsite: "Usi il sito al suo posto",
    invalidWebsite: "Inserisca l’indirizzo di un sito, ad esempio ilsuosito.com.",
    invalidEmail: "Inserisca un indirizzo email valido.",
    moreWays: "Altri modi per iniziare",
    noWebsite: "Non ha un sito web?",
    buildOne: "Glielo creiamo noi",
    benefits: ["Privato e sicuro", "Assistenza umana reale", "Analisi del sito in pochi minuti"],
    joinGoogle: "Entri con Google",
    seeHow: "Scopra come funziona",
    scrollHint: "Scorra per riunire i canali",
  },
  meet: {
    eyebrow: "Il Suo team di crescita con IA, in un unico posto",
    meet: "Scopra",
  },
  ribbon: {
    label: "Piattaforme di ricerca, IA e social",
    counterLabel: "Contenuti creati con RepGet",
  },
};

const de: HeroCopy = {
  hero: {
    positioning: "Die All-in-one-KI-Wachstumsplattform",
    lineOne: "Steigern Sie Ihre Online-Sichtbarkeit.",
    lineTwo: "Gewinnen Sie mehr *Kunden.*",
    summary: "Werden Sie auf **Google, in sozialen Medien und in der KI-Suche** gefunden – mit starkem SEO, automatisierten Inhalten und hochwertigen Backlinks.",
    websiteLabel: "Ihre Website-Adresse",
    emailLabel: "Ihre E-Mail-Adresse",
    websitePlaceholder: "ihrewebsite.de",
    emailPlaceholder: "demo@gmail.com",
    startTrial: "Kostenlos testen",
    useEmail: "Stattdessen E-Mail verwenden",
    useWebsite: "Stattdessen Website verwenden",
    invalidWebsite: "Bitte geben Sie eine Website-Adresse ein, z. B. ihrewebsite.de.",
    invalidEmail: "Bitte geben Sie eine gültige E-Mail-Adresse ein.",
    moreWays: "Weitere Möglichkeiten zum Start",
    noWebsite: "Keine Website?",
    buildOne: "Wir erstellen Ihnen eine",
    benefits: ["Privat und sicher", "Echter persönlicher Support", "Website-Analyse in wenigen Minuten"],
    joinGoogle: "Mit Google anmelden",
    seeHow: "So funktioniert es",
    scrollHint: "Scrollen Sie, um die Kanäle zusammenzuführen",
  },
  meet: {
    eyebrow: "Ihr KI-Wachstumsteam an einem Ort",
    meet: "Das ist",
  },
  ribbon: {
    label: "Such-, KI- und Social-Media-Plattformen",
    counterLabel: "Mit RepGet erstellte Inhalte",
  },
};

const ro: HeroCopy = {
  hero: {
    // Daniel's Romanian title (repget-romania-hero-preview.html, 2026-12-03) is the step-34 title already;
    // his words, speaking to the reader as "tu". The line above it and the summary are the step-34 texts.
    positioning: "Platforma all-in-one de creștere cu AI",
    lineOne: "Crește-ți vizibilitatea online.",
    lineTwo: "Atrage mai mulți *clienți.*",
    summary: "Fii descoperit pe **Google, rețelele sociale și în căutarea AI** cu SEO puternic, conținut automatizat și backlinkuri de calitate.",
    websiteLabel: "Adresa site-ului tău",
    emailLabel: "Adresa ta de e-mail",
    websitePlaceholder: "siteultau.ro",
    emailPlaceholder: "demo@gmail.com",
    startTrial: "Începe gratuit",
    useEmail: "Continuă cu e-mail",
    useWebsite: "Continuă cu adresa site-ului",
    invalidWebsite: "Introdu adresa unui site, de exemplu siteultau.ro.",
    invalidEmail: "Introdu o adresă de e-mail validă.",
    moreWays: "Alte moduri de a începe",
    noWebsite: "Nu ai încă un site?",
    buildOne: "Îți construim noi unul",
    benefits: ["Date protejate și în siguranță", "Suport oferit de oameni reali", "Analiza site-ului în câteva minute"],
    joinGoogle: "Continuă cu Google",
    seeHow: "Vezi cum funcționează",
    scrollHint: "Descoperă cum funcționează RepGet",
  },
  meet: {
    eyebrow: "Echipa dumneavoastră de creștere cu AI, într-un singur loc",
    meet: "Iată",
  },
  ribbon: {
    label: "Platforme de căutare, AI și social media",
    counterLabel: "Conținut creat cu RepGet",
  },
};

const COPY: Record<Locale, HeroCopy> = { en, es, fr, it, de, ro };

export function heroCopy(locale: Locale): HeroCopy {
  return COPY[locale] ?? en;
}
