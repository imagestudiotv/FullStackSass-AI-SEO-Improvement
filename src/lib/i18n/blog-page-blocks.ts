import type { Locale } from "@/lib/i18n/config";

/**
 * The words of the blocks Daniel added to every blog post on 2026-12-02
 * (review-reports/2026-12-02/dec2-ticket):
 *
 * - the tool banner after the short answer (repget-blog-banner.html), in two
 *   versions: the AI Crawler Checker for posts about AI search, the free
 *   website audit for the rest (lib/blog/tool-banner.ts chooses);
 * - the contact box after the FAQ (repget-blog-footer (1).html);
 * - the label on comments written by RepGet's own profiles
 *   (lib/blog/team-engagement.ts).
 *
 * English is the designs' text; the others are translations in the formal
 * register, as the rest of the marketing site. In a file of their own so the
 * blog's other words (lib/blog/locale.ts) are untouched.
 *
 * Every claim was checked against the code (2026-12-02): the AI Crawler
 * Checker reads robots.txt for GPTBot (OpenAI), ClaudeBot (Anthropic) and
 * PerplexityBot (Perplexity), free and without an account; the audit is free
 * without an account (lib/audit/public-audit.ts), lists SEO issues by
 * severity with how to fix each (lib/audit/fixes.ts) and which AI crawlers
 * robots.txt allows (lib/audit/ai-crawlers.ts).
 */

export type ToolBannerVariant = "crawlers" | "audit";

export type ToolBannerCopy = {
  /** The small label above the title (and the aside's accessible name after "RepGet"). */
  label: string;
  title: string;
  description: string;
  action: string;
  /** Beside the button. */
  note: string;
};

/** Where each version's button leads (localised by the caller with localePath). */
export const TOOL_BANNER_PATHS: Record<ToolBannerVariant, string> = {
  crawlers: "/tools/ai-crawler-checker",
  audit: "/audit",
};

export const TOOL_BANNER_COPY: Record<Locale, Record<ToolBannerVariant, ToolBannerCopy>> = {
  en: {
    crawlers: {
      label: "AI Crawler Checker",
      title: "Can AI crawlers read your site?",
      description: "See whether your robots.txt allows crawlers from OpenAI, Anthropic, and Perplexity to access your pages.",
      action: "Check AI access",
      note: "Free · No signup",
    },
    audit: {
      label: "Website audit",
      title: "How easy is your site to find?",
      description: "See where your site has SEO issues, which AI crawlers can access it, and which fixes to tackle first.",
      action: "Run my free audit",
      note: "Free · No signup",
    },
  },
  es: {
    crawlers: {
      label: "Comprobador de rastreadores de IA",
      title: "¿Pueden los rastreadores de IA leer su web?",
      description: "Compruebe si su robots.txt permite que los rastreadores de OpenAI, Anthropic y Perplexity accedan a sus páginas.",
      action: "Comprobar el acceso de la IA",
      note: "Gratis · Sin registro",
    },
    audit: {
      label: "Auditoría web",
      title: "¿Es fácil encontrar su web?",
      description: "Vea qué problemas de SEO tiene su web, qué rastreadores de IA pueden acceder a ella y qué arreglar primero.",
      action: "Hacer mi auditoría gratuita",
      note: "Gratis · Sin registro",
    },
  },
  fr: {
    crawlers: {
      label: "Vérificateur de robots d’IA",
      title: "Les robots d’IA peuvent-ils lire votre site ?",
      description: "Vérifiez si votre robots.txt autorise les robots d’OpenAI, d’Anthropic et de Perplexity à accéder à vos pages.",
      action: "Vérifier l’accès de l’IA",
      note: "Gratuit · Sans inscription",
    },
    audit: {
      label: "Audit de site",
      title: "Votre site est-il facile à trouver ?",
      description: "Découvrez les problèmes SEO de votre site, les robots d’IA qui peuvent y accéder et les corrections à faire en premier.",
      action: "Lancer mon audit gratuit",
      note: "Gratuit · Sans inscription",
    },
  },
  it: {
    crawlers: {
      label: "Verifica dei crawler AI",
      title: "I crawler AI possono leggere il suo sito?",
      description: "Verifichi se il suo robots.txt consente ai crawler di OpenAI, Anthropic e Perplexity di accedere alle sue pagine.",
      action: "Verifica l’accesso dell’AI",
      note: "Gratis · Senza registrazione",
    },
    audit: {
      label: "Audit del sito",
      title: "Quanto è facile trovare il suo sito?",
      description: "Scopra quali problemi SEO ha il suo sito, quali crawler AI possono accedervi e quali correzioni fare per prime.",
      action: "Avvia il mio audit gratuito",
      note: "Gratis · Senza registrazione",
    },
  },
  de: {
    crawlers: {
      label: "KI-Crawler-Checker",
      title: "Können KI-Crawler Ihre Website lesen?",
      description: "Prüfen Sie, ob Ihre robots.txt den Crawlern von OpenAI, Anthropic und Perplexity den Zugriff auf Ihre Seiten erlaubt.",
      action: "KI-Zugriff prüfen",
      note: "Kostenlos · Ohne Anmeldung",
    },
    audit: {
      label: "Website-Audit",
      title: "Wie leicht ist Ihre Website zu finden?",
      description: "Sehen Sie, wo Ihre Website SEO-Probleme hat, welche KI-Crawler darauf zugreifen können und was Sie zuerst beheben sollten.",
      action: "Mein kostenloses Audit starten",
      note: "Kostenlos · Ohne Anmeldung",
    },
  },
  ro: {
    crawlers: {
      label: "Verificator de crawleri AI",
      title: "Pot crawlerii AI să vă citească site-ul?",
      description: "Verificați dacă fișierul robots.txt permite crawlerilor OpenAI, Anthropic și Perplexity să vă acceseze paginile.",
      action: "Verificați accesul AI",
      note: "Gratuit · Fără cont",
    },
    audit: {
      label: "Auditul site-ului",
      title: "Cât de ușor este găsit site-ul dumneavoastră?",
      description: "Vedeți ce probleme SEO are site-ul dumneavoastră, ce crawleri AI îl pot accesa și ce să remediați mai întâi.",
      action: "Porniți auditul gratuit",
      note: "Gratuit · Fără cont",
    },
  },
};

