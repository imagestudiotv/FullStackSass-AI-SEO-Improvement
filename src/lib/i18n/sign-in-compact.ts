import type { Locale } from "@/lib/i18n/config";

/**
 * The sign-in page's frame and poster (client's design, 2026-12-08,
 * repget-sign-in-compact.html), in every language. The form's own words
 * (heading, buttons, legal line) stay in messages.ts `app.auth`.
 */

export type SignInPosterTile = { kicker: string; title: string; text: string };

export type SignInCompactCopy = {
  /** The link above the form, top left. */
  back: string;
  /** The poster's accessible name. */
  posterLabel: string;
  micro: string;
  index: string;
  /** The headline: its first line, then the second line's start and its orange end. */
  headlineLead: string;
  headlineMiddle: string;
  headlineAccent: string;
  lead: string;
  /** The artwork's accessible name. */
  artLabel: string;
  axis: string;
  tiles: [SignInPosterTile, SignInPosterTile, SignInPosterTile];
  captionSmall: string;
  captionStrong: string;
  footStrong: string;
  footSmall: string;
  footMark: string;
  /** The strip under the form below 900px. */
  stripStrong: string;
  stripSmall: string;
};

const COPY: Record<Locale, SignInCompactCopy> = {
  en: {
    back: "Back to RepGet",
    posterLabel: "RepGet growth philosophy",
    micro: "The RepGet effect",
    index: "Content. Authority. Visibility.",
    headlineLead: "Every move",
    headlineMiddle: "builds",
    headlineAccent: "momentum.",
    lead: "Every article. Every link. Every mention. It all adds up. Pick up where you left off and keep moving forward.",
    artLabel: "Create content, build authority, get discovered",
    axis: "Growth in motion",
    tiles: [
      { kicker: "Content", title: "Create.", text: "Turn ideas into content." },
      { kicker: "Authority", title: "Build.", text: "Make connections count." },
      { kicker: "Visibility", title: "Be found.", text: "Across search, AI and social." },
    ],
    captionSmall: "One move at a time",
    captionStrong: "Keep building what matters.",
    footStrong: "Your next move is waiting.",
    footSmall: "One workspace for everything that grows your website.",
    footMark: "Made to grow",
    stripStrong: "Every move builds momentum.",
    stripSmall: "Make today count.",
  },
  es: {
    back: "Volver a RepGet",
    posterLabel: "La filosofía de crecimiento de RepGet",
    micro: "El efecto RepGet",
    index: "Contenido. Autoridad. Visibilidad.",
    headlineLead: "Cada paso",
    headlineMiddle: "genera",
    headlineAccent: "impulso.",
    lead: "Cada artículo. Cada enlace. Cada mención. Todo suma. Retome donde lo dejó y siga avanzando.",
    artLabel: "Cree contenido, construya autoridad, hágase visible",
    axis: "Crecimiento en marcha",
    tiles: [
      { kicker: "Contenido", title: "Cree.", text: "Convierta ideas en contenido." },
      { kicker: "Autoridad", title: "Construya.", text: "Haga que cada conexión cuente." },
      { kicker: "Visibilidad", title: "Hágase visible.", text: "En buscadores, IA y redes." },
    ],
    captionSmall: "Paso a paso",
    captionStrong: "Siga construyendo lo que importa.",
    footStrong: "Su próximo paso le espera.",
    footSmall: "Un solo espacio para todo lo que hace crecer su sitio web.",
    footMark: "Hecho para crecer",
    stripStrong: "Cada paso genera impulso.",
    stripSmall: "Haga que hoy cuente.",
  },
  fr: {
    back: "Retour à RepGet",
    posterLabel: "La philosophie de croissance de RepGet",
    micro: "L’effet RepGet",
    index: "Contenu. Autorité. Visibilité.",
    headlineLead: "Chaque action",
    headlineMiddle: "crée",
    headlineAccent: "l’élan.",
    lead: "Chaque article. Chaque lien. Chaque mention. Tout compte. Reprenez là où vous vous étiez arrêté et continuez d’avancer.",
    artLabel: "Créez du contenu, bâtissez votre autorité, soyez découvert",
    axis: "La croissance en marche",
    tiles: [
      { kicker: "Contenu", title: "Créez.", text: "Transformez vos idées en contenu." },
      { kicker: "Autorité", title: "Bâtissez.", text: "Faites compter chaque lien." },
      { kicker: "Visibilité", title: "Soyez trouvé.", text: "Recherche, IA et réseaux sociaux." },
    ],
    captionSmall: "Une action à la fois",
    captionStrong: "Continuez à bâtir l’essentiel.",
    footStrong: "Votre prochaine étape vous attend.",
    footSmall: "Un seul espace pour tout ce qui fait grandir votre site.",
    footMark: "Fait pour grandir",
    stripStrong: "Chaque action crée l’élan.",
    stripSmall: "Faites compter aujourd’hui.",
  },
  it: {
    back: "Torna a RepGet",
    posterLabel: "La filosofia di crescita di RepGet",
    micro: "L’effetto RepGet",
    index: "Contenuti. Autorevolezza. Visibilità.",
    headlineLead: "Ogni passo",
    headlineMiddle: "crea",
    headlineAccent: "slancio.",
    lead: "Ogni articolo. Ogni link. Ogni menzione. Tutto conta. Riprenda da dove si era fermato e continui ad andare avanti.",
    artLabel: "Crei contenuti, costruisca autorevolezza, si faccia trovare",
    axis: "Crescita in movimento",
    tiles: [
      { kicker: "Contenuti", title: "Crei.", text: "Trasformi le idee in contenuti." },
      { kicker: "Autorevolezza", title: "Costruisca.", text: "Faccia contare ogni contatto." },
      { kicker: "Visibilità", title: "Si faccia trovare.", text: "Nella ricerca, nell’AI e sui social." },
    ],
    captionSmall: "Un passo alla volta",
    captionStrong: "Continui a costruire ciò che conta.",
    footStrong: "Il Suo prossimo passo La aspetta.",
    footSmall: "Un unico spazio per tutto ciò che fa crescere il Suo sito.",
    footMark: "Fatto per crescere",
    stripStrong: "Ogni passo crea slancio.",
    stripSmall: "Faccia contare la giornata di oggi.",
  },
  de: {
    back: "Zurück zu RepGet",
    posterLabel: "Die Wachstumsphilosophie von RepGet",
    micro: "Der RepGet-Effekt",
    index: "Inhalte. Autorität. Sichtbarkeit.",
    headlineLead: "Jeder Schritt",
    headlineMiddle: "schafft",
    headlineAccent: "Schwung.",
    lead: "Jeder Artikel. Jeder Link. Jede Erwähnung. Alles zählt. Machen Sie dort weiter, wo Sie aufgehört haben, und bleiben Sie in Bewegung.",
    artLabel: "Inhalte erstellen, Autorität aufbauen, gefunden werden",
    axis: "Wachstum in Bewegung",
    tiles: [
      { kicker: "Inhalte", title: "Erstellen.", text: "Aus Ideen werden Inhalte." },
      { kicker: "Autorität", title: "Aufbauen.", text: "Damit Verbindungen zählen." },
      { kicker: "Sichtbarkeit", title: "Gefunden werden.", text: "In Suche, KI und Social Media." },
    ],
    captionSmall: "Schritt für Schritt",
    captionStrong: "Bauen Sie weiter, was zählt.",
    footStrong: "Ihr nächster Schritt wartet.",
    footSmall: "Ein Arbeitsbereich für alles, was Ihre Website wachsen lässt.",
    footMark: "Gemacht zum Wachsen",
    stripStrong: "Jeder Schritt schafft Schwung.",
    stripSmall: "Machen Sie das Beste aus heute.",
  },
  ro: {
    back: "Înapoi la RepGet",
    posterLabel: "Filozofia de creștere RepGet",
    micro: "Efectul RepGet",
    index: "Conținut. Autoritate. Vizibilitate.",
    headlineLead: "Fiecare pas",
    headlineMiddle: "creează",
    headlineAccent: "avânt.",
    lead: "Fiecare articol. Fiecare link. Fiecare mențiune. Totul contează. Continuați de unde ați rămas și mergeți mai departe.",
    artLabel: "Creați conținut, construiți autoritate, fiți descoperit",
    axis: "Creștere în mișcare",
    tiles: [
      { kicker: "Conținut", title: "Creați.", text: "Transformați ideile în conținut." },
      { kicker: "Autoritate", title: "Construiți.", text: "Faceți fiecare conexiune să conteze." },
      { kicker: "Vizibilitate", title: "Fiți găsit.", text: "În căutări, AI și social media." },
    ],
    captionSmall: "Câte un pas pe rând",
    captionStrong: "Construiți în continuare ce contează.",
    footStrong: "Următorul pas vă așteaptă.",
    footSmall: "Un singur spațiu pentru tot ce vă crește site-ul.",
    footMark: "Făcut pentru creștere",
    stripStrong: "Fiecare pas creează avânt.",
    stripSmall: "Faceți ca ziua de azi să conteze.",
  },
};

export function signInCompactCopy(locale: Locale): SignInCompactCopy {
  return COPY[locale] ?? COPY.en;
}
