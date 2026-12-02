import { languageCode, type LanguageCode } from "@/lib/keywords/variants";

/**
 * What the article blocks (lib/articles/blocks) share: the brand's colours
 * worked out from its one stored colour (websites.brand_color, the same one
 * its videos and pictures use), HTML escaping, and the few words a block
 * prints itself, in the five languages RepGet writes in.
 */

/** The neutral look for a website with no brand colour: slate, readable on white. */
export const NEUTRAL_ACCENT = "#475569";

export type BlockPalette = {
  /** The brand colour: tags, buttons, bars. */
  accent: string;
  /** Text on the accent: black or white, whichever reads. */
  onAccent: string;
  /** A pale tint of the accent: card backgrounds and bar tracks. */
  tint: string;
  /** A darker shade of the accent, readable on white: numbers next to bars. */
  deep: string;
  ink: string;
  muted: string;
  line: string;
};

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** "#ABC" or "c2a477" as "#aabbcc"; null for anything else. */
export function normalHex(value: string | null | undefined): string | null {
  const match = value?.trim().match(HEX);
  if (!match) return null;
  const hex = match[1].length === 3 ? [...match[1]].map((c) => c + c).join("") : match[1];
  return `#${hex.toLowerCase()}`;
}

function channels(hex: string): [number, number, number] {
  return [0, 2, 4].map((at) => parseInt(hex.slice(1 + at, 3 + at), 16)) as [number, number, number];
}

function toHex(values: number[]): string {
  return `#${values.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("")}`;
}

export function mix(a: string, b: string, t: number): string {
  const [x, y] = [channels(a), channels(b)];
  return toHex([0, 1, 2].map((i) => x[i] + (y[i] - x[i]) * t));
}

function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The WCAG contrast ratio of two colours (1 to 21). */
export const contrast = (a: string, b: string) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

export function blockPalette(brandColor: string | null | undefined): BlockPalette {
  const accent = normalHex(brandColor) ?? NEUTRAL_ACCENT;
  const onAccent = contrast(accent, "#111827") >= contrast(accent, "#ffffff") ? "#111827" : "#ffffff";
  // Darken until it reads on white (4.5:1), for text in the accent's hue.
  let deep = accent;
  for (let t = 0.1; contrast(deep, "#ffffff") < 4.5 && t <= 0.9; t += 0.1) deep = mix(accent, "#000000", t);
  return { accent, onAccent, tint: mix(accent, "#ffffff", 0.88), deep, ink: "#1f2937", muted: "#4b5563", line: "#e5e7eb" };
}

/** Text for HTML: every character that could end a text node or an attribute, escaped. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** An http(s) address, or null: nothing else is ever put in a block's href or src. */
export function httpUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

type Words = {
  getDirections: string;
  email: string;
  phone: string;
  mapHeading: (name: string) => string;
  mapLine: string;
  contactHeading: (name: string) => string;
  contactLine: string;
  mapAlt: (name: string) => string;
  /* The article banners (lib/articles/blocks/banner-html.ts): the fallbacks when no words were written for the article. */
  /** The banner's accessible name. */
  bannerLabel: (name: string) => string;
  /** The button when the business names no other action. */
  bannerButton: (name: string) => string;
  bannerHeaderLine: (name: string) => string;
  bannerFooterHeadline: string;
  bannerFooterLine: (name: string) => string;
  /** The logo's alt text. */
  bannerLogoAlt: (name: string) => string;
};

