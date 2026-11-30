import { findLinkTargets } from "@/lib/backlinks/sitemap";
import { fetchHomepage, type PageSnapshot } from "@/lib/websites/crawl";
import { isPublicWebsiteUrl } from "@/lib/websites/url";

/**
 * Reading more of the customer's site than its homepage (quality v2,
 * REPORT.md Step 1.1).
 *
 * Today's analysis reads the homepage alone, and a homepage is a shop
 * window: a slogan, three pictures and a "Contact us". The business's real
 * services, prices, city and years in business live one click away, on the
 * About, Services, Pricing and Contact pages. So the homepage's own links
 * (and the sitemap, when the homepage links to almost nothing) name up to
 * MAX_PAGES key pages, which are read with the same guarded fetch as the
 * homepage (fetchHomepage: every redirect hop re-checked against private
 * addresses, a 15-second deadline and a 2 MB cap per page).
 *
 * Same site only: a page whose address, or whose redirects, leave the
 * homepage's host (or its www twin) is not read.
 *
 * Bounded: at most MAX_PAGES pages, PAGE_CHARS of text each and TOTAL_CHARS
 * across the homepage and all of them, so the model's input (and its cost)
 * has a ceiling whatever the site looks like. A page that fails is skipped:
 * reading fewer pages is never a reason to fail the analysis.
 */

export const MAX_PAGES = 10;
/** Text kept from one key page. */
export const PAGE_CHARS = 6_000;
/** Text kept across the homepage and every key page. */
export const TOTAL_CHARS = 60_000;
/** Pages fetched at the same time: polite to a small site, quick enough for onboarding. */
const CONCURRENCY = 3;
/** No new page is started after this long; the ones in flight still finish (each has its own deadline). */
const DEADLINE_MS = 60_000;
/** Below this many candidates from the homepage's links, the sitemap is read too. */
const SITEMAP_BELOW = 3;

export type SitePage = {
  url: string;
  /** Why it was picked; "home" for the homepage. */
  role: PageRole | "home";
  title: string | null;
  text: string;
};

export type PageRole = "about" | "services" | "pricing" | "contact" | "work" | "blog";

/**
 * Words in a page's address that say what the page is, in the five
 * languages RepGet serves and a few common variants. Matched against whole
 * path segments (or a segment's hyphen-separated words), so /about-us and
 * /chi-siamo count and /aboutique does not.
 */
const ROLE_WORDS: Record<PageRole, string[]> = {
  about: [
    "about", "about-us", "aboutus", "who-we-are", "our-story", "story", "history", "team", "our-team",
    "chi-siamo", "chisiamo", "storia", "azienda", "studio",
    "sobre", "sobre-nosotros", "quienes-somos", "nosotros", "empresa", "equipo",
    "a-propos", "apropos", "qui-sommes-nous", "equipe", "histoire",
    "uber-uns", "ueber-uns", "about-me", "unternehmen", "geschichte",
  ],
  services: [
    "services", "service", "what-we-do", "solutions", "products", "product", "offer", "offers",
    "servizi", "servizio", "prodotti", "soluzioni", "offerta", "cosa-facciamo",
    "servicios", "servicio", "productos", "soluciones",
    "prestations", "produits", "nos-services",
    "leistungen", "dienstleistungen", "produkte", "angebot", "loesungen",
  ],
  pricing: [
    "pricing", "prices", "price", "plans", "packages", "rates", "fees",
    "prezzi", "listino", "tariffe", "pacchetti", "costi",
    "precios", "tarifas", "paquetes",
    "tarifs", "prix", "forfaits",
    "preise", "pakete", "kosten",
  ],
  contact: [
    "contact", "contact-us", "contacts", "location", "locations", "find-us",
    "contatti", "contatto", "dove-siamo",
    "contacto", "contactos", "contactanos",
    "nous-contacter",
    "kontakt", "anfahrt", "impressum",
  ],
  work: [
    "portfolio", "work", "works", "our-work", "projects", "case-studies", "case-study", "clients", "gallery",
    "lavori", "progetti", "clienti", "galleria",
    "proyectos", "trabajos", "clientes", "galeria",
    "realisations", "projets", "references",
    "projekte", "referenzen", "kunden",
  ],
  blog: ["blog", "news", "articles", "journal", "notizie", "noticias", "actualites", "aktuelles", "magazine"],
};

/** How many pages of each kind are worth reading; blog posts show what the site writes about. */
const ROLE_LIMITS: Record<PageRole, number> = { about: 2, services: 3, pricing: 1, contact: 1, work: 1, blog: 3 };
/** The order in which kinds are filled when there are more candidates than MAX_PAGES. */
const ROLE_ORDER: PageRole[] = ["about", "services", "pricing", "contact", "work", "blog"];

/** Addresses never worth reading for a profile: carts, logins, legal pages, files, archives. */
const SKIP = [
  /\.(xml|json|txt|pdf|jpe?g|png|gif|webp|svg|css|js|zip|mp4|mp3)$/i,
  /(^|\/)(wp-content|wp-admin|wp-json|feed|rss|tag|tags|category|categories|author|page)(\/|$)/i,
  /(^|\/)(cart|checkout|account|login|register|signin|sign-in|search)(\/|$)/i,
  /(^|\/)(privacy|cookie|cookies|terms|gdpr|legal)(\/|$|-)/i,
];

/** The host without "www.", so a site and its www twin count as one. */
function bareHost(url: URL): string {
  return url.hostname.toLowerCase().replace(/^www\./, "");
}

