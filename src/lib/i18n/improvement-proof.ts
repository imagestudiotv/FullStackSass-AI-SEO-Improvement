import type { Locale } from "@/lib/i18n/config";
import type { CheckId, PhoneProblem } from "@/lib/opportunities/proof";

import { checksCopy } from "./improvement-checks";
import type { ChecksCopy } from "./improvement-checks/types";

/**
 * The proof of a website improvement (Daniel, 15 Dec: real proof, no
 * before/after): the in-app page, the dashboard card and the email. Six
 * languages, formal address (usted / vous / Lei / Sie / dumneavoastră).
 * {placeholders} go through format(); "one|many" through plural().
 */
export type ProofCopy = {
  /** Section headings on the page. */
  title: string;
  fixTitle: string;
  lookTitle: string;
  /** Under the proof's picture: {date}. */
  pictureNote: string;
  /** Alt text of the proof's picture: {domain}. */
  pictureAlt: string;
  /** Written in the marked spot on the customer's phone screen: {thing} is kinds[...] ("A contact form"). */
  marker: string;
  /** Headings above each kind of proof. */
  speedTitle: string;
  pagesTitle: string;
  servicesTitle: string;
  blogTitle: string;
  phoneTitle: string;
  checksTitle: string;
  /** The two bars: today's page, and a fast one. */
  speedToday: string;
  speedFast: string;
  speedSource: string;
  /** {seconds}. */
  seconds: string;
  speedLine: string;
  speedGood: string;
  /** {path}, {status}. */
  pageStatus: string;
  pageBroken: string;
  /** Beside an address: the server's answer, {status}. */
  statusLabel: string;
  /** Beside an address whose answer was not kept. */
  notOpening: string;
  /** Under a cut list of addresses: {count} more. */
  morePages: string;
  notFound: string;
  noPage: string;
  hasPage: string;
  serviceMissing: string;
  serviceHas: string;
  /** {date}; {days}, through plural() (Romanian has three forms). */
  blogLast: string;
  blogDays: string;
  phone: Record<PhoneProblem, string>;
  checks: Record<CheckId, string>;
  /** The page's list of every problem found. "one|many", {count}. */
  listTitle: string;
  listHelp: string;
  /** Beside the first one. */
  biggest: string;
  /** Beside one the customer already asked for. */
  asked: string;
  /** On the dashboard card: "one|many", {count} more problems. */
  moreFound: string;
  /** The deeper checks' headings and notes (improvement-checks/), filled in by improvementProofCopy. */
  facts: ChecksCopy;
};

type OwnCopy = Omit<ProofCopy, "facts">;

const en: OwnCopy = {
  title: "The problem on your website",
  fixTitle: "How we fix it",
  lookTitle: "How it will look",
  pictureNote: "Your website on {date}",
  pictureAlt: "A picture of {domain}, as our check saw it",
  marker: "Missing here: {thing}",
  speedTitle: "Time until your page shows on a phone",
  pagesTitle: "Pages that do not open",
  servicesTitle: "Your services and their pages",
  blogTitle: "Your blog",
  phoneTitle: "What goes wrong on a phone",
  checksTitle: "What we looked for and did not find",
  speedToday: "Your website today",
  speedFast: "A fast website",
  speedSource: "Measured with Google PageSpeed, on a phone",
  seconds: "{seconds} s",
  speedLine: "On a phone, the main part of your page appears after {seconds} seconds.",
  speedGood: "Google calls a page fast at {seconds} seconds or less.",
  pageStatus: "{path} does not open (error {status})",
  pageBroken: "{path} does not open",
  statusLabel: "Error {status}",
  notOpening: "Does not open",
  morePages: "And {count} more",
  notFound: "Not found",
  noPage: "No page",
  hasPage: "Has a page",
  serviceMissing: "{name}: no page of its own",
  serviceHas: "{name}: has a page",
  blogLast: "Last article: {date}",
  blogDays: "{days} days without a new article",
  phone: {
    no_viewport: "The page is not set up for phones, so it opens as a tiny desktop page",
    fixed_width: "The page has a fixed width that does not fit a phone",
    tiny_text: "Some text is too small to read on a phone",
    horizontal_scroll: "Visitors must scroll sideways to read the page",
    zoom_disabled: "Visitors cannot zoom in",
  },
  checks: {
    contact_form: "A contact form on the homepage",
    phone_link: "A phone number to tap and call",
    whatsapp: "A WhatsApp button",
    email_link: "An email address to click",
    booking_tool: "An online booking tool",
    booking_page: "A page to book on",
    reviews: "Customer reviews on the homepage",
    faq_section: "Questions and answers on the homepage",
    faq_page: "A questions and answers page",
    newsletter: "A newsletter sign-up",
    lead_form: "A form on the homepage",
    clear_button: "A clear button at the top of the homepage",
    blog_link: "A link to a blog",
    blog_articles: "Blog articles",
    second_language: "A second language",
  },
  listTitle: "We found {count} problem on {domain}|We found {count} problems on {domain}",
  listHelp: "The biggest one comes first. Choose one to see the proof and how we fix it.",
  biggest: "Biggest",
  asked: "Requested",
  moreFound: "{count} more problem found|{count} more problems found",
};

