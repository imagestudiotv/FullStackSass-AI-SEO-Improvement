import type { Locale } from "@/lib/i18n/config";

/**
 * The words the 2026-12-08 homepage design (repget-step-34-graphite-backlink.html)
 * added to the public site's frame, in every language: the header's "Start
 * free" and its simpler Features menu, the closing band, the RepGet Support
 * panel and the compact cookie bar.
 *
 * Picked out for the browser by lib/i18n/site-chrome.ts (`frame`), like the
 * rest of the header's words - a client component never imports this file.
 *
 * The English is the design's, word for word. The Features menu's five tools
 * are in the order of lib/marketing/product-tools.ts and
 * components/marketing-mega-menu.tsx FEATURE_TOOLS, which says where each
 * one leads.
 */
export type SiteFrameWords = {
  /** The header's primary button (design: "Start free ↗"). */
  startFree: string;
  featuresMenu: {
    /** Name and one line for each of the five tools, in FEATURE_TOOLS order. */
    tools: { name: string; short: string }[];
    /** RepGet Impact's entry, shown while its pages are open (lib/impact/menu.ts); its name is also the footer's link, and its `body` the card's, which counts the tools. */
    impact: { name: string; short: string; body: string };
    kicker: string;
    title: string;
    body: string;
    /** The card's button and the phone menu's last link, to /features. */
    all: string;
  };
  /** The closing band before the footer (point 21). */
  finalCta: { kicker: string; title: string; body: string; button: string };
  /** The round button at the bottom right and its panel. */
  support: {
    open: string;
    close: string;
    closePanel: string;
    title: string;
    subtitle: string;
    heading: string;
    body: string;
    contact: string;
    copilot: string;
  };
  /**
   * The compact cookie bar's first layer: who sets cookies and why, in one
   * sentence; the privacy policy (linked beside it) has the rest. The
   * question and the answers are lib/i18n/messages.ts `consent`'s.
   */
  cookies: { short: string; shortWithMeta: string; adsShort: string };
};

const en: SiteFrameWords = {
  startFree: "Start free",
  featuresMenu: {
    tools: [
      { name: "SEO articles", short: "From ideas to published content" },
      { name: "Backlinks & authority", short: "Build a stronger reputation" },
      { name: "AI visibility", short: "Understand where AI mentions you" },
      { name: "Social content", short: "Create for every channel" },
      { name: "Website health", short: "See what to improve next" },
    ],
    impact: { name: "Impact Reports", short: "Show what your campaigns achieved", body: "Explore six core tools to grow your online visibility and reach more customers." },
    kicker: "One connected workspace",
    title: "Everything works together.",
    body: "Explore five core tools to grow your online visibility and reach more customers.",
    all: "Explore all features",
  },
  finalCta: {
    kicker: "Start your next chapter",
    title: "Your next customer is looking.",
    body: "Give them more ways to find you. Start building your growth workspace today.",
    button: "Start free",
  },
  support: {
    open: "Open RepGet support",
    close: "Close RepGet support",
    closePanel: "Close support panel",
    title: "RepGet Support",
    subtitle: "We're here to help.",
    heading: "How can we help?",
    body: "Questions about RepGet, your website or your growth plan?",
    contact: "Contact our team",
    copilot: "Try Growth Copilot",
  },
  cookies: {
    short: "We use Google Analytics and Google Ads cookies to measure visits and ads - only if you accept.",
    shortWithMeta: "We use Google Analytics, Google Ads and Meta cookies to measure visits and ads - only if you accept.",
    adsShort: "Google may also use them for the ads on our blog.",
  },
};

const es: SiteFrameWords = {
  startFree: "Empezar gratis",
  featuresMenu: {
    tools: [
      { name: "Artículos SEO", short: "De la idea al contenido publicado" },
      { name: "Backlinks y autoridad", short: "Construya una reputación más sólida" },
      { name: "Visibilidad en IA", short: "Sepa dónde le menciona la IA" },
      { name: "Contenido social", short: "Cree para cada canal" },
      { name: "Salud del sitio web", short: "Vea qué mejorar a continuación" },
    ],
    impact: { name: "Informes de impacto", short: "Muestre lo que lograron sus campañas", body: "Descubra seis herramientas clave para aumentar su visibilidad online y llegar a más clientes." },
    kicker: "Un espacio de trabajo conectado",
    title: "Todo funciona en conjunto.",
    body: "Descubra cinco herramientas clave para aumentar su visibilidad online y llegar a más clientes.",
    all: "Ver todas las funciones",
  },
  finalCta: {
    kicker: "Empiece su próximo capítulo",
    title: "Su próximo cliente le está buscando.",
    body: "Deles más formas de encontrarle. Empiece hoy a construir su espacio de crecimiento.",
    button: "Empezar gratis",
  },
  support: {
    open: "Abrir la ayuda de RepGet",
    close: "Cerrar la ayuda de RepGet",
    closePanel: "Cerrar el panel de ayuda",
    title: "Ayuda de RepGet",
    subtitle: "Estamos aquí para ayudarle.",
    heading: "¿Cómo podemos ayudarle?",
    body: "¿Preguntas sobre RepGet, su sitio web o su plan de crecimiento?",
    contact: "Contactar con el equipo",
    copilot: "Probar Growth Copilot",
  },
  cookies: {
    short: "Usamos cookies de Google Analytics y Google Ads para medir visitas y anuncios, solo si las acepta.",
    shortWithMeta: "Usamos cookies de Google Analytics, Google Ads y Meta para medir visitas y anuncios, solo si las acepta.",
    adsShort: "Google también puede usarlas para los anuncios de nuestro blog.",
  },
};

