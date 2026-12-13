import type { Locale } from "@/lib/i18n/config";

/**
 * The phone's bottom menu bar of the signed-in dashboard (Daniel's design,
 * repget-planned-articles-v3.html `.mobile-nav`, 13 Dec 2026): Home,
 * Network, Articles, Growth, More - in the six app languages, the same
 * words the sidebar uses where it has them (Home, Network).
 *
 * - label: the bar's name for a screen reader.
 * - more:  opens the full menu (the drawer), with every other item and the
 *          header's tools the phone header leaves out (moreAria).
 * - tools: the drawer's row of those tools (feedback, dark mode, notifications).
 */
export type AppNavCopy = {
  label: string;
  home: string;
  network: string;
  articles: string;
  growth: string;
  more: string;
  moreAria: string;
  tools: string;
};

export const APP_NAV_COPY: Record<Locale, AppNavCopy> = {
  en: {
    label: "Quick menu",
    home: "Home",
    network: "Network",
    articles: "Articles",
    growth: "Growth",
    more: "More",
    moreAria: "More: open the full menu",
    tools: "Feedback, dark mode and notifications",
  },
  es: {
    label: "Menú rápido",
    home: "Inicio",
    network: "Red",
    articles: "Artículos",
    growth: "Crecimiento",
    more: "Más",
    moreAria: "Más: abrir el menú completo",
    tools: "Comentarios, modo oscuro y notificaciones",
  },
  fr: {
    label: "Menu rapide",
    home: "Accueil",
    network: "Réseau",
    articles: "Articles",
    growth: "Croissance",
    more: "Plus",
    moreAria: "Plus : ouvrir le menu complet",
    tools: "Avis, mode sombre et notifications",
  },
  it: {
    label: "Menu rapido",
    home: "Home",
    network: "Network",
    articles: "Articoli",
    growth: "Crescita",
    more: "Altro",
    moreAria: "Altro: apri il menu completo",
    tools: "Feedback, modalità scura e notifiche",
  },
  de: {
    label: "Schnellmenü",
    home: "Start",
    network: "Netzwerk",
    articles: "Artikel",
    growth: "Wachstum",
    more: "Mehr",
    moreAria: "Mehr: das vollständige Menü öffnen",
    tools: "Feedback, Dunkelmodus und Benachrichtigungen",
  },
  ro: {
    label: "Meniu rapid",
    home: "Acasă",
    network: "Rețea",
    articles: "Articole",
    growth: "Creștere",
    more: "Mai mult",
    moreAria: "Mai mult: deschideți meniul complet",
    tools: "Feedback, mod întunecat și notificări",
  },
};