const es: OwnCopy = {
  title: "El problema en su web",
  fixTitle: "Cómo lo solucionamos",
  lookTitle: "Cómo quedará",
  pictureNote: "Su web el {date}",
  pictureAlt: "Una imagen de {domain}, tal como la vio nuestra revisión",
  marker: "Falta aquí: {thing}",
  speedTitle: "Tiempo hasta que su página aparece en un móvil",
  pagesTitle: "Páginas que no se abren",
  servicesTitle: "Sus servicios y sus páginas",
  blogTitle: "Su blog",
  phoneTitle: "Qué falla en un móvil",
  checksTitle: "Lo que buscamos y no encontramos",
  speedToday: "Su web hoy",
  speedFast: "Una web rápida",
  speedSource: "Medido con Google PageSpeed, en un móvil",
  seconds: "{seconds} s",
  speedLine: "En un móvil, la parte principal de su página aparece a los {seconds} segundos.",
  speedGood: "Para Google, una página es rápida con {seconds} segundos o menos.",
  pageStatus: "{path} no se abre (error {status})",
  pageBroken: "{path} no se abre",
  statusLabel: "Error {status}",
  notOpening: "No se abre",
  morePages: "Y {count} más",
  notFound: "No encontrado",
  noPage: "Sin página",
  hasPage: "Tiene página",
  serviceMissing: "{name}: sin página propia",
  serviceHas: "{name}: tiene página",
  blogLast: "Último artículo: {date}",
  blogDays: "{days} días sin un artículo nuevo",
  phone: {
    no_viewport: "La página no está preparada para móviles y se abre como una página de ordenador diminuta",
    fixed_width: "La página tiene un ancho fijo que no cabe en un móvil",
    tiny_text: "Parte del texto es demasiado pequeño para leerlo en un móvil",
    horizontal_scroll: "Los visitantes tienen que desplazarse hacia los lados para leer la página",
    zoom_disabled: "Los visitantes no pueden ampliar la página",
  },
  checks: {
    contact_form: "Un formulario de contacto en la página de inicio",
    phone_link: "Un número de teléfono que se pueda tocar para llamar",
    whatsapp: "Un botón de WhatsApp",
    email_link: "Una dirección de correo en la que se pueda hacer clic",
    booking_tool: "Una herramienta de reservas online",
    booking_page: "Una página para reservar",
    reviews: "Opiniones de clientes en la página de inicio",
    faq_section: "Preguntas y respuestas en la página de inicio",
    faq_page: "Una página de preguntas y respuestas",
    newsletter: "Una suscripción al boletín",
    lead_form: "Un formulario en la página de inicio",
    clear_button: "Un botón claro en la parte superior de la página de inicio",
    blog_link: "Un enlace a un blog",
    blog_articles: "Artículos de blog",
    second_language: "Un segundo idioma",
  },
  listTitle: "Hemos encontrado {count} problema en {domain}|Hemos encontrado {count} problemas en {domain}",
  listHelp: "El más importante va primero. Elija uno para ver la prueba y cómo lo solucionamos.",
  biggest: "El más importante",
  asked: "Solicitado",
  moreFound: "{count} problema más encontrado|{count} problemas más encontrados",
};

