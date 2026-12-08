import type { Locale } from "@/lib/i18n/config";

/**
 * The Network's words added by the 8 Dec 2026 ticket, in their own module
 * (like network-message.ts) so the client parts carry only these:
 *  - `switcher`: the account popup's profile switcher (components/network/menu.tsx);
 *  - `invite`: Explore's invite banner and its dialog (Daniel's mockup
 *    repget-explore-invite-banner.html, its English words as written);
 *  - `businesses`: the feed's "Businesses you might like" carousel;
 *  - `thread`: a feed post's comments opened in place (components/network/comments.tsx).
 */
export type NetworkDec8Copy = {
  switcher: { title: string; hidden: string; current: string; switched: string; failed: string };
  invite: {
    kicker: string;
    title: string;
    body: string;
    cta: string;
    dialogTitle: string;
    close: string;
    heroLine1: string;
    heroLine2: string;
    heroBody: string;
    linkLabel: string;
    copy: string;
    copied: string;
    copiedStatus: string;
    selectStatus: string;
    shareLabel: string;
    email: string;
    message: string;
    subject: string;
    /** The dialog's footnote: what a validated invitation earns ({rp} reputation, {credits} promo credits). */
    footnote: string;
  };
  businesses: { title: string; body: string; exploreAll: string; viewProfile: string; previous: string; next: string };
  thread: { full: string; hide: string };
};

