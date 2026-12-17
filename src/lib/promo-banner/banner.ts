import { DEFAULT_LOCALE, LOCALE_NAMES, LOCALES, type Locale } from "@/lib/i18n/config";

/**
 * The bar under the public site's menu (client, 2026-11-11; under the menu,
 * not above it, since 2026-12-17): a short
 * holiday offer with a countdown, linking to the pricing page, written by an
 * administrator in Admin -> Site banner and stored in the site_banner row.
 *
 * Shared by the server (saving, reading) and the browser (the bar itself, the
 * admin form's preview), so nothing here touches the database.
 *
 * The rules:
 *  - English is required before the bar can be shown. Another language
 *    without its own message shows the English words, link included, so a
 *    visitor never reads half a sentence in each language.
 *  - Single-line words with limits (BANNER_LIMITS): the bar must stay one or
 *    two short lines on a phone.
 *  - The countdown is optional. When it reaches zero the bar hides itself; a
 *    save that would show an already finished countdown is refused, as is one
 *    more than a year away (the countdown shows days, hours, minutes, seconds).
 *  - The link goes to the pricing page, in the visitor's language - on the
 *    homepage, to its pricing section without leaving the page (client,
 *    2026-12-08, repget-step-34-graphite-backlink.html).
 *  - A visitor can close the bar (×), and it stays closed in that browser
 *    until the administrator saves a different offer (bannerSignature,
 *    lib/promo-banner/closed.ts).
 */

/** One language's words. `label` is the bold lead ("BLACK FRIDAY"); `linkText` defaults to BANNER_WORDS' link. */
export type BannerCopy = { label: string; message: string; linkText: string };

export type BannerCopyByLocale = Partial<Record<Locale, BannerCopy>>;

/** A page's words, and the language they are in: English where the page's language has none of its own. */
export type ResolvedBannerCopy = BannerCopy & { lang: Locale };

/**
 * The bar's colours, each with white text at 4.5:1 or better (promo-banner.module.css).
 * "graphite" is the homepage design's: #19191d with the label in an orange pill
 * (repget-homepage-hero-only.html, 2026-12-16).
 */
export const BANNER_TONES = ["graphite", "orange", "dark", "red", "green", "purple", "blue"] as const;

export type BannerTone = (typeof BANNER_TONES)[number];

export const BANNER_TONE_NAMES: Record<BannerTone, string> = {
  graphite: "Graphite (homepage design)",
  orange: "RepGet orange",
  dark: "Black",
  red: "Red",
  green: "Green",
  purple: "Purple",
  blue: "Blue",
};

export const BANNER_LIMITS = { label: 40, message: 160, linkText: 30 } as const;

/** The furthest a countdown may end from now. */
export const BANNER_MAX_DAYS = 366;

/** What an administrator saved (the site_banner row). */
export type SiteBanner = {
  enabled: boolean;
  copy: BannerCopyByLocale;
  endsAt: Date | null;
  tone: BannerTone;
  updatedBy: string | null;
  updatedAt: Date | null;
};

export const EMPTY_BANNER: SiteBanner = {
  enabled: false,
  copy: {},
  endsAt: null,
  tone: "graphite",
  updatedBy: null,
  updatedAt: null,
};

/** What a visitor's page is given: every language already resolved, the end as an ISO string. */
export type LiveBanner = {
  /** Which offer this is (bannerSignature): what a visitor's × remembers. */
  id: string;
  tone: BannerTone;
  endsAt: string | null;
  copy: Record<Locale, ResolvedBannerCopy>;
};

/** The bar's own words in one language. */
export type BannerWords = {
  /** The button's default text. */
  link: string;
  /** Before the countdown ("Ends in"). */
  ends: string;
  /** Under the countdown: days, hours, minutes, seconds. */
  units: readonly [string, string, string, string];
  /** The ×'s name for screen readers. */
  close: string;
  /** The bar's name for screen readers. */
  region: string;
};

export const BANNER_WORDS: Record<Locale, BannerWords> = {
  en: { link: "See the offer", ends: "Ends in", units: ["DAYS", "HRS", "MIN", "SEC"], close: "Dismiss promotion", region: "Current promotion" },
  es: { link: "Ver la oferta", ends: "Termina en", units: ["DÍAS", "HRS", "MIN", "SEG"], close: "Cerrar la promoción", region: "Promoción actual" },
  fr: { link: "Voir l’offre", ends: "Fin dans", units: ["JOURS", "H", "MIN", "SEC"], close: "Fermer la promotion", region: "Promotion en cours" },
  it: { link: "Vedi l’offerta", ends: "Termina tra", units: ["GIORNI", "ORE", "MIN", "SEC"], close: "Chiudi la promozione", region: "Promozione in corso" },
  de: { link: "Zum Angebot", ends: "Endet in", units: ["TAGE", "STD", "MIN", "SEK"], close: "Angebot schließen", region: "Aktuelles Angebot" },
  ro: { link: "Vedeți oferta", ends: "Se încheie în", units: ["ZILE", "ORE", "MIN", "SEC"], close: "Închideți promoția", region: "Promoția actuală" },
};

/**
 * The offer's words split at its prices and percentages, which the design
 * sets in bold ("Grow + Visibility for" + "€129/mo"). Odd places are the bold ones.
 */