const fr: OwnCopy = {
  title: "Le problème sur votre site",
  fixTitle: "Comment nous le réglons",
  lookTitle: "Le résultat",
  pictureNote: "Votre site le {date}",
  pictureAlt: "Une image de {domain}, tel que notre vérification l'a vu",
  marker: "Il manque ici : {thing}",
  speedTitle: "Temps avant que votre page s'affiche sur un mobile",
  pagesTitle: "Les pages qui ne s'ouvrent pas",
  servicesTitle: "Vos services et leurs pages",
  blogTitle: "Votre blog",
  phoneTitle: "Ce qui ne va pas sur un mobile",
  checksTitle: "Ce que nous avons cherché sans le trouver",
  speedToday: "Votre site aujourd'hui",
  speedFast: "Un site rapide",
  speedSource: "Mesuré avec Google PageSpeed, sur un mobile",
  seconds: "{seconds} s",
  speedLine: "Sur un mobile, la partie principale de votre page apparaît après {seconds} secondes.",
  speedGood: "Pour Google, une page est rapide à {seconds} secondes ou moins.",
  pageStatus: "{path} ne s'ouvre pas (erreur {status})",
  pageBroken: "{path} ne s'ouvre pas",
  statusLabel: "Erreur {status}",
  notOpening: "Ne s'ouvre pas",
  morePages: "Et {count} de plus",
  notFound: "Introuvable",
  noPage: "Pas de page",
  hasPage: "A une page",
  serviceMissing: "{name} : pas de page dédiée",
  serviceHas: "{name} : a une page",
  blogLast: "Dernier article : {date}",
  blogDays: "{days} jours sans nouvel article",
  phone: {
    no_viewport: "La page n'est pas prévue pour les mobiles et s'ouvre comme une minuscule page d'ordinateur",
    fixed_width: "La page a une largeur fixe qui ne tient pas sur un mobile",
    tiny_text: "Une partie du texte est trop petite pour être lue sur un mobile",
    horizontal_scroll: "Les visiteurs doivent faire défiler la page sur le côté pour la lire",
    zoom_disabled: "Les visiteurs ne peuvent pas agrandir la page",
  },
  checks: {
    contact_form: "Un formulaire de contact sur la page d'accueil",
    phone_link: "Un numéro de téléphone à toucher pour appeler",
    whatsapp: "Un bouton WhatsApp",
    email_link: "Une adresse e-mail cliquable",
    booking_tool: "Un outil de réservation en ligne",
    booking_page: "Une page pour réserver",
    reviews: "Des avis de clients sur la page d'accueil",
    faq_section: "Des questions et réponses sur la page d'accueil",
    faq_page: "Une page de questions et réponses",
    newsletter: "Une inscription à la newsletter",
    lead_form: "Un formulaire sur la page d'accueil",
    clear_button: "Un bouton clair en haut de la page d'accueil",
    blog_link: "Un lien vers un blog",
    blog_articles: "Des articles de blog",
    second_language: "Une deuxième langue",
  },
  listTitle: "Nous avons trouvé {count} problème sur {domain}|Nous avons trouvé {count} problèmes sur {domain}",
  listHelp: "Le plus important vient en premier. Choisissez-en un pour voir la preuve et comment nous le réglons.",
  biggest: "Le plus important",
  asked: "Demandé",
  moreFound: "{count} autre problème trouvé|{count} autres problèmes trouvés",
};

const it: OwnCopy = {
  title: "Il problema sul suo sito",
  fixTitle: "Come lo risolviamo",
  lookTitle: "Come apparirà",
  pictureNote: "Il suo sito il {date}",
  pictureAlt: "Un'immagine di {domain}, come l'ha visto il nostro controllo",
  marker: "Qui manca: {thing}",
  speedTitle: "Tempo prima che la sua pagina appaia su uno smartphone",
  pagesTitle: "Pagine che non si aprono",
  servicesTitle: "I suoi servizi e le loro pagine",
  blogTitle: "Il suo blog",
  phoneTitle: "Cosa non funziona su uno smartphone",
  checksTitle: "Cosa abbiamo cercato e non trovato",
  speedToday: "Il suo sito oggi",
  speedFast: "Un sito veloce",
  speedSource: "Misurato con Google PageSpeed, su uno smartphone",
  seconds: "{seconds} s",
  speedLine: "Su uno smartphone, la parte principale della sua pagina appare dopo {seconds} secondi.",
  speedGood: "Per Google una pagina è veloce con {seconds} secondi o meno.",
  pageStatus: "{path} non si apre (errore {status})",
  pageBroken: "{path} non si apre",
  statusLabel: "Errore {status}",
  notOpening: "Non si apre",
  morePages: "E altre {count}",
  notFound: "Non trovato",
  noPage: "Nessuna pagina",
  hasPage: "Ha una pagina",
  serviceMissing: "{name}: nessuna pagina dedicata",
  serviceHas: "{name}: ha una pagina",
  blogLast: "Ultimo articolo: {date}",
  blogDays: "{days} giorni senza un nuovo articolo",
  phone: {
    no_viewport: "La pagina non è predisposta per gli smartphone e si apre come una minuscola pagina da computer",
    fixed_width: "La pagina ha una larghezza fissa che non entra in uno smartphone",
    tiny_text: "Parte del testo è troppo piccola da leggere su uno smartphone",
    horizontal_scroll: "I visitatori devono scorrere di lato per leggere la pagina",
    zoom_disabled: "I visitatori non possono ingrandire la pagina",
  },
  checks: {
    contact_form: "Un modulo di contatto sulla home page",
    phone_link: "Un numero di telefono da toccare per chiamare",
    whatsapp: "Un pulsante WhatsApp",
    email_link: "Un indirizzo email cliccabile",
    booking_tool: "Uno strumento di prenotazione online",
    booking_page: "Una pagina per prenotare",
    reviews: "Recensioni dei clienti sulla home page",
    faq_section: "Domande e risposte sulla home page",
    faq_page: "Una pagina di domande e risposte",
    newsletter: "Un'iscrizione alla newsletter",
    lead_form: "Un modulo sulla home page",
    clear_button: "Un pulsante chiaro in cima alla home page",
    blog_link: "Un link a un blog",
    blog_articles: "Articoli del blog",
    second_language: "Una seconda lingua",
  },
  listTitle: "Abbiamo trovato {count} problema su {domain}|Abbiamo trovato {count} problemi su {domain}",
  listHelp: "Il più importante è il primo. Ne scelga uno per vedere la prova e come lo risolviamo.",
  biggest: "Il più importante",
  asked: "Richiesto",
  moreFound: "{count} altro problema trovato|{count} altri problemi trovati",
};

