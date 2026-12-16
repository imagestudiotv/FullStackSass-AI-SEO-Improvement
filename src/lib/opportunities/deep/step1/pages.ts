import * as cheerio from "cheerio";

import { pathOfUrl } from "../page";
import type { PageFacts, PageLink } from "../types";

/** What the rules of step 1 need to know about a page: its language, whether it matters, what its title says without the brand. Pure. */

/* ------------------------------------------------------------- language */

const LANGUAGES = new Set("en es fr it de ro pt nl pl sv da fi no nb cs sk sl hr sr bg hu el tr ru uk ar he zh ja ko et lv lt ca eu gl sq mk mt ga is fa hi th vi id".split(" "));

/** "/es/contacto" -> "es"; null without a language at the front of the path. */
export function languagePrefix(path: string): string | null {
  const first = (path.split("/")[1] ?? "").toLowerCase();
  if (!/^[a-z]{2}([-_][a-z]{2})?$/.test(first)) return null;
  const code = first.slice(0, 2);
  return LANGUAGES.has(code) ? code : null;
}

/** The part of the website a page belongs to. Its address says it best: <html lang> is often left in the theme's language. */
export function languageOf(page: Pick<PageFacts, "path" | "lang">, home: Pick<PageFacts, "lang">): string {
  return languagePrefix(page.path) ?? page.lang ?? home.lang ?? "?";
}

/** A language's homepage among the pages read: "/" or "/es", or the one the homepage names as its version. */
export function homepageOf(language: string, pages: readonly PageFacts[]): PageFacts | null {
  const home = pages[0];
  if (!home) return null;
  if (languageOf(home, home) === language) return home;
  const named = home.versions.find((version) => version.lang === language)?.key;
  return pages.find((page) => page.key === named) ?? pages.find((page) => languagePrefix(page.path) === language && page.path.split("/").filter(Boolean).length === 1) ?? null;
}

export const isHomepage = (page: PageFacts, pages: readonly PageFacts[]) => page.path === "/" || page === pages[0] || homepageOf(languageOf(page, pages[0]), pages) === page;

/** The same page in other languages has the same problem: shown once, in the language that comes first. */
export function withoutTranslations<T extends { page: PageFacts }>(items: readonly T[]): T[] {
  const kept: T[] = [];
  for (const item of items) {
    const translated = kept.some(({ page }) => page.key !== item.page.key && (page.versions.some((version) => version.key === item.page.key) || item.page.versions.some((version) => version.key === page.key)));
    if (!translated) kept.push(item);
  }
  return kept;
}

/* ----------------------------------------------------- pages that matter */

const plainText = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

/** Wherever it stands in the last part of an address, it says: legal, account, shop screen, made for the owner. */
const NEVER =
  /(^|[-_])(privacy|cookies?|gdpr|legal|legales|legali|legale|mentions|impressum|imprint|datenschutz\w*|agb|cgv|cgu|disclaimer|policy|politica|politique|politik|terms|termini|terminos|termeni|conditions|condizioni|condiciones|conditii|bedingungen|refunds?|returns?|resi|shipping|spedizion\w*|envios|livraisons?|versand|livrare|rimborsi?|reembolsos?|widerruf\w*|rambursare|contact\w*|contatt\w*|kontakt\w*|login|log-in|signin|signup|sign-in|sign-up|anmelden|registrier\w*|registrati|register|registro|connexion|password|contrasena|passwort|parola|account|cuenta|compte|konto|cont|profile?|dashboard|checkout|cart|basket|carrello|carrito|panier|warenkorb|cos|thanks?|thank-you|grazie|gracias|merci|danke|multumim|unsubscribe|affiliat\w*|afiliad\w*|affili\w*|afilier\w*|sitemap|testing|sample|template|elementor|lorem|coming-soon|404|search|galler\w*|galeri\w*|\w*galerie)([-_]|$)/;

