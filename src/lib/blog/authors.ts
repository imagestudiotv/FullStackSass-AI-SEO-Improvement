import { isTeamAuthor, TEAM_AUTHOR, TEAM_AUTHOR_PATH } from "@/lib/blog/shared";
import { localePath, type Locale } from "@/lib/i18n/config";
import { FOUNDER } from "@/lib/marketing/founder";

/**
 * Who a post's byline names, for its link and its structured data (Google
 * News readiness, 2026-12-02: review-reports/2026-12-02/dec2-ticket/google-news.md).
 *
 * Google asks for `author` with a name and a url that leads to the author's
 * background, as a Person for a person and an Organization for an
 * organisation (developers.google.com/search/docs/appearance/structured-data/article).
 * The team's byline is the RepGet team: an Organization with its author page
 * (handled by the post's page). A person who writes for the blog is listed
 * here by the exact name the post's Author field holds, with their author
 * page on the blog; any other name stays as before (plain text, and an
 * Organization with its name only) until it is listed.
 *
 * No server-only imports: the byline is drawn by the admin editor's preview
 * in the browser too.
 */

/** Dumitru Culiuc, RepGet's founder, as the blog's named author (Daniel, 2026-12-02). */
export const DUMITRU_AUTHOR = FOUNDER.name;

/** His author page: /blog/author/dumitru-culiuc, and the same under each language's prefix. */
export const DUMITRU_AUTHOR_PATH = "/blog/author/dumitru-culiuc";

/** His portrait on that page and in structured data (600x800, public/images/authors). */
export const DUMITRU_PORTRAIT = { src: "/images/authors/dumitru-culiuc.webp", width: 600, height: 800 } as const;

/** His own site, then his profiles (lib/marketing/founder.ts). */
export const DUMITRU_SAME_AS: readonly string[] = [FOUNDER.website, ...FOUNDER.profiles.map((profile) => profile.url)];

export type PersonAuthorCopy = {
  /** Under his name on his page. */
  role: string;
  /** schema.org jobTitle, with worksFor RepGet. */
  jobTitle: string;
  /** Approved by Daniel in English (2026-12-02); the others are faithful translations. */
  bio: string;
  /** The page's meta description, without its full stop (" - Page N" goes before it). */
  metaDescription: string;
  portraitAlt: string;
  /** The accessible name of his links. */
  linksLabel: string;
  /** His page in a language with no post by him yet; the English ones follow. */
  noneYet: string;
};

export const DUMITRU_COPY: Record<Locale, PersonAuthorCopy> = {
  en: {
    role: "Founder of RepGet and Image Studio",
    jobTitle: "Founder",
    bio: "Dumitru Culiuc is a filmmaker, photographer and creative director, and the founder of Image Studio, a production company based in Rome and Milan. He has worked in photography and film for more than 20 years, on destination weddings, commercials, music videos, documentaries and brand campaigns in Italy and abroad. He also founded RepGet, an AI-powered growth platform, and GrowEco.",
    metaDescription: "Articles by Dumitru Culiuc, filmmaker, photographer and founder of RepGet, on getting found on Google and cited by AI assistants",
    portraitAlt: "Portrait of Dumitru Culiuc",
    linksLabel: "His website and profiles",
    noneYet: "Dumitru's first article is on its way.",
  },
  es: {
    role: "Fundador de RepGet e Image Studio",
    jobTitle: "Fundador",
    bio: "Dumitru Culiuc es cineasta, fotógrafo y director creativo, y el fundador de Image Studio, una productora con sede en Roma y Milán. Lleva más de 20 años trabajando en fotografía y cine, en bodas de destino, anuncios publicitarios, videoclips, documentales y campañas de marca en Italia y en el extranjero. También fundó RepGet, una plataforma de crecimiento impulsada por IA, y GrowEco.",
    metaDescription: "Artículos de Dumitru Culiuc, cineasta, fotógrafo y fundador de RepGet, sobre cómo aparecer en Google y en las respuestas de la IA",
    portraitAlt: "Retrato de Dumitru Culiuc",
    linksLabel: "Su web y sus perfiles",
    noneYet: "Todavía no hay artículos de Dumitru en español.",
  },
  fr: {
    role: "Fondateur de RepGet et d’Image Studio",
    jobTitle: "Fondateur",
    bio: "Dumitru Culiuc est réalisateur, photographe et directeur de création, et le fondateur d’Image Studio, une société de production basée à Rome et à Milan. Il travaille dans la photographie et le cinéma depuis plus de 20 ans, sur des mariages à destination, des publicités, des clips musicaux, des documentaires et des campagnes de marque en Italie et à l’étranger. Il a également fondé RepGet, une plateforme de croissance propulsée par l’IA, et GrowEco.",
    metaDescription: "Articles de Dumitru Culiuc, réalisateur, photographe et fondateur de RepGet, pour être trouvé sur Google et cité par les assistants d’IA",
    portraitAlt: "Portrait de Dumitru Culiuc",
    linksLabel: "Son site et ses profils",
    noneYet: "Pas encore d’articles de Dumitru en français.",
  },
  it: {
    role: "Fondatore di RepGet e Image Studio",
    jobTitle: "Fondatore",
    bio: "Dumitru Culiuc è regista, fotografo e direttore creativo, e il fondatore di Image Studio, una casa di produzione con sede a Roma e Milano. Lavora nella fotografia e nel cinema da oltre 20 anni, tra destination wedding, spot pubblicitari, videoclip musicali, documentari e campagne per i brand in Italia e all’estero. Ha fondato anche RepGet, una piattaforma di crescita basata sull’intelligenza artificiale, e GrowEco.",
    metaDescription: "Articoli di Dumitru Culiuc, regista, fotografo e fondatore di RepGet, su come farsi trovare su Google ed essere citati dagli assistenti IA",
    portraitAlt: "Ritratto di Dumitru Culiuc",
    linksLabel: "Il suo sito e i suoi profili",
    noneYet: "Non ci sono ancora articoli di Dumitru in italiano.",
  },
  de: {
    role: "Gründer von RepGet und Image Studio",
    jobTitle: "Gründer",
    bio: "Dumitru Culiuc ist Filmemacher, Fotograf und Creative Director sowie Gründer von Image Studio, einer Produktionsfirma mit Sitz in Rom und Mailand. Seit mehr als 20 Jahren arbeitet er in Fotografie und Film – an Destination Weddings, Werbespots, Musikvideos, Dokumentarfilmen und Markenkampagnen in Italien und im Ausland. Außerdem gründete er RepGet, eine KI-gestützte Wachstumsplattform, und GrowEco.",
    metaDescription: "Artikel von Dumitru Culiuc, Filmemacher, Fotograf und RepGet-Gründer: wie Sie bei Google gefunden und von KI-Assistenten zitiert werden",
    portraitAlt: "Porträt von Dumitru Culiuc",
    linksLabel: "Seine Website und Profile",
    noneYet: "Noch keine Artikel von Dumitru auf Deutsch.",
  },
  ro: {
    role: "Fondatorul RepGet și Image Studio",
    jobTitle: "Fondator",
    bio: "Dumitru Culiuc este regizor, fotograf și director de creație, precum și fondatorul Image Studio, o casă de producție cu sediul la Roma și Milano. Lucrează în fotografie și film de peste 20 de ani, la nunți destination, reclame, videoclipuri muzicale, documentare și campanii de brand în Italia și în străinătate. A fondat, de asemenea, RepGet, o platformă de creștere bazată pe inteligență artificială, și GrowEco.",
    metaDescription: "Articole de Dumitru Culiuc, regizor, fotograf și fondator al RepGet, despre cum să fiți găsit pe Google și citat de asistenții AI",
    portraitAlt: "Portretul lui Dumitru Culiuc",
    linksLabel: "Site-ul și profilurile sale",
    noneYet: "Încă nu există articole ale lui Dumitru în limba română.",
  },
};

