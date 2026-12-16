import { normalizeLanguage } from "@/lib/websites/languages";

/**
 * Words that say what a page is, in every language RepGet writes articles in.
 *
 * One list for the two places that judge a page by its address: the site
 * reader (lib/quality/site-reader.ts) and the pages worth linking
 * (lib/articles/useful-pages.ts). Each had its own, and neither knew all nine
 * languages: a Romanian site's /servicii, /preturi and /despre-noi were pages
 * without a name, so they were never read.
 *
 * The words are as an address has them: lowercase, without accents, words
 * joined by hyphens (foldAddress turns any address into that form). The
 * types make a language that is missing here a compile error; the test
 * compares the languages with SUPPORTED_LANGUAGES. Pure: no database, no
 * network, no model.
 */
export const ARTICLE_LANGUAGES = ["English", "Spanish", "French", "Italian", "German", "Portuguese", "Dutch", "Polish", "Romanian"] as const;
export type ArticleLanguage = (typeof ARTICLE_LANGUAGES)[number];

/** In the order a word of several meanings is read (the site's own language decides first, see pageKinds). */
export const PAGE_KINDS = ["about", "service", "product", "shop", "menu", "collection", "pricing", "contact", "work", "blog"] as const;
export type PageKind = (typeof PAGE_KINDS)[number];

type Words = Record<ArticleLanguage, string>;

const PAGE_WORDS: Record<PageKind, Words> = {
  about: {
    English: "about about-us aboutus about-me who-we-are our-story story history team our-team",
    Spanish: "sobre sobre-nosotros quienes-somos nosotros empresa equipo nuestra-historia",
    French: "a-propos apropos qui-sommes-nous equipe histoire notre-histoire",
    Italian: "chi-siamo chisiamo storia azienda studio la-nostra-storia",
    German: "uber-uns ueber-uns unternehmen geschichte uber-mich ueber-mich das-team",
    Portuguese: "sobre sobre-nos quem-somos empresa equipa equipe a-nossa-historia",
    Dutch: "over-ons over-mij overons wie-zijn-wij ons-verhaal ons-team",
    Polish: "o-nas o-mnie onas o-firmie kim-jestesmy zespol nasza-historia",
    Romanian: "despre despre-noi despre-mine cine-suntem echipa echipa-noastra povestea-noastra",
  },
  service: {
    English: "services service what-we-do solutions offer offers",
    Spanish: "servicios servicio soluciones nuestros-servicios",
    French: "prestations nos-services nos-prestations",
    Italian: "servizi servizio soluzioni offerta cosa-facciamo",
    German: "leistungen dienstleistungen angebot loesungen losungen",
    Portuguese: "servicos servico solucoes",
    Dutch: "diensten dienst dienstverlening oplossingen aanbod wat-we-doen",
    Polish: "uslugi usluga oferta rozwiazania co-robimy",
    Romanian: "servicii serviciu serviciile-noastre oferta solutii ce-facem",
  },
  product: {
    English: "products product",
    Spanish: "productos producto",
    French: "produits produit nos-produits",
    Italian: "prodotti prodotto",
    German: "produkte produkt",
    Portuguese: "produtos produto",
    Dutch: "producten product",
    Polish: "produkty produkt",
    Romanian: "produse produs produsele-noastre",
  },
  shop: {
    English: "shop store online-shop online-store webshop",
    Spanish: "tienda tienda-online",
    French: "boutique boutique-en-ligne magasin",
    Italian: "negozio negozio-online bottega",
    German: "shop onlineshop online-shop laden",
    Portuguese: "loja loja-online",
    Dutch: "winkel webwinkel webshop shop",
    Polish: "sklep sklep-internetowy sklep-online",
    Romanian: "magazin magazin-online",
  },
  menu: {
    English: "menu menus our-menu food-menu",
    Spanish: "menu menus la-carta nuestra-carta",
    French: "menu menus la-carte notre-carte nos-plats",
    Italian: "menu il-menu",
    German: "speisekarte menue menu speisen",
    Portuguese: "cardapio ementa menu",
    Dutch: "menukaart menu de-kaart",
    Polish: "menu jadlospis",
    Romanian: "meniu meniul meniul-nostru",
  },
  collection: {
    English: "collections collection catalog catalogue",
    Spanish: "colecciones coleccion catalogo",
    French: "collections collection catalogue",
    Italian: "collezioni collezione catalogo",
    German: "kollektionen kollektion sortiment katalog",
    Portuguese: "colecoes colecao catalogo",
    Dutch: "collecties collectie assortiment catalogus",
    Polish: "kolekcje kolekcja asortyment katalog",
    Romanian: "colectii colectie catalog sortiment",
  },
  pricing: {
    English: "pricing prices price price-list plans packages rates fees",
    Spanish: "precios tarifas paquetes lista-de-precios",
    French: "tarifs prix forfaits nos-tarifs",
    Italian: "prezzi listino listino-prezzi tariffe pacchetti costi",
    German: "preise preisliste pakete kosten",
    Portuguese: "precos precario tabela-de-precos planos pacotes",
    Dutch: "prijzen prijslijst tarieven pakketten",
    Polish: "cennik ceny pakiety",
    Romanian: "preturi pret lista-de-preturi tarife pachete",
  },
  contact: {
    English: "contact contact-us contacts location locations find-us",
    Spanish: "contacto contactos contactanos",
    French: "contact contactez-nous nous-contacter",
    Italian: "contatti contatto dove-siamo",
    German: "kontakt anfahrt impressum",
    Portuguese: "contato contatos contacto contactos fale-conosco onde-estamos",
    Dutch: "contact contacteer-ons vestigingen",
    Polish: "kontakt lokalizacja",
    Romanian: "contact contacte contactati-ne locatii unde-ne-gasesti",
  },
  work: {
    English: "portfolio work works our-work projects case-studies case-study clients gallery",
    Spanish: "portafolio proyectos trabajos clientes galeria",
    French: "realisations projets references galerie",
    Italian: "lavori progetti clienti galleria",
    German: "projekte referenzen kunden galerie",
    Portuguese: "portfolio projetos trabalhos clientes galeria",
    Dutch: "projecten referenties portfolio klanten",
    Polish: "realizacje projekty portfolio klienci galeria",
    Romanian: "portofoliu proiecte lucrari clienti galerie realizari",
  },
  blog: {
    English: "blog news articles journal magazine",
    Spanish: "blog noticias articulos",
    French: "blog actualites articles",
    Italian: "blog notizie articoli",
    German: "blog aktuelles magazin ratgeber",
    Portuguese: "blog noticias artigos",
    Dutch: "blog nieuws artikelen",
    Polish: "blog aktualnosci artykuly poradnik",
    Romanian: "blog noutati stiri articole",
  },
};