const de: OwnCopy = {
  title: "Das Problem auf Ihrer Website",
  fixTitle: "So beheben wir es",
  lookTitle: "So wird es aussehen",
  pictureNote: "Ihre Website am {date}",
  pictureAlt: "Ein Bild von {domain}, wie unsere Prüfung es gesehen hat",
  marker: "Hier fehlt: {thing}",
  speedTitle: "Zeit, bis Ihre Seite auf dem Handy erscheint",
  pagesTitle: "Seiten, die sich nicht öffnen",
  servicesTitle: "Ihre Leistungen und ihre Seiten",
  blogTitle: "Ihr Blog",
  phoneTitle: "Was auf dem Handy nicht stimmt",
  checksTitle: "Was wir gesucht und nicht gefunden haben",
  speedToday: "Ihre Website heute",
  speedFast: "Eine schnelle Website",
  speedSource: "Gemessen mit Google PageSpeed, auf einem Handy",
  seconds: "{seconds} s",
  speedLine: "Auf einem Handy erscheint der wichtigste Teil Ihrer Seite nach {seconds} Sekunden.",
  speedGood: "Für Google ist eine Seite mit {seconds} Sekunden oder weniger schnell.",
  pageStatus: "{path} öffnet sich nicht (Fehler {status})",
  pageBroken: "{path} öffnet sich nicht",
  statusLabel: "Fehler {status}",
  notOpening: "Öffnet sich nicht",
  morePages: "Und {count} weitere",
  notFound: "Nicht gefunden",
  noPage: "Keine Seite",
  hasPage: "Hat eine Seite",
  serviceMissing: "{name}: keine eigene Seite",
  serviceHas: "{name}: hat eine Seite",
  blogLast: "Letzter Artikel: {date}",
  blogDays: "{days} Tage ohne neuen Artikel",
  phone: {
    no_viewport: "Die Seite ist nicht für Handys eingerichtet und öffnet sich als winzige Computerseite",
    fixed_width: "Die Seite hat eine feste Breite, die nicht auf ein Handy passt",
    tiny_text: "Ein Teil des Textes ist auf dem Handy zu klein zum Lesen",
    horizontal_scroll: "Besucher müssen seitlich scrollen, um die Seite zu lesen",
    zoom_disabled: "Besucher können die Seite nicht vergrößern",
  },
  checks: {
    contact_form: "Ein Kontaktformular auf der Startseite",
    phone_link: "Eine Telefonnummer zum Antippen und Anrufen",
    whatsapp: "Eine WhatsApp-Schaltfläche",
    email_link: "Eine anklickbare E-Mail-Adresse",
    booking_tool: "Eine Online-Terminbuchung",
    booking_page: "Eine Seite zum Buchen",
    reviews: "Kundenbewertungen auf der Startseite",
    faq_section: "Fragen und Antworten auf der Startseite",
    faq_page: "Eine Seite mit Fragen und Antworten",
    newsletter: "Eine Newsletter-Anmeldung",
    lead_form: "Ein Formular auf der Startseite",
    clear_button: "Eine klare Schaltfläche oben auf der Startseite",
    blog_link: "Ein Link zu einem Blog",
    blog_articles: "Blogartikel",
    second_language: "Eine zweite Sprache",
  },
  listTitle: "Wir haben {count} Problem auf {domain} gefunden|Wir haben {count} Probleme auf {domain} gefunden",
  listHelp: "Das wichtigste steht zuerst. Wählen Sie eines, um den Beleg und unsere Lösung zu sehen.",
  biggest: "Am wichtigsten",
  asked: "Angefragt",
  moreFound: "{count} weiteres Problem gefunden|{count} weitere Probleme gefunden",
};

