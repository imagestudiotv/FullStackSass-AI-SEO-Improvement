import type { Locale } from "@/lib/i18n/config";

/**
 * Two screens of the 19 December 2026 ticket, in every language:
 *  - `join`: the Network's own plan step at sign-up, Free or Business Pro
 *    (components/network/join-step.tsx). What each includes comes from the
 *    Pro page's own lists (lib/i18n/network-pay.ts), the prices from
 *    lib/club/pay-config.ts.
 *  - `locked`: the dashboard of a website without a plan
 *    (components/locked/): its home, and the view a locked tool opens. What
 *    each tool does is the features page's own text
 *    (lib/i18n/features-page.ts), checked against the product there.
 * Formal address. Product names (RepGet, Network, Grow, Business Pro) stay
 * in English.
 */
export type NetworkJoinCopy = {
  join: {
    title: string;
    heading: string;
    intro: string;
    month: string;
    year: string;
    period: string;
    save: string;
    perMonth: string;
    perYear: string;
    freeName: string;
    freeDesc: string;
    freeTerm: string;
    proDesc: string;
    proTerm: string;
    /** {price}: the year's price, by the month. */
    proTermYear: string;
    soon: string;
    soonNote: string;
    chooseFree: string;
    choosePro: string;
    working: string;
    either: string;
    growLead: string;
    growLink: string;
    errors: { signin: string; not_found: string; unavailable: string; generic: string };
  };
  locked: {
    /** For a screen reader beside a locked menu item. */
    menuLabel: string;
    badge: string;
    cta: string;
    points: string;
    recorded: string;
    back: string;
    homeTitle: string;
    homeBody: string;
    openTitle: string;
    open: { feed: { title: string; body: string }; improvements: string; redesign: string; website: string; earn: { title: string; body: string } };
    toolsTitle: string;
    toolsBody: string;
  };
};

const en: NetworkJoinCopy = {
  join: {
    title: "Join the Network",
    heading: "How would you like to join?",
    intro: "{name} gets its own public profile either way. You can change your choice whenever you like.",
    month: "Monthly",
    year: "Yearly",
    period: "How to pay for Business Pro",
    save: "Save {n}%",
    perMonth: "/ month",
    perYear: "/ year",
    freeName: "Free",
    freeDesc: "A full profile and everything you need to meet other businesses.",
    freeTerm: "No card needed",
    proDesc: "For businesses that want to talk to more people and see what works.",
    proTerm: "Renews every month. Cancel whenever you like.",
    proTermYear: "That is {price} a month. Cancel whenever you like.",
    soon: "Available soon",
    soonNote: "Business Pro opens shortly. Start with Free now and upgrade later.",
    chooseFree: "Join for free",
    choosePro: "Join with Business Pro",
    working: "One moment…",
    either: "Next you check your profile.",
    growLead: "Business Pro is for the Network only. Looking for articles, videos, backlinks and the other growth tools?",
    growLink: "See the Grow plans",
    errors: {
      signin: "Please sign in again.",
      not_found: "This website could not be found in your account.",
      unavailable: "Business Pro cannot be bought yet. You can start with Free.",
      generic: "Something went wrong. Please try again.",
    },
  },
  locked: {
    menuLabel: "needs a plan",
    badge: "Comes with a plan",
    cta: "See the plans",
    points: "Or use your points for free Grow",
    recorded: "Recorded in the real RepGet dashboard",
    back: "Back to my dashboard",
    homeTitle: "Welcome to your dashboard",
    homeBody: "{domain} is in the RepGet Network. Here is everything open for you today.",
    openTitle: "Open for you",
    open: {
      feed: { title: "The Network", body: "Meet other businesses, share what you are working on and get noticed." },
      improvements: "We look at your website once and show you the biggest thing worth fixing, when we find one.",
      redesign: "Our team redesigns your website. Ask for a quote, it costs nothing.",
      website: "No website yet, or need another one? Our team builds it with you.",
      earn: { title: "Earn Credits and points", body: "Invite businesses, come back each day and collect points for free Grow." },
    },
    toolsTitle: "With a plan you also get",
    toolsBody: "Have a look at what each tool does.",
  },
};