/**
 * THE CONTACT BOX'S ADDRESS AND PROMISE, in one place (Daniel may switch to
 * help@ or soften the reply time): change `email` or a `replyTime` line here
 * and every post in every language follows.
 */
export const BLOG_CONTACT = {
  email: "support@repget.com",
  replyTime: {
    en: "We usually reply within a few hours on business days.",
    es: "Solemos responder en pocas horas los días laborables.",
    fr: "Nous répondons généralement en quelques heures les jours ouvrés.",
    it: "Di solito rispondiamo entro poche ore nei giorni lavorativi.",
    de: "Wir antworten an Werktagen in der Regel innerhalb weniger Stunden.",
    ro: "De obicei răspundem în câteva ore, în zilele lucrătoare.",
  } satisfies Record<Locale, string>,
} as const;

export type BlogContactCopy = {
  /** The aside's accessible name. */
  label: string;
  title: string;
  caption: string;
  team: string;
  form: string;
};

export const BLOG_CONTACT_COPY: Record<Locale, BlogContactCopy> = {
  en: {
    label: "Contact the RepGet team",
    title: "Let’s talk about your website.",
    caption: "Have a question about SEO, backlinks, or getting your brand mentioned in AI answers? Send it to the RepGet team.",
    team: "RepGet support",
    form: "Use the contact form",
  },
  es: {
    label: "Contactar con el equipo de RepGet",
    title: "Hablemos de su web.",
    caption: "¿Tiene alguna pregunta sobre SEO, backlinks o cómo lograr que su marca aparezca en las respuestas de la IA? Envíela al equipo de RepGet.",
    team: "Soporte de RepGet",
    form: "Usar el formulario de contacto",
  },
  fr: {
    label: "Contacter l’équipe RepGet",
    title: "Parlons de votre site.",
    caption: "Une question sur le SEO, les backlinks ou la présence de votre marque dans les réponses de l’IA ? Envoyez-la à l’équipe RepGet.",
    team: "Support RepGet",
    form: "Utiliser le formulaire de contact",
  },
  it: {
    label: "Contatti il team di RepGet",
    title: "Parliamo del suo sito.",
    caption: "Ha una domanda su SEO, backlink o su come far citare il suo brand nelle risposte dell’AI? La invii al team di RepGet.",
    team: "Assistenza RepGet",
    form: "Usi il modulo di contatto",
  },
  de: {
    label: "Das RepGet-Team kontaktieren",
    title: "Lassen Sie uns über Ihre Website sprechen.",
    caption: "Haben Sie eine Frage zu SEO, Backlinks oder dazu, wie Ihre Marke in KI-Antworten genannt wird? Senden Sie sie an das RepGet-Team.",
    team: "RepGet-Support",
    form: "Kontaktformular verwenden",
  },
  ro: {
    label: "Contactați echipa RepGet",
    title: "Să vorbim despre site-ul dumneavoastră.",
    caption: "Aveți o întrebare despre SEO, backlinkuri sau despre cum să apară marca dumneavoastră în răspunsurile AI? Trimiteți-o echipei RepGet.",
    team: "Asistență RepGet",
    form: "Folosiți formularul de contact",
  },
};

/**
 * The small label on comments written by RepGet's own profiles
 * (blog_profiles, lib/blog/team-profiles.ts; set per profile in Admin ->
 * Blog -> Blog profiles): "team" for RepGet's own, "partner" for a
 * partner's, and "founder" on the profile marked as the founder's
 * (blog_profiles.founder; client, 2026-12-04: "RepGet Founder", not
 * "RepGet team"). Change the words here.
 */
export type TeamBadgeRole = "team" | "partner";

/** The label a profile's comments carry: its role's, or the founder's. */
export type CommentBadge = TeamBadgeRole | "founder";

/** A profile's label from its row: the founder flag wins over the role. */
export function commentBadge(profile: { role: string | null; founder: boolean | null }): CommentBadge {
  if (profile.founder) return "founder";
  return profile.role === "partner" ? "partner" : "team";
}

export const TEAM_BADGE_COPY: Record<Locale, Record<CommentBadge, string>> = {
  en: { team: "RepGet team", partner: "Partner", founder: "RepGet Founder" },
  es: { team: "Equipo de RepGet", partner: "Socio", founder: "Fundador de RepGet" },
  fr: { team: "Équipe RepGet", partner: "Partenaire", founder: "Fondateur de RepGet" },
  it: { team: "Team RepGet", partner: "Partner", founder: "Fondatore di RepGet" },
  de: { team: "RepGet-Team", partner: "Partner", founder: "RepGet-Gründer" },
  ro: { team: "Echipa RepGet", partner: "Partener", founder: "Fondator RepGet" },
};