// Romanian plurals have three forms: "one|few|other" (lib/i18n/format.ts).
const ro: OwnCopy = {
  title: "Problema de pe site-ul dumneavoastră",
  fixTitle: "Cum o rezolvăm",
  lookTitle: "Cum va arăta",
  pictureNote: "Site-ul dumneavoastră pe {date}",
  pictureAlt: "O imagine a site-ului {domain}, așa cum l-a văzut verificarea noastră",
  marker: "Lipsește aici: {thing}",
  speedTitle: "Timpul până când pagina dumneavoastră apare pe telefon",
  pagesTitle: "Pagini care nu se deschid",
  servicesTitle: "Serviciile dumneavoastră și paginile lor",
  blogTitle: "Blogul dumneavoastră",
  phoneTitle: "Ce nu merge bine pe telefon",
  checksTitle: "Ce am căutat și nu am găsit",
  speedToday: "Site-ul dumneavoastră azi",
  speedFast: "Un site rapid",
  speedSource: "Măsurat cu Google PageSpeed, pe telefon",
  seconds: "{seconds} s",
  speedLine: "Pe telefon, partea principală a paginii apare după {seconds} secunde.",
  speedGood: "Pentru Google, o pagină este rapidă la {seconds} secunde sau mai puțin.",
  pageStatus: "{path} nu se deschide (eroare {status})",
  pageBroken: "{path} nu se deschide",
  statusLabel: "Eroare {status}",
  notOpening: "Nu se deschide",
  morePages: "Și încă {count}",
  notFound: "Negăsit",
  noPage: "Fără pagină",
  hasPage: "Are pagină",
  serviceMissing: "{name}: fără pagină proprie",
  serviceHas: "{name}: are pagină",
  blogLast: "Ultimul articol: {date}",
  blogDays: "{days} zi fără un articol nou|{days} zile fără un articol nou|{days} de zile fără un articol nou",
  phone: {
    no_viewport: "Pagina nu este pregătită pentru telefon și se deschide ca o pagină de calculator minusculă",
    fixed_width: "Pagina are o lățime fixă care nu încape pe un telefon",
    tiny_text: "O parte din text este prea mică pentru a fi citită pe telefon",
    horizontal_scroll: "Vizitatorii trebuie să deruleze lateral ca să citească pagina",
    zoom_disabled: "Vizitatorii nu pot mări pagina",
  },
  checks: {
    contact_form: "Un formular de contact pe prima pagină",
    phone_link: "Un număr de telefon de atins pentru a suna",
    whatsapp: "Un buton WhatsApp",
    email_link: "O adresă de e-mail pe care se poate da clic",
    booking_tool: "Un sistem de programări online",
    booking_page: "O pagină pentru programări",
    reviews: "Recenzii ale clienților pe prima pagină",
    faq_section: "Întrebări și răspunsuri pe prima pagină",
    faq_page: "O pagină cu întrebări și răspunsuri",
    newsletter: "O înscriere la newsletter",
    lead_form: "Un formular pe prima pagină",
    clear_button: "Un buton clar în partea de sus a primei pagini",
    blog_link: "Un link către un blog",
    blog_articles: "Articole de blog",
    second_language: "O a doua limbă",
  },
  listTitle: "Am găsit {count} problemă pe {domain}|Am găsit {count} probleme pe {domain}|Am găsit {count} de probleme pe {domain}",
  listHelp: "Cea mai importantă este prima. Alegeți una pentru a vedea dovada și cum o rezolvăm.",
  biggest: "Cea mai importantă",
  asked: "Solicitată",
  moreFound: "Încă {count} problemă găsită|Încă {count} probleme găsite|Încă {count} de probleme găsite",
};

export const IMPROVEMENT_PROOF_COPY: Record<Locale, OwnCopy> = { en, es, fr, it, de, ro };

export const improvementProofCopy = (locale: Locale): ProofCopy => ({ ...IMPROVEMENT_PROOF_COPY[locale], facts: checksCopy(locale) });