const es: NetworkJoinCopy = {
  join: {
    title: "Únase a la Network",
    heading: "¿Cómo le gustaría unirse?",
    intro: "{name} tendrá su propio perfil público en ambos casos. Puede cambiar su elección cuando quiera.",
    month: "Mensual",
    year: "Anual",
    period: "Cómo pagar Business Pro",
    save: "Ahorre un {n}%",
    perMonth: "/ mes",
    perYear: "/ año",
    freeName: "Free",
    freeDesc: "Un perfil completo y todo lo necesario para conocer a otras empresas.",
    freeTerm: "Sin tarjeta",
    proDesc: "Para empresas que quieren hablar con más gente y ver qué funciona.",
    proTerm: "Se renueva cada mes. Cancele cuando quiera.",
    proTermYear: "Equivale a {price} al mes. Cancele cuando quiera.",
    soon: "Disponible pronto",
    soonNote: "Business Pro se abrirá en breve. Empiece con Free y mejore más adelante.",
    chooseFree: "Unirme gratis",
    choosePro: "Unirme con Business Pro",
    working: "Un momento…",
    either: "Después revisará su perfil.",
    growLead: "Business Pro es solo para la Network. ¿Busca artículos, vídeos, backlinks y las demás herramientas de crecimiento?",
    growLink: "Ver los planes Grow",
    errors: {
      signin: "Inicie sesión de nuevo, por favor.",
      not_found: "No encontramos este sitio web en su cuenta.",
      unavailable: "Business Pro todavía no se puede comprar. Puede empezar con Free.",
      generic: "Algo ha fallado. Inténtelo de nuevo, por favor.",
    },
  },
  locked: {
    menuLabel: "necesita un plan",
    badge: "Incluido con un plan",
    cta: "Ver los planes",
    points: "O use sus puntos para tener Grow gratis",
    recorded: "Grabado en el panel real de RepGet",
    back: "Volver a mi panel",
    homeTitle: "Le damos la bienvenida a su panel",
    homeBody: "{domain} está en la RepGet Network. Esto es todo lo que tiene abierto hoy.",
    openTitle: "Abierto para usted",
    open: {
      feed: { title: "La Network", body: "Conozca a otras empresas, comparta en qué trabaja y hágase ver." },
      improvements: "Revisamos su sitio una vez y, si encontramos algo, le mostramos lo más importante que conviene arreglar.",
      redesign: "Nuestro equipo rediseña su sitio web. Pida un presupuesto, no cuesta nada.",
      website: "¿Aún no tiene sitio web o necesita otro? Nuestro equipo lo crea con usted.",
      earn: { title: "Gane créditos y puntos", body: "Invite a empresas, vuelva cada día y reúna puntos para tener Grow gratis." },
    },
    toolsTitle: "Con un plan también tiene",
    toolsBody: "Vea qué hace cada herramienta.",
  },
};

