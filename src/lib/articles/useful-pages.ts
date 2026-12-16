/**
 * Pages of a customer's site that help a reader of ANY article on it.
 *
 * Strict matching (link-inventory.ts) links a page only when it shares two
 * distinctive words with the article. On a small site that is often nothing:
 * a SaaS site with a 10-page sitemap (home, pricing, example report,
 * showcase, partners, privacy, terms...) never shares two words with an
 * article about "AI visibility tools", and the first article of a new
 * customer went out on 2026-12-02 with no link to their site at all.
 *
 * So, after the relevant pages, these fill the remaining slots: the product,
 * service, pricing, demo, example or report, case-study or showcase, and
 * contact pages. NEVER privacy, terms, cookie, login, sign-up or cart pages,
 * nor a partner "apply" form - a reader of an article has no use for them.
 *
 * Judged on the page's address and title only, in the languages customers
 * write in. Pure: no database, no network.
 */

import { addressFolders, foldAddress, pageKinds, utilityPage, wordsOf, type PageKind } from "@/lib/websites/article-locales";

export type UsefulKind = "pricing" | "demo" | "example" | "case-study" | "product" | "service" | "contact";

/** Most useful to a reader first: what it costs, trying it, seeing it, then the rest. */
export const KIND_ORDER: readonly UsefulKind[] = ["pricing", "demo", "example", "case-study", "product", "service", "contact"];

