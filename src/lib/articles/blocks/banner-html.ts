import { sanitizeHtml } from "@/lib/articles/sanitize";

import { blockWords, contrast, escapeHtml, httpUrl, mix, normalHex } from "./look";

/**
 * The article banners (owner, 2026-12-02): a header banner after the intro
 * and a footer banner at the end of the body, promoting the business's own
 * site in every article RepGet writes for it - the first one included.
 *
 * Pure and safe in the browser too (Article Settings draws its live preview
 * with it): data in, HTML out. Like the other designed blocks (cards.ts) the
 * banner is self-contained with inline styles only - the WordPress plugin
 * keeps a body through wp_kses_post, which drops <style> - and goes through
 * the article sanitizer, which keeps exactly these blocks (sanitize.ts,
 * BLOCK_STYLES), so what is stored is what an editor save keeps.
 *
 *  - The root is <aside data-repget-block="banner-header|banner-footer">
 *    with an accessible name (aria-label "From Brightframe Studio").
 *  - The business's logo only when it was verified to load (banner-context
 *    .ts), always with alt text; otherwise a clean name badge.
 *  - One real link: the button, to the business's own site.
 *  - Its brand colour where the text on it stays readable (4.5:1), else a
 *    neutral dark design.
 *  - Responsive without fixed widths: flex-wrap and max-width, so it stacks
 *    on a phone. Without flex (a theme or filter that drops display) it still
 *    reads top to bottom.
 *
 * The header is compact (name, one line, button); the footer is the fuller
 * closing call to action (name, headline, line, button).
 */

export const BANNER_KINDS = ["header", "footer"] as const;
export type BannerKind = (typeof BANNER_KINDS)[number];

/** The marker each banner's root carries: data-repget-block="banner-header". */
export const bannerMarker = (kind: BannerKind) => `banner-${kind}`;
/** Every banner root in an article. */
export const BANNER_SELECTOR = BANNER_KINDS.map((kind) => `aside[data-repget-block="${bannerMarker(kind)}"]`).join(", ");

/** A logo that was fetched and decoded (banner-context.ts): never one that was not checked. */
export type BannerLogo = { url: string; width: number; height: number };

export type BannerBrand = {
  name: string;
  /** websites.brand_color or the banner colour set in Article Settings; null for the neutral design. */
  color: string | null;
  /** The button colour set in Article Settings; null to follow the banner colour. */
  buttonColor?: string | null;
  logo: BannerLogo | null;
};

export type BannerContent = {
  kind: BannerKind;
  brand: BannerBrand;
  language: string | null;
  /** The footer's headline; an optional first line in the header. Null: the fallback (footer) or none (header). */
  headline: string | null;
  line: string | null;
  buttonText: string | null;
  /** The business's home page or the page chosen in Article Settings. */
  buttonUrl: string;
};

/** The colours of one banner: every text checked against what it sits on. */
export type BannerLook = {
  background: string;
  border: string | null;
  text: string;
  muted: string;
  badgeBackground: string;
  badgeText: string;
  buttonBackground: string;
  buttonText: string;
};

const INK = "#111827";
const WHITE = "#ffffff";
const READABLE = 4.5;

/** White or near-black, whichever reads better on `background`, and whether it reaches 4.5:1. */
function textOn(background: string): { color: string; readable: boolean } {
  const dark = contrast(background, INK);
  const light = contrast(background, WHITE);
  const color = dark >= light ? INK : WHITE;
  return { color, readable: Math.max(dark, light) >= READABLE };
}

/** A shade of `color` that white text reads on (darkened step by step). */
function deepForWhite(color: string): string {
  let deep = color;
  for (let t = 0.1; contrast(deep, WHITE) < READABLE && t <= 0.9; t += 0.1) deep = mix(color, "#000000", t);
  return deep;
}

/** The button on a background: the chosen button colour when its text reads, else `fallback`. */
function button(chosen: string | null, fallback: { background: string; text: string }): { background: string; text: string } {
  if (!chosen) return fallback;
  const on = textOn(chosen);
  return on.readable ? { background: chosen, text: on.color } : fallback;
}