const fr: NetworkJoinCopy = {
  join: {
    title: "Rejoignez le Network",
    heading: "Comment souhaitez-vous nous rejoindre ?",
    intro: "{name} aura son propre profil public dans les deux cas. Vous pouvez changer d’avis quand vous voulez.",
    month: "Mensuel",
    year: "Annuel",
    period: "Comment payer Business Pro",
    save: "Économisez {n} %",
    perMonth: "/ mois",
    perYear: "/ an",
    freeName: "Free",
    freeDesc: "Un profil complet et tout ce qu’il faut pour rencontrer d’autres entreprises.",
    freeTerm: "Sans carte bancaire",
    proDesc: "Pour les entreprises qui veulent échanger davantage et voir ce qui fonctionne.",
    proTerm: "Renouvelé chaque mois. Annulez quand vous voulez.",
    proTermYear: "Soit {price} par mois. Annulez quand vous voulez.",
    soon: "Bientôt disponible",
    soonNote: "Business Pro ouvre très prochainement. Commencez avec Free et évoluez plus tard.",
    chooseFree: "Rejoindre gratuitement",
    choosePro: "Rejoindre avec Business Pro",
    working: "Un instant…",
    either: "Ensuite, vous vérifiez votre profil.",
    growLead: "Business Pro concerne uniquement le Network. Vous cherchez des articles, des vidéos, des backlinks et les autres outils de croissance ?",
    growLink: "Voir les formules Grow",
    errors: {
      signin: "Veuillez vous reconnecter.",
      not_found: "Ce site est introuvable dans votre compte.",
      unavailable: "Business Pro ne peut pas encore être acheté. Vous pouvez commencer avec Free.",
      generic: "Un problème est survenu. Veuillez réessayer.",
    },
  },
  locked: {
    menuLabel: "nécessite une formule",
    badge: "Inclus dans une formule",
    cta: "Voir les formules",
    points: "Ou utilisez vos points pour obtenir Grow gratuitement",
    recorded: "Enregistré dans le vrai tableau de bord RepGet",
    back: "Retour à mon tableau de bord",
    homeTitle: "Bienvenue sur votre tableau de bord",
    homeBody: "{domain} fait partie du RepGet Network. Voici tout ce qui vous est ouvert aujourd’hui.",
    openTitle: "Ouvert pour vous",
    open: {
      feed: { title: "Le Network", body: "Rencontrez d’autres entreprises, partagez votre travail et faites-vous remarquer." },
      improvements: "Nous examinons votre site une fois et vous montrons, si nous en trouvons un, le point le plus utile à corriger.",
      redesign: "Notre équipe refait le design de votre site. Demandez un devis, c’est gratuit.",
      website: "Pas encore de site, ou besoin d’un autre ? Notre équipe le crée avec vous.",
      earn: { title: "Gagner des crédits et des points", body: "Invitez des entreprises, revenez chaque jour et gagnez des points pour obtenir Grow gratuitement." },
    },
    toolsTitle: "Avec une formule, vous avez aussi",
    toolsBody: "Découvrez ce que fait chaque outil.",
  },
};

const it: NetworkJoinCopy = {
  join: {
    title: "Entri nel Network",
    heading: "Come desidera iscriversi?",
    intro: "{name} avrà il proprio profilo pubblico in entrambi i casi. Può cambiare la Sua scelta quando vuole.",
    month: "Mensile",
    year: "Annuale",
    period: "Come pagare Business Pro",
    save: "Risparmi il {n}%",
    perMonth: "/ mese",
    perYear: "/ anno",
    freeName: "Free",
    freeDesc: "Un profilo completo e tutto il necessario per conoscere altre aziende.",
    freeTerm: "Senza carta",
    proDesc: "Per le aziende che vogliono parlare con più persone e capire cosa funziona.",
    proTerm: "Si rinnova ogni mese. Disdica quando vuole.",
    proTermYear: "Sono {price} al mese. Disdica quando vuole.",
    soon: "Presto disponibile",
    soonNote: "Business Pro aprirà a breve. Inizi con Free e passi a Pro più avanti.",
    chooseFree: "Entra gratis",
    choosePro: "Entra con Business Pro",
    working: "Un momento…",
    either: "Poi controllerà il Suo profilo.",
    growLead: "Business Pro riguarda solo il Network. Cerca articoli, video, backlink e gli altri strumenti di crescita?",
    growLink: "Vedi i piani Grow",
    errors: {
      signin: "Acceda di nuovo, per favore.",
      not_found: "Questo sito non è stato trovato nel Suo account.",
      unavailable: "Business Pro non si può ancora acquistare. Può iniziare con Free.",
      generic: "Qualcosa è andato storto. Riprovi, per favore.",
    },
  },
  locked: {
    menuLabel: "richiede un piano",
    badge: "Incluso in un piano",
    cta: "Vedi i piani",
    points: "Oppure usi i Suoi punti per avere Grow gratis",
    recorded: "Registrato nella vera dashboard di RepGet",
    back: "Torna alla mia dashboard",
    homeTitle: "Ecco la Sua dashboard",
    homeBody: "{domain} è nel RepGet Network. Ecco tutto ciò che oggi è aperto per Lei.",
    openTitle: "Aperto per Lei",
    open: {
      feed: { title: "Il Network", body: "Conosca altre aziende, racconti a cosa lavora e si faccia notare." },
      improvements: "Guardiamo il Suo sito una volta e, se troviamo qualcosa, Le mostriamo la cosa più utile da sistemare.",
      redesign: "Il nostro team ridisegna il Suo sito. Chieda un preventivo, è gratuito.",
      website: "Non ha ancora un sito o ne serve un altro? Il nostro team lo crea con Lei.",
      earn: { title: "Guadagni crediti e punti", body: "Inviti aziende, torni ogni giorno e raccolga punti per avere Grow gratis." },
    },
    toolsTitle: "Con un piano ha anche",
    toolsBody: "Guardi cosa fa ogni strumento.",
  },
};