/** Folders that only hold product categories, as shop systems name them. The collection words count as well. */
const PRODUCT_CATEGORY = new Set(
  (
    "product-category product-categories shop-category categoria-producto categoria-prodotto categoria-produto categorie-produit " +
    "produkt-kategorie produktkategorie productcategorie product-categorie kategoria-produktu kategorie-produktow categorie-produs categorii-produse"
  ).split(" "),
);
/** A category folder that is the shop's on a shop and the blog's everywhere else (shopSite decides). */
const ANY_CATEGORY = new Set("category categories categoria categorias categorie categorii kategorie kategorien kategoria kategorii".split(" "));

/** Carts, accounts, filters and searches: never read, never linked. A whole folder only: "cos" is a Romanian cart, "/cos-cadou" a gift basket. */
const CART = "cart basket checkout carrito cesta panier caisse carrello cassa warenkorb kasse carrinho winkelwagen winkelmand afrekenen koszyk zamowienie cos cosul-meu cos-de-cumparaturi finalizare-comanda finalizare".split(" ");
const PRIVATE = (
  "account my-account login logout register sign-in signin sign-up signup search wishlist compare " +
  "mi-cuenta iniciar-sesion buscar mon-compte connexion recherche il-mio-account accedi cerca mein-konto anmelden suche minha-conta pesquisa " +
  "mijn-account inloggen zoeken moje-konto logowanie rejestracja szukaj contul-meu autentificare inregistrare cautare favorite " +
  "filter filtre filtru filtro filtr orderby sort"
).split(" ");
const LEGAL = (
  "privacy privacy-policy cookie cookies cookie-policy terms terms-and-conditions gdpr legal politica-de-confidentialitate confidentialitate termeni-si-conditii termeni politica-cookies " +
  "privacybeleid algemene-voorwaarden voorwaarden polityka-prywatnosci regulamin politica-de-privacidade termos-e-condicoes politica-de-privacidad aviso-legal " +
  "mentions-legales cgv datenschutz agb informativa-privacy"
).split(" ");
const CARTS = new Set(CART);
const NEVER = new Set([...CART, ...PRIVATE, ...LEGAL]);

/** Letters that keep their mark when an accent is taken off the others. */
const LETTERS: Record<string, string> = { ł: "l", ß: "ss", ø: "o", æ: "ae", œ: "oe", đ: "d" };

/** One folder, word or name without accents and in lowercase: "Prețuri" -> "preturi", "Usługi" -> "uslugi". */
export function foldAddress(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[łßøæœđ]/g, (letter) => LETTERS[letter]);
}

/** The folders of an address's path, folded; [] for the homepage or no address. */
export function addressFolders(url: string): string[] {
  try {
    return foldAddress(decodeURIComponent(new URL(url).pathname)).split("/").filter(Boolean);
  } catch {
    return [];
  }
}

const KINDS = new Map<string, { kind: PageKind; language: ArticleLanguage }[]>();
for (const kind of PAGE_KINDS) {
  for (const language of ARTICLE_LANGUAGES) {
    for (const word of PAGE_WORDS[kind][language].split(" ")) KINDS.set(word, [...(KINDS.get(word) ?? []), { kind, language }]);
  }
}