export type BlogAuthorProfile = {
  type: "Person";
  /** Their author page on the blog, unprefixed (localePath adds the language). */
  path: string;
  /** Their portrait, a path on the site. */
  image: string;
  /** Their own site and profiles (LinkedIn, Instagram...). */
  sameAs: readonly string[];
};

/** By the byline's name, in lower case. Add a writer here when they start writing for the blog. */
const AUTHORS: Record<string, BlogAuthorProfile> = {
  [DUMITRU_AUTHOR.toLowerCase()]: { type: "Person", path: DUMITRU_AUTHOR_PATH, image: DUMITRU_PORTRAIT.src, sameAs: DUMITRU_SAME_AS },
};

function listed(name: string): BlogAuthorProfile | undefined {
  const clean = name.trim();
  return isTeamAuthor(clean) ? undefined : AUTHORS[clean.toLowerCase()];
}

/** The page a byline links to, in the post's language: the team's, a listed person's, or none. */
export function authorPagePath(name: string, locale: Locale): string | undefined {
  if (isTeamAuthor(name)) return localePath(locale, TEAM_AUTHOR_PATH);
  const known = listed(name);
  return known ? localePath(locale, known.path) : undefined;
}

/**
 * The byline as structured data (not the team's: its page builds that one).
 * A listed person is a Person with their author page in the post's language,
 * their portrait and their own links; anyone else an Organization by name.
 */
export function authorJsonLd(name: string, { site, locale }: { site: string; locale: Locale }): Record<string, unknown> {
  const clean = name.trim();
  const known = listed(clean);
  if (!known) return { "@type": "Organization", name: clean };
  return {
    "@type": known.type,
    name: clean,
    url: `${site}${localePath(locale, known.path)}`,
    image: `${site}${known.image}`,
    sameAs: [...known.sameAs],
  };
}

/**
 * Who new autopilot posts are written as (Admin -> Blog -> Autopilot,
 * Daniel 2026-12-02): Dumitru by default, or the team. Existing posts keep
 * their author; scripts/ops/blog-author-dumitru-2026-12-02.mjs changes the
 * published team posts when someone runs it.
 */
export const AUTOPILOT_AUTHORS = [DUMITRU_AUTHOR, TEAM_AUTHOR] as const;
export type AutopilotAuthor = (typeof AUTOPILOT_AUTHORS)[number];
export const DEFAULT_AUTOPILOT_AUTHOR: AutopilotAuthor = DUMITRU_AUTHOR;

/** A stored or submitted author, read defensively: one of the two, else the default. */
export function autopilotAuthor(value: unknown): AutopilotAuthor {
  const clean = typeof value === "string" ? value.trim().toLowerCase() : "";
  return AUTOPILOT_AUTHORS.find((author) => author.toLowerCase() === clean) ?? DEFAULT_AUTOPILOT_AUTHOR;
}
