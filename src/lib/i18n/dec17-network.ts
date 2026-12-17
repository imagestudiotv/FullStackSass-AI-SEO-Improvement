import type { Locale } from "@/lib/i18n/config";

/**
 * The Network redesign's shared words (16 Dec 2026 ticket), in their own
 * module so the menu carries only these:
 *  - `menu`: the right menu's heading, its six community items and the visitor's foot;
 *  - `join`: the visitor's left panel with the address box;
 *  - `grow`: the "Grow beyond the Network" panel under it;
 *  - `side`: the right column's boxes (Discover businesses, Network Pulse, Top businesses this month);
 *  - `connect`: the Connect button and its answers;
 *  - `notices`: the notifications of a connection.
 * Each screen has its own file (dec17-network-meet.ts, -opps.ts, ...).
 * Formal address, like the rest of the Network. Placeholders: {name}, {points}, {profile}.
 */
export type Dec17NetworkCopy = {
  menu: { title: string; feed: string; explore: string; meet: string; discovery: string; opportunities: string; search: string; rankings: string; guestLine: string; guestJoin: string };
  join: { eyebrow: string; title: string; body: string; benefits: [string, string, string, string]; address: string; domain: string; handle: string; cta: string; note: string };
  grow: { brand: string; title: string; body: string; cta: string };
  side: {
    discover: string;
    viewAll: string;
    business: string;
    pulse: string;
    pulseListings: string;
    pulseOpportunities: string;
    pulseCommunity: string;
    pulseDiscovery: string;
    top: string;
    topPoints: string;
    topEmpty: string;
    topAll: string;
  };
  connect: {
    connect: string;
    sent: string;
    accept: string;
    decline: string;
    connected: string;
    takeBack: string;
    remove: string;
    removeAsk: string;
    sentToast: string;
    acceptedToast: string;
    declinedToast: string;
    takenBackToast: string;
    removedToast: string;
    errorDeclined: string;
    errorLimit: string;
    errorProfile: string;
    errorGone: string;
    failed: string;
  };
  notices: { request: string; requestText: string; accepted: string; acceptedText: string };
};

