import type { Locale } from "@/lib/i18n/config";

/**
 * The words of the sign-up banner at the end of every blog post (Daniel,
 * 2026-12-02, ticket point 6: repget-compact-blog-cta (2).html;
 * components/blog-blocks/blog-signup-strip.tsx). English is the design's
 * text; the others follow the site's translations in the formal register:
 * the headlines' "Si faccia trovare", "Hágase encontrar", "Soyez trouvé",
 * "Werden Sie gefunden" and the buttons' "Inizi gratis", "Empezar gratis",
 * "Commencer gratuitement", "Kostenlos starten".
 */
export type BlogSignupCopy = {
  /** The banner's accessible name. */
  label: string;
  /** The title's first line, */
  titleLead: string;
  /** and its second. */
  titleAccent: string;
  description: string;
  /** The button (an arrow follows it, hidden from screen readers). */
  action: string;
};

export const BLOG_SIGNUP_COPY: Record<Locale, BlogSignupCopy> = {
  en: {
    label: "Create a free RepGet account",
    titleLead: "Get found",
    titleAccent: "with RepGet.",
    description: "Create articles and social posts in one place.",
    action: "Get started for free",
  },
  es: {
    label: "Cree una cuenta gratuita de RepGet",
    titleLead: "Hágase encontrar",
    titleAccent: "con RepGet.",
    description: "Cree artículos y publicaciones para redes sociales en un solo lugar.",
    action: "Empezar gratis",
  },
  fr: {
    label: "Créer un compte RepGet gratuit",
    titleLead: "Soyez trouvé",
    titleAccent: "avec RepGet.",
    description: "Créez vos articles et vos publications pour les réseaux sociaux au même endroit.",
    action: "Commencer gratuitement",
  },
  it: {
    label: "Crei un account RepGet gratuito",
    titleLead: "Si faccia trovare",
    titleAccent: "con RepGet.",
    description: "Crei articoli e post social in un unico posto.",
    action: "Inizi gratis",
  },
  de: {
    label: "Kostenloses RepGet-Konto erstellen",
    titleLead: "Werden Sie gefunden",
    titleAccent: "mit RepGet.",
    description: "Erstellen Sie Artikel und Social-Media-Beiträge an einem Ort.",
    action: "Kostenlos starten",
  },
  ro: {
    label: "Creați un cont RepGet gratuit",
    titleLead: "Fiți găsit",
    titleAccent: "cu RepGet.",
    description: "Creați articole și postări pentru rețelele sociale într-un singur loc.",
    action: "Începeți gratuit",
  },
};