/** Only as the whole last part of an address: as a word in a longer one it may name a service ("team-building"). */
const PLAIN =
  /^(about|about-(us|me)|chi-siamo|sobre|sobre-(nosotros|mi)|quienes-somos|nosotros|a-propos(-de-nous)?|qui-(sommes-nous|suis-je)|ueber-(uns|mich)|uber-uns|despre|despre-(noi|mine)|cine-suntem|company|azienda|empresa|entreprise|unternehmen|companie|team|our-team|staff|equipo|equipe|echipa|story|our-story|history|storia|historia|histoire|geschichte|mission|values|pricing|prices?|price-list|prezzi|listino|listino-prezzi|tarif(s|as|e)?|precios|prix|preise|preturi|plans?|rates|faqs?|domande-frequenti|preguntas-frecuentes|questions-frequentes|haeufige-fragen|intrebari-frecvente|blog|news|press|stampa|prensa|presse|media|careers?|jobs?|work-with-us|lavora-con-noi|empleo|karriere|cariere|gallery|galleria|galeria|galerie|portfolio|portafolio|portofoliu|projects?|progetti|proyectos|projets|projekte|proiecte|our-work|works?|lavori|trabajos|realisations|referenzen|case-studies|success-stories|testimonials?|reviews?|recensioni|dicono-di-noi|opiniones|avis|temoignages|bewertungen|recenzii|help|support|docs|documentation|guides?|resources?|risorse|recursos|ressources|resurse|downloads?|newsletter|events?|eventi|eventos|evenements|veranstaltungen|evenimente|partners?|partenaires|clients?|clienti|clientes|kunden|links?|cerca|buscar|recherche|suche|cautare|menu|home|index|homepage|shop|store|tienda|negozio|boutique|magazin|prodotti|products?|productos|produits|produkte|produse|services?|servizi|servicios|leistungen|servicii|locations?|sedi|features|tools?|demo|test|booking|(book|reserve|reserver|reservar|prenota|rezerva)(-.*)?|prenotazioni|reservas?|reservations?|reservierung|rezervari|trending|explore|discover|directions|dove-siamo|donde-estamos|anfahrt|welcome|start)$/;

/** Pages in these folders are entries (posts, products, people, projects, manuals): they are named after themselves. */
const ENTRY_FOLDER =
  /^(blog|posts?|news|editorial\w*|articles?|articoli|magazine|journal|insights|category|tag|author|docs|documentation|help|support|knowledge|knowledge-base|kb|wiki|guides?|products?|product-category|product-tag|prodott[oi]|productos?|produits?|produkte?|produse?|shop|store|tienda|negozio|boutique|collections?|portfolio|portafolio|projects?|progett[oi]|proyectos?|projets?|projekte?|proiecte?|works?|case-stud(y|ies)|success-stories|galler(y|ies|ia)|team|staff|people|members?|profiles?|users?|authors?|events?|eventi|eventos|testimonials?|reviews?|jobs?|careers?|tools?|legal|elementor|templates?|network|community|forum|@.*)$/;

const segmentsOf = (path: string) => {
  const parts = plainText(path).replace(/\.(html?|php|aspx?)$/, "").split("/").filter(Boolean);
  return languagePrefix(path) ? parts.slice(1) : parts;
};

/**
 * A page about something the business does: a service, an offer, a place.
 * Legal, contact, account and overview pages may have a short title and no
 * link to them; posts, products, people and projects are named after
 * themselves. An address nobody can read ("/page-12") is judged by its title.
 */
export function aboutTheBusiness(page: PageFacts, pages: readonly PageFacts[]): boolean {
  if (page.noindex || isHomepage(page, pages)) return false;
  const parts = segmentsOf(page.path);
  const last = parts.at(-1);
  if (!last || NEVER.test(last) || PLAIN.test(last)) return false;
  if (parts.some((part) => part.startsWith("@")) || parts.slice(0, -1).some((part) => ENTRY_FOLDER.test(part) || NEVER.test(part))) return false;
  const named = [page.title, page.h1[0]].filter((text): text is string => Boolean(text)).map((text) => plainText(text).split(/[|–—]/)[0].trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""));
  return !named.some((name) => PLAIN.test(name) || (name.split("-").length <= 4 && NEVER.test(name)));
}

/** A page whose job is to list others: what it links to is where a visitor looks for it. */
export function isOverview(page: PageFacts): boolean {
  const last = segmentsOf(page.path).at(-1) ?? "";
  return PLAIN.test(last) || ENTRY_FOLDER.test(last) || /(^|[-_])(services?|servizi|servicios|leistungen|servicii|locations?|sedi|areas?|zone|zonas|products?|prodotti|productos|produkte|portfolio|projects?|progetti|sitemap|search)([-_]|$)/.test(last);
}

/* --------------------------------------------------------------- titles */

const compact = (text: string) => plainText(text).replace(/[^\p{L}\p{N}]+/gu, "");
const SEPARATOR = /\s*[|•·»]\s*|\s+[-–—:]\s+|:\s+/;
/** Words that say nothing on their own, in the six languages. */
const LITTLE = new Set("a an and at by for from in of on or our the to with your di da de del della dei delle e ed il la le lo gli i per con su un una uno al alla nel nella el los las y en para por con su sus o du des et les un une au aux pour avec sur der die das und im in von vom zu zum zur mit fur am si cu pentru din la pe ale al lui".split(" "));

const titleWords = (text: string) =>
  plainText(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 0 && !LITTLE.has(word));

/** "imagestudio" of "www.imagestudio.com"; of "shop.example.co.uk", "example". */
function hostName(url: string): string {
  try {
    const parts = new URL(url).hostname.toLowerCase().replace(/^www\./, "").split(".");
    const names = parts.slice(0, -1).filter((part, index, all) => !(index === all.length - 1 && all.length > 1 && part.length <= 3));
    return (names.at(-1) ?? "").replace(/[^a-z0-9]/g, "");
  } catch {
    return "";
  }
}

