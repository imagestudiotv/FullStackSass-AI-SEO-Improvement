import type { ResultScope, SearchScope } from "@/lib/club/network-search-rules";
import type { OpenToKey, OpportunityCategory } from "@/lib/club/post-kinds";
import { LOCALES, type Locale } from "@/lib/i18n/config";
import { intlTag } from "@/lib/i18n/format";

import { DEC17_FEED_COPY } from "./dec17-network-feed";
import { DEC17_OPPORTUNITIES_COPY } from "./dec17-network-opportunities";

/**
 * Search Network's words (16 Dec 2026 ticket; components/network/search-page.tsx
 * and search-box.tsx). `intents` and `categories` name the stored keys in
 * the words of the post window and of Business Opportunities; a search for
 * one of them finds what carries it (lib/club/network-search.ts).
 */

/** A counted phrase; Romanian has a third form (2-19). */
export type Counted = { one: string; few: string; other: string };

export type NetworkSearchCopy = {
  eyebrow: string;
  title: string;
  subtitle: string;
  panelLabel: string;
  placeholder: string;
  inputLabel: string;
  clear: string;
  submit: string;
  tabsLabel: string;
  tabs: Record<SearchScope, string>;
  /** Read after a tab's number. */
  matches: string;
  filters: { country: string; anyCountry: string; industry: string; anyIndustry: string; intent: string; anyIntent: string; category: string; anyCategory: string; author: string; anyAuthor: string; format: string; anyFormat: string; clear: string };
  formats: { post: string; intro: string; launch: string };
  intents: Record<OpenToKey, string>;
  categories: Record<OpportunityCategory, string>;
  /** The small labels on a result. */
  tags: { intro: string; launch: string; growth: string; poll: string; service: string };
  suggestionsLabel: string;
  suggestions: [string, string, string, string];
  explore: string;
  items: Counted;
  results: Counted;
  /** After the number and its word: "12 results for “photo”". */
  forQuery: string;
  viewAll: string;
  /** What "View all" opens, for a screen reader. */
  viewAllOf: string;
  showMore: string;
  profileOf: string;
  actions: { profile: string; respond: string; post: string; story: string; poll: string; service: string; save: string; saved: string };
  empty: { title: string; body: string; bodyFiltered: string; clear: string };
  slow: { title: string; body: string };
  failed: { title: string; body: string; retry: string };
};

export type ScopeCopy = Record<ResultScope, string>;

/** "1 result", "3 results": the phrase for this number, its {count} still to be filled. */
export function counted(words: Counted, count: number, locale: Locale): string {
  const rule = new Intl.PluralRules(intlTag(locale)).select(count);
  return rule === "one" ? words.one : rule === "few" ? words.few : words.other;
}

