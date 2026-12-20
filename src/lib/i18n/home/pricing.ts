import type { Locale } from "@/lib/i18n/config";

/**
 * The line under the plans on the homepage, in every language. The plans
 * themselves are the pricing page's (lib/i18n/plan-offer.ts,
 * app/(marketing)/_plans/plans-section.tsx).
 */
export type PricingCopy = { moreTitle: string; moreBody: string; talk: string };

const COPY: Record<Locale, PricingCopy> = {
  en: {
    moreTitle: "Need more capacity or a website built for you?",
    moreBody: "Add more social posts, backlink credits, website design credits or additional brand workspaces as your business grows.",
    talk: "Talk to our team",
  },
  es: {
    moreTitle: "¿Necesita más capacidad o un sitio web hecho para usted?",
    moreBody: "Añada más publicaciones en redes, créditos de backlinks, créditos de diseño web o espacios de marca adicionales a medida que crece su negocio.",
    talk: "Hable con nuestro equipo",
  },
  fr: {
    moreTitle: "Besoin de plus de capacité ou d’un site web conçu pour vous ?",
    moreBody: "Ajoutez des publications sociales, des crédits backlinks, des crédits de création de site ou des espaces de marque supplémentaires à mesure que votre activité grandit.",
    talk: "Parler à notre équipe",
  },
  it: {
    moreTitle: "Le serve più capacità o un sito web realizzato per Lei?",
    moreBody: "Aggiunga altri post social, crediti backlink, crediti per il design del sito o spazi di brand aggiuntivi man mano che la Sua attività cresce.",
    talk: "Parli con il nostro team",
  },
  de: {
    moreTitle: "Mehr Kapazität oder eine Website, die für Sie erstellt wird?",
    moreBody: "Fügen Sie weitere Social-Posts, Backlink-Credits, Webdesign-Credits oder zusätzliche Marken-Workspaces hinzu, während Ihr Unternehmen wächst.",
    talk: "Mit unserem Team sprechen",
  },
  ro: {
    moreTitle: "Aveți nevoie de mai multă capacitate sau de un site făcut pentru dumneavoastră?",
    moreBody: "Adăugați mai multe postări sociale, credite pentru backlinkuri, credite pentru design de site sau spații de lucru suplimentare pentru alte branduri, pe măsură ce afacerea crește.",
    talk: "Vorbiți cu echipa noastră",
  },
};

export function pricingCopy(locale: Locale): PricingCopy {
  return COPY[locale];
}
