/**
 * The words step 2 recognises pages, links and language switchers by, in the
 * six languages. Matched against plain(): lower case, no accents.
 */

export const plain = (text: string): string =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

const anyOf = (words: string) => new RegExp(`(?:^| )(?:${words.trim().split(/\s*\n\s*|\s*,\s*/).join("|")})(?: |$)`);

/**
 * Pages that are fine short, plain, or without reviews and answers: contact,
 * legal, account, galleries and work samples, lists, tools, tests. A page
 * left out by mistake is a problem missed; the other way round is an untrue
 * claim. These count anywhere in an address or heading...
 */
const NOT_SELLING = anyOf(`
  contacts?, contact us, get in touch, contatti, contattaci, contatto, contacto, contactos, contactanos, kontakt, kontaktieren, contactez, contactati, enquiry, enquiries, inquiry
  privacy, datenschutz\\w*, privacidad, confidentialite, confidentialitate, cookies?, gdpr, rgpd, legal notice, legal information, mentions legales, aviso legal, note legali, impressum, imprint, disclaimer, accessibility
  terms, terminos, termini, conditions, condizioni, condiciones, conditii, agb, cgv, cgu, polic(y|ies), politica, politicas, politique, richtlinien?, refunds?, rimborsi
  login, log in, signin, sign in, signup, sign up, register, registrati, registrieren, account, password, dashboard, checkout, cart, basket, warenkorb, panier, carrello, carrito
  thank you, thanks, grazie, gracias, merci, danke, multumim, sitemap, archives?
  galler(y|ies|ia|ie), galeries?, galerien?, galerias?, showreel, portfolios?, portafolios?, case stud(y|ies), featured work, selected work
  about us, chi siamo, sobre nosotros, quienes somos, a propos, qui sommes nous, uber uns, ueber uns, despre noi
  faqs?, testimonials?, recensioni, testimonios, temoignages, kundenstimmen, recenzii, testimoniale
  blog, newsletter, podcasts?, press kit, media kit, careers?, jobs?, karriere, lavora con noi, affiliates?, affiliat(e|ion|ions), afiliad[oa]s?, affiliazione
  docs?, documentation, integrations?, tests?, testing, demo, sample, draft, template, coming soon, untitled, hello world
`);
/** ... and these only as a whole address part or heading: "/events" is a list, "/corporate-events" a service. */
const LIST_PAGE = new RegExp(`^(?:${`
  search, results, ricerca, cerca, buscar, recherche, suche, cautare, tags?, category, categories, author
  fotos?, photos?, pictures, immagini, bilder, images, videos?, reels?, work, our work, projects?, projekte?, progett[oi], proyectos?, projets?, proiecte?, referenzen, referenze, realisations?, lavori, trabajos, lucrari
  shop, store, negozio, tienda, boutique, magazin, products?, prodott[oi], productos?, produits?, produkte?, produse?
  about, nosotros, despre, team, our team, staff, equipo, equipe, echipa, history, storia, historia, histoire, geschichte, story, our story, stories, success stories, mission, philosophy, studio
  questions, domande, preguntas, fragen, intrebari, reviews?, bewertungen, avis
  news, posts?, articles?, articoli, editorial, editoriale, magazine, press, presse, prensa, stampa, events?, eventi, eventos, evenements, veranstaltungen, evenimente, calendar, partners?, partner, sponsors?, vacancies, empleo, cariere
  help, support, guides?, resources?, tools?, downloads?, api, links?, network, directory, community, forum, status, changelog, home, homepage, welcome, success, confirmation, legal, legals, legales, legali
  prices?, pricing, prezzi, precios?, tarife?, tarifs?, preise?, preturi, menu, speisekarte, carta, carte, map, directions, anfahrt, dove siamo, opening hours, orari, horarios
`
  .trim()
  .split(/\s*\n\s*|\s*,\s*/)
  .join("|")})$`);

export const isNotSelling = (text: string): boolean => NOT_SELLING.test(plain(text)) || LIST_PAGE.test(plain(text));