const fr: SiteFrameWords = {
  startFree: "Commencer gratuitement",
  featuresMenu: {
    tools: [
      { name: "Articles SEO", short: "De l'idée au contenu publié" },
      { name: "Backlinks et autorité", short: "Bâtissez une meilleure réputation" },
      { name: "Visibilité IA", short: "Sachez où l'IA vous mentionne" },
      { name: "Contenu social", short: "Créez pour chaque réseau" },
      { name: "Santé du site", short: "Voyez quoi améliorer ensuite" },
    ],
    impact: { name: "Rapports d'impact", short: "Montrez ce que vos campagnes ont accompli", body: "Découvrez six outils essentiels pour développer votre visibilité en ligne et toucher plus de clients." },
    kicker: "Un espace de travail connecté",
    title: "Tout fonctionne ensemble.",
    body: "Découvrez cinq outils essentiels pour développer votre visibilité en ligne et toucher plus de clients.",
    all: "Voir toutes les fonctionnalités",
  },
  finalCta: {
    kicker: "Écrivez votre prochain chapitre",
    title: "Votre prochain client vous cherche.",
    body: "Donnez-lui plus de moyens de vous trouver. Créez dès aujourd'hui votre espace de croissance.",
    button: "Commencer gratuitement",
  },
  support: {
    open: "Ouvrir l'aide RepGet",
    close: "Fermer l'aide RepGet",
    closePanel: "Fermer le panneau d'aide",
    title: "Aide RepGet",
    subtitle: "Nous sommes là pour vous aider.",
    heading: "Comment pouvons-nous vous aider ?",
    body: "Des questions sur RepGet, votre site ou votre plan de croissance ?",
    contact: "Contacter notre équipe",
    copilot: "Essayer Growth Copilot",
  },
  cookies: {
    short: "Nous utilisons des cookies Google Analytics et Google Ads pour mesurer les visites et les annonces, seulement si vous acceptez.",
    shortWithMeta: "Nous utilisons des cookies Google Analytics, Google Ads et Meta pour mesurer les visites et les annonces, seulement si vous acceptez.",
    adsShort: "Google peut aussi les utiliser pour les annonces de notre blog.",
  },
};

const it: SiteFrameWords = {
  startFree: "Inizia gratis",
  featuresMenu: {
    tools: [
      { name: "Articoli SEO", short: "Dall'idea al contenuto pubblicato" },
      { name: "Backlink e autorevolezza", short: "Costruisci una reputazione più solida" },
      { name: "Visibilità nell'IA", short: "Scopri dove l'IA ti cita" },
      { name: "Contenuti social", short: "Crea per ogni canale" },
      { name: "Salute del sito", short: "Scopri cosa migliorare ora" },
    ],
    impact: { name: "Report di impatto", short: "Mostra i risultati delle tue campagne", body: "Scopri sei strumenti essenziali per aumentare la tua visibilità online e raggiungere più clienti." },
    kicker: "Un unico spazio di lavoro connesso",
    title: "Tutto funziona insieme.",
    body: "Scopri cinque strumenti essenziali per aumentare la tua visibilità online e raggiungere più clienti.",
    all: "Scopri tutte le funzioni",
  },
  finalCta: {
    kicker: "Inizia il tuo prossimo capitolo",
    title: "Il tuo prossimo cliente ti sta cercando.",
    body: "Dagli più modi per trovarti. Inizia oggi a costruire il tuo spazio di crescita.",
    button: "Inizia gratis",
  },
  support: {
    open: "Apri l'assistenza RepGet",
    close: "Chiudi l'assistenza RepGet",
    closePanel: "Chiudi il pannello di assistenza",
    title: "Assistenza RepGet",
    subtitle: "Siamo qui per aiutarti.",
    heading: "Come possiamo aiutarti?",
    body: "Domande su RepGet, sul tuo sito o sul tuo piano di crescita?",
    contact: "Contatta il nostro team",
    copilot: "Prova Growth Copilot",
  },
  cookies: {
    short: "Usiamo cookie di Google Analytics e Google Ads per misurare visite e annunci, solo se accetti.",
    shortWithMeta: "Usiamo cookie di Google Analytics, Google Ads e Meta per misurare visite e annunci, solo se accetti.",
    adsShort: "Google può usarli anche per gli annunci del nostro blog.",
  },
};