/** Same site as the homepage: same scheme family and host (or its www twin). */
export function sameSite(candidate: string, homepage: string): boolean {
  try {
    const a = new URL(candidate);
    const b = new URL(homepage);
    return (a.protocol === "https:" || a.protocol === "http:") && bareHost(a) === bareHost(b);
  } catch {
    return false;
  }
}

/** What kind of page an address is, from its path; null when it is none of them. */
export function roleOf(url: string): PageRole | null {
  let path: string;
  try {
    path = decodeURIComponent(new URL(url).pathname).toLowerCase().replace(/\/+$/, "");
  } catch {
    return null;
  }
  if (!path || SKIP.some((pattern) => pattern.test(path))) return null;
  const segments = path.split("/").filter(Boolean);
  // A post under a blog section: /blog/<slug> (not /blog itself, which is a list).
  if (segments.length >= 2 && ROLE_WORDS.blog.includes(segments[0])) return "blog";
  // A dated post: /2026/05/<slug>.
  if (segments.length >= 3 && /^\d{4}$/.test(segments[0]) && /^\d{1,2}$/.test(segments[1])) return "blog";
  // Pages are judged by their first two levels: /services/wedding-film is a service page.
  for (const segment of segments.slice(0, 2)) {
    const words = new Set([segment, ...segment.split(/[-_]/)]);
    for (const role of ROLE_ORDER) {
      if (role === "blog") continue;
      if (ROLE_WORDS[role].some((word) => words.has(word))) return role;
    }
  }
  return null;
}

/** Strips query and fragment, so one page is one address. */
function canonical(url: string): string | null {
  try {
    const parsed = new URL(url);
    parsed.hash = "";
    parsed.search = "";
    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * The key pages to read, from candidate addresses (homepage links first,
 * then the sitemap's): same site, not the homepage, at most ROLE_LIMITS of
 * each kind and MAX_PAGES in all, filled kind by kind in ROLE_ORDER.
 */
export function pickKeyPages(candidates: string[], homepage: string, max = MAX_PAGES): { url: string; role: PageRole }[] {
  const home = canonical(homepage);
  const byRole = new Map<PageRole, string[]>();
  const seen = new Set<string>();
  for (const raw of candidates) {
    const url = canonical(raw);
    if (!url || url === home || seen.has(url) || !sameSite(url, homepage) || !isPublicWebsiteUrl(url)) continue;
    seen.add(url);
    const role = roleOf(url);
    if (!role) continue;
    const list = byRole.get(role) ?? [];
    if (list.length < ROLE_LIMITS[role]) list.push(url);
    byRole.set(role, list);
  }
  const picked: { url: string; role: PageRole }[] = [];
  // One of each kind first, then the rest, so ten blog posts never crowd out the About page.
  for (let round = 0; round < 3 && picked.length < max; round++) {
    for (const role of ROLE_ORDER) {
      const url = byRole.get(role)?.[round];
      if (url && picked.length < max) picked.push({ url, role });
    }
  }
  return picked;
}

export type ReadSiteDeps = {
  fetchPage?: (url: string) => Promise<PageSnapshot>;
  sitemapUrls?: (homepage: string) => Promise<string[]>;
  now?: () => number;
};

async function sitemapUrls(homepage: string): Promise<string[]> {
  const found = await findLinkTargets(homepage);
  return found.ok ? found.pages.map((page) => page.url) : [];
}

/**
 * The homepage and up to MAX_PAGES key pages, each with its address and its
 * text, homepage first. Never throws: a page that cannot be read is left out.
 */
export async function readKeyPages(homepage: PageSnapshot, deps: ReadSiteDeps = {}): Promise<SitePage[]> {
  const fetchPage = deps.fetchPage ?? ((url: string) => fetchHomepage(url, isPublicWebsiteUrl));
  const now = deps.now ?? Date.now;
  const started = now();

  let candidates = homepage.internalUrls;
  if (pickKeyPages(candidates, homepage.finalUrl).length < SITEMAP_BELOW) {
    const fromSitemap = await (deps.sitemapUrls ?? sitemapUrls)(homepage.finalUrl).catch(() => [] as string[]);
    candidates = [...candidates, ...fromSitemap];
  }
  const picked = pickKeyPages(candidates, homepage.finalUrl);

  const pages: SitePage[] = [
    { url: homepage.finalUrl, role: "home", title: homepage.title, text: homepage.text.slice(0, TOTAL_CHARS) },
  ];
  const read: (SitePage | null)[] = new Array(picked.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < picked.length && now() - started < DEADLINE_MS) {
      const index = next++;
      const { url, role } = picked[index];
      try {
        const page = await fetchPage(url);
        // Redirected off the site (or to its homepage): not a key page of this site.
        if (!sameSite(page.finalUrl, homepage.finalUrl) || canonical(page.finalUrl) === canonical(homepage.finalUrl)) continue;
        const text = page.text.slice(0, PAGE_CHARS);
        if (text.trim().length < 40) continue;
        read[index] = { url: page.finalUrl, role, title: page.title, text };
      } catch {
        // A page that fails is skipped; the analysis goes on with what it has.
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, picked.length) }, worker));

  let total = pages[0].text.length;
  const urls = new Set([canonical(pages[0].url)]);
  for (const page of read) {
    if (!page || urls.has(canonical(page.url))) continue;
    const room = TOTAL_CHARS - total;
    if (room < 200) break;
    const text = page.text.slice(0, room);
    pages.push({ ...page, text });
    urls.add(canonical(page.url));
    total += text.length;
  }
  return pages;
}