/** The article language behind "ro-RO", "ro" or "Romanian"; null when it is none of the nine. */
export function articleLanguage(value: string | null | undefined): ArticleLanguage | null {
  const known = normalizeLanguage((value ?? "").trim().split(/[-_]/)[0] ?? "");
  return ARTICLE_LANGUAGES.find((language) => language === known) ?? null;
}

/**
 * What a folder or word of an address says the page is. Some words differ by
 * language - "magazin" is a Romanian shop and a German magazine - so the
 * site's own language decides when it is known and has the word; otherwise
 * every meaning counts, in the order of PAGE_KINDS.
 */
export function pageKinds(word: string, language?: string | null): PageKind[] {
  const meanings = KINDS.get(word) ?? [];
  const own = articleLanguage(language);
  const mine = own ? meanings.filter((meaning) => meaning.language === own) : [];
  return [...new Set((mine.length > 0 ? mine : meanings).map((meaning) => meaning.kind))];
}

/** Every word of these kinds in all nine languages. */
export function wordsOf(kinds: readonly PageKind[]): string[] {
  return [...new Set(kinds.flatMap((kind) => ARTICLE_LANGUAGES.flatMap((language) => PAGE_WORDS[kind][language].split(" "))))];
}

/** A cart, an account, a legal page, a search or a filtered list, in any of the nine languages. */
export function utilityPage(url: string): boolean {
  return addressFolders(url).some((folder) => NEVER.has(folder));
}

/* ------------------------------------------------------------------------ */
/* Online shops                                                             */
/* ------------------------------------------------------------------------ */

export type ShopSite = {
  /** The site sells online: it has a cart, a shop system, or several product pages. */
  shop: boolean;
  /** /category/... holds its products. On WordPress that folder is the blog's: its shops use /product-category/. */
  plainCategories: boolean;
  /** Folders that have pages below them in the list: in a shop, its categories. */
  parents: ReadonlySet<string>;
};

const SHOP_SYSTEM = /woocommerce|cdn\.shopify|myshopify|prestashop|magento|opencart|product_cat/i;
const WORDPRESS = /wp-(?:content|includes|json|sitemap)|post-sitemap|page-sitemap|post_tag|product_cat/i;
/** WordPress, from the addresses its pages load or the names of its sitemap files. Its /category/ folder is the blog's. */
export const isWordPress = (signals: string[]): boolean => WORDPRESS.test(signals.join(" "));
/** Product pages that make a site a shop when nothing else says so. */
const MANY_PRODUCTS = 4;

const SELLING = new Set(wordsOf(["product", "shop"]));
const COLLECTIONS = new Set([...wordsOf(["collection"]), ...PRODUCT_CATEGORY]);

/** Without the language folder many sites open their addresses with: /ro/produse/x. */
const withoutLanguage = (folders: string[]) => (folders.length > 1 && /^[a-z]{2}(?:-[a-z]{2})?$/.test(folders[0]) ? folders.slice(1) : folders);

/** Whether a site is an online shop, from its known addresses and what its homepage loads (script and style addresses, sitemap names). */
export function shopSite(urls: string[], signals: string[] = []): ShopSite {
  const parents = new Set<string>();
  let products = 0;
  let cart = false;
  for (const url of urls) {
    const folders = withoutLanguage(addressFolders(url));
    if (folders.some((folder) => CARTS.has(folder))) cart = true;
    if (folders.length > 1) parents.add(folders.slice(0, -1).join("/"));
    if (folders.length > 1 && (SELLING.has(folders[0]) || COLLECTIONS.has(folders[0]))) products += 1;
  }
  const seen = [...signals, ...urls.slice(0, 200)].join(" ");
  const shop = cart || SHOP_SYSTEM.test(seen) || products >= MANY_PRODUCTS;
  return { shop, plainCategories: shop && !WORDPRESS.test(seen), parents };
}

/** A shop's category or product page; null for every other page, and on a site that is no shop. */
export function shopPage(url: string, site: ShopSite): "category" | "product" | null {
  if (!site.shop) return null;
  const folders = withoutLanguage(addressFolders(url));
  if (folders.length < 2 || folders.some((folder) => NEVER.has(folder)) || /(?:^|\/)page\/\d+/.test(folders.join("/"))) return null;
  const [first, ...below] = folders;
  if (COLLECTIONS.has(first) || (site.plainCategories && ANY_CATEGORY.has(first))) {
    // Shopify: /collections/<name>/products/<product>.
    return below.slice(0, -1).some((folder) => SELLING.has(folder)) ? "product" : "category";
  }
  if (!SELLING.has(first)) return null;
  if (below.length > 1 && (COLLECTIONS.has(below[0]) || ANY_CATEGORY.has(below[0]))) return "category";
  return site.parents.has(folders.join("/")) ? "category" : "product";
}