const COPY: Record<Locale, Omit<NetworkSearchCopy, "intents" | "categories">> = {
  en: {
    eyebrow: "RepGet Network",
    title: "Search Network",
    subtitle: "Find the right business, explore what they offer, or discover conversations and opportunities across the Network.",
    panelLabel: "Search the Network",
    placeholder: "Search businesses, posts and more...",
    inputLabel: "Search the entire Network",
    clear: "Clear search",
    submit: "Search",
    tabsLabel: "Search result type",
    tabs: { all: "All", businesses: "Businesses", posts: "Posts", opportunities: "Opportunities", growth: "Growth stories", polls: "Polls", services: "Products & services" },
    matches: "matches: {count}",
    filters: {
      country: "Country",
      anyCountry: "All countries",
      industry: "Industry",
      anyIndustry: "All industries",
      intent: "Business intention",
      anyIntent: "Any intention",
      category: "Category",
      anyCategory: "All categories",
      author: "Author",
      anyAuthor: "All businesses",
      format: "Content type",
      anyFormat: "All post formats",
      clear: "Clear filters",
    },
    formats: { post: "Regular & media posts", intro: "Business introductions", launch: "Product announcements" },
    tags: { intro: "Business introduction", launch: "Product announcement", growth: "Growth story", poll: "Poll", service: "Product / service" },
    suggestionsLabel: "Try searching",
    suggestions: ["Photography", "SEO", "Partnerships", "Growth"],
    explore: "Explore the Network",
    items: { one: "{count} item available", few: "{count} items available", other: "{count} items available" },
    results: { one: "{count} result", few: "{count} results", other: "{count} results" },
    forQuery: "for “{query}”",
    viewAll: "View all",
    viewAllOf: "View all: {group}",
    showMore: "Show more",
    profileOf: "View {name} profile",
    actions: { profile: "View profile", respond: "View & respond", post: "View post", story: "View story", poll: "View poll", service: "View in profile", save: "Save opportunity", saved: "Remove saved opportunity" },
    empty: {
      title: "No matching results",
      body: "Try a different name or keyword. You can search all content or choose a specific category.",
      bodyFiltered: "Try a different name, keyword or remove your filters. You can search all content or choose a specific category.",
      clear: "Clear search & filters",
    },
    slow: { title: "Too many searches at once", body: "Please wait a minute and search again." },
    failed: { title: "Search is not available right now", body: "Nothing is lost. Please try again in a moment.", retry: "Try again" },
  },
  es: {
    eyebrow: "Red RepGet",
    title: "Buscar en la Red",
    subtitle: "Encuentre la empresa adecuada, vea lo que ofrece o descubra conversaciones y oportunidades en toda la Red.",
    panelLabel: "Buscar en la Red",
    placeholder: "Busque empresas, publicaciones y más...",
    inputLabel: "Buscar en toda la Red",
    clear: "Borrar la búsqueda",
    submit: "Buscar",
    tabsLabel: "Tipo de resultado",
    tabs: { all: "Todo", businesses: "Empresas", posts: "Publicaciones", opportunities: "Oportunidades", growth: "Historias de crecimiento", polls: "Encuestas", services: "Productos y servicios" },
    matches: "coincidencias: {count}",
    filters: {
      country: "País",
      anyCountry: "Todos los países",
      industry: "Sector",
      anyIndustry: "Todos los sectores",
      intent: "Interés de la empresa",
      anyIntent: "Cualquier interés",
      category: "Categoría",
      anyCategory: "Todas las categorías",
      author: "Autor",
      anyAuthor: "Todas las empresas",
      format: "Tipo de contenido",
      anyFormat: "Todos los formatos",
      clear: "Quitar filtros",
    },
    formats: { post: "Publicaciones normales y multimedia", intro: "Presentaciones de empresas", launch: "Anuncios de productos" },
    tags: { intro: "Presentación de empresa", launch: "Anuncio de producto", growth: "Historia de crecimiento", poll: "Encuesta", service: "Producto / servicio" },
    suggestionsLabel: "Pruebe a buscar",
    suggestions: ["Fotografía", "SEO", "Alianzas", "Crecimiento"],
    explore: "Explore la Red",
    items: { one: "{count} elemento disponible", few: "{count} elementos disponibles", other: "{count} elementos disponibles" },
    results: { one: "{count} resultado", few: "{count} resultados", other: "{count} resultados" },
    forQuery: "para «{query}»",
    viewAll: "Ver todo",
    viewAllOf: "Ver todo: {group}",
    showMore: "Mostrar más",
    profileOf: "Ver el perfil de {name}",
    actions: { profile: "Ver perfil", respond: "Ver y responder", post: "Ver publicación", story: "Ver historia", poll: "Ver encuesta", service: "Ver en el perfil", save: "Guardar oportunidad", saved: "Quitar de guardados" },
    empty: {
      title: "No hay resultados",
      body: "Pruebe con otro nombre o palabra clave. Puede buscar en todo el contenido o elegir una categoría concreta.",
      bodyFiltered: "Pruebe con otro nombre o palabra clave, o quite los filtros. Puede buscar en todo el contenido o elegir una categoría concreta.",
      clear: "Borrar búsqueda y filtros",
    },
    slow: { title: "Demasiadas búsquedas a la vez", body: "Espere un minuto y vuelva a buscar." },
    failed: { title: "La búsqueda no está disponible ahora", body: "No se ha perdido nada. Inténtelo de nuevo en un momento.", retry: "Reintentar" },
  },
  fr: {
    eyebrow: "Réseau RepGet",
    title: "Rechercher dans le Réseau",
    subtitle: "Trouvez la bonne entreprise, voyez ce qu'elle propose ou découvrez les conversations et les opportunités de tout le Réseau.",
    panelLabel: "Rechercher dans le Réseau",
    placeholder: "Entreprises, publications et plus...",
    inputLabel: "Rechercher dans tout le Réseau",
    clear: "Effacer la recherche",
    submit: "Rechercher",
    tabsLabel: "Type de résultat",
    tabs: { all: "Tout", businesses: "Entreprises", posts: "Publications", opportunities: "Opportunités", growth: "Histoires de croissance", polls: "Sondages", services: "Produits et services" },
    matches: "correspondances : {count}",
    filters: {
      country: "Pays",
      anyCountry: "Tous les pays",
      industry: "Secteur",
      anyIndustry: "Tous les secteurs",
      intent: "Intention de l'entreprise",
      anyIntent: "Toutes les intentions",
      category: "Catégorie",
      anyCategory: "Toutes les catégories",
      author: "Auteur",
      anyAuthor: "Toutes les entreprises",
      format: "Type de contenu",
      anyFormat: "Tous les formats",
      clear: "Effacer les filtres",
    },
    formats: { post: "Publications classiques et médias", intro: "Présentations d'entreprises", launch: "Annonces de produits" },
    tags: { intro: "Présentation d'entreprise", launch: "Annonce de produit", growth: "Histoire de croissance", poll: "Sondage", service: "Produit / service" },
    suggestionsLabel: "Essayez",
    suggestions: ["Photographie", "SEO", "Partenariats", "Croissance"],
    explore: "Explorez le Réseau",
    items: { one: "{count} élément disponible", few: "{count} éléments disponibles", other: "{count} éléments disponibles" },
    results: { one: "{count} résultat", few: "{count} résultats", other: "{count} résultats" },
    forQuery: "pour « {query} »",
    viewAll: "Tout voir",
    viewAllOf: "Tout voir : {group}",
    showMore: "Afficher plus",
    profileOf: "Voir le profil de {name}",
    actions: { profile: "Voir le profil", respond: "Voir et répondre", post: "Voir la publication", story: "Voir l'histoire", poll: "Voir le sondage", service: "Voir dans le profil", save: "Enregistrer l'opportunité", saved: "Retirer des enregistrements" },
    empty: {
      title: "Aucun résultat",
      body: "Essayez un autre nom ou mot-clé. Vous pouvez chercher dans tout le contenu ou choisir une catégorie précise.",
      bodyFiltered: "Essayez un autre nom ou mot-clé, ou retirez vos filtres. Vous pouvez chercher dans tout le contenu ou choisir une catégorie précise.",
      clear: "Effacer la recherche et les filtres",
    },
    slow: { title: "Trop de recherches à la fois", body: "Patientez une minute, puis relancez la recherche." },
    failed: { title: "La recherche est indisponible pour le moment", body: "Rien n'est perdu. Veuillez réessayer dans un instant.", retry: "Réessayer" },
  },
  it: {
    eyebrow: "Network RepGet",
    title: "Cerca nel Network",
    subtitle: "Trovi l'azienda giusta, veda che cosa offre o scopra conversazioni e opportunità in tutto il Network.",
    panelLabel: "Cerca nel Network",
    placeholder: "Cerchi aziende, post e altro...",
    inputLabel: "Cerca in tutto il Network",
    clear: "Cancella la ricerca",
    submit: "Cerca",
    tabsLabel: "Tipo di risultato",
    tabs: { all: "Tutto", businesses: "Aziende", posts: "Post", opportunities: "Opportunità", growth: "Storie di crescita", polls: "Sondaggi", services: "Prodotti e servizi" },
    matches: "corrispondenze: {count}",
    filters: {
      country: "Paese",
      anyCountry: "Tutti i Paesi",
      industry: "Settore",
      anyIndustry: "Tutti i settori",
      intent: "Interesse dell'azienda",
      anyIntent: "Qualsiasi interesse",
      category: "Categoria",
      anyCategory: "Tutte le categorie",
      author: "Autore",
      anyAuthor: "Tutte le aziende",
      format: "Tipo di contenuto",
      anyFormat: "Tutti i formati",
      clear: "Rimuovi i filtri",
    },
    formats: { post: "Post normali e multimediali", intro: "Presentazioni di aziende", launch: "Annunci di prodotti" },
    tags: { intro: "Presentazione aziendale", launch: "Annuncio di prodotto", growth: "Storia di crescita", poll: "Sondaggio", service: "Prodotto / servizio" },
    suggestionsLabel: "Provi a cercare",
    suggestions: ["Fotografia", "SEO", "Partnership", "Crescita"],
    explore: "Esplori il Network",
    items: { one: "{count} elemento disponibile", few: "{count} elementi disponibili", other: "{count} elementi disponibili" },
    results: { one: "{count} risultato", few: "{count} risultati", other: "{count} risultati" },
    forQuery: "per “{query}”",
    viewAll: "Vedi tutto",
    viewAllOf: "Vedi tutto: {group}",
    showMore: "Mostra altri",
    profileOf: "Vedi il profilo di {name}",
    actions: { profile: "Vedi il profilo", respond: "Vedi e rispondi", post: "Vedi il post", story: "Vedi la storia", poll: "Vedi il sondaggio", service: "Vedi nel profilo", save: "Salva l'opportunità", saved: "Rimuovi dai salvati" },
    empty: {
      title: "Nessun risultato",
      body: "Provi con un altro nome o un'altra parola. Può cercare in tutti i contenuti o scegliere una categoria precisa.",
      bodyFiltered: "Provi con un altro nome o un'altra parola, oppure rimuova i filtri. Può cercare in tutti i contenuti o scegliere una categoria precisa.",
      clear: "Cancella ricerca e filtri",
    },
    slow: { title: "Troppe ricerche insieme", body: "Attenda un minuto e cerchi di nuovo." },
    failed: { title: "La ricerca non è disponibile in questo momento", body: "Non è andato perso nulla. Riprovi tra un momento.", retry: "Riprova" },
  },
  de: {
    eyebrow: "RepGet-Netzwerk",
    title: "Netzwerk durchsuchen",
    subtitle: "Finden Sie das passende Unternehmen, sehen Sie sein Angebot oder entdecken Sie Gespräche und Chancen im ganzen Netzwerk.",
    panelLabel: "Das Netzwerk durchsuchen",
    placeholder: "Unternehmen, Beiträge und mehr suchen...",
    inputLabel: "Das gesamte Netzwerk durchsuchen",
    clear: "Suche löschen",
    submit: "Suchen",
    tabsLabel: "Art der Ergebnisse",
    tabs: { all: "Alle", businesses: "Unternehmen", posts: "Beiträge", opportunities: "Chancen", growth: "Wachstumsgeschichten", polls: "Umfragen", services: "Produkte & Leistungen" },
    matches: "Treffer: {count}",
    filters: {
      country: "Land",
      anyCountry: "Alle Länder",
      industry: "Branche",
      anyIndustry: "Alle Branchen",
      intent: "Interesse des Unternehmens",
      anyIntent: "Jedes Interesse",
      category: "Kategorie",
      anyCategory: "Alle Kategorien",
      author: "Autor",
      anyAuthor: "Alle Unternehmen",
      format: "Art des Inhalts",
      anyFormat: "Alle Beitragsarten",
      clear: "Filter löschen",
    },
    formats: { post: "Normale Beiträge und Medien", intro: "Unternehmensvorstellungen", launch: "Produktankündigungen" },
    tags: { intro: "Unternehmensvorstellung", launch: "Produktankündigung", growth: "Wachstumsgeschichte", poll: "Umfrage", service: "Produkt / Leistung" },
    suggestionsLabel: "Suchen Sie zum Beispiel",
    suggestions: ["Fotografie", "SEO", "Partnerschaften", "Wachstum"],
    explore: "Das Netzwerk entdecken",
    items: { one: "{count} Eintrag verfügbar", few: "{count} Einträge verfügbar", other: "{count} Einträge verfügbar" },
    results: { one: "{count} Ergebnis", few: "{count} Ergebnisse", other: "{count} Ergebnisse" },
    forQuery: "für „{query}“",
    viewAll: "Alle ansehen",
    viewAllOf: "Alle ansehen: {group}",
    showMore: "Mehr anzeigen",
    profileOf: "Profil von {name} ansehen",
    actions: { profile: "Profil ansehen", respond: "Ansehen und antworten", post: "Beitrag ansehen", story: "Geschichte ansehen", poll: "Umfrage ansehen", service: "Im Profil ansehen", save: "Chance speichern", saved: "Aus Gespeichertem entfernen" },
    empty: {
      title: "Keine passenden Ergebnisse",
      body: "Versuchen Sie einen anderen Namen oder Suchbegriff. Sie können alle Inhalte durchsuchen oder eine bestimmte Kategorie wählen.",
      bodyFiltered: "Versuchen Sie einen anderen Namen oder Suchbegriff oder entfernen Sie die Filter. Sie können alle Inhalte durchsuchen oder eine bestimmte Kategorie wählen.",
      clear: "Suche und Filter löschen",
    },
    slow: { title: "Zu viele Suchen auf einmal", body: "Bitte warten Sie eine Minute und suchen Sie dann erneut." },
    failed: { title: "Die Suche ist gerade nicht verfügbar", body: "Es ist nichts verloren. Bitte versuchen Sie es gleich noch einmal.", retry: "Erneut versuchen" },
  },
  ro: {
    eyebrow: "Rețeaua RepGet",
    title: "Căutați în Rețea",
    subtitle: "Găsiți afacerea potrivită, vedeți ce oferă sau descoperiți conversații și oportunități din toată Rețeaua.",
    panelLabel: "Căutați în Rețea",
    placeholder: "Căutați afaceri, postări și altele...",
    inputLabel: "Căutați în toată Rețeaua",
    clear: "Ștergeți căutarea",
    submit: "Căutați",
    tabsLabel: "Tipul rezultatelor",
    tabs: { all: "Toate", businesses: "Afaceri", posts: "Postări", opportunities: "Oportunități", growth: "Povești de creștere", polls: "Sondaje", services: "Produse și servicii" },
    matches: "potriviri: {count}",
    filters: {
      country: "Țara",
      anyCountry: "Toate țările",
      industry: "Domeniul",
      anyIndustry: "Toate domeniile",
      intent: "Interesul afacerii",
      anyIntent: "Orice interes",
      category: "Categoria",
      anyCategory: "Toate categoriile",
      author: "Autorul",
      anyAuthor: "Toate afacerile",
      format: "Tipul conținutului",
      anyFormat: "Toate formatele",
      clear: "Ștergeți filtrele",
    },
    formats: { post: "Postări obișnuite și media", intro: "Prezentări de afaceri", launch: "Anunțuri de produse" },
    tags: { intro: "Prezentare de afacere", launch: "Anunț de produs", growth: "Poveste de creștere", poll: "Sondaj", service: "Produs / serviciu" },
    suggestionsLabel: "Încercați să căutați",
    suggestions: ["Fotografie", "SEO", "Parteneriate", "Creștere"],
    explore: "Explorați Rețeaua",
    items: { one: "{count} element disponibil", few: "{count} elemente disponibile", other: "{count} de elemente disponibile" },
    results: { one: "{count} rezultat", few: "{count} rezultate", other: "{count} de rezultate" },
    forQuery: "pentru „{query}”",
    viewAll: "Vedeți toate",
    viewAllOf: "Vedeți toate: {group}",
    showMore: "Afișați mai multe",
    profileOf: "Vedeți profilul {name}",
    actions: { profile: "Vedeți profilul", respond: "Vedeți și răspundeți", post: "Vedeți postarea", story: "Vedeți povestea", poll: "Vedeți sondajul", service: "Vedeți în profil", save: "Salvați oportunitatea", saved: "Eliminați din salvate" },
    empty: {
      title: "Niciun rezultat potrivit",
      body: "Încercați alt nume sau cuvânt. Puteți căuta în tot conținutul sau alege o anumită categorie.",
      bodyFiltered: "Încercați alt nume sau cuvânt ori eliminați filtrele. Puteți căuta în tot conținutul sau alege o anumită categorie.",
      clear: "Ștergeți căutarea și filtrele",
    },
    slow: { title: "Prea multe căutări deodată", body: "Așteptați un minut și căutați din nou." },
    failed: { title: "Căutarea nu este disponibilă acum", body: "Nu s-a pierdut nimic. Încercați din nou peste câteva momente.", retry: "Încercați din nou" },
  },
};

export const NETWORK_SEARCH_COPY = Object.fromEntries(
  LOCALES.map((locale) => [locale, { ...COPY[locale], intents: DEC17_FEED_COPY[locale].openTo, categories: DEC17_OPPORTUNITIES_COPY[locale].categories }]),
) as Record<Locale, NetworkSearchCopy>;