/** A folder or page that holds the services, and one that holds places served. */
const SERVICE_FOLDER = anyOf(`
  services?, our services, servizi, servizio, servicios?, servicii, serviciu, leistung(en)?, dienstleistung(en)?, prestations?, angebote?, offers?, offerta, offerte, ofertas?, oferta, offres?, solutions?, soluzioni, soluciones, losungen, loesungen, solutii
  treatments?, trattament[oi], tratamientos?, traitements?, soins, behandlung(en)?, tratament(e)?, therap(y|ies), what we do, cosa facciamo, que hacemos, was wir tun, ce facem, expertise, practice areas?
`);
const PLACE_FOLDER = /^(locations?|areas?|areas we (serve|cover)|service areas?|sedi|sede|ubicaciones|zonas|zone|standorte?|einsatzgebiete?|agences?|locatii)$/;

export const isServiceFolder = (segment: string): boolean => SERVICE_FOLDER.test(plain(segment));
export const isPlaceFolder = (segment: string): boolean => PLACE_FOLDER.test(plain(segment));

/** Words that say "a service", not which one. */
const ANY_SERVICE = /^(servi[czs]|dienst|leistung|profes|solu|angebot|offer|offr|ofert)/;

/** The words of a service or trade without their endings, so "videos" finds "video" and "impianti" finds "impianto". */
export function stems(text: string): string[] {
  return plain(text)
    .split(" ")
    .filter((word) => word.length >= 4 && !ANY_SERVICE.test(word))
    .map((word) => {
      const singular = word.replace(/(ies|s)$/, "");
      const base = singular.length >= 4 ? singular : word;
      const short = base.replace(/[aeiouy]$/, "");
      return short.length >= 5 ? short : base;
    });
}

/** A way to contact, book or buy, by address or by a button's words: wider than page.ts, because here a hit means "say nothing". */
export const CONTACT_URL =
  /^(tel:|mailto:|sms:|whatsapp:|skype:|viber:)|wa\.me|whatsapp\.com|m\.me\/|messenger\.com|t\.me\/|calendly|booksy|fresha\.|treatwell|simplybook|acuityscheduling|setmore|doctolib|opentable|thefork|booking\.com|cal\.com|typeform|jotform|forms\.gle|google\.com\/forms/i;