/** Neutral: a light grey header with a dark button, a dark footer with a white button. */
const NEUTRAL: Record<BannerKind, BannerLook> = {
  header: {
    background: "#f8fafc",
    border: "#e2e8f0",
    text: INK,
    muted: "#374151",
    badgeBackground: INK,
    badgeText: WHITE,
    buttonBackground: INK,
    buttonText: WHITE,
  },
  footer: {
    background: INK,
    border: null,
    text: WHITE,
    muted: "#d1d5db",
    badgeBackground: WHITE,
    badgeText: INK,
    buttonBackground: WHITE,
    buttonText: INK,
  },
};

export function bannerLook(kind: BannerKind, brandColor: string | null | undefined, buttonColor?: string | null): BannerLook {
  const color = normalHex(brandColor);
  const chosenButton = normalHex(buttonColor);
  if (!color) {
    const look = NEUTRAL[kind];
    const b = button(chosenButton, { background: look.buttonBackground, text: look.buttonText });
    return { ...look, buttonBackground: b.background, buttonText: b.text };
  }
  if (kind === "header") {
    // A pale tint of the colour: dark text always reads on it.
    const on = textOn(color);
    const accent = on.readable ? { background: color, text: on.color } : { background: deepForWhite(color), text: WHITE };
    const b = button(chosenButton, accent);
    return {
      background: mix(color, WHITE, 0.9),
      border: mix(color, WHITE, 0.7),
      text: INK,
      muted: "#374151",
      badgeBackground: accent.background,
      badgeText: accent.text,
      buttonBackground: b.background,
      buttonText: b.text,
    };
  }
  // The footer on the colour itself, when its text reads there; the neutral dark design when not.
  const on = textOn(color);
  if (!on.readable) return bannerLook("footer", null, buttonColor);
  const soft = mix(on.color, color, 0.18);
  const b = button(chosenButton, { background: on.color, text: color });
  return {
    background: color,
    border: null,
    text: on.color,
    muted: contrast(soft, color) >= READABLE ? soft : on.color,
    badgeBackground: on.color,
    badgeText: color,
    buttonBackground: b.background,
    buttonText: b.text,
  };
}

/** Plain text for a banner: one line, trimmed, at most `max` characters; null when empty. */
export function bannerText(text: string | null | undefined, max: number): string | null {
  const value = (text ?? "").replace(/\s+/g, " ").trim();
  if (!value) return null;
  return value.length <= max ? value : `${value.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

export const BANNER_LIMITS = { name: 80, headline: 90, line: 200, button: 40 } as const;

/** The logo: fitted to the banner's height, never wider than its box, with alt text. */
function logoHtml(logo: BannerLogo, alt: string, height: number): string {
  const width = Math.max(1, Math.round((logo.width / Math.max(1, logo.height)) * height));
  return `<img src="${escapeHtml(logo.url)}" alt="${escapeHtml(alt)}" width="${width}" height="${height}" loading="lazy" decoding="async" style="display:block;width:auto;height:${height}px;max-width:100%;margin:0;border:none;border-radius:0">`;
}

function badgeHtml(name: string, look: BannerLook): string {
  return `<span style="display:inline-block;padding:6px 14px;border-radius:999px;background-color:${look.badgeBackground};color:${look.badgeText};font-size:14px;font-weight:700;line-height:1.4;letter-spacing:0.2px">${escapeHtml(name)}</span>`;
}

function buttonHtml(text: string, url: string, look: BannerLook): string {
  return `<a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background-color:${look.buttonBackground};color:${look.buttonText};font-size:16px;font-weight:700;line-height:1.3;text-align:center;text-decoration:none">${escapeHtml(text)}</a>`;
}

/**
 * One banner as HTML, sanitized; null without a name or a usable address.
 * `siteHosts` (the website's own hosts) keeps the button a followed link on
 * the business's own site.
 */