/** Lowercase words without accents: "Preços" -> "precos". */
function words(text: string): string[] {
  return foldAddress(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** A page's own name, without the site name most titles end with ("Pricing | Acme"). */
function pageName(title: string | null | undefined): string {
  return (title ?? "").split(/\s+[|–—·•]\s+|\s+-\s+/)[0] ?? "";
}

/** A word list as one space-separated line, padded, for phrase lookups. */
const line = (list: string[]) => ` ${list.join(" ")} `;

/*
  Never a fill-in target. Matched on whole words of the path and the title:
  "apply" catches /partners/apply and "Apply to become a partner".
*/
const EXCLUDED_WORDS = new Set([
  // privacy, terms, cookies, legal notices
  "privacy", "privacidad", "privacidade", "riservatezza", "datenschutz", "confidentialite", "gdpr", "rgpd", "dsgvo",
  "terms", "tos", "termini", "terminos", "termos", "conditions", "condizioni", "condiciones", "condicoes", "agb",
  "nutzungsbedingungen", "cookie", "cookies", "legal", "imprint", "impressum", "disclaimer", "mentions", "aviso",
  "policy", "policies", "eula", "dpa", "subprocessors", "refund", "refunds",
  // accounts
  "login", "logon", "signin", "signup", "register", "registration", "registrati", "registrazione", "registro",
  "registrieren", "inscription", "account", "accounts", "dashboard", "password", "logout", "accedi", "anmelden",
  "connexion", "entrar", "unsubscribe",
  // carts
  "cart", "basket", "checkout", "carrello", "carrito", "panier", "warenkorb", "carrinho", "kasse",
  // application forms
  "apply", "application", "applications", "candidatura", "candidature", "postuler", "bewerben", "bewerbung", "aplicar",
  "careers", "jobs", "lavora", "empleo",
  // utility
  "search", "feed", "sitemap", "thank", "thanks", "grazie", "gracias", "merci", "danke",
]);
const EXCLUDED_PHRASES = [" sign up ", " sign in ", " log in ", " log out ", " create account ", " iniciar sesion ", " thank you "];

/** Words that say what a page is, by kind. */
const KIND_WORDS: Record<UsefulKind, readonly string[]> = {
  pricing: [
    "pricing", "prices", "price", "plans", "plan", "rates", "tariffs", "prezzi", "prezzo", "listino", "tariffe", "abbonamenti",
    "precios", "precio", "tarifas", "planes", "tarifs", "prix", "forfaits", "preise", "preis", "preisliste", "tarife",
    "precos", "preco", "planos", "pret", "preturi", "costs", "cost",
  ],
  demo: ["demo", "demos", "trial", "prova", "prueba", "essai", "testen", "teste", "demonstration", "demonstracao"],
  example: [
    "example", "examples", "sample", "samples", "report", "reports", "template", "templates", "esempio", "esempi",
    "ejemplo", "ejemplos", "informe", "exemple", "exemples", "rapport", "beispiel", "beispiele", "bericht", "exemplo",
    "exemplos", "relatorio", "modelli", "plantillas", "vorlagen",
  ],
  "case-study": [
    "showcase", "portfolio", "casestudy", "casestudies", "customers", "clients", "testimonials", "stories", "results",
    "projects", "work", "progetti", "lavori", "clienti", "casi", "casos", "proyectos", "clientes", "testimonios",
    "realisations", "references", "referenzen", "kunden", "projekte", "portofoliu", "gallery", "galleria", "galeria",
  ],
  product: [
    "product", "products", "features", "feature", "tour", "platform", "software", "solutions", "solution", "tools", "tool",
    "integrations", "prodotti", "prodotto", "funzionalita", "soluzioni", "productos", "producto", "funciones",
    "soluciones", "produits", "produit", "fonctionnalites", "produkte", "produkt", "funktionen", "losungen", "produtos",
    "produto", "recursos", "produse", "api",
  ],
  service: [
    "services", "service", "servizi", "servizio", "servicios", "servicio", "prestations", "leistungen",
    "dienstleistungen", "servicos", "servico", "servicii", "offer", "offers", "offerings", "offerta",
  ],
  contact: [
    "contact", "contacts", "contatti", "contattaci", "contatto", "contacto", "contactenos", "contactanos", "kontakt",
    "contato", "contatos", "booking", "appointment", "quote", "preventivo", "presupuesto", "devis", "angebot", "orcamento",
  ],
};
/** Two-word forms, matched across a path's hyphens: /case-studies, /how-it-works, /get-in-touch. */
const KIND_PHRASES: Partial<Record<UsefulKind, readonly string[]>> = {
  "case-study": [" case study ", " case studies ", " success stories ", " casi studio ", " casos de exito ", " etudes de cas "],
  product: [" how it works ", " come funziona ", " como funciona ", " so funktioniert "],
  demo: [" free trial ", " book a demo ", " request a demo "],
  contact: [" get in touch ", " contact us ", " book a call "],
};

/*
  The rest of the words, in all nine article languages, from the one list the
  site reader uses too (lib/websites/article-locales.ts). Only for a short
  address or title: "how-to-open-an-online-shop" is a post.
*/
const SHARED_KINDS: Partial<Record<UsefulKind, readonly PageKind[]>> = {
  pricing: ["pricing"],
  "case-study": ["work"],
  product: ["product", "shop", "menu", "collection"],
  service: ["service"],
  contact: ["contact"],
};
const SHARED = KIND_ORDER.map((kind) => {
  const all = wordsOf(SHARED_KINDS[kind] ?? []);
  return { kind, words: new Set(all.filter((word) => !word.includes("-"))), phrases: all.filter((word) => word.includes("-")).map((word) => line(word.split("-"))) };
});
/** Folders whose pages are what the site sells: /collections/<x>, /magazin/<x>. */
const SELLS: readonly PageKind[] = ["shop", "menu", "collection", "product"];

/** Words that are never a reason on their own (a "/plan-your-wedding" post is no pricing page). */
const WEAK_IN_LONG_PATHS = new Set(["plan", "plans", "work", "results", "stories", "tool", "tools", "cost", "costs", "offer"]);

/** True for a page that is never offered as a fill-in link: legal, account, cart and application pages. */
export function excludedPage(url: string, title?: string | null): boolean {
  let path: string;
  try {
    path = decodeURIComponent(new URL(url).pathname);
  } catch {
    return true;
  }
  const all = [...words(path), ...words(pageName(title))];
  if (all.some((word) => EXCLUDED_WORDS.has(word)) || utilityPage(url)) return true;
  const text = line(all);
  return EXCLUDED_PHRASES.some((phrase) => text.includes(phrase));
}

function kindOf(list: string[], strict: boolean): UsefulKind | null {
  const text = line(list);
  for (const kind of KIND_ORDER) {
    if (KIND_PHRASES[kind]?.some((phrase) => text.includes(phrase))) return kind;
  }
  for (const kind of KIND_ORDER) {
    if (list.some((word) => KIND_WORDS[kind].includes(word) && !(strict && WEAK_IN_LONG_PATHS.has(word)))) return kind;
  }
  if (strict) return null;
  return SHARED.find((shared) => shared.phrases.some((phrase) => text.includes(phrase)) || list.some((word) => shared.words.has(word)))?.kind ?? null;
}

/**
 * What kind of useful page this is, or null when it is none of them or must
 * never be a fill-in link. The address decides first (its last segment, then
 * the whole path), then the page's own title. A long path - a blog post's
 * slug - only counts on clear words: "/blog/how-to-plan-a-launch" is no
 * pricing page.
 */
export function usefulPageKind(url: string, title?: string | null): UsefulKind | null {
  if (excludedPage(url, title)) return null;
  let segments: string[];
  try {
    segments = decodeURIComponent(new URL(url).pathname)
      .split("/")
      .filter(Boolean);
  } catch {
    return null;
  }
  if (segments.length === 0) return null; // the homepage: linked on the business's name instead
  const last = words(segments[segments.length - 1]);
  const long = last.length > 3;
  const fromPath = kindOf(last, long) ?? (segments.length > 1 ? kindOf(words(segments.join(" ")), true) : null);
  if (fromPath) return fromPath;
  const folder = addressFolders(url).slice(0, -1).find((name) => !/^[a-z]{2}(?:-[a-z]{2})?$/.test(name));
  if (folder && SELLS.includes(pageKinds(folder)[0])) return "product";
  // A title only speaks for a short address: a post titled "Pricing your services" is still a post.
  if (long || segments.length > 2) return null;
  const titleWords = words(pageName(title));
  return titleWords.length > 0 && titleWords.length <= 4 ? kindOf(titleWords, false) : null;
}

/**
 * Words in an article that can carry a link to a page of this kind, most
 * specific first. Only words already in the article are ever linked
 * (link-guard.ts insertLink): nothing is rewritten to make room.
 */
const KIND_ANCHORS: Record<UsefulKind, readonly string[]> = {
  pricing: [
    "pricing plans", "plans and pricing", "pricing page", "pricing", "prices", "price", "prezzi", "prezzo", "listino prezzi",
    "precios", "precio", "tarifas", "tarifs", "prix", "preise", "preis", "preços", "preço", "prețuri", "lista de prețuri",
    "prijzen", "tarieven", "cennik",
  ],
  demo: ["free trial", "book a demo", "demo", "trial", "prova gratuita", "prueba gratuita", "essai gratuit", "kostenlos testen"],
  example: [
    "example report", "sample report", "example reports", "sample reports", "report", "reports", "examples", "example",
    "template", "templates", "esempio", "esempi", "rapporto", "ejemplo", "ejemplos", "informe", "exemple", "rapport",
    "beispiel", "bericht", "exemplo", "relatório", "raport",
  ],
  "case-study": [
    "case studies", "case study", "success stories", "customer stories", "showcase", "portfolio", "casi studio",
    "casos de éxito", "études de cas", "referenzen", "portofoliu",
  ],
  product: ["features", "platform", "product", "software", "funzionalità", "piattaforma", "funciones", "plataforma", "fonctionnalités", "plateforme", "funktionen", "plattform", "onze producten", "nasze produkty", "produsele noastre"],
  service: ["our services", "services", "servizi", "servicios", "prestations", "leistungen", "serviços", "servicii", "diensten", "usługi"],
  contact: [
    "contact us", "get in touch", "contact", "contattaci", "contattarci", "contatti", "contáctanos", "contacto",
    "contactez-nous", "kontakt", "fale conosco", "contato", "contactați-ne", "skontaktuj się z nami", "neem contact op",
  ],
};

export function kindAnchors(kind: UsefulKind): string[] {
  return [...KIND_ANCHORS[kind]];
}

export const kindRank = (kind: UsefulKind) => KIND_ORDER.indexOf(kind);