export const CONTACT_PAGE =
  /[\/_-](contact\w*|contatt\w*|kontakt\w*|quote|get-a-quote|enquir\w*|inquir\w*|book\w*|prenot\w*|reserv\w*|rezerv\w*|termin\w*|appointment\w*|cita|citas|rendez-vous|preventiv\w*|presupuesto\w*|devis|angebot\w*|anfrage\w*|programare|programari|sign-?up|register|trial|checkout|cart|buy|order|apply)([\/_.?#-]|$)/i;
export const CONTACT_WORDS =
  /\b(contact|get in touch|talk to|speak (to|with)|write (to )?us|message|enquir|inquir|book|quote|call|start|sign up|buy|order|add to cart|request|schedule|reserve|contatt|prenot|preventivo|richied|acquist|chiam|scriv|contacta|reserv|presupuesto|solicit|compr|llam|escrib|contactez|réserv|devis|achet|appel|demand|kontakt|anfrag|buchen|angebot|kaufen|jetzt|anrufen|termin|schreib|rezerv|cumpăr|programe|sună|scrie|cere)/i;
/** Chat, booking and form tools that add themselves with a script. */
export const CONTACT_TOOLS =
  /tawk\.to|intercom|crisp\.chat|tidio|hs-scripts|hsforms|hubspot|joinchat|livechat|zendesk|zopim|drift\.com|whatsapp|chatbot|chaty|chatra|olark|smartsupp|gorgias|calendly|booksy|fresha|treatwell|simplybook|acuityscheduling|setmore|doctolib|opentable|thefork|bookly|amelia|typeform|jotform|forms\.gle|docs\.google\.com\/forms|trafft|bookero|callback|call-?now|click-?to-?(call|chat)/i;

export const REVIEW_SIGN =
  /testimon|(?<![a-z])reviews?(?![a-z])|recension|rese[ñn]a|opinion[ei]|opinii|t[eé]moignage|(?<!\p{L})avis(?!\p{L})|bewertung|kundenstimm|kundenmeinung|referenzen|recenzi|p[ăa]reri|★|⭐|trustpilot|trustindex|elfsight|provenexpert|feefo|yotpo|judge\.me|star-?rating|dicono di noi|(clients?|customers?|patients?|guests?|couples?|people) (say|said|love)/iu;
export const QUESTION_SIGN = /\bfaqs?\b|faq|accordion|(elementor|et_pb|wp|vc)[-_]toggle|toggle[-_](item|content|title)|frequently|common questions|domande|preguntas|questions fr|foire aux|fragen|[îi]ntreb[ăa]ri|q\s?&\s?a\b/i;

/** Language names and codes as a switcher writes them. */
const CODES = ["en", "es", "fr", "it", "de", "ro", "pt", "nl", "pl", "ru", "uk", "el", "tr", "ar", "he", "zh", "ja", "ko", "cs", "sk", "sl", "hr", "sr", "bg", "hu", "sv", "da", "no", "fi", "et", "lv", "lt", "ca", "eu", "gl", "sq", "mk", "hi", "vi", "th", "id"] as const;
const CODE_WORDS = new Set<string>([...CODES, "eng", "ita", "esp", "fra", "deu", "ger", "rou", "rom", "por", "gb", "us", "uk", "gr", "ua", "cz", "cn", "jp", "br", "at", "ch"]);

/** A language's name in itself ("Español"): the same for every reader, so it needs no translation. */
export function ownName(code: string): string {
  try {
    const name = new Intl.DisplayNames([code], { type: "language" }).of(code) ?? code.toUpperCase();
    return name.charAt(0).toLocaleUpperCase(code) + name.slice(1);
  } catch {
    return code.toUpperCase();
  }
}

let names: Set<string> | null = null;
function languageNames(): Set<string> {
  if (names) return names;
  names = new Set();
  for (const reader of ["en", "es", "fr", "it", "de", "ro"]) {
    const display = new Intl.DisplayNames([reader], { type: "language" });
    for (const code of CODES) {
      const name = plain(display.of(code) ?? "");
      // "Catalan" yes, a name of several words no: its parts would be ordinary words.
      if (name.length >= 4 && !name.includes(" ")) names.add(name);
    }
  }
  for (const code of CODES) names.add(plain(ownName(code)));
  for (const form of ["italiana", "espanola", "francaise", "deutsche", "englische", "italienne", "anglaise", "castellano", "romana"]) names.add(form);
  return names;
}

/** "Español", "EN | IT", "Italiano (Italian)", "English version", a flag: a link that changes the language on purpose. */
export function isLanguageName(text: string): boolean {
  if (/[\u{1F1E6}-\u{1F1FF}]{2}/u.test(text)) return true;
  if (/[([](?:en|es|fr|it|de|ro|pt|nl|eng|ita|esp|fra|deu)[)\]]/i.test(text)) return true;
  const words = plain(text).split(" ").filter(Boolean);
  if (words.length === 0) return false;
  return words.every((word) => CODE_WORDS.has(word)) || words.some((word) => languageNames().has(word));
}

/** The language an address is in by its first folder ("/it/..."), or null. */
export function pathLanguage(path: string): string | null {
  const first = /^\/([a-z]{2})(?:-[a-z]{2})?(?:\/|$)/i.exec(path)?.[1]?.toLowerCase();
  return first && (CODES as readonly string[]).includes(first) ? first : null;
}

/** Contact and about pages: fine short, but a reader wants them in their own language. */
const ABOUT_OR_CONTACT = /^(about|about us|contact|contact us|contatti|chi siamo|contacto|sobre nosotros|quienes somos|a propos|qui sommes nous|contactez nous|kontakt|uber uns|ueber uns|despre|despre noi)$/;
export const isAboutOrContact = (segment: string): boolean => ABOUT_OR_CONTACT.test(plain(segment));

/** Legal texts: a link to them in another language costs nobody a customer. */
const LEGAL = anyOf(`
  privacy, datenschutz\\w*, privacidad, confidentialite, confidentialitate, cookies?, gdpr, rgpd, legal, legales, legali, impressum, imprint, disclaimer
  terms, terminos, termini, condizioni, condiciones, conditions generales, conditii, termeni, agb, cgv, cgu, polic(y|ies), refunds?, rimborsi, widerruf\\w*
`);
export const isLegal = (text: string): boolean => LEGAL.test(plain(text));