export function bannerHtml(content: BannerContent, options: { siteHosts?: ReadonlySet<string> } = {}): string | null {
  const name = bannerText(content.brand.name, BANNER_LIMITS.name);
  const url = httpUrl(content.buttonUrl);
  if (!name || !url) return null;
  const words = blockWords(content.language);
  const look = bannerLook(content.kind, content.brand.color, content.brand.buttonColor);
  const logo = content.brand.logo && /^https:\/\//i.test(content.brand.logo.url) && httpUrl(content.brand.logo.url) ? content.brand.logo : null;
  const buttonText = bannerText(content.buttonText, BANNER_LIMITS.button) ?? words.bannerButton(name);
  const headline = bannerText(content.headline, BANNER_LIMITS.headline);
  const label = escapeHtml(words.bannerLabel(name));
  const marker = bannerMarker(content.kind);
  const border = look.border ? `border:1px solid ${look.border};` : "";

  if (content.kind === "header") {
    const line = bannerText(content.line, BANNER_LIMITS.line) ?? words.bannerHeaderLine(name);
    const mark = logo
      ? `<span style="display:inline-block;padding:6px 10px;border-radius:10px;background-color:#ffffff;max-width:100%;box-sizing:border-box">${logoHtml(logo, words.bannerLogoAlt(name), 32)}</span>`
      : badgeHtml(name, look);
    const parts = [
      `<aside data-repget-block="${marker}" aria-label="${label}" style="margin:28px 0;padding:16px 20px;${border}border-radius:14px;background-color:${look.background};color:${look.text};box-sizing:border-box;max-width:100%">`,
      `<div style="display:flex;flex-wrap:wrap;gap:12px 18px;align-items:center;justify-content:space-between">`,
      `<div style="flex:0 0 auto;max-width:100%">${mark}</div>`,
      `<div style="flex:1 1 220px;min-width:0">`,
      headline ? `<p style="margin:0 0 2px;color:${look.text};font-size:16px;font-weight:700;line-height:1.4">${escapeHtml(headline)}</p>` : "",
      `<p style="margin:0;color:${headline ? look.muted : look.text};font-size:16px;line-height:1.5">${escapeHtml(line)}</p>`,
      `</div>`,
      `<div style="flex:0 0 auto;max-width:100%">${buttonHtml(buttonText, url, look)}</div>`,
      `</div>`,
      `</aside>`,
    ];
    return sanitizeHtml(parts.join(""), { siteHosts: options.siteHosts });
  }

  const title = headline ?? words.bannerFooterHeadline;
  const line = bannerText(content.line, BANNER_LIMITS.line) ?? words.bannerFooterLine(name);
  const mark = logo
    ? `<span style="display:inline-block;padding:8px 12px;border-radius:10px;background-color:#ffffff;max-width:100%;box-sizing:border-box">${logoHtml(logo, words.bannerLogoAlt(name), 40)}</span>`
    : badgeHtml(name, look);
  const parts = [
    `<aside data-repget-block="${marker}" aria-label="${label}" style="margin:36px 0;padding:28px 24px;${border}border-radius:18px;background-color:${look.background};color:${look.text};box-sizing:border-box;max-width:100%">`,
    `<div style="margin:0 0 16px;max-width:100%">${mark}</div>`,
    `<p style="margin:0 0 8px;color:${look.text};font-size:24px;font-weight:800;line-height:1.25">${escapeHtml(title)}</p>`,
    `<p style="margin:0 0 20px;color:${look.muted};font-size:17px;line-height:1.6;max-width:640px">${escapeHtml(line)}</p>`,
    `<div style="margin:0">${buttonHtml(buttonText, url, look)}</div>`,
    `</aside>`,
  ];
  return sanitizeHtml(parts.join(""), { siteHosts: options.siteHosts });
}

/* ------------------------------------------------------------------------ */
/* Settings (Article Settings, "Article banners"; migration 0106)           */
/* ------------------------------------------------------------------------ */

/**
 * What the customer may set for the banners (websites.article_banner): each
 * null to use what RepGet writes or finds for the article. Any text set here
 * is used instead of the words written for the article.
 */
export type BannerCustom = {
  buttonText: string | null;
  /** The page the button opens; null for the website's home page. */
  buttonUrl: string | null;
  headerHeadline: string | null;
  headerLine: string | null;
  footerHeadline: string | null;
  footerLine: string | null;
  /** The banner colour; null for the website's brand colour. */
  color: string | null;
  buttonColor: string | null;
};

export const BANNER_CUSTOM_KEYS = ["buttonText", "buttonUrl", "headerHeadline", "headerLine", "footerHeadline", "footerLine", "color", "buttonColor"] as const;

