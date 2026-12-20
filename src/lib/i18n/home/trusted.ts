import type { Locale } from "@/lib/i18n/config";

/**
 * "Already trusted by N businesses", under the homepage's hero (client,
 * 2026-12-19). The number is the Network's own count of listed businesses
 * (lib/marketing/trusted-businesses.ts), so the words say exactly that:
 * businesses registered on RepGet Network, not paying customers.
 */
type TrustedCopy = {
  /** {n} is the number. Romanian says "20 de companii" but "19 companii" and "119 companii" (the plural rule "few"). */
  title: { other: string; few?: string };
  /** When the number cannot be read. */
  titleWithoutNumber: string;
  /** To the Network's Explore page. */
  link: string;
  /** Names the list of logos, each a link to the business's profile. */
  listLabel: string;
};

const COPY: Record<Locale, TrustedCopy> = {
  en: {
    title: { other: "Already trusted by {n} businesses registered on RepGet Network" },
    titleWithoutNumber: "Already trusted by businesses registered on RepGet Network",
    link: "See the businesses on the Network",
    listLabel: "Businesses on RepGet Network",
  },
  es: {
    title: { other: "Ya confían en nosotros {n} empresas registradas en RepGet Network" },
    titleWithoutNumber: "Ya confían en nosotros empresas registradas en RepGet Network",
    link: "Ver las empresas en Network",
    listLabel: "Empresas en RepGet Network",
  },
  fr: {
    title: { other: "Déjà {n} entreprises inscrites sur RepGet Network nous font confiance" },
    titleWithoutNumber: "Des entreprises inscrites sur RepGet Network nous font déjà confiance",
    link: "Voir les entreprises sur Network",
    listLabel: "Entreprises sur RepGet Network",
  },
  it: {
    title: { other: "Già {n} aziende registrate su RepGet Network si fidano di noi" },
    titleWithoutNumber: "Aziende registrate su RepGet Network si fidano già di noi",
    link: "Veda le aziende su Network",
    listLabel: "Aziende su RepGet Network",
  },
  de: {
    title: { other: "Schon {n} auf RepGet Network registrierte Unternehmen vertrauen uns" },
    titleWithoutNumber: "Auf RepGet Network registrierte Unternehmen vertrauen uns bereits",
    link: "Unternehmen im Network ansehen",
    listLabel: "Unternehmen auf RepGet Network",
  },
  ro: {
    title: { other: "Deja {n} de companii înregistrate pe RepGet Network au încredere în noi", few: "Deja {n} companii înregistrate pe RepGet Network au încredere în noi" },
    titleWithoutNumber: "Companii înregistrate pe RepGet Network au deja încredere în noi",
    link: "Vedeți companiile din Network",
    listLabel: "Companii pe RepGet Network",
  },
};

export function trustedCopy(locale: Locale): TrustedCopy {
  return COPY[locale] ?? COPY.en;
}

/** The title with the number in the language's own form; without one when it is unknown, or too small to say. */
export function trustedTitle(locale: Locale, count: number | null): string {
  const copy = trustedCopy(locale);
  if (count === null || count < 2) return copy.titleWithoutNumber;
  const few = copy.title.few && new Intl.PluralRules(locale).select(count) === "few";
  return (few ? copy.title.few! : copy.title.other).replace("{n}", new Intl.NumberFormat(locale).format(count));
}
