import type { Locale } from "@/lib/i18n/config";

/**
 * The three published articles of the homepage section "Written in your
 * voice. Built for search." (client's design RepGet-Article-Showcase-v3.html,
 * 2026-12-19). The words around them, in six languages, are in
 * lib/i18n/home/article-showcase.ts under the same id.
 *
 * TO STOP SHOWING A BUSINESS delete its line in SHOWN_ARTICLES: its tab, its
 * panel and the "three" in the introduction go with it. With none left the
 * section is not drawn.
 *
 * A SNAPSHOT, checked against the live pages on 2026-12-19: the titles, the
 * tables and the questions answered (FAQs) are the articles' own. Pyrexx AI's
 * page prints "11 min read"; the other two print no reading time, and theirs
 * is the design's (about 230 words a minute). If an article is rewritten,
 * check its numbers here again.
 *
 * What is the article's own (title, summary, keyword, question) stays in the
 * language it was published in, whatever the page's language.
 */

export type ShowcaseArticleId = "image-studio" | "alexamedia" | "pyrexx-ai";

/** The businesses shown, in this order. One line each: delete a line to take that business off the homepage. */
export const SHOWN_ARTICLES: ShowcaseArticleId[] = [
  "image-studio",
  "alexamedia",
  "pyrexx-ai",
];

export type ShowcaseArticle = {
  id: ShowcaseArticleId;
  business: string;
  /** The website as shown, and the article's address on it. */
  domain: string;
  href: string;
  /** The language the article is published in. */
  lang: Extract<Locale, "en" | "ro">;
  title: string;
  summary: string;
  keyword: string;
  question: string;
  minutes: number;
  tables: number;
  faqs: number;
  palette: string[];
  /** `tall`: a mark that fills the design's 33 x 46 box; `rounded`: a logo with its own background. */
  logo: { src: string; width: number; height: number; shape: "plain" | "tall" | "rounded" };
  image: { src: string; width: number; height: number };
};

const DIR = "/images/home/articles";

const ARTICLES: Record<ShowcaseArticleId, Omit<ShowcaseArticle, "id">> = {
  "image-studio": {
    business: "Image Studio",
    domain: "imagestudio.com",
    href: "https://imagestudio.com/editorial/post/wedding-photographer-tuscany-cost-package-prices-explained/",
    lang: "en",
    title: "Wedding Photographer Tuscany Cost: Package Prices Explained",
    summary:
      "Two weddings in Tuscany in the same month can come with very different quotes. See how hours of coverage, team size and the finished gallery shape the price.",
    keyword: "wedding photographer Tuscany cost",
    question: "What does a wedding photographer in Tuscany cost?",
    minutes: 8,
    tables: 2,
    faqs: 5,
    palette: ["#1f2124", "#6d5a3b", "#c6a46c", "#ffffff"],
    logo: { src: `${DIR}/image-studio-logo.webp`, width: 80, height: 80, shape: "plain" },
    image: { src: `${DIR}/image-studio.webp`, width: 1328, height: 885 },
  },
  alexamedia: {
    business: "AlexaMedia",
    domain: "alexamedia.solutions",
    href: "https://alexamedia.solutions/creare-magazin-online-pasii-legali-si-tehnici-esentiali/",
    lang: "ro",
    title: "Creare Magazin Online: Pașii Legali și Tehnici Esențiali",
    summary:
      "De la alegerea platformei până la prima comandă, află ce trebuie să pregătești pentru lansare și cum să verifici dacă plățile și livrarea funcționează corect.",
    keyword: "creare magazin online",
    question: "Cum deschid un magazin online în România?",
    minutes: 9,
    tables: 1,
    faqs: 6,
    palette: ["#081530", "#34afe4", "#ff8738", "#eef5ff"],
    logo: { src: `${DIR}/alexamedia-logo.webp`, width: 99, height: 138, shape: "tall" },
    image: { src: `${DIR}/alexamedia.webp`, width: 1280, height: 720 },
  },
  "pyrexx-ai": {
    business: "Pyrexx AI",
    domain: "pyrexxai.com",
    href: "https://pyrexxai.com/blog/how-to-set-up-an-ai-receptionist-for-dental-office-calls",
    lang: "en",
    title: "How to Set Up an AI Receptionist for Dental Office Calls",
    summary:
      "Start with the calls your front desk misses. This guide compares overflow and full time coverage, then walks through connecting an AI receptionist to your booking system.",
    keyword: "AI receptionist for dental office calls",
    question: "How can my dental office handle missed calls?",
    minutes: 11,
    tables: 2,
    faqs: 6,
    palette: ["#0b0f17", "#2563eb", "#7c3aed", "#f3f6fc"],
    logo: { src: `${DIR}/pyrexx-ai-logo.webp`, width: 81, height: 80, shape: "rounded" },
    image: { src: `${DIR}/pyrexx-ai.webp`, width: 1280, height: 720 },
  },
};

/** The articles the homepage shows, in order. */
export function showcaseArticles(shown: ShowcaseArticleId[] = SHOWN_ARTICLES): ShowcaseArticle[] {
  return shown.map((id) => ({ id, ...ARTICLES[id] }));
}
