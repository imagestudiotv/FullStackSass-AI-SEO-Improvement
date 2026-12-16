import type { Locale } from "@/lib/i18n/config";

/** Business Rankings' words (16 Dec 2026 ticket; components/network/rankings-page.tsx). The join button is the menu's. */
export type RankingsCopy = {
  title: string;
  subtitle: string;
  periodLabel: string;
  month: string;
  all: string;
  /** What "Trending" covers: its select, and where the period is named. */
  week: string;
  days30: string;
  tabsLabel: string;
  top: string;
  trending: string;
  /** Before the period: "THE REPGET SELECTION / THIS MONTH" (drawn in capitals). */
  kicker: string;
  heroTitle: string;
  heroBody: string;
  /** With fewer than 3 ranked businesses the hero does not say "leading members". */
  heroFew: string;
  reputation: string;
  boardTop: string;
  boardTrending: string;
  /** How each list is made, in one line under its heading. */
  rules: { month: string; all: string; week: string; days30: string };
  /** After the line: who has a position, and where the website listings stand. */
  positions: string;
  viewProfile: string;
  showMore: string;
  empty: { month: string; all: string; week: string; days30: string };
  emptyBody: string;
  emptyCta: string;
};

export const RANKINGS_COPY: Record<Locale, RankingsCopy> = {
  en: {
    title: "Business Rankings",
    subtitle: "Recognition earned. Visibility deserved.",
    periodLabel: "Ranking period",
    month: "This month",
    all: "All time",
    week: "Last 7 days",
    days30: "Last 30 days",
    tabsLabel: "Rankings",
    top: "Top contributors",
    trending: "Trending",
    kicker: "The RepGet selection",
    heroTitle: "Businesses worth discovering.",
    heroBody: "The leading members of our business community.",
    heroFew: "The first Network businesses to earn Reputation in this period.",
    reputation: "{points} Reputation",
    boardTop: "Top contributors leaderboard",
    boardTrending: "Trending leaderboard",
    rules: {
      month: "Reputation earned since the 1st of this month.",
      all: "All the Reputation earned since joining the Network.",
      week: "Trending: the Network businesses that earned the most Reputation in the last 7 days.",
      days30: "Trending: the Network businesses that earned the most Reputation in the last 30 days.",
    },
    positions: "Positions are for Network businesses; website listings follow below.",
    viewProfile: "View profile",
    showMore: "Show more",
    empty: { month: "No Network business has earned Reputation yet this month.", all: "No Network business has earned Reputation yet.", week: "No Network business earned Reputation in the last 7 days.", days30: "No Network business earned Reputation in the last 30 days." },
    emptyBody: "Members earn Reputation by taking part, for example with a first post, upvotes from others and helpful comments.",
    emptyCta: "Open the community feed",
  },
  es: {
    title: "Clasificación de empresas",
    subtitle: "Reconocimiento ganado. Visibilidad merecida.",
    periodLabel: "Periodo de la clasificación",
    month: "Este mes",
    all: "Desde siempre",
    week: "Últimos 7 días",
    days30: "Últimos 30 días",
    tabsLabel: "Clasificaciones",
    top: "Principales colaboradores",
    trending: "Tendencias",
    kicker: "La selección de RepGet",
    heroTitle: "Empresas que vale la pena descubrir.",
    heroBody: "Los miembros más destacados de nuestra comunidad empresarial.",
    heroFew: "Las primeras empresas de la Red en ganar Reputación en este periodo.",
    reputation: "{points} de Reputación",
    boardTop: "Clasificación de principales colaboradores",
    boardTrending: "Clasificación de tendencias",
    rules: {
      month: "Reputación ganada desde el día 1 de este mes.",
      all: "Toda la Reputación ganada desde la entrada en la Red.",
      week: "Tendencias: las empresas de la Red que más Reputación han ganado en los últimos 7 días.",
      days30: "Tendencias: las empresas de la Red que más Reputación han ganado en los últimos 30 días.",
    },
    positions: "Los puestos son para las empresas de la Red; los sitios web aparecen después.",
    viewProfile: "Ver perfil",
    showMore: "Mostrar más",
    empty: { month: "Ninguna empresa de la Red ha ganado Reputación todavía este mes.", all: "Ninguna empresa de la Red ha ganado Reputación todavía.", week: "Ninguna empresa de la Red ha ganado Reputación en los últimos 7 días.", days30: "Ninguna empresa de la Red ha ganado Reputación en los últimos 30 días." },
    emptyBody: "Los miembros ganan Reputación participando, por ejemplo con su primera publicación, los votos de otros y comentarios útiles.",
    emptyCta: "Abrir el inicio de la comunidad",
  },
  fr: {
    title: "Classement des entreprises",
    subtitle: "Une reconnaissance gagnée. Une visibilité méritée.",
    periodLabel: "Période du classement",
    month: "Ce mois-ci",
    all: "Depuis le début",
    week: "7 derniers jours",
    days30: "30 derniers jours",
    tabsLabel: "Classements",
    top: "Meilleurs contributeurs",
    trending: "Tendances",
    kicker: "La sélection RepGet",
    heroTitle: "Des entreprises à découvrir.",
    heroBody: "Les membres en tête de notre communauté d'entreprises.",
    heroFew: "Les premières entreprises du Réseau à gagner de la Réputation sur cette période.",
    reputation: "{points} de Réputation",
    boardTop: "Classement des meilleurs contributeurs",
    boardTrending: "Classement des tendances",
    rules: {
      month: "Réputation gagnée depuis le 1er de ce mois.",
      all: "Toute la Réputation gagnée depuis l'arrivée dans le Réseau.",
      week: "Tendances : les entreprises du Réseau qui ont gagné le plus de Réputation ces 7 derniers jours.",
      days30: "Tendances : les entreprises du Réseau qui ont gagné le plus de Réputation ces 30 derniers jours.",
    },
    positions: "Les places sont réservées aux entreprises du Réseau ; les sites web suivent en dessous.",
    viewProfile: "Voir le profil",
    showMore: "Afficher plus",
    empty: { month: "Aucune entreprise du Réseau n'a encore gagné de Réputation ce mois-ci.", all: "Aucune entreprise du Réseau n'a encore gagné de Réputation.", week: "Aucune entreprise du Réseau n'a gagné de Réputation ces 7 derniers jours.", days30: "Aucune entreprise du Réseau n'a gagné de Réputation ces 30 derniers jours." },
    emptyBody: "Les membres gagnent de la Réputation en participant, par exemple avec une première publication, les votes des autres et des commentaires utiles.",
    emptyCta: "Ouvrir le fil de la communauté",
  },
  it: {
    title: "Classifica delle aziende",
    subtitle: "Riconoscimento guadagnato. Visibilità meritata.",
    periodLabel: "Periodo della classifica",
    month: "Questo mese",
    all: "Di sempre",
    week: "Ultimi 7 giorni",
    days30: "Ultimi 30 giorni",
    tabsLabel: "Classifiche",
    top: "Migliori contributori",
    trending: "Di tendenza",
    kicker: "La selezione di RepGet",
    heroTitle: "Aziende che vale la pena scoprire.",
    heroBody: "I membri più attivi della nostra community di aziende.",
    heroFew: "Le prime aziende del Network a guadagnare Reputazione in questo periodo.",
    reputation: "{points} di Reputazione",
    boardTop: "Classifica dei migliori contributori",
    boardTrending: "Classifica di tendenza",
    rules: {
      month: "Reputazione guadagnata dal 1° di questo mese.",
      all: "Tutta la Reputazione guadagnata dall'ingresso nel Network.",
      week: "Di tendenza: le aziende del Network che hanno guadagnato più Reputazione negli ultimi 7 giorni.",
      days30: "Di tendenza: le aziende del Network che hanno guadagnato più Reputazione negli ultimi 30 giorni.",
    },
    positions: "Le posizioni sono per le aziende del Network; i siti web seguono sotto.",
    viewProfile: "Vedi il profilo",
    showMore: "Mostra altre",
    empty: { month: "Nessuna azienda del Network ha ancora guadagnato Reputazione questo mese.", all: "Nessuna azienda del Network ha ancora guadagnato Reputazione.", week: "Nessuna azienda del Network ha guadagnato Reputazione negli ultimi 7 giorni.", days30: "Nessuna azienda del Network ha guadagnato Reputazione negli ultimi 30 giorni." },
    emptyBody: "I membri guadagnano Reputazione partecipando, per esempio con il primo post, i voti degli altri e commenti utili.",
    emptyCta: "Apri il feed della community",
  },
  de: {
    title: "Unternehmens-Rangliste",
    subtitle: "Verdiente Anerkennung. Verdiente Sichtbarkeit.",
    periodLabel: "Zeitraum der Rangliste",
    month: "Dieser Monat",
    all: "Gesamt",
    week: "Letzte 7 Tage",
    days30: "Letzte 30 Tage",
    tabsLabel: "Ranglisten",
    top: "Aktivste Mitglieder",
    trending: "Im Trend",
    kicker: "Die RepGet-Auswahl",
    heroTitle: "Unternehmen, die sich lohnen.",
    heroBody: "Die führenden Mitglieder unserer Unternehmens-Community.",
    heroFew: "Die ersten Unternehmen im Netzwerk mit Reputation in diesem Zeitraum.",
    reputation: "{points} Reputation",
    boardTop: "Rangliste der aktivsten Mitglieder",
    boardTrending: "Trend-Rangliste",
    rules: {
      month: "Reputation, die seit dem 1. dieses Monats verdient wurde.",
      all: "Die gesamte Reputation seit dem Beitritt zum Netzwerk.",
      week: "Im Trend: die Unternehmen im Netzwerk mit der meisten verdienten Reputation der letzten 7 Tage.",
      days30: "Im Trend: die Unternehmen im Netzwerk mit der meisten verdienten Reputation der letzten 30 Tage.",
    },
    positions: "Plätze gibt es für Unternehmen im Netzwerk; Websites folgen darunter.",
    viewProfile: "Profil ansehen",
    showMore: "Mehr anzeigen",
    empty: { month: "Diesen Monat hat noch kein Unternehmen im Netzwerk Reputation verdient.", all: "Noch kein Unternehmen im Netzwerk hat Reputation verdient.", week: "In den letzten 7 Tagen hat kein Unternehmen im Netzwerk Reputation verdient.", days30: "In den letzten 30 Tagen hat kein Unternehmen im Netzwerk Reputation verdient." },
    emptyBody: "Mitglieder verdienen Reputation durch Mitmachen, zum Beispiel mit einem ersten Beitrag, Upvotes von anderen und hilfreichen Kommentaren.",
    emptyCta: "Community-Feed öffnen",
  },
  ro: {
    title: "Clasamentul afacerilor",
    subtitle: "Recunoaștere câștigată. Vizibilitate meritată.",
    periodLabel: "Perioada clasamentului",
    month: "Luna aceasta",
    all: "Dintotdeauna",
    week: "Ultimele 7 zile",
    days30: "Ultimele 30 de zile",
    tabsLabel: "Clasamente",
    top: "Cei mai activi membri",
    trending: "În tendințe",
    kicker: "Selecția RepGet",
    heroTitle: "Afaceri care merită descoperite.",
    heroBody: "Membrii de top ai comunității noastre de afaceri.",
    heroFew: "Primele afaceri din Rețea care au câștigat Reputație în această perioadă.",
    reputation: "{points} Reputație",
    boardTop: "Clasamentul celor mai activi membri",
    boardTrending: "Clasamentul tendințelor",
    rules: {
      month: "Reputația câștigată de la data de 1 a acestei luni.",
      all: "Toată Reputația câștigată de la intrarea în Rețea.",
      week: "În tendințe: afacerile din Rețea care au câștigat cea mai multă Reputație în ultimele 7 zile.",
      days30: "În tendințe: afacerile din Rețea care au câștigat cea mai multă Reputație în ultimele 30 de zile.",
    },
    positions: "Pozițiile sunt pentru afacerile din Rețea; site-urile web urmează mai jos.",
    viewProfile: "Vedeți profilul",
    showMore: "Afișați mai multe",
    empty: { month: "Nicio afacere din Rețea nu a câștigat încă Reputație luna aceasta.", all: "Nicio afacere din Rețea nu a câștigat încă Reputație.", week: "Nicio afacere din Rețea nu a câștigat Reputație în ultimele 7 zile.", days30: "Nicio afacere din Rețea nu a câștigat Reputație în ultimele 30 de zile." },
    emptyBody: "Membrii câștigă Reputație participând, de exemplu cu prima postare, voturile celorlalți și comentarii utile.",
    emptyCta: "Deschideți fluxul comunității",
  },
};