export const EMPTY_BANNER_CUSTOM: BannerCustom = {
  buttonText: null,
  buttonUrl: null,
  headerHeadline: null,
  headerLine: null,
  footerHeadline: null,
  footerLine: null,
  color: null,
  buttonColor: null,
};

/** The banners' settings on a website row. On by default, both banners (the owner's decision). */
export type BannerSettings = { enabled: boolean; header: boolean; footer: boolean; custom: BannerCustom };

const MAX_CUSTOM: Record<(typeof BANNER_CUSTOM_KEYS)[number], number> = {
  buttonText: BANNER_LIMITS.button,
  buttonUrl: 500,
  headerHeadline: BANNER_LIMITS.headline,
  headerLine: BANNER_LIMITS.line,
  footerHeadline: BANNER_LIMITS.headline,
  footerLine: BANNER_LIMITS.line,
  color: 7,
  buttonColor: 7,
};

/**
 * A stored or submitted websites.article_banner, checked: texts trimmed and
 * cut to their limits, the address http(s) only, colours as #rrggbb.
 * Anything malformed reads as not set.
 */
export function readBannerCustom(value: unknown): BannerCustom {
  const raw = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const out: BannerCustom = { ...EMPTY_BANNER_CUSTOM };
  for (const key of BANNER_CUSTOM_KEYS) {
    const given = typeof raw[key] === "string" ? (raw[key] as string).replace(/\s+/g, " ").trim() : "";
    if (!given) continue;
    if (key === "buttonUrl") out[key] = given.length <= MAX_CUSTOM[key] ? httpUrl(given) : null;
    else if (key === "color" || key === "buttonColor") out[key] = /^#[0-9a-f]{6}$/i.test(given) ? given.toLowerCase() : null;
    else out[key] = given.slice(0, MAX_CUSTOM[key]);
  }
  return out;
}

/** The words written for one article (banner-text.ts); each null when not written or refused. */
export type BannerWords = {
  headerLine: string | null;
  footerHeadline: string | null;
  footerLine: string | null;
  buttonText: string | null;
};

/**
 * The two banners for an article: the customer's own words first, then the
 * words written for the article, then the plain fallbacks (look.ts). Null for
 * a banner switched off, or for both when the banners are off.
 */
export function bannerContents(input: {
  settings: BannerSettings;
  brand: { name: string; color: string | null; logo: BannerLogo | null };
  language: string | null;
  homeUrl: string;
  words: BannerWords | null;
  /** Guarded articles: the page of the offer the banner is about (banner-guard.ts), on the business's own site. The customer's own address wins. */
  offerUrl?: string | null;
}): { header: BannerContent | null; footer: BannerContent | null } {
  const { settings, words } = input;
  if (!settings.enabled) return { header: null, footer: null };
  const custom = settings.custom;
  const brand: BannerBrand = { name: input.brand.name, color: custom.color ?? input.brand.color, buttonColor: custom.buttonColor, logo: input.brand.logo };
  const buttonUrl = custom.buttonUrl ?? input.offerUrl ?? input.homeUrl;
  const buttonText = custom.buttonText ?? words?.buttonText ?? null;
  return {
    header: settings.header
      ? { kind: "header", brand, language: input.language, headline: custom.headerHeadline, line: custom.headerLine ?? words?.headerLine ?? null, buttonText, buttonUrl }
      : null,
    footer: settings.footer
      ? {
          kind: "footer",
          brand,
          language: input.language,
          headline: custom.footerHeadline ?? words?.footerHeadline ?? null,
          line: custom.footerLine ?? words?.footerLine ?? null,
          buttonText,
          buttonUrl,
        }
      : null,
  };
}

/** Whether the article's own words are needed: false when the customer set every text the banners show. */
export function bannerWordsNeeded(settings: BannerSettings): boolean {
  if (!settings.enabled || (!settings.header && !settings.footer)) return false;
  const c = settings.custom;
  const header = settings.header && !c.headerLine;
  const footer = settings.footer && (!c.footerHeadline || !c.footerLine);
  return header || footer || !c.buttonText;
}

/** The stored overrides with the `sent` ones written over them (null clears one), checked by readBannerCustom. */
export function mergeBannerCustom(stored: unknown, sent: Partial<Record<keyof BannerCustom, string | null>>): BannerCustom {
  return readBannerCustom({ ...readBannerCustom(stored), ...sent });
}