const de: SiteFrameWords = {
  startFree: "Kostenlos starten",
  featuresMenu: {
    tools: [
      { name: "SEO-Artikel", short: "Von der Idee zum veröffentlichten Inhalt" },
      { name: "Backlinks & Autorität", short: "Einen stärkeren Ruf aufbauen" },
      { name: "KI-Sichtbarkeit", short: "Sehen, wo KI Sie erwähnt" },
      { name: "Social-Content", short: "Für jeden Kanal erstellen" },
      { name: "Website-Zustand", short: "Sehen, was als Nächstes zu verbessern ist" },
    ],
    impact: { name: "Impact-Berichte", short: "Zeigen, was Ihre Kampagnen erreicht haben", body: "Entdecken Sie sechs zentrale Tools, um Ihre Online-Sichtbarkeit zu steigern und mehr Kunden zu erreichen." },
    kicker: "Ein vernetzter Arbeitsbereich",
    title: "Alles arbeitet zusammen.",
    body: "Entdecken Sie fünf zentrale Tools, um Ihre Online-Sichtbarkeit zu steigern und mehr Kunden zu erreichen.",
    all: "Alle Funktionen ansehen",
  },
  finalCta: {
    kicker: "Starten Sie Ihr nächstes Kapitel",
    title: "Ihr nächster Kunde sucht Sie schon.",
    body: "Geben Sie ihm mehr Wege, Sie zu finden. Bauen Sie noch heute Ihren Wachstums-Arbeitsbereich auf.",
    button: "Kostenlos starten",
  },
  support: {
    open: "RepGet-Hilfe öffnen",
    close: "RepGet-Hilfe schließen",
    closePanel: "Hilfebereich schließen",
    title: "RepGet-Hilfe",
    subtitle: "Wir sind für Sie da.",
    heading: "Wie können wir helfen?",
    body: "Fragen zu RepGet, Ihrer Website oder Ihrem Wachstumsplan?",
    contact: "Unser Team kontaktieren",
    copilot: "Growth Copilot ausprobieren",
  },
  cookies: {
    short: "Wir verwenden Cookies von Google Analytics und Google Ads, um Besuche und Anzeigen zu messen – nur wenn Sie zustimmen.",
    shortWithMeta: "Wir verwenden Cookies von Google Analytics, Google Ads und Meta, um Besuche und Anzeigen zu messen – nur wenn Sie zustimmen.",
    adsShort: "Google kann sie auch für die Anzeigen in unserem Blog nutzen.",
  },
};

const ro: SiteFrameWords = {
  startFree: "Începeți gratuit",
  featuresMenu: {
    tools: [
      { name: "Articole SEO", short: "De la idee la conținut publicat" },
      { name: "Backlinkuri și autoritate", short: "Construiți o reputație mai puternică" },
      { name: "Vizibilitate în AI", short: "Aflați unde vă menționează AI" },
      { name: "Conținut social", short: "Creați pentru fiecare canal" },
      { name: "Sănătatea site-ului", short: "Vedeți ce să îmbunătățiți în continuare" },
    ],
    impact: { name: "Rapoarte de impact", short: "Arătați ce au realizat campaniile", body: "Descoperiți șase instrumente esențiale pentru a vă crește vizibilitatea online și a ajunge la mai mulți clienți." },
    kicker: "Un spațiu de lucru conectat",
    title: "Totul funcționează împreună.",
    body: "Descoperiți cinci instrumente esențiale pentru a vă crește vizibilitatea online și a ajunge la mai mulți clienți.",
    all: "Vedeți toate funcțiile",
  },
  finalCta: {
    kicker: "Începeți următorul capitol",
    title: "Următorul dvs. client vă caută.",
    body: "Oferiți-i mai multe moduri de a vă găsi. Începeți chiar azi să vă construiți spațiul de creștere.",
    button: "Începeți gratuit",
  },
  support: {
    open: "Deschideți asistența RepGet",
    close: "Închideți asistența RepGet",
    closePanel: "Închideți panoul de asistență",
    title: "Asistență RepGet",
    subtitle: "Suntem aici să vă ajutăm.",
    heading: "Cum vă putem ajuta?",
    body: "Întrebări despre RepGet, site-ul dvs. sau planul de creștere?",
    contact: "Contactați echipa noastră",
    copilot: "Încercați Growth Copilot",
  },
  cookies: {
    short: "Folosim cookie-uri Google Analytics și Google Ads pentru a măsura vizitele și reclamele, doar dacă acceptați.",
    shortWithMeta: "Folosim cookie-uri Google Analytics, Google Ads și Meta pentru a măsura vizitele și reclamele, doar dacă acceptați.",
    adsShort: "Google le poate folosi și pentru reclamele de pe blogul nostru.",
  },
};

const WORDS: Record<Locale, SiteFrameWords> = { en, es, fr, it, de, ro };

export function siteFrameWords(locale: Locale): SiteFrameWords {
  return WORDS[locale];
}