/** The business's own name inside the titles: the part that is the domain's name, or stands in a third of the titles. */
export function brandParts(pages: readonly PageFacts[]): Set<string> {
  const brands = new Set<string>();
  const host = hostName(pages[0]?.url ?? "");
  if (host) brands.add(host);
  const seen = new Map<string, number>();
  // Different titles only: one title on many pages is a problem to show, not a name.
  const titles = new Set(pages.flatMap((page) => page.title ?? []));
  for (const title of titles) {
    const parts = title.split(SEPARATOR).map(compact).filter(Boolean);
    if (parts.length > 1) for (const part of new Set([parts[0], parts[parts.length - 1]])) seen.set(part, (seen.get(part) ?? 0) + 1);
  }
  for (const [part, count] of seen) if (count >= 3 && count * 3 >= titles.size) brands.add(part);
  return brands;
}

/** What a title says without the business's name: its real words. */
export function titleSays(title: string, brands: ReadonlySet<string>): string[] {
  const parts = title.split(SEPARATOR).filter((part) => compact(part) && !brands.has(compact(part)));
  let words = titleWords(parts.join(" "));
  // "Drone Image Studio": the name without a sign in between.
  for (const take of [1, 2, 3, 4]) {
    if (words.length >= take && brands.has(words.slice(-take).join(""))) {
      words = words.slice(0, -take);
      break;
    }
  }
  return words;
}

/** Written without spaces between words: its words cannot be counted. */
export const uncountable = (title: string) => /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(title);

/** The address as a person reads it, with the page's number where that is all it has, short enough for a line. */
export function shownAddress(url: string): string {
  const number = /[?&](page_id|p)=\d+/.exec(url)?.[0].slice(1);
  const path = `${pathOfUrl(url)}${number ? `?${number}` : ""}`;
  return path.length > 90 ? `${path.slice(0, 89)}…` : path;
}

/** "Home", as a website builder names the first page. */
export const HOME_WORDS = /^(home|homepage|home ?page|start|startseite|inicio|pagina principal|accueil|page d accueil|acasa|prima pagina|pagina iniziale|index|welcome|untitled|new page)$/;

/* ---------------------------------------------------------------- links */

/**
 * The page a link leads to. WordPress writes "/?page_id=12" for a page without
 * its own address: without the number it would look like the homepage.
 */
export function linkId(link: Pick<PageLink, "key" | "url">): string {
  const number = /[?&](page_id|p)=(\d+)/.exec(link.url);
  return number ? `${link.key}?${number[2]}` : link.key;
}

/** Entries that only a script shows when pressed, in a menu: the language, the search, the phone's menu button are no pages. */
const NO_PAGES = /^(menu|navigation|navigazione|nav|open|close|search|cerca|buscar|rechercher|suche|cauta|cart|account|login|sign in|language|lingua|idioma|langue|sprache|limba|theme|more|english|italiano|espanol|francais|deutsch|romana|[a-z]{2})\b/;

/**
 * A menu whose entries are not in the page until a script opens them. What is
 * in such a menu cannot be seen here, so nothing may be called missing from it.
 */
export function menuNeedsScript(homepageHtml: string | null): boolean {
  if (!homepageHtml) return true;
  const $ = cheerio.load(homepageHtml);
  return $("header, nav, [role=navigation], [role=menubar]")
    .find("[aria-haspopup]:not([aria-haspopup=false]), button[aria-expanded], [role=button][aria-expanded]")
    .toArray()
    .some((element) => {
      const entry = $(element);
      const name = plainText(entry.text()).replace(/\s+/g, " ").trim();
      if (!name || NO_PAGES.test(name)) return false;
      const controlled = entry.attr("aria-controls");
      const inside = controlled ? $(`[id="${controlled.replace(/["\\]/g, "")}"]`).find("a[href]").length : 0;
      const around = entry.closest("li, [class*=dropdown], [class*=submenu], [class*=menu-item]").find("a[href]").not(entry).length || entry.parent().find("a[href]").not(entry).length;
      return inside === 0 && around === 0;
    });
}

/**
 * Whether the homepage's code names this page anywhere, not only in a plain
 * link: sliders, pop-ups and buttons keep their addresses in settings that a
 * script reads (a real homepage had a service in a slider, 15 Dec).
 */
export function homepageNames(homepageHtml: string, path: string): boolean {
  const code = homepageHtml.replace(/\\\//g, "/").replace(/%2F/gi, "/").toLowerCase();
  const wanted = [path, encodeURI(path)].map((form) => form.toLowerCase().replace(/\/+$/, ""));
  return wanted.some((form) => {
    for (let at = code.indexOf(form); at !== -1; at = code.indexOf(form, at + 1)) {
      if (!/[a-z0-9_-]/.test(code[at + form.length] ?? " ")) return true;
    }
    return false;
  });
}