/** The words a block prints itself. The headings and lines written for the article replace the fallbacks. */
const WORDS: Record<LanguageCode, Words> = {
  en: {
    getDirections: "Get directions",
    email: "Email",
    phone: "Phone",
    mapHeading: (name) => `Visit ${name}`,
    mapLine: "Find us at the address below.",
    contactHeading: (name) => `Get in touch with ${name}`,
    contactLine: "Questions about this topic? Write or call us directly.",
    mapAlt: (name) => `Map showing where ${name} is`,
    bannerLabel: (name) => `From ${name}`,
    bannerButton: (name) => `Visit ${name}`,
    bannerHeaderLine: (name) => `See what ${name} can do for you.`,
    bannerFooterHeadline: "Ready for the next step?",
    bannerFooterLine: (name) => `Find out more about ${name} and what it offers.`,
    bannerLogoAlt: (name) => `${name} logo`,
  },
  es: {
    getDirections: "Cómo llegar",
    email: "Correo electrónico",
    phone: "Teléfono",
    mapHeading: (name) => `Visita ${name}`,
    mapLine: "Nos encontrarás en esta dirección.",
    contactHeading: (name) => `Contacta con ${name}`,
    contactLine: "¿Tienes preguntas sobre este tema? Escríbenos o llámanos.",
    mapAlt: (name) => `Mapa con la ubicación de ${name}`,
    bannerLabel: (name) => `De ${name}`,
    bannerButton: (name) => `Visita ${name}`,
    bannerHeaderLine: (name) => `Descubre lo que ${name} puede hacer por ti.`,
    bannerFooterHeadline: "¿Listo para dar el siguiente paso?",
    bannerFooterLine: (name) => `Descubre más sobre ${name} y lo que ofrece.`,
    bannerLogoAlt: (name) => `Logotipo de ${name}`,
  },
  fr: {
    getDirections: "Itinéraire",
    email: "E-mail",
    phone: "Téléphone",
    mapHeading: (name) => `Venez chez ${name}`,
    mapLine: "Retrouvez-nous à l’adresse ci-dessous.",
    contactHeading: (name) => `Contactez ${name}`,
    contactLine: "Une question sur ce sujet ? Écrivez-nous ou appelez-nous.",
    mapAlt: (name) => `Carte indiquant où se trouve ${name}`,
    bannerLabel: (name) => `De la part de ${name}`,
    bannerButton: (name) => `Découvrir ${name}`,
    bannerHeaderLine: (name) => `Découvrez ce que ${name} peut faire pour vous.`,
    bannerFooterHeadline: "Prêt à passer à l’étape suivante ?",
    bannerFooterLine: (name) => `En savoir plus sur ${name} et son offre.`,
    bannerLogoAlt: (name) => `Logo de ${name}`,
  },
  it: {
    getDirections: "Indicazioni stradali",
    email: "Email",
    phone: "Telefono",
    mapHeading: (name) => `Vieni a trovare ${name}`,
    mapLine: "Ci trovi all’indirizzo qui sotto.",
    contactHeading: (name) => `Contatta ${name}`,
    contactLine: "Hai domande su questo argomento? Scrivici o chiamaci.",
    mapAlt: (name) => `Mappa con la posizione di ${name}`,
    bannerLabel: (name) => `Da ${name}`,
    bannerButton: (name) => `Scopri ${name}`,
    bannerHeaderLine: (name) => `Scopri cosa può fare ${name} per te.`,
    bannerFooterHeadline: "Pronto per il prossimo passo?",
    bannerFooterLine: (name) => `Scopri di più su ${name} e su ciò che offre.`,
    bannerLogoAlt: (name) => `Logo di ${name}`,
  },
  de: {
    getDirections: "Route planen",
    email: "E-Mail",
    phone: "Telefon",
    mapHeading: (name) => `Besuchen Sie ${name}`,
    mapLine: "Sie finden uns unter der Adresse unten.",
    contactHeading: (name) => `Kontakt zu ${name}`,
    contactLine: "Fragen zu diesem Thema? Schreiben Sie uns oder rufen Sie an.",
    mapAlt: (name) => `Karte mit dem Standort von ${name}`,
    bannerLabel: (name) => `Von ${name}`,
    bannerButton: (name) => `${name} besuchen`,
    bannerHeaderLine: (name) => `Entdecken Sie, was ${name} für Sie tun kann.`,
    bannerFooterHeadline: "Bereit für den nächsten Schritt?",
    bannerFooterLine: (name) => `Erfahren Sie mehr über ${name} und das Angebot.`,
    bannerLogoAlt: (name) => `Logo von ${name}`,
  },
};

/**
 * Romanian cards. Kept apart from WORDS because LanguageCode is the keyword
 * research's language list (lib/keywords/variants.ts), which has no Romanian.
 */
const ROMANIAN_WORDS: Words = {
  getDirections: "Cum ajungeți",
  email: "E-mail",
  phone: "Telefon",
  mapHeading: (name) => `Vizitați ${name}`,
  mapLine: "Ne găsiți la adresa de mai jos.",
  contactHeading: (name) => `Contactați ${name}`,
  contactLine: "Aveți întrebări despre acest subiect? Scrieți-ne sau sunați-ne.",
  mapAlt: (name) => `Hartă cu locația ${name}`,
  bannerLabel: (name) => `De la ${name}`,
  bannerButton: (name) => `Vizitați ${name}`,
  bannerHeaderLine: (name) => `Descoperiți ce poate face ${name} pentru dumneavoastră.`,
  bannerFooterHeadline: "Sunteți gata pentru următorul pas?",
  bannerFooterLine: (name) => `Aflați mai multe despre ${name} și despre ce oferă.`,
  bannerLogoAlt: (name) => `Sigla ${name}`,
};

const ROMANIAN = /^(ro|ro-[a-z]{2}|romanian|română|romana)$/i;

/** The block words in the site's language ("Italian", "it", "italiano"); English for any other. */
export function blockWords(language: string | null | undefined): Words {
  if (ROMANIAN.test((language ?? "").trim())) return ROMANIAN_WORDS;
  return WORDS[languageCode(language) ?? "en"];
}

export const BLOCK_LANGUAGES = Object.keys(WORDS) as LanguageCode[];