const de: NetworkJoinCopy = {
  join: {
    title: "Werden Sie Teil des Networks",
    heading: "Wie möchten Sie dabei sein?",
    intro: "{name} erhält in beiden Fällen ein eigenes öffentliches Profil. Sie können Ihre Wahl jederzeit ändern.",
    month: "Monatlich",
    year: "Jährlich",
    period: "Zahlweise für Business Pro",
    save: "{n} % sparen",
    perMonth: "/ Monat",
    perYear: "/ Jahr",
    freeName: "Free",
    freeDesc: "Ein vollständiges Profil und alles, um andere Unternehmen kennenzulernen.",
    freeTerm: "Ohne Karte",
    proDesc: "Für Unternehmen, die mit mehr Menschen sprechen und sehen wollen, was wirkt.",
    proTerm: "Verlängert sich monatlich. Jederzeit kündbar.",
    proTermYear: "Das sind {price} im Monat. Jederzeit kündbar.",
    soon: "Bald verfügbar",
    soonNote: "Business Pro startet in Kürze. Beginnen Sie mit Free und wechseln Sie später.",
    chooseFree: "Kostenlos beitreten",
    choosePro: "Mit Business Pro beitreten",
    working: "Einen Moment…",
    either: "Danach prüfen Sie Ihr Profil.",
    growLead: "Business Pro gilt nur für das Network. Suchen Sie Artikel, Videos, Backlinks und die anderen Wachstumswerkzeuge?",
    growLink: "Die Grow-Tarife ansehen",
    errors: {
      signin: "Bitte melden Sie sich erneut an.",
      not_found: "Diese Website wurde in Ihrem Konto nicht gefunden.",
      unavailable: "Business Pro kann noch nicht gekauft werden. Sie können mit Free beginnen.",
      generic: "Etwas ist schiefgelaufen. Bitte versuchen Sie es erneut.",
    },
  },
  locked: {
    menuLabel: "benötigt einen Tarif",
    badge: "In einem Tarif enthalten",
    cta: "Tarife ansehen",
    points: "Oder lösen Sie Ihre Punkte für Grow gratis ein",
    recorded: "Im echten RepGet-Dashboard aufgenommen",
    back: "Zurück zu meinem Dashboard",
    homeTitle: "Willkommen in Ihrem Dashboard",
    homeBody: "{domain} ist im RepGet Network. Das alles steht Ihnen heute offen.",
    openTitle: "Für Sie offen",
    open: {
      feed: { title: "Das Network", body: "Lernen Sie andere Unternehmen kennen, zeigen Sie Ihre Arbeit und werden Sie gesehen." },
      improvements: "Wir sehen uns Ihre Website einmal an und zeigen Ihnen, falls wir etwas finden, was sich am meisten zu verbessern lohnt.",
      redesign: "Unser Team gestaltet Ihre Website neu. Fragen Sie ein Angebot an, es kostet nichts.",
      website: "Noch keine Website oder eine weitere nötig? Unser Team erstellt sie mit Ihnen.",
      earn: { title: "Credits und Punkte sammeln", body: "Laden Sie Unternehmen ein, kommen Sie täglich wieder und sammeln Sie Punkte für Grow gratis." },
    },
    toolsTitle: "Mit einem Tarif erhalten Sie außerdem",
    toolsBody: "Sehen Sie, was jedes Werkzeug kann.",
  },
};

