import type { Locale } from "@/lib/i18n/config";

/**
 * The homepage hero and the platform ribbon under it (client's design,
 * 2026-11-03: `rgx-hero` and `rgx-channel-ribbon`), in every language.
 *
 * English is the design's own wording (the owner asked for the design's
 * texts on 2026-11-04); above the field it is the headline and the
 * sentence of 2026-12-16 (homepage-hero.html), with "Meet RepGet." after the
 * ribbon. The ribbon's counter shows the real number of things RepGet has
 * made (lib/marketing/content-count.ts), so only its caption is here.
 */
export type HeroCopy = {
  hero: {
    /** The small line above the title (step-34 design, 2026-12-08), shown in capitals by CSS. */
    positioning: string;
    /**
     * The title (one heading), read in this order:
     * "{lead} / Google, {social} {and} [the name that changes]" (_home/sections/hero-title.tsx).
     * `ai` is what a screen reader and a search engine read in place of the
     * changing name, so the heading is always one whole sentence.
     */
    title: { lead: string; social: string; and: string; ai: string };
    /** Under the title: each {name} is a link, with its words in `summaryLinks`. */
    summary: string;
    /** The summary's last sentence, kept on one line. */
    summaryEnd: string;
    summaryLinks: { aiVisibility: string; keywords: string; seoContent: string; socialPosts: string; backlinks: string };
    websiteLabel: string;
    emailLabel: string;
    /** The examples the field's placeholder types out. */
    websitePlaceholder: string;
    emailPlaceholder: string;
    startTrial: string;
    useEmail: string;
    useWebsite: string;
    invalidWebsite: string;
    /** A social profile or share link (vm.tiktok.com) instead of a website. */
    socialWebsite: string;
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
    title: { lead: "Get discovered on", social: "social media", and: "and", ai: "AI search" },
    summary: "Track your {aiVisibility}, discover {keywords}, automate {seoContent}, create {socialPosts} and build {backlinks}.",
    summaryEnd: "All from one platform.",
    summaryLinks: {
      aiVisibility: "AI visibility",
      keywords: "valuable keywords",
      seoContent: "SEO content",
      socialPosts: "social posts",
      backlinks: "quality backlinks",
    },
    websiteLabel: "Your website address",
    emailLabel: "Your email address",
    websitePlaceholder: "yourwebsite.com",
    emailPlaceholder: "demo@gmail.com",
    startTrial: "Start free trial",
    useEmail: "Use your email instead",
    useWebsite: "Use your website instead",
    invalidWebsite: "Please enter a website address, like yourwebsite.com.",
    socialWebsite: "That is a link to another platform. Please enter your own website, like yourwebsite.com.",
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
    title: { lead: "Hágase visible en", social: "redes sociales", and: "y", ai: "búsqueda con IA" },
    summary: "Mida su {aiVisibility}, descubra {keywords}, automatice su {seoContent}, cree {socialPosts} y consiga {backlinks}.",
    summaryEnd: "Todo en una plataforma.",
    summaryLinks: {
      aiVisibility: "visibilidad en IA",
      keywords: "palabras clave valiosas",
      seoContent: "contenido SEO",
      socialPosts: "publicaciones para redes",
      backlinks: "backlinks de calidad",
    },
    websiteLabel: "La dirección de su sitio web",
    emailLabel: "Su correo electrónico",
    websitePlaceholder: "susitioweb.com",
    emailPlaceholder: "demo@gmail.com",
    startTrial: "Empezar la prueba gratis",
    useEmail: "Usar su correo en su lugar",
    useWebsite: "Usar su sitio web en su lugar",
    invalidWebsite: "Escriba la dirección de un sitio web, como susitioweb.com.",
    socialWebsite: "Ese enlace es de otra plataforma. Escriba la dirección de su propio sitio web, como susitioweb.com.",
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
    title: { lead: "Soyez visible sur", social: "les réseaux sociaux", and: "et", ai: "la recherche IA" },
    summary: "Suivez votre {aiVisibility}, trouvez des {keywords}, automatisez votre {seoContent}, créez des {socialPosts} et obtenez des {backlinks}.",
    summaryEnd: "Tout sur une seule plateforme.",
    summaryLinks: {
      aiVisibility: "visibilité IA",
      keywords: "mots-clés porteurs",
      seoContent: "contenu SEO",
      socialPosts: "posts sociaux",
      backlinks: "backlinks de qualité",
    },
    websiteLabel: "L’adresse de votre site",
    emailLabel: "Votre adresse e-mail",
    websitePlaceholder: "votresite.com",
    emailPlaceholder: "demo@gmail.com",
    startTrial: "Commencer l’essai gratuit",
    useEmail: "Utiliser votre e-mail à la place",
    useWebsite: "Utiliser votre site à la place",
    invalidWebsite: "Saisissez l’adresse d’un site, par exemple votresite.com.",
    socialWebsite: "Ce lien mène à une autre plateforme. Saisissez l’adresse de votre propre site, par exemple votresite.com.",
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
    title: { lead: "Si faccia trovare su", social: "social media", and: "e", ai: "ricerca con IA" },
    summary: "Monitori la Sua {aiVisibility}, scopra {keywords}, automatizzi i {seoContent}, crei {socialPosts} e ottenga {backlinks}.",
    summaryEnd: "Tutto in un’unica piattaforma.",
    summaryLinks: {
      aiVisibility: "visibilità IA",
      keywords: "parole chiave di valore",
      seoContent: "contenuti SEO",
      socialPosts: "post social",
      backlinks: "backlink di qualità",
    },
    websiteLabel: "L’indirizzo del Suo sito",
    emailLabel: "Il Suo indirizzo email",
    websitePlaceholder: "ilsuosito.com",
    emailPlaceholder: "demo@gmail.com",
    startTrial: "Inizi la prova gratuita",
    useEmail: "Usi l’email al suo posto",
    useWebsite: "Usi il sito al suo posto",
    invalidWebsite: "Inserisca l’indirizzo di un sito, ad esempio ilsuosito.com.",
    socialWebsite: "Questo link porta a un’altra piattaforma. Inserisca l’indirizzo del Suo sito, ad esempio ilsuosito.com.",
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
    title: { lead: "Werden Sie sichtbar auf", social: "Social Media", and: "und", ai: "in der KI-Suche" },
    summary: "{aiVisibility} messen, {keywords} finden, {seoContent} automatisieren, {socialPosts} erstellen und {backlinks} aufbauen.",
    summaryEnd: "Alles auf einer Plattform.",
    summaryLinks: {
      aiVisibility: "KI-Sichtbarkeit",
      keywords: "wertvolle Keywords",
      seoContent: "SEO-Inhalte",
      socialPosts: "Social-Media-Beiträge",
      backlinks: "hochwertige Backlinks",
    },
    websiteLabel: "Ihre Website-Adresse",
    emailLabel: "Ihre E-Mail-Adresse",
    websitePlaceholder: "ihrewebsite.de",
    emailPlaceholder: "demo@gmail.com",
    startTrial: "Kostenlos testen",
    useEmail: "Stattdessen E-Mail verwenden",
    useWebsite: "Stattdessen Website verwenden",
    invalidWebsite: "Bitte geben Sie eine Website-Adresse ein, z. B. ihrewebsite.de.",
    socialWebsite: "Dieser Link führt zu einer anderen Plattform. Bitte geben Sie Ihre eigene Website ein, z. B. ihrewebsite.de.",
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
    // Speaks to the reader as "tu", as in the client's Romanian hero (repget-romania-hero-preview.html, 2026-12-03).
    positioning: "Platforma all-in-one de creștere cu AI",
    title: { lead: "Fii descoperit pe", social: "rețelele sociale", and: "și", ai: "în căutarea AI" },
    summary: "Urmărește-ți {aiVisibility}, descoperă {keywords}, automatizează {seoContent}, creează {socialPosts} și obține {backlinks}.",
    summaryEnd: "Totul pe o singură platformă.",
    summaryLinks: {
      aiVisibility: "vizibilitatea în AI",
      keywords: "cuvinte-cheie valoroase",
      seoContent: "conținutul SEO",
      socialPosts: "postări sociale",
      backlinks: "backlinkuri de calitate",
    },
    websiteLabel: "Adresa site-ului tău",
    emailLabel: "Adresa ta de e-mail",
    websitePlaceholder: "siteultau.ro",
    emailPlaceholder: "demo@gmail.com",
    startTrial: "Începe gratuit",
    useEmail: "Continuă cu e-mail",
    useWebsite: "Continuă cu adresa site-ului",
    invalidWebsite: "Introdu adresa unui site, de exemplu siteultau.ro.",
    socialWebsite: "Acest link duce la o altă platformă. Introdu adresa propriului tău site, de exemplu siteultau.ro.",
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