export const NETWORK_DEC8_COPY: Record<Locale, NetworkDec8Copy> = {
  en: {
    switcher: { title: "Act as", hidden: "Hidden", current: "Current profile", switched: "You are now acting as {name}", failed: "This profile could not be selected. Please try again." },
    invite: {
      kicker: "REPGET NETWORK",
      title: "Your next connection starts here.",
      body: "Discover new businesses, build relationships and grow together.",
      cta: "Invite a business",
      dialogTitle: "Invite a business",
      close: "Close invitation",
      heroLine1: "Good connections.",
      heroLine2: "Greater opportunities.",
      heroBody: "Invite a business to create its free RepGet Network profile, get discovered and grow with you.",
      linkLabel: "Your invitation link",
      copy: "Copy link",
      copied: "Copied!",
      copiedStatus: "Invitation link copied.",
      selectStatus: "Link selected. Copy it using your browser or keyboard.",
      shareLabel: "Share your invitation",
      email: "Email",
      message: "Join me on RepGet Network. Create your free business profile, get discovered and build new connections.",
      subject: "Join me on RepGet Network",
      footnote: "When a business joins through your link and adds its website, you earn {rp} reputation and {credits} promotional credits.",
    },
    businesses: {
      title: "Businesses you might like",
      body: "Discover relevant businesses, creators and agencies from the Network.",
      exploreAll: "Explore all",
      viewProfile: "View profile",
      previous: "Previous businesses",
      next: "Next businesses",
    },
    thread: { full: "Open the full discussion", hide: "Hide comments" },
  },
  es: {
    switcher: { title: "Actuar como", hidden: "Oculto", current: "Perfil actual", switched: "Ahora actúa como {name}", failed: "No se ha podido seleccionar este perfil. Inténtelo de nuevo." },
    invite: {
      kicker: "REPGET NETWORK",
      title: "Su próxima conexión empieza aquí.",
      body: "Descubra nuevas empresas, cree relaciones y crezca junto a otros.",
      cta: "Invitar a una empresa",
      dialogTitle: "Invitar a una empresa",
      close: "Cerrar la invitación",
      heroLine1: "Buenas conexiones.",
      heroLine2: "Mayores oportunidades.",
      heroBody: "Invite a una empresa a crear su perfil gratuito en RepGet Network, darse a conocer y crecer con usted.",
      linkLabel: "Su enlace de invitación",
      copy: "Copiar enlace",
      copied: "¡Copiado!",
      copiedStatus: "Enlace de invitación copiado.",
      selectStatus: "Enlace seleccionado. Cópielo con su navegador o su teclado.",
      shareLabel: "Comparta su invitación",
      email: "Correo",
      message: "Únase a mí en RepGet Network. Cree su perfil de empresa gratuito, dese a conocer y establezca nuevas conexiones.",
      subject: "Únase a mí en RepGet Network",
      footnote: "Cuando una empresa se une con su enlace y añade su sitio web, usted gana {rp} de reputación y {credits} créditos promocionales.",
    },
    businesses: {
      title: "Empresas que le pueden gustar",
      body: "Descubra empresas, creadores y agencias relevantes de la Network.",
      exploreAll: "Ver todas",
      viewProfile: "Ver perfil",
      previous: "Empresas anteriores",
      next: "Más empresas",
    },
    thread: { full: "Abrir la conversación completa", hide: "Ocultar comentarios" },
  },
  fr: {
    switcher: { title: "Agir en tant que", hidden: "Masqué", current: "Profil actuel", switched: "Vous agissez maintenant en tant que {name}", failed: "Ce profil n'a pas pu être sélectionné. Veuillez réessayer." },
    invite: {
      kicker: "REPGET NETWORK",
      title: "Votre prochaine connexion commence ici.",
      body: "Découvrez de nouvelles entreprises, créez des relations et grandissez ensemble.",
      cta: "Inviter une entreprise",
      dialogTitle: "Inviter une entreprise",
      close: "Fermer l'invitation",
      heroLine1: "De bonnes connexions.",
      heroLine2: "De plus grandes opportunités.",
      heroBody: "Invitez une entreprise à créer son profil gratuit sur RepGet Network, à se faire connaître et à grandir avec vous.",
      linkLabel: "Votre lien d'invitation",
      copy: "Copier le lien",
      copied: "Copié !",
      copiedStatus: "Lien d'invitation copié.",
      selectStatus: "Lien sélectionné. Copiez-le avec votre navigateur ou votre clavier.",
      shareLabel: "Partagez votre invitation",
      email: "E-mail",
      message: "Rejoignez-moi sur RepGet Network. Créez votre profil d'entreprise gratuit, faites-vous connaître et créez de nouvelles connexions.",
      subject: "Rejoignez-moi sur RepGet Network",
      footnote: "Quand une entreprise vous rejoint par votre lien et ajoute son site web, vous gagnez {rp} points de réputation et {credits} crédits promotionnels.",
    },
    businesses: {
      title: "Des entreprises qui pourraient vous plaire",
      body: "Découvrez des entreprises, créateurs et agences pertinents du Network.",
      exploreAll: "Tout explorer",
      viewProfile: "Voir le profil",
      previous: "Entreprises précédentes",
      next: "Entreprises suivantes",
    },
    thread: { full: "Ouvrir toute la discussion", hide: "Masquer les commentaires" },
  },
  it: {
    switcher: { title: "Agisci come", hidden: "Nascosto", current: "Profilo attuale", switched: "Ora agisce come {name}", failed: "Non è stato possibile selezionare questo profilo. Riprovi." },
    invite: {
      kicker: "REPGET NETWORK",
      title: "La Sua prossima connessione inizia qui.",
      body: "Scopra nuove aziende, costruisca relazioni e cresca insieme agli altri.",
      cta: "Invita un'azienda",
      dialogTitle: "Invita un'azienda",
      close: "Chiudi l'invito",
      heroLine1: "Buone connessioni.",
      heroLine2: "Opportunità più grandi.",
      heroBody: "Inviti un'azienda a creare il suo profilo gratuito su RepGet Network, farsi conoscere e crescere con Lei.",
      linkLabel: "Il Suo link di invito",
      copy: "Copia link",
      copied: "Copiato!",
      copiedStatus: "Link di invito copiato.",
      selectStatus: "Link selezionato. Lo copi con il browser o la tastiera.",
      shareLabel: "Condivida il Suo invito",
      email: "Email",
      message: "Unisciti a me su RepGet Network. Crea il tuo profilo aziendale gratuito, fatti conoscere e crea nuove connessioni.",
      subject: "Unisciti a me su RepGet Network",
      footnote: "Quando un'azienda si iscrive con il Suo link e aggiunge il suo sito web, Lei guadagna {rp} punti reputazione e {credits} crediti promozionali.",
    },
    businesses: {
      title: "Aziende che potrebbero piacerLe",
      body: "Scopra aziende, creator e agenzie rilevanti del Network.",
      exploreAll: "Esplora tutte",
      viewProfile: "Vedi profilo",
      previous: "Aziende precedenti",
      next: "Altre aziende",
    },
    thread: { full: "Apri la discussione completa", hide: "Nascondi i commenti" },
  },
  de: {
    switcher: { title: "Handeln als", hidden: "Verborgen", current: "Aktuelles Profil", switched: "Sie handeln jetzt als {name}", failed: "Dieses Profil konnte nicht ausgewählt werden. Bitte versuchen Sie es erneut." },
    invite: {
      kicker: "REPGET NETWORK",
      title: "Ihre nächste Verbindung beginnt hier.",
      body: "Entdecken Sie neue Unternehmen, knüpfen Sie Beziehungen und wachsen Sie gemeinsam.",
      cta: "Unternehmen einladen",
      dialogTitle: "Unternehmen einladen",
      close: "Einladung schließen",
      heroLine1: "Gute Verbindungen.",
      heroLine2: "Größere Chancen.",
      heroBody: "Laden Sie ein Unternehmen ein, sein kostenloses RepGet Network Profil zu erstellen, gefunden zu werden und mit Ihnen zu wachsen.",
      linkLabel: "Ihr Einladungslink",
      copy: "Link kopieren",
      copied: "Kopiert!",
      copiedStatus: "Einladungslink kopiert.",
      selectStatus: "Link markiert. Kopieren Sie ihn mit Ihrem Browser oder Ihrer Tastatur.",
      shareLabel: "Teilen Sie Ihre Einladung",
      email: "E-Mail",
      message: "Komm zu mir ins RepGet Network. Erstelle dein kostenloses Unternehmensprofil, werde gefunden und knüpfe neue Kontakte.",
      subject: "Komm zu mir ins RepGet Network",
      footnote: "Wenn ein Unternehmen über Ihren Link beitritt und seine Website hinzufügt, erhalten Sie {rp} Reputation und {credits} Werbe-Credits.",
    },
    businesses: {
      title: "Unternehmen, die Ihnen gefallen könnten",
      body: "Entdecken Sie passende Unternehmen, Creator und Agenturen aus dem Network.",
      exploreAll: "Alle ansehen",
      viewProfile: "Profil ansehen",
      previous: "Vorherige Unternehmen",
      next: "Weitere Unternehmen",
    },
    thread: { full: "Ganze Diskussion öffnen", hide: "Kommentare ausblenden" },
  },
  ro: {
    switcher: { title: "Acționați ca", hidden: "Ascuns", current: "Profilul curent", switched: "Acum acționați ca {name}", failed: "Acest profil nu a putut fi selectat. Vă rugăm să încercați din nou." },
    invite: {
      kicker: "REPGET NETWORK",
      title: "Următoarea dumneavoastră conexiune începe aici.",
      body: "Descoperiți afaceri noi, construiți relații și creșteți împreună.",
      cta: "Invitați o afacere",
      dialogTitle: "Invitați o afacere",
      close: "Închideți invitația",
      heroLine1: "Conexiuni bune.",
      heroLine2: "Oportunități mai mari.",
      heroBody: "Invitați o afacere să își creeze profilul gratuit în RepGet Network, să fie descoperită și să crească alături de dumneavoastră.",
      linkLabel: "Linkul dumneavoastră de invitație",
      copy: "Copiați linkul",
      copied: "Copiat!",
      copiedStatus: "Linkul de invitație a fost copiat.",
      selectStatus: "Link selectat. Copiați-l din browser sau de la tastatură.",
      shareLabel: "Distribuiți invitația",
      email: "E-mail",
      message: "Alătură-te mie în RepGet Network. Creează-ți gratuit profilul de afacere, fă-te descoperit și construiește conexiuni noi.",
      subject: "Alătură-te mie în RepGet Network",
      footnote: "Când o afacere se alătură prin linkul dumneavoastră și își adaugă site-ul, primiți {rp} puncte de reputație și {credits} credite promoționale.",
    },
    businesses: {
      title: "Afaceri care v-ar putea plăcea",
      body: "Descoperiți afaceri, creatori și agenții relevante din Network.",
      exploreAll: "Vedeți toate",
      viewProfile: "Vedeți profilul",
      previous: "Afacerile anterioare",
      next: "Mai multe afaceri",
    },
    thread: { full: "Deschideți discuția completă", hide: "Ascundeți comentariile" },
  },
};
