import { sanitizeHtml } from "@/lib/articles/sanitize";

import { bannerStripWords } from "./banner-words";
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
 *    .ts), always with alt text; otherwise its name in its own colour.
 *  - The FIRST link is the main button, to the business's own site (the
 *    editor and the link checks count on it). A second button, a picture's
 *    caption and the telephone number follow when there are real ones.
 *  - Its own colours (17 Dec 2026, client: "Header and footer banner are the
 *    same for each business"): the main colour for the lines, the button and
 *    the end of the headline, a second one where the site has it, on white or,
 *    for a dark site, on its dark background. Every text is readable (4.5:1);
 *    a colour it would not read on is darkened. No colour known: the same
 *    designs in near-black.
 *  - Three layouts, one per website (bannerVariant), so two businesses with
 *    similar colours do not look alike, and one business always looks the same.
 *  - Every part the business has no real data for is left out: no logo, label,
 *    second button, picture or number is ever made up, and the banner is
 *    finished without them.
 *  - Responsive without fixed widths: flex-wrap and max-width, so it stacks
 *    on a phone. Without flex (a theme or filter that drops display) it still
 *    reads top to bottom.
 *
 * The header is slim (logo, one line, button); the footer is the fuller
 * closing call to action.
 */

export const BANNER_KINDS = ["header", "footer"] as const;
export type BannerKind = (typeof BANNER_KINDS)[number];

/** The marker each banner's root carries: data-repget-block="banner-header". */
export const bannerMarker = (kind: BannerKind) => `banner-${kind}`;
/** Every banner root in an article. */
export const BANNER_SELECTOR = BANNER_KINDS.map((kind) => `aside[data-repget-block="${bannerMarker(kind)}"]`).join(", ");

/** A logo that was fetched and decoded (banner-context.ts): never one that was not checked. */
export type BannerLogo = {
  url: string;
  width: number;
  height: number;
  /** "light": a white logo, which needs a dark background; "dark": a dark one, which needs a light background. Absent: reads on both. */
  tone?: "light" | "dark" | null;
};

/** The three layouts. */
export const BANNER_VARIANTS = 3;
export type BannerVariant = 0 | 1 | 2;

/** A website's layout, from its id: always the same one for a website, spread evenly over all of them. */
export function bannerVariant(websiteId: string): BannerVariant {
  let hash = 0x811c9dc5;
  for (let i = 0; i < websiteId.length; i++) hash = Math.imul(hash ^ websiteId.charCodeAt(i), 0x01000193) >>> 0;
  return ((hash >>> 8) % BANNER_VARIANTS) as BannerVariant;
}

export type BannerBrand = {
  name: string;
  /** websites.brand_color or the banner colour set in Article Settings; null for the neutral design. */
  color: string | null;
  /** The button colour set in Article Settings; null to follow the banner colour. */
  buttonColor?: string | null;
  /** The website's second colour, when it has one (lib/brand/site-look.ts). */
  second?: string | null;
  /** A dark website's page background; null or absent for a light one. */
  background?: string | null;
  /** The website's layout (bannerVariant); the first one when absent. */
  variant?: BannerVariant;
  logo: BannerLogo | null;
};

/** A picture of the business's own product or service page that was fetched and decoded (banner-extras.ts). */
export type BannerPicture = { url: string; width: number; height: number; alt: string; /** The page it is from, by the business's own words for it. */ caption: string | null; pageUrl: string | null };

/** What the footer shows besides its words, each only when it is real (banner-extras.ts). */
export type BannerExtras = {
  /** Another page of the business's site, by its own name for it. */
  second: { text: string; url: string } | null;
  picture: BannerPicture | null;
  /** The telephone number on the business's own site, and its tel: address. */
  phone: { text: string; href: string } | null;
};
export const NO_EXTRAS: BannerExtras = { second: null, picture: null, phone: null };

export type BannerContent = {
  kind: BannerKind;
  brand: BannerBrand;
  language: string | null;
  /** The footer's headline; an optional first line in the header. Null: the fallback (footer) or none (header). */
  headline: string | null;
  line: string | null;
  /** The footer's small line above the headline: what it is about ("Wedding films"). Null: none. */
  label?: string | null;
  /** The footer's short line next to the logo. Null: none. */
  tagline?: string | null;
  buttonText: string | null;
  /** The business's home page or the page chosen in Article Settings. */
  buttonUrl: string;
  /** The footer's second button, picture and telephone number; none when absent. */
  extras?: BannerExtras;
};

/** The colours of one banner: every text checked against what it sits on. */
export type BannerLook = {
  /** The banner's own background. */
  background: string;
  border: string;
  text: string;
  muted: string;
  /** A quiet background inside it: the contact strip, the picture's box. */
  panel: string;
  /** The colour of the lines: the business's own, as it is. */
  accent: string;
  /** Under the end of the headline. */
  underline: string;
  /** Small words in the colour, readable on `background`. */
  accentText: string;
  /** Its second colour, or the accent again. */
  second: string;
  badgeBackground: string;
  badgeText: string;
  buttonBackground: string;
  buttonText: string;
};

const INK = "#111827";
const WHITE = "#ffffff";
const READABLE = 4.5;
/** Below this a line or a button of the colour cannot be seen on the background: the near-black (or white) is used. */
const VISIBLE = 1.25;

/** White or near-black, whichever reads better on `background`, and whether it reaches 4.5:1. */
function textOn(background: string): { color: string; readable: boolean } {
  const dark = contrast(background, INK);
  const light = contrast(background, WHITE);
  const color = dark >= light ? INK : WHITE;
  return { color, readable: Math.max(dark, light) >= READABLE };
}

/** `color` moved step by step towards `towards` until it has `wanted` contrast with `on`; `towards` itself when it never does. */
function until(color: string, towards: string, on: string, wanted: number): string {
  for (let t = 0; t < 1; t += 0.1) {
    const shade = mix(color, towards, t);
    if (contrast(shade, on) >= wanted) return shade;
  }
  return towards;
}

/** A filled box of the colour with text that reads on it: the colour itself when it can, else darkened for white text. */
function solid(color: string): { background: string; text: string } {
  const on = textOn(color);
  return on.readable ? { background: color, text: on.color } : { background: until(color, "#000000", WHITE, READABLE), text: WHITE };
}

/** The button: the chosen button colour when its text reads and it can be seen here, else `fallback`. */
function button(chosen: string | null, fallback: { background: string; text: string }, surface: string): { background: string; text: string } {
  if (!chosen) return fallback;
  const on = textOn(chosen);
  return on.readable && contrast(chosen, surface) >= VISIBLE ? { background: chosen, text: on.color } : fallback;
}

export type BannerLookOptions = { buttonColor?: string | null; second?: string | null; background?: string | null; variant?: BannerVariant };

/**
 * A banner's colours. The second layout stands on a pale tint of the colour;
 * the header of the third one on the colour itself.
 */
export function bannerLook(kind: BannerKind, brandColor: string | null | undefined, options: BannerLookOptions = {}): BannerLook {
  const variant = options.variant ?? 0;
  // A dark site: its own background, as long as white text reads well on it.
  const site = normalHex(options.background);
  const dark = site !== null && contrast(site, WHITE) >= 11;
  const base = dark ? site : WHITE;
  const ink = dark ? WHITE : INK;

  const given = normalHex(brandColor);
  const brand = given && contrast(given, base) >= VISIBLE ? given : ink;
  const filled = solid(brand);
  if (kind === "header" && variant === 2) {
    const inverse = { background: filled.text, text: until(filled.background, filled.text === WHITE ? "#000000" : WHITE, filled.text, READABLE) };
    const b = button(normalHex(options.buttonColor), inverse, filled.background);
    const soft = mix(filled.text, filled.background, 0.14);
    return {
      background: filled.background,
      border: filled.background,
      text: filled.text,
      muted: contrast(soft, filled.background) >= READABLE ? soft : filled.text,
      panel: filled.background,
      accent: filled.text,
      underline: filled.text,
      accentText: filled.text,
      second: filled.text,
      badgeBackground: inverse.background,
      badgeText: inverse.text,
      buttonBackground: b.background,
      buttonText: b.text,
    };
  }
  const background = variant === 1 && given ? mix(brand, base, dark ? 0.9 : 0.93) : variant === 1 ? mix(ink, base, dark ? 0.94 : 0.97) : base;
  const other = normalHex(options.second);
  const b = button(normalHex(options.buttonColor), filled, background);
  return {
    background,
    border: dark ? mix(WHITE, background, 0.82) : given ? mix(mix(brand, "#9ca3af", 0.7), WHITE, 0.6) : "#e5e7eb",
    text: ink,
    muted: until(dark ? "#b6bcc6" : "#4b5563", ink, background, READABLE),
    panel: dark ? mix(WHITE, background, 0.93) : variant === 1 ? WHITE : mix(brand, "#f8f8f6", 0.96),
    accent: brand,
    underline: mix(brand, background, dark ? 0.35 : contrast(brand, background) > 3 ? 0.55 : 0.3),
    accentText: until(brand, ink, background, READABLE),
    second: other && contrast(other, background) >= VISIBLE ? other : brand,
    badgeBackground: filled.background,
    badgeText: filled.text,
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

export const BANNER_LIMITS = { name: 80, headline: 90, line: 200, button: 40, label: 40, tagline: 80, caption: 60 } as const;

/** Only seen, never read out: an arrow, a dot, a line (DRAWN). The editor keeps it when the words beside it change (banner-fields.ts). */
const mark = (text: string, style: string) => `<span aria-hidden="true" style="${style}">${text}</span>`;

/** Stands in a dot or a line drawn with a background: editors throw away an element with nothing in it. */
const DRAWN = "\u00A0";

/** The logo: fitted to the banner's height, never wider than its box, with alt text. */
function logoHtml(logo: BannerLogo, alt: string, height: number): string {
  const width = Math.max(1, Math.round((logo.width / Math.max(1, logo.height)) * height));
  return `<img src="${escapeHtml(logo.url)}" alt="${escapeHtml(alt)}" width="${width}" height="${height}" loading="lazy" decoding="async" style="display:block;width:auto;height:${height}px;max-width:100%;margin:0;border:none;border-radius:0">`;
}

/** The logo where it reads: straight on the banner, or on a chip of the other tone. Without one, the business's name. */
function markHtml(brand: BannerBrand, name: string, alt: string, look: BannerLook, options: { height: number; chip: boolean; radius: number }): string {
  const logo = brand.logo && /^https:\/\//i.test(brand.logo.url) && httpUrl(brand.logo.url) ? brand.logo : null;
  if (!logo) {
    return `<span style="display:inline-block;max-width:100%;padding:6px 14px;border-radius:${options.radius}px;background-color:${look.badgeBackground};color:${look.badgeText};font-size:15px;font-weight:700;line-height:1.4;box-sizing:border-box;overflow-wrap:break-word">${escapeHtml(name)}</span>`;
  }
  const light = contrast(look.background, WHITE) < contrast(look.background, INK);
  const chip = logo.tone === "light" ? (light || options.chip ? INK : null) : !light ? WHITE : options.chip ? WHITE : null;
  const image = logoHtml(logo, alt, options.height);
  if (!chip) return `<span style="display:inline-block;max-width:100%">${image}</span>`;
  return `<span style="display:inline-block;max-width:100%;padding:8px 12px;border-radius:${Math.min(options.radius, 10)}px;background-color:${chip};box-sizing:border-box">${image}</span>`;
}

const ARROW = "→";
const AWAY = "↗\uFE0E";

/** The main button. Its words, then an arrow only for the eye. */
function buttonHtml(text: string, url: string, look: BannerLook, radius: number): string {
  return `<a href="${escapeHtml(url)}" style="display:inline-block;max-width:100%;padding:13px 22px;border-radius:${radius}px;background-color:${look.buttonBackground};color:${look.buttonText};font-size:16px;font-weight:700;line-height:1.3;text-align:center;text-decoration:none;box-sizing:border-box;overflow-wrap:break-word">${escapeHtml(text)} ${mark(ARROW, "display:inline-block;margin:0 0 0 6px")}</a>`;
}

/** A quiet button: the second page, the telephone number. */
function quietButtonHtml(text: string, url: string, look: BannerLook, radius: number, background: string, arrow: boolean): string {
  return `<a href="${escapeHtml(url)}" style="display:inline-block;max-width:100%;padding:12px 18px;border:1px solid ${look.border};border-radius:${radius}px;background-color:${background};color:${textOn(background).color};font-size:15px;font-weight:700;line-height:1.3;text-align:center;text-decoration:none;box-sizing:border-box;overflow-wrap:break-word">${escapeHtml(text)}${arrow ? ` ${mark(AWAY, "display:inline-block;margin:0 0 0 4px")}` : ""}</a>`;
}

/** The headline's words, its end (the last word or two) apart: the part that is underlined. */
export function headlineParts(headline: string): [start: string, end: string] {
  const words = headline.split(" ").filter(Boolean);
  let take = words.length >= 5 ? 2 : 1;
  while (take < words.length - 1 && words.slice(-take).join(" ").length < 6) take += 1;
  return [words.slice(0, -take).join(" "), words.slice(-take).join(" ")];
}

/** A headline whose end stands on a line in the business's colour; `style` is that line's. Escaped. */
export function headlineHtml(headline: string, style: string): string {
  const [start, end] = headlineParts(headline);
  return `${start ? `${escapeHtml(start)} ` : ""}<span style="${style}">${escapeHtml(end)}</span>`;
}

/** The picture's box: never taller than about its width, whatever the picture's shape. */
function pictureHtml(picture: BannerPicture, look: BannerLook, radius: number): string {
  const url = httpUrl(picture.url);
  if (!url || !/^https:/i.test(url)) return "";
  const ratio = picture.width / Math.max(1, picture.height);
  const share = Math.min(100, Math.max(40, Math.round((ratio / 1.3) * 100)));
  const caption = bannerText(picture.caption, BANNER_LIMITS.caption);
  const page = httpUrl(picture.pageUrl);
  const words = caption ? escapeHtml(caption) : "";
  const captionStyle = "font-size:13px;font-weight:700;line-height:1.4";
  return [
    `<div style="flex:1 1 220px;min-width:0;max-width:100%;padding:14px;border:1px solid ${look.border};border-radius:${radius}px;background-color:#ffffff;text-align:center;box-sizing:border-box">`,
    `<img src="${escapeHtml(url)}" alt="${escapeHtml(picture.alt)}" width="${picture.width}" height="${picture.height}" loading="lazy" decoding="async" style="display:inline-block;width:auto;height:auto;max-width:${share}%;margin:0;border:none;border-radius:${Math.min(radius, 8)}px;vertical-align:middle">`,
    words && page
      ? `<div style="margin:10px 0 0"><a href="${escapeHtml(page)}" style="color:${INK};${captionStyle};text-decoration:none">${words} ${mark(AWAY, "display:inline-block;margin:0 0 0 2px")}</a></div>`
      : words
        ? `<div style="margin:10px 0 0;color:${INK};${captionStyle}">${words}</div>`
        : "",
    `</div>`,
  ].join("");
}

/** How each layout draws the parts they share. */
const SHAPES = {
  // A white card under a line in the colour, the logo in a row of its own.
  0: { radius: 14, button: 8, box: 12 },
  // On a pale tint, with a thick line at its side and round buttons.
  1: { radius: 20, button: 999, box: 16 },
  // Straight corners, the logo and the number on bands of the colour.
  2: { radius: 4, button: 4, box: 4 },
} as const;

function headerHtml(content: BannerContent, parts: { name: string; url: string; buttonText: string; headline: string | null; look: BannerLook; variant: BannerVariant; open: string }): string {
  const { name, url, buttonText, headline, look, variant, open } = parts;
  const words = blockWords(content.language);
  const shape = SHAPES[variant];
  const line = bannerText(content.line, BANNER_LIMITS.line) ?? words.bannerHeaderLine(name);
  const edge = {
    0: `border:1px solid ${look.border};border-top:3px solid ${look.accent};border-radius:14px`,
    1: `border-left:6px solid ${look.accent};border-radius:14px`,
    2: "border-radius:4px",
  }[variant];
  return [
    `${open} style="margin:28px 0;padding:16px 20px;${edge};background-color:${look.background};color:${look.text};box-sizing:border-box;max-width:100%">`,
    `<div style="display:flex;flex-wrap:wrap;gap:12px 18px;align-items:center;justify-content:space-between">`,
    `<div style="flex:0 0 auto;max-width:100%">${markHtml(content.brand, name, words.bannerLogoAlt(name), look, { height: 32, chip: variant === 2, radius: shape.button })}</div>`,
    `<div style="flex:1 1 220px;min-width:0">`,
    headline ? `<p style="margin:0 0 2px;color:${look.text};font-size:16px;font-weight:700;line-height:1.4">${escapeHtml(headline)}</p>` : "",
    `<p style="margin:0;color:${headline ? look.muted : look.text};font-size:16px;line-height:1.5">${escapeHtml(line)}</p>`,
    `</div>`,
    `<div style="flex:0 0 auto;max-width:100%">${buttonHtml(buttonText, url, look, shape.button)}</div>`,
    `</div>`,
    `</aside>`,
  ].join("");
}

function footerHtml(content: BannerContent, parts: { name: string; url: string; buttonText: string; headline: string | null; look: BannerLook; variant: BannerVariant; open: string }): string {
  const { name, url, buttonText, look, variant, open } = parts;
  const words = blockWords(content.language);
  const strip = bannerStripWords(content.language);
  const shape = SHAPES[variant];
  const extras = content.extras ?? NO_EXTRAS;
  const title = parts.headline ?? words.bannerFooterHeadline;
  const line = bannerText(content.line, BANNER_LIMITS.line) ?? words.bannerFooterLine(name);
  const label = bannerText(content.label, BANNER_LIMITS.label);
  const tagline = bannerText(content.tagline, BANNER_LIMITS.tagline);
  const band = solid(look.accent);
  const bandText = { text: band.text, muted: band.text };
  const onBand = variant === 2;
  const logo = markHtml(content.brand, name, words.bannerLogoAlt(name), onBand ? { ...look, background: band.background, badgeBackground: band.text, badgeText: band.background } : look, {
    height: 40,
    chip: onBand,
    radius: shape.button,
  });

  const taglineHtml = tagline
    ? `<p style="margin:0;color:${onBand ? bandText.muted : look.muted};font-size:13px;font-weight:600;line-height:1.5">${
        onBand ? "" : `${mark(DRAWN, `display:inline-block;padding:0 3px;margin:0 8px 0 0;border-radius:999px;background-color:${look.second};font-size:8px;line-height:8px;vertical-align:middle`)}`
      }${escapeHtml(tagline)}</p>`
    : "";
  const top = `<div style="display:flex;flex-wrap:wrap;gap:10px 20px;align-items:center;justify-content:space-between"><div style="flex:0 1 auto;min-width:0;max-width:100%">${logo}</div>${taglineHtml}</div>`;

  const labelStyle = {
    0: `margin:0 0 10px;color:${look.muted};font-size:12px;font-weight:800;line-height:1.4;letter-spacing:1px;text-transform:uppercase`,
    1: `margin:0 0 12px;color:${look.accentText};font-size:13px;font-weight:700;line-height:1.4`,
    2: `margin:0 0 10px;padding:0 0 0 10px;border-left:4px solid ${look.second};color:${look.muted};font-size:12px;font-weight:800;line-height:1.4;letter-spacing:1px;text-transform:uppercase`,
  }[variant];
  const labelHtml = label
    ? `<p style="${labelStyle}">${variant === 0 ? mark(DRAWN, `display:inline-block;padding:0 12px;margin:0 10px 0 0;background-color:${look.accent};font-size:3px;line-height:3px;vertical-align:middle`) : ""}${escapeHtml(label)}</p>`
    : "";

  const second = extras.second && httpUrl(extras.second.url) && bannerText(extras.second.text, BANNER_LIMITS.button) ? extras.second : null;
  const picture = extras.picture ? pictureHtml(extras.picture, look, shape.box) : "";
  const body = [
    `<div style="display:flex;flex-wrap:wrap;gap:24px 28px;align-items:center">`,
    `<div style="flex:1 1 290px;min-width:0;max-width:100%">`,
    labelHtml,
    `<p style="margin:0 0 14px;color:${look.text};font-size:28px;font-weight:800;line-height:1.25;overflow-wrap:break-word">${headlineHtml(title, `border-bottom:5px solid ${look.underline}`)}</p>`,
    `<p style="margin:0 0 20px;color:${look.muted};font-size:16px;line-height:1.6;max-width:640px">${escapeHtml(line)}</p>`,
    `<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">`,
    buttonHtml(buttonText, url, look, shape.button),
    second ? quietButtonHtml(bannerText(second.text, BANNER_LIMITS.button)!, second.url, look, shape.button, look.background, true) : "",
    `</div>`,
    `</div>`,
    picture,
    `</div>`,
  ].join("");

  const phone = extras.phone && /^tel:\+?\d{6,16}$/.test(extras.phone.href) ? extras.phone : null;
  const contact = (colours: { text: string; muted: string; icon: string; iconText: string; button: string }) =>
    phone
      ? [
          `<div style="display:flex;flex-wrap:wrap;gap:12px 20px;align-items:center;justify-content:space-between">`,
          `<div style="display:flex;gap:12px;align-items:center;min-width:0">`,
          mark("☎\uFE0E", `display:inline-block;padding:7px 10px;border-radius:${Math.min(shape.box, 10)}px;background-color:${colours.icon};color:${colours.iconText};font-size:18px;line-height:1.2`),
          `<div style="min-width:0"><p style="margin:0;color:${colours.text};font-size:15px;font-weight:800;line-height:1.4">${escapeHtml(strip.question)}</p>`,
          `<p style="margin:0;color:${colours.muted};font-size:13px;line-height:1.5">${escapeHtml(strip.call(name))}</p></div>`,
          `</div>`,
          quietButtonHtml(phone.text, phone.href, look, shape.button, colours.button, false),
          `</div>`,
        ].join("")
      : "";
  const icon = mix(look.second, WHITE, 0.75);
  const quiet = { text: look.text, muted: look.muted, icon, iconText: textOn(icon).color, button: look.background };

  if (variant === 1) {
    const inset = contact({ ...quiet, button: look.panel });
    return [
      `${open} style="margin:36px 0;padding:26px 22px;border-left:6px solid ${look.accent};border-radius:${shape.radius}px;background-color:${look.background};color:${look.text};box-sizing:border-box;max-width:100%">`,
      `<div style="margin:0 0 22px">${top}</div>`,
      body,
      inset ? `<div style="margin:24px 0 0;padding:14px 16px;border:1px solid ${look.border};border-radius:${shape.box}px;background-color:${look.panel}">${inset}</div>` : "",
      `</aside>`,
    ].join("");
  }
  const rule = variant === 0 ? `border:1px solid ${look.border};border-top:4px solid ${look.accent}` : `border:1px solid ${look.border}`;
  const strips = onBand ? contact({ ...bandText, icon: band.text, iconText: band.background, button: WHITE }) : contact(quiet);
  return [
    `${open} style="margin:36px 0;padding:0;${rule};border-radius:${shape.radius}px;background-color:${look.background};color:${look.text};box-sizing:border-box;max-width:100%;overflow:hidden">`,
    `<div style="padding:18px 22px;${onBand ? `background-color:${band.background}` : `border-bottom:1px solid ${look.border}`}">${top}</div>`,
    `<div style="padding:26px 22px">${body}</div>`,
    strips ? `<div style="padding:14px 22px;${onBand ? `background-color:${band.background}` : `border-top:1px solid ${look.border};background-color:${look.panel}`}">${strips}</div>` : "",
    `</aside>`,
  ].join("");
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
  const { brand, kind, language } = content;
  const words = blockWords(language);
  const variant = brand.variant ?? 0;
  const parts = {
    name,
    url,
    variant,
    look: bannerLook(kind, brand.color, { buttonColor: brand.buttonColor, second: brand.second, background: brand.background, variant }),
    buttonText: bannerText(content.buttonText, BANNER_LIMITS.button) ?? words.bannerButton(name),
    headline: bannerText(content.headline, BANNER_LIMITS.headline),
    open: `<aside data-repget-block="${bannerMarker(kind)}" aria-label="${escapeHtml(words.bannerLabel(name))}"`,
  };
  return sanitizeHtml(kind === "header" ? headerHtml(content, parts) : footerHtml(content, parts), { siteHosts: options.siteHosts });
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
  /** The footer's small line above the headline, and the short one next to the logo. */
  label?: string | null;
  tagline?: string | null;
};

/**
 * The two banners for an article: the customer's own words first, then the
 * words written for the article, then the plain fallbacks (look.ts). Null for
 * a banner switched off, or for both when the banners are off.
 */
export function bannerContents(input: {
  settings: BannerSettings;
  /** `color`: the website's own (websites.brand_color, what the customer typed), else the one read from it (lib/brand/site-look.ts). */
  brand: { name: string; color: string | null; second?: string | null; background?: string | null; variant?: BannerVariant; logo: BannerLogo | null };
  language: string | null;
  homeUrl: string;
  words: BannerWords | null;
  /** Guarded articles: the page of the offer the banner is about (banner-guard.ts), on the business's own site. The customer's own address wins. */
  offerUrl?: string | null;
  /** The footer's second button, picture and telephone number (banner-extras.ts). */
  extras?: BannerExtras;
}): { header: BannerContent | null; footer: BannerContent | null } {
  const { settings, words } = input;
  if (!settings.enabled) return { header: null, footer: null };
  const custom = settings.custom;
  const brand: BannerBrand = { ...input.brand, color: custom.color ?? input.brand.color, buttonColor: custom.buttonColor };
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
          label: words?.label ?? null,
          tagline: words?.tagline ?? null,
          buttonText,
          buttonUrl,
          extras: input.extras ?? NO_EXTRAS,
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