export function splitPrices(message: string): string[] {
  return message.split(/((?:[€$£]\s?\d[\d.,]*\d|[€$£]\s?\d|\d[\d.,]*\s?[€$£%])(?:\s?\/\s?\p{L}+)?)/u);
}

/** Longer than this (label and message together) an offer is laid out to take more room, and may break over two lines on a computer; a shorter one never does. */
export const BANNER_ONE_LINE = 58;

export function isBannerTone(value: unknown): value is BannerTone {
  return typeof value === "string" && (BANNER_TONES as readonly string[]).includes(value);
}

/** What the admin form sends. Untrusted: cleanBanner checks every field. */
export type BannerInput = {
  enabled: boolean;
  tone: string;
  /** ISO 8601, or null for no countdown. */
  endsAt: string | null;
  copy: Partial<Record<string, Partial<BannerCopy>>>;
};

const ISO_MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

export type CleanBanner =Pick<SiteBanner, "enabled" | "copy" | "endsAt" | "tone">;

/** One line, single spaces: the bar has no room for line breaks. */
function oneLine(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/** Checks and tidies an administrator's save; the error is shown to them as it is. */
export function cleanBanner(
  input: BannerInput,
  now: Date = new Date(),
): { ok: true; value: CleanBanner } | { ok: false; error: string } {
  const enabled = input.enabled === true;
  if (!isBannerTone(input.tone)) return { ok: false, error: "Pick one of the colours." };

  let endsAt: Date | null = null;
  if (input.endsAt) {
    // A full timestamp with its time zone only: Date() also accepts fragments such as "2026-11-".
    endsAt = ISO_MOMENT.test(input.endsAt) ? new Date(input.endsAt) : null;
    if (!endsAt || Number.isNaN(endsAt.getTime())) return { ok: false, error: "The countdown end is not a valid date." };
    if (endsAt.getTime() - now.getTime() > BANNER_MAX_DAYS * 86_400_000) {
      return { ok: false, error: `The countdown can end at most ${BANNER_MAX_DAYS} days from now.` };
    }
    if (enabled && endsAt <= now) {
      return {
        ok: false,
        error: "The countdown end has already passed. Pick a later time, or clear it to show the banner without a countdown.",
      };
    }
  }

  const copy: BannerCopyByLocale = {};
  for (const locale of LOCALES) {
    const raw = input.copy?.[locale] ?? {};
    const words: BannerCopy = { label: oneLine(raw.label), message: oneLine(raw.message), linkText: oneLine(raw.linkText) };
    for (const field of ["label", "message", "linkText"] as const) {
      if (words[field].length > BANNER_LIMITS[field]) {
        const name = { label: "label", message: "message", linkText: "link text" }[field];
        return { ok: false, error: `${LOCALE_NAMES[locale]}: the ${name} is longer than ${BANNER_LIMITS[field]} characters.` };
      }
    }
    if (!words.message && (words.label || words.linkText)) {
      return {
        ok: false,
        error: `${LOCALE_NAMES[locale]}: add the message, or clear the other fields there to show the English words.`,
      };
    }
    if (words.message) copy[locale] = words;
  }

  if (enabled && !copy[DEFAULT_LOCALE]) return { ok: false, error: "Write the English message before turning the banner on." };

  return { ok: true, value: { enabled, tone: input.tone, endsAt, copy } };
}

/**
 * What the public pages show, or null for no bar: off, no English message,
 * or a countdown already over.
 */
export function liveBanner(banner: SiteBanner, now: Date = new Date()): LiveBanner | null {
  const english = banner.copy[DEFAULT_LOCALE];
  if (!banner.enabled || !english?.message) return null;
  if (banner.endsAt && banner.endsAt <= now) return null;
  const endsAt = banner.endsAt?.toISOString() ?? null;
  return {
    id: bannerSignature(english, endsAt),
    tone: banner.tone,
    endsAt,
    copy: resolveBannerCopy(banner.copy),
  };
}

/**
 * A short fingerprint of the offer: the English words and the countdown's
 * end. A visitor who closed the bar does not see it again until one of them
 * changes - a new offer - while a colour change or a translation fix keeps
 * it closed. Not a security measure, only a name (FNV-1a, 32 bits, base 36).
 */
export function bannerSignature(english: BannerCopy, endsAt: string | null): string {
  const text = [english.label, english.message, english.linkText, endsAt ?? ""].join(" ");
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(36);
}

/** Every language's words: its own when it has a message, otherwise the English ones - link and countdown units included. */
export function resolveBannerCopy(copy: BannerCopyByLocale): Record<Locale, ResolvedBannerCopy> {
  const english = copy[DEFAULT_LOCALE];
  return Object.fromEntries(
    LOCALES.map((locale) => {
      const own = copy[locale]?.message ? copy[locale] : undefined;
      const words = own ?? english;
      const lang = own ? locale : DEFAULT_LOCALE;
      return [
        locale,
        {
          label: words?.label ?? "",
          message: words?.message ?? "",
          linkText: words?.linkText || BANNER_WORDS[lang].link,
          lang,
        },
      ];
    }),
  ) as Record<Locale, ResolvedBannerCopy>;
}

/** Whole days, hours, minutes and seconds left; zero once over. */
export function countdownParts(msLeft: number): [number, number, number, number] {
  const total = Math.max(0, Math.floor(msLeft / 1000));
  return [Math.floor(total / 86_400), Math.floor(total / 3600) % 24, Math.floor(total / 60) % 60, total % 60];
}