const ro: NetworkJoinCopy = {
  join: {
    title: "Intrați în Network",
    heading: "Cum doriți să vă înscrieți?",
    intro: "{name} va avea propriul profil public în ambele cazuri. Puteți schimba alegerea oricând.",
    month: "Lunar",
    year: "Anual",
    period: "Cum plătiți Business Pro",
    save: "Economisiți {n}%",
    perMonth: "/ lună",
    perYear: "/ an",
    freeName: "Free",
    freeDesc: "Un profil complet și tot ce vă trebuie ca să cunoașteți alte afaceri.",
    freeTerm: "Fără card",
    proDesc: "Pentru afacerile care vor să vorbească cu mai mulți oameni și să vadă ce funcționează.",
    proTerm: "Se reînnoiește lunar. Anulați oricând.",
    proTermYear: "Înseamnă {price} pe lună. Anulați oricând.",
    soon: "Disponibil în curând",
    soonNote: "Business Pro se deschide în scurt timp. Începeți cu Free și treceți la Pro mai târziu.",
    chooseFree: "Intru gratuit",
    choosePro: "Intru cu Business Pro",
    working: "Un moment…",
    either: "Apoi vă verificați profilul.",
    growLead: "Business Pro este doar pentru Network. Căutați articole, videoclipuri, backlinkuri și celelalte instrumente de creștere?",
    growLink: "Vedeți planurile Grow",
    errors: {
      signin: "Autentificați-vă din nou, vă rugăm.",
      not_found: "Acest site nu a fost găsit în contul dumneavoastră.",
      unavailable: "Business Pro nu poate fi cumpărat încă. Puteți începe cu Free.",
      generic: "Ceva nu a mers. Încercați din nou, vă rugăm.",
    },
  },
  locked: {
    menuLabel: "necesită un plan",
    badge: "Inclus într-un plan",
    cta: "Vedeți planurile",
    points: "Sau folosiți punctele pentru Grow gratuit",
    recorded: "Înregistrat în panoul RepGet real",
    back: "Înapoi la panoul meu",
    homeTitle: "Bun venit în panoul dumneavoastră",
    homeBody: "{domain} este în RepGet Network. Iată tot ce aveți deschis astăzi.",
    openTitle: "Deschis pentru dumneavoastră",
    open: {
      feed: { title: "Network", body: "Cunoașteți alte afaceri, arătați la ce lucrați și faceți-vă remarcați." },
      improvements: "Ne uităm o dată la site-ul dumneavoastră și, dacă găsim ceva, vă arătăm cel mai important lucru de reparat.",
      redesign: "Echipa noastră vă reproiectează site-ul. Cereți o ofertă, nu costă nimic.",
      website: "Nu aveți încă un site sau vă trebuie altul? Echipa noastră îl face împreună cu dumneavoastră.",
      earn: { title: "Câștigați credite și puncte", body: "Invitați afaceri, reveniți în fiecare zi și strângeți puncte pentru Grow gratuit." },
    },
    toolsTitle: "Cu un plan aveți și",
    toolsBody: "Vedeți ce face fiecare instrument.",
  },
};

export const NETWORK_JOIN_COPY: Record<Locale, NetworkJoinCopy> = { en, es, fr, it, de, ro };