export const DEC17_NETWORK_COPY: Record<Locale, Dec17NetworkCopy> = {
  en: {
    menu: {
      title: "Network",
      feed: "Community Feed",
      explore: "Explore Businesses",
      meet: "Meet Businesses",
      discovery: "Business Discovery",
      opportunities: "Business Opportunities",
      search: "Search Network",
      rankings: "Business Rankings",
      guestLine: "Unlock your personal tools.",
      guestJoin: "Join the Network for free",
    },
    join: {
      eyebrow: "Your business, your stage",
      title: "Give your business a place to be found.",
      body: "One introduction. A permanent public presence. More ways to be discovered.",
      benefits: ["Free public business profile", "Showcase your website and services", "Discover potential partners", "Publish your business introduction"],
      address: "Your public address will look like this: repget.com/@yourbusiness",
      domain: "repget.com/",
      handle: "@yourbusiness",
      cta: "Get my free business profile",
      note: "Free to join. No subscription required.",
    },
    grow: { brand: "Powered by RepGet", title: "Grow beyond the Network.", body: "Get discovered on Google, social media and AI search with RepGet.", cta: "Explore growth tools" },
    side: {
      discover: "Discover businesses",
      viewAll: "View all",
      business: "Business",
      pulse: "Network Pulse",
      pulseListings: "New website listings",
      pulseOpportunities: "Explore business opportunities",
      pulseCommunity: "Community updates",
      pulseDiscovery: "Discover curated businesses",
      top: "Top businesses this month",
      topPoints: "{points} points",
      topEmpty: "No Network business has earned points yet this month.",
      topAll: "View business rankings",
    },
    connect: {
      connect: "Connect",
      sent: "Request sent",
      accept: "Accept",
      decline: "Decline",
      connected: "Connected",
      takeBack: "Take the request back",
      remove: "Remove connection",
      removeAsk: "Remove your connection with {name}?",
      sentToast: "Connection request sent to {name}",
      acceptedToast: "You are now connected with {name}",
      declinedToast: "Request declined",
      takenBackToast: "Request taken back",
      removedToast: "Connection removed",
      errorDeclined: "{name} declined your request, so you cannot send another one.",
      errorLimit: "You have sent all your connection requests for today. Try again tomorrow.",
      errorProfile: "You need a visible Network profile to connect.",
      errorGone: "This request is no longer open.",
      failed: "This did not work. Please try again.",
    },
    notices: {
      request: "New connection request",
      requestText: "{name} would like to connect with {profile}. Open their profile to answer.",
      accepted: "Connection accepted",
      acceptedText: "{name} accepted your connection request.",
    },
  },
  es: {
    menu: {
      title: "Red",
      feed: "Inicio de la comunidad",
      explore: "Explorar empresas",
      meet: "Conocer empresas",
      discovery: "Descubrir empresas",
      opportunities: "Oportunidades de negocio",
      search: "Buscar en la Red",
      rankings: "Clasificación de empresas",
      guestLine: "Desbloquee sus herramientas personales.",
      guestJoin: "Únase gratis a la Red",
    },
    join: {
      eyebrow: "Su empresa, su escenario",
      title: "Dé a su empresa un lugar donde encontrarla.",
      body: "Una presentación. Una presencia pública permanente. Más formas de darse a conocer.",
      benefits: ["Perfil público de empresa gratuito", "Muestre su sitio web y sus servicios", "Descubra posibles socios", "Publique la presentación de su empresa"],
      address: "Su dirección pública será así: repget.com/@suempresa",
      domain: "repget.com/",
      handle: "@suempresa",
      cta: "Obtener mi perfil de empresa gratis",
      note: "Unirse es gratis. Sin suscripción.",
    },
    grow: { brand: "Con la tecnología de RepGet", title: "Crezca más allá de la Red.", body: "Hágase visible en Google, en las redes sociales y en la búsqueda con IA con RepGet.", cta: "Ver herramientas de crecimiento" },
    side: {
      discover: "Descubra empresas",
      viewAll: "Ver todas",
      business: "Empresa",
      pulse: "El pulso de la Red",
      pulseListings: "Nuevos sitios web",
      pulseOpportunities: "Ver oportunidades de negocio",
      pulseCommunity: "Novedades de la comunidad",
      pulseDiscovery: "Descubrir empresas seleccionadas",
      top: "Mejores empresas del mes",
      topPoints: "{points} puntos",
      topEmpty: "Ninguna empresa de la Red ha ganado puntos todavía este mes.",
      topAll: "Ver la clasificación",
    },
    connect: {
      connect: "Conectar",
      sent: "Solicitud enviada",
      accept: "Aceptar",
      decline: "Rechazar",
      connected: "Conectados",
      takeBack: "Retirar la solicitud",
      remove: "Eliminar la conexión",
      removeAsk: "¿Eliminar su conexión con {name}?",
      sentToast: "Solicitud de conexión enviada a {name}",
      acceptedToast: "Ya está conectado con {name}",
      declinedToast: "Solicitud rechazada",
      takenBackToast: "Solicitud retirada",
      removedToast: "Conexión eliminada",
      errorDeclined: "{name} rechazó su solicitud, por lo que no puede enviar otra.",
      errorLimit: "Ya ha enviado todas sus solicitudes de conexión de hoy. Inténtelo mañana.",
      errorProfile: "Necesita un perfil visible en la Red para conectar.",
      errorGone: "Esta solicitud ya no está abierta.",
      failed: "No ha funcionado. Inténtelo de nuevo.",
    },
    notices: {
      request: "Nueva solicitud de conexión",
      requestText: "{name} quiere conectar con {profile}. Abra su perfil para responder.",
      accepted: "Conexión aceptada",
      acceptedText: "{name} ha aceptado su solicitud de conexión.",
    },
  },
  fr: {
    menu: {
      title: "Réseau",
      feed: "Fil de la communauté",
      explore: "Explorer les entreprises",
      meet: "Rencontrer des entreprises",
      discovery: "Découvrir des entreprises",
      opportunities: "Opportunités d'affaires",
      search: "Rechercher dans le Réseau",
      rankings: "Classement des entreprises",
      guestLine: "Débloquez vos outils personnels.",
      guestJoin: "Rejoindre le Réseau gratuitement",
    },
    join: {
      eyebrow: "Votre entreprise, votre scène",
      title: "Donnez à votre entreprise un endroit où la trouver.",
      body: "Une présentation. Une présence publique permanente. Plus de façons d'être découvert.",
      benefits: ["Profil public d'entreprise gratuit", "Présentez votre site et vos services", "Découvrez des partenaires potentiels", "Publiez la présentation de votre entreprise"],
      address: "Votre adresse publique ressemblera à ceci : repget.com/@votreentreprise",
      domain: "repget.com/",
      handle: "@votreentreprise",
      cta: "Obtenir mon profil gratuit",
      note: "Inscription gratuite. Sans abonnement.",
    },
    grow: { brand: "Propulsé par RepGet", title: "Grandissez au-delà du Réseau.", body: "Faites-vous découvrir sur Google, les réseaux sociaux et la recherche par IA avec RepGet.", cta: "Voir les outils de croissance" },
    side: {
      discover: "Découvrir des entreprises",
      viewAll: "Tout voir",
      business: "Entreprise",
      pulse: "Le pouls du Réseau",
      pulseListings: "Nouveaux sites web",
      pulseOpportunities: "Voir les opportunités d'affaires",
      pulseCommunity: "Actualités de la communauté",
      pulseDiscovery: "Découvrir une sélection d'entreprises",
      top: "Meilleures entreprises du mois",
      topPoints: "{points} points",
      topEmpty: "Aucune entreprise du Réseau n’a encore gagné de points ce mois-ci.",
      topAll: "Voir le classement",
    },
    connect: {
      connect: "Se connecter",
      sent: "Demande envoyée",
      accept: "Accepter",
      decline: "Refuser",
      connected: "Connectés",
      takeBack: "Retirer la demande",
      remove: "Supprimer la connexion",
      removeAsk: "Supprimer votre connexion avec {name} ?",
      sentToast: "Demande de connexion envoyée à {name}",
      acceptedToast: "Vous êtes maintenant connecté avec {name}",
      declinedToast: "Demande refusée",
      takenBackToast: "Demande retirée",
      removedToast: "Connexion supprimée",
      errorDeclined: "{name} a refusé votre demande, vous ne pouvez donc pas en envoyer une autre.",
      errorLimit: "Vous avez envoyé toutes vos demandes de connexion du jour. Réessayez demain.",
      errorProfile: "Il vous faut un profil visible dans le Réseau pour vous connecter.",
      errorGone: "Cette demande n'est plus ouverte.",
      failed: "Cela n'a pas fonctionné. Veuillez réessayer.",
    },
    notices: {
      request: "Nouvelle demande de connexion",
      requestText: "{name} souhaite se connecter avec {profile}. Ouvrez son profil pour répondre.",
      accepted: "Connexion acceptée",
      acceptedText: "{name} a accepté votre demande de connexion.",
    },
  },
  it: {
    menu: {
      title: "Network",
      feed: "Feed della community",
      explore: "Esplora le aziende",
      meet: "Incontra le aziende",
      discovery: "Scoprire aziende",
      opportunities: "Opportunità di business",
      search: "Cerca nel Network",
      rankings: "Classifica delle aziende",
      guestLine: "Sblocchi i Suoi strumenti personali.",
      guestJoin: "Entri gratis nel Network",
    },
    join: {
      eyebrow: "La Sua azienda, il Suo palcoscenico",
      title: "Dia alla Sua azienda un posto dove farsi trovare.",
      body: "Una presentazione. Una presenza pubblica permanente. Più modi per farsi scoprire.",
      benefits: ["Profilo aziendale pubblico gratuito", "Mostri il Suo sito e i Suoi servizi", "Scopra potenziali partner", "Pubblichi la presentazione della Sua azienda"],
      address: "Il Suo indirizzo pubblico sarà così: repget.com/@latuaazienda",
      domain: "repget.com/",
      handle: "@latuaazienda",
      cta: "Crea il mio profilo aziendale gratis",
      note: "Iscrizione gratuita. Nessun abbonamento richiesto.",
    },
    grow: { brand: "Offerto da RepGet", title: "Cresca oltre il Network.", body: "Si faccia scoprire su Google, sui social e nella ricerca con l'IA grazie a RepGet.", cta: "Scopra gli strumenti di crescita" },
    side: {
      discover: "Scopra le aziende",
      viewAll: "Vedi tutte",
      business: "Azienda",
      pulse: "Il polso del Network",
      pulseListings: "Nuovi siti web",
      pulseOpportunities: "Esplora le opportunità di business",
      pulseCommunity: "Novità dalla community",
      pulseDiscovery: "Scopra aziende selezionate",
      top: "Le migliori aziende del mese",
      topPoints: "{points} punti",
      topEmpty: "Nessuna azienda del Network ha ancora guadagnato punti questo mese.",
      topAll: "Vedi la classifica",
    },
    connect: {
      connect: "Connettiti",
      sent: "Richiesta inviata",
      accept: "Accetta",
      decline: "Rifiuta",
      connected: "Connessi",
      takeBack: "Ritira la richiesta",
      remove: "Rimuovi la connessione",
      removeAsk: "Rimuovere la connessione con {name}?",
      sentToast: "Richiesta di connessione inviata a {name}",
      acceptedToast: "Ora è connesso con {name}",
      declinedToast: "Richiesta rifiutata",
      takenBackToast: "Richiesta ritirata",
      removedToast: "Connessione rimossa",
      errorDeclined: "{name} ha rifiutato la Sua richiesta, quindi non può inviarne un'altra.",
      errorLimit: "Ha inviato tutte le richieste di connessione di oggi. Riprovi domani.",
      errorProfile: "Per connettersi serve un profilo visibile nel Network.",
      errorGone: "Questa richiesta non è più aperta.",
      failed: "Non ha funzionato. Riprovi.",
    },
    notices: {
      request: "Nuova richiesta di connessione",
      requestText: "{name} vuole connettersi con {profile}. Apra il suo profilo per rispondere.",
      accepted: "Connessione accettata",
      acceptedText: "{name} ha accettato la Sua richiesta di connessione.",
    },
  },
  de: {
    menu: {
      title: "Netzwerk",
      feed: "Community-Feed",
      explore: "Unternehmen entdecken",
      meet: "Unternehmen kennenlernen",
      discovery: "Geschäftspartner entdecken",
      opportunities: "Geschäftschancen",
      search: "Netzwerk durchsuchen",
      rankings: "Unternehmensrangliste",
      guestLine: "Schalten Sie Ihre persönlichen Werkzeuge frei.",
      guestJoin: "Dem Netzwerk kostenlos beitreten",
    },
    join: {
      eyebrow: "Ihr Unternehmen, Ihre Bühne",
      title: "Geben Sie Ihrem Unternehmen einen Ort, an dem man es findet.",
      body: "Eine Vorstellung. Eine dauerhafte öffentliche Präsenz. Mehr Wege, entdeckt zu werden.",
      benefits: ["Kostenloses öffentliches Unternehmensprofil", "Website und Leistungen zeigen", "Mögliche Partner entdecken", "Ihr Unternehmen vorstellen"],
      address: "So sieht Ihre öffentliche Adresse aus: repget.com/@ihrunternehmen",
      domain: "repget.com/",
      handle: "@ihrunternehmen",
      cta: "Mein kostenloses Unternehmensprofil",
      note: "Kostenlos beitreten. Kein Abo erforderlich.",
    },
    grow: { brand: "Bereitgestellt von RepGet", title: "Wachsen Sie über das Netzwerk hinaus.", body: "Werden Sie mit RepGet auf Google, in sozialen Medien und in der KI-Suche entdeckt.", cta: "Wachstumstools ansehen" },
    side: {
      discover: "Unternehmen entdecken",
      viewAll: "Alle ansehen",
      business: "Unternehmen",
      pulse: "Netzwerk-Puls",
      pulseListings: "Neue Websites",
      pulseOpportunities: "Geschäftschancen ansehen",
      pulseCommunity: "Neues aus der Community",
      pulseDiscovery: "Ausgewählte Unternehmen entdecken",
      top: "Top-Unternehmen des Monats",
      topPoints: "{points} Punkte",
      topEmpty: "Diesen Monat hat noch kein Unternehmen im Netzwerk Punkte gesammelt.",
      topAll: "Zur Rangliste",
    },
    connect: {
      connect: "Vernetzen",
      sent: "Anfrage gesendet",
      accept: "Annehmen",
      decline: "Ablehnen",
      connected: "Vernetzt",
      takeBack: "Anfrage zurückziehen",
      remove: "Verbindung entfernen",
      removeAsk: "Verbindung mit {name} entfernen?",
      sentToast: "Verbindungsanfrage an {name} gesendet",
      acceptedToast: "Sie sind jetzt mit {name} vernetzt",
      declinedToast: "Anfrage abgelehnt",
      takenBackToast: "Anfrage zurückgezogen",
      removedToast: "Verbindung entfernt",
      errorDeclined: "{name} hat Ihre Anfrage abgelehnt, daher können Sie keine weitere senden.",
      errorLimit: "Sie haben heute alle Verbindungsanfragen gesendet. Versuchen Sie es morgen wieder.",
      errorProfile: "Zum Vernetzen brauchen Sie ein sichtbares Profil im Netzwerk.",
      errorGone: "Diese Anfrage ist nicht mehr offen.",
      failed: "Das hat nicht funktioniert. Bitte versuchen Sie es erneut.",
    },
    notices: {
      request: "Neue Verbindungsanfrage",
      requestText: "{name} möchte sich mit {profile} vernetzen. Öffnen Sie das Profil, um zu antworten.",
      accepted: "Verbindung angenommen",
      acceptedText: "{name} hat Ihre Verbindungsanfrage angenommen.",
    },
  },
  ro: {
    menu: {
      title: "Rețea",
      feed: "Fluxul comunității",
      explore: "Explorați afacerile",
      meet: "Cunoașteți afaceri",
      discovery: "Descoperiți afaceri",
      opportunities: "Oportunități de afaceri",
      search: "Căutați în Rețea",
      rankings: "Clasamentul afacerilor",
      guestLine: "Deblocați instrumentele personale.",
      guestJoin: "Intrați gratuit în Rețea",
    },
    join: {
      eyebrow: "Afacerea dvs., scena dvs.",
      title: "Oferiți afacerii dvs. un loc unde să fie găsită.",
      body: "O prezentare. O prezență publică permanentă. Mai multe moduri de a fi descoperit.",
      benefits: ["Profil public de afacere gratuit", "Prezentați-vă site-ul și serviciile", "Descoperiți potențiali parteneri", "Publicați prezentarea afacerii"],
      address: "Adresa dvs. publică va arăta așa: repget.com/@afacereadvs",
      domain: "repget.com/",
      handle: "@afacereadvs",
      cta: "Vreau profilul gratuit",
      note: "Înscriere gratuită. Fără abonament.",
    },
    grow: { brand: "Oferit de RepGet", title: "Creșteți dincolo de Rețea.", body: "Fiți descoperit pe Google, pe rețelele sociale și în căutarea cu IA, cu RepGet.", cta: "Vedeți instrumentele de creștere" },
    side: {
      discover: "Descoperiți afaceri",
      viewAll: "Vedeți toate",
      business: "Afacere",
      pulse: "Pulsul Rețelei",
      pulseListings: "Site-uri noi",
      pulseOpportunities: "Vedeți oportunitățile de afaceri",
      pulseCommunity: "Noutăți din comunitate",
      pulseDiscovery: "Descoperiți afaceri selectate",
      top: "Cele mai bune afaceri ale lunii",
      topPoints: "{points} puncte",
      topEmpty: "Nicio afacere din Rețea nu a câștigat încă puncte luna aceasta.",
      topAll: "Vedeți clasamentul",
    },
    connect: {
      connect: "Conectare",
      sent: "Cerere trimisă",
      accept: "Acceptați",
      decline: "Refuzați",
      connected: "Conectați",
      takeBack: "Retrageți cererea",
      remove: "Eliminați conexiunea",
      removeAsk: "Eliminați conexiunea cu {name}?",
      sentToast: "Cererea de conectare a fost trimisă către {name}",
      acceptedToast: "Acum sunteți conectat cu {name}",
      declinedToast: "Cerere refuzată",
      takenBackToast: "Cerere retrasă",
      removedToast: "Conexiune eliminată",
      errorDeclined: "{name} v-a refuzat cererea, așa că nu puteți trimite alta.",
      errorLimit: "Ați trimis toate cererile de conectare de astăzi. Încercați din nou mâine.",
      errorProfile: "Aveți nevoie de un profil vizibil în Rețea pentru a vă conecta.",
      errorGone: "Această cerere nu mai este deschisă.",
      failed: "Nu a funcționat. Încercați din nou.",
    },
    notices: {
      request: "Cerere nouă de conectare",
      requestText: "{name} dorește să se conecteze cu {profile}. Deschideți profilul pentru a răspunde.",
      accepted: "Conexiune acceptată",
      acceptedText: "{name} v-a acceptat cererea de conectare.",
    },
  },
};
