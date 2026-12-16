import type { Locale } from "@/lib/i18n/config";

/**
 * Meet Businesses and Explore Businesses (16 Dec 2026 ticket): the card that
 * shows one business at a time with its buttons, and the directory's search
 * and filters (also in the feed's "Explore businesses"). Formal address,
 * like the rest of the Network. Placeholders: {name}, {n}, {total}.
 */
export type NetworkMeetCopy = {
  filters: { label: string; all: string; business: string; web: string };
  passport: string;
  listing: string;
  viewProfile: string;
  viewListing: string;
  noDescription: string;
  previous: string;
  next: string;
  skip: string;
  save: string;
  saved: string;
  actions: string;
  keys: string;
  position: string;
  savedNotice: string;
  unsavedNotice: string;
  skipNotice: string;
  empty: string;
  showAll: string;
  showSkipped: string;
  failed: string;
  explore: {
    title: string;
    search: string;
    searchLabel: string;
    searchButton: string;
    feedTitle: string;
    feedText: string;
    viewAll: string;
  };
};

export const NETWORK_MEET_COPY: Record<Locale, NetworkMeetCopy> = {
  en: {
    filters: { label: "Which profiles to show", all: "All profiles", business: "Network businesses", web: "Website listings" },
    passport: "RepGet Network · Business Passport",
    listing: "RepGet Network · Website listing",
    viewProfile: "View profile",
    viewListing: "View listing",
    noDescription: "Discover this business and explore its public profile.",
    previous: "Previous",
    next: "Next",
    skip: "Skip",
    save: "Save",
    saved: "Saved",
    actions: "Actions for this business",
    keys: "Use the left and right arrow keys to move between businesses.",
    position: "{name}, {n} of {total}",
    savedNotice: "{name} saved. You will find it under Saved.",
    unsavedNotice: "{name} removed from Saved.",
    skipNotice: "{name} skipped for this visit.",
    empty: "No matching businesses.",
    showAll: "Show all",
    showSkipped: "Show skipped businesses again",
    failed: "This did not work. Please try again.",
    explore: {
      title: "Explore businesses",
      search: "Search businesses, industries or countries",
      searchLabel: "Search the business directory",
      searchButton: "Search",
      feedTitle: "Discover businesses worth connecting with.",
      feedText: "Explore public profiles, discover their services and make your next business connection.",
      viewAll: "View all businesses",
    },
  },
  es: {
    filters: { label: "Qué perfiles mostrar", all: "Todos los perfiles", business: "Empresas de la Red", web: "Sitios web" },
    passport: "Red RepGet · Pasaporte de empresa",
    listing: "Red RepGet · Ficha de sitio web",
    viewProfile: "Ver perfil",
    viewListing: "Ver ficha",
    noDescription: "Descubra esta empresa y explore su perfil público.",
    previous: "Anterior",
    next: "Siguiente",
    skip: "Omitir",
    save: "Guardar",
    saved: "Guardado",
    actions: "Acciones para esta empresa",
    keys: "Use las flechas izquierda y derecha para pasar de una empresa a otra.",
    position: "{name}, {n} de {total}",
    savedNotice: "{name} se ha guardado. Lo encontrará en Guardados.",
    unsavedNotice: "{name} se ha quitado de Guardados.",
    skipNotice: "{name} omitido durante esta visita.",
    empty: "No hay empresas que coincidan.",
    showAll: "Mostrar todas",
    showSkipped: "Volver a mostrar las omitidas",
    failed: "No ha funcionado. Inténtelo de nuevo.",
    explore: {
      title: "Explorar empresas",
      search: "Busque empresas, sectores o países",
      searchLabel: "Buscar en el directorio de empresas",
      searchButton: "Buscar",
      feedTitle: "Descubra empresas con las que merece la pena conectar.",
      feedText: "Explore perfiles públicos, descubra sus servicios y haga su próximo contacto profesional.",
      viewAll: "Ver todas las empresas",
    },
  },
  fr: {
    filters: { label: "Profils à afficher", all: "Tous les profils", business: "Entreprises du Réseau", web: "Sites web" },
    passport: "Réseau RepGet · Passeport d’entreprise",
    listing: "Réseau RepGet · Fiche de site web",
    viewProfile: "Voir le profil",
    viewListing: "Voir la fiche",
    noDescription: "Découvrez cette entreprise et explorez son profil public.",
    previous: "Précédent",
    next: "Suivant",
    skip: "Passer",
    save: "Enregistrer",
    saved: "Enregistré",
    actions: "Actions pour cette entreprise",
    keys: "Utilisez les flèches gauche et droite pour passer d’une entreprise à l’autre.",
    position: "{name}, {n} sur {total}",
    savedNotice: "{name} est enregistré. Vous le retrouverez dans vos éléments enregistrés.",
    unsavedNotice: "{name} a été retiré de vos éléments enregistrés.",
    skipNotice: "{name} est ignoré pour cette visite.",
    empty: "Aucune entreprise ne correspond.",
    showAll: "Tout afficher",
    showSkipped: "Afficher à nouveau les entreprises ignorées",
    failed: "Cela n’a pas fonctionné. Veuillez réessayer.",
    explore: {
      title: "Explorer les entreprises",
      search: "Recherchez des entreprises, des secteurs ou des pays",
      searchLabel: "Rechercher dans l’annuaire des entreprises",
      searchButton: "Rechercher",
      feedTitle: "Découvrez des entreprises qui méritent d’être rencontrées.",
      feedText: "Explorez les profils publics, découvrez leurs services et nouez votre prochaine relation professionnelle.",
      viewAll: "Voir toutes les entreprises",
    },
  },
  it: {
    filters: { label: "Quali profili mostrare", all: "Tutti i profili", business: "Aziende del Network", web: "Siti web" },
    passport: "Network RepGet · Passaporto aziendale",
    listing: "Network RepGet · Scheda sito web",
    viewProfile: "Vedi il profilo",
    viewListing: "Vedi la scheda",
    noDescription: "Scopra questa azienda ed esplori il suo profilo pubblico.",
    previous: "Precedente",
    next: "Successiva",
    skip: "Salta",
    save: "Salva",
    saved: "Salvata",
    actions: "Azioni per questa azienda",
    keys: "Usi le frecce sinistra e destra per passare da un’azienda all’altra.",
    position: "{name}, {n} di {total}",
    savedNotice: "{name} è tra i Suoi elementi salvati.",
    unsavedNotice: "{name} non è più tra i Suoi elementi salvati.",
    skipNotice: "{name} saltata per questa visita.",
    empty: "Nessuna azienda corrisponde.",
    showAll: "Mostra tutte",
    showSkipped: "Mostra di nuovo le aziende saltate",
    failed: "Non ha funzionato. Riprovi.",
    explore: {
      title: "Esplora le aziende",
      search: "Cerchi aziende, settori o paesi",
      searchLabel: "Cerca nell’elenco delle aziende",
      searchButton: "Cerca",
      feedTitle: "Scopra aziende con cui vale la pena entrare in contatto.",
      feedText: "Esplori i profili pubblici, scopra i loro servizi e trovi il Suo prossimo contatto di lavoro.",
      viewAll: "Vedi tutte le aziende",
    },
  },
  de: {
    filters: { label: "Welche Profile anzeigen", all: "Alle Profile", business: "Unternehmen im Netzwerk", web: "Websites" },
    passport: "RepGet Netzwerk · Unternehmenspass",
    listing: "RepGet Netzwerk · Website-Eintrag",
    viewProfile: "Profil ansehen",
    viewListing: "Eintrag ansehen",
    noDescription: "Entdecken Sie dieses Unternehmen und sein öffentliches Profil.",
    previous: "Zurück",
    next: "Weiter",
    skip: "Auslassen",
    save: "Merken",
    saved: "Gemerkt",
    actions: "Aktionen für dieses Unternehmen",
    keys: "Mit den Pfeiltasten links und rechts wechseln Sie zwischen den Unternehmen.",
    position: "{name}, {n} von {total}",
    savedNotice: "{name} ist gemerkt. Sie finden es unter „Gespeichert“.",
    unsavedNotice: "{name} ist nicht mehr gemerkt.",
    skipNotice: "{name} wird bei diesem Besuch ausgelassen.",
    empty: "Keine passenden Unternehmen.",
    showAll: "Alle anzeigen",
    showSkipped: "Ausgelassene Unternehmen wieder anzeigen",
    failed: "Das hat nicht funktioniert. Bitte versuchen Sie es erneut.",
    explore: {
      title: "Unternehmen entdecken",
      search: "Unternehmen, Branchen oder Länder suchen",
      searchLabel: "Im Unternehmensverzeichnis suchen",
      searchButton: "Suchen",
      feedTitle: "Entdecken Sie Unternehmen, die eine Verbindung wert sind.",
      feedText: "Sehen Sie sich öffentliche Profile und ihre Leistungen an und knüpfen Sie Ihren nächsten Geschäftskontakt.",
      viewAll: "Alle Unternehmen ansehen",
    },
  },
  ro: {
    filters: { label: "Ce profiluri se afișează", all: "Toate profilurile", business: "Afaceri din Rețea", web: "Site-uri web" },
    passport: "Rețeaua RepGet · Pașaport de afaceri",
    listing: "Rețeaua RepGet · Fișă de site web",
    viewProfile: "Vedeți profilul",
    viewListing: "Vedeți fișa",
    noDescription: "Descoperiți această afacere și explorați profilul ei public.",
    previous: "Înapoi",
    next: "Înainte",
    skip: "Omiteți",
    save: "Salvați",
    saved: "Salvată",
    actions: "Acțiuni pentru această afacere",
    keys: "Folosiți săgețile stânga și dreapta pentru a trece de la o afacere la alta.",
    position: "{name}, {n} din {total}",
    savedNotice: "{name} a fost salvată. O găsiți la Salvate.",
    unsavedNotice: "{name} a fost scoasă din Salvate.",
    skipNotice: "{name} este omisă pe durata acestei vizite.",
    empty: "Nu există afaceri potrivite.",
    showAll: "Afișați toate",
    showSkipped: "Afișați din nou afacerile omise",
    failed: "Nu a funcționat. Încercați din nou.",
    explore: {
      title: "Explorați afaceri",
      search: "Căutați afaceri, domenii sau țări",
      searchLabel: "Căutați în directorul de afaceri",
      searchButton: "Căutați",
      feedTitle: "Descoperiți afaceri cu care merită să intrați în legătură.",
      feedText: "Explorați profiluri publice, descoperiți serviciile lor și faceți următoarea legătură de afaceri.",
      viewAll: "Vedeți toate afacerile",
    },
  },
};
