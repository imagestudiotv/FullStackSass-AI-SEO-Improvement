import * as cheerio from "cheerio";

/**
 * The website's own look, read from its homepage: the main colours, the
 * fonts and the logo, so the "after" preview looks like THEIR website
 * (templates.ts). Cheap guesses from the HTML and inline CSS, in order of
 * how deliberate the signal is: the theme colour and named CSS variables
 * first (WordPress presets, Elementor globals, --primary), then the most
 * used non-grey colour. Every value is checked before it reaches a template.
 */

export type Brand = {
  name: string | null;
  primary: string;
  accent: string;
  text: string;
  background: string;
  font: string;
  headingFont: string;
  logoUrl: string | null;
};

export const DEFAULT_BRAND: Brand = {
  name: null,
  primary: "#ea580c",
  accent: "#0f172a",
  text: "#1f2937",
  background: "#ffffff",
  font: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  headingFont: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  logoUrl: null,
};

const HEX = /#(?:[0-9a-f]{3}){1,2}\b/gi;

/**
 * Colours a theme or WordPress puts on every site, whatever the brand: the
 * Elementor kit defaults and WordPress core's preset palette (in each page's
 * global styles). Counted, they outvote the site's real colours (seen
 * 14 Dec 2026: imagestudio.com, black and white, came out light blue). And
 * Bootstrap's own palette, 4 and 5 (16 Dec: a gold and navy site got its blue).
 */
export const THEME_DEFAULT_COLOURS: ReadonlySet<string> = new Set([
  "#6ec1e4", "#54595f", "#7a7a7a", "#61ce70",
  "#cf2e2e", "#ff6900", "#fcb900", "#7bdcb5", "#00d084", "#8ed1fc", "#0693e3", "#abb8c3", "#9b51e0", "#f78da7",
  "#007bff", "#0056b3", "#0062cc", "#0069d9", "#6610f2", "#6f42c1", "#e83e8c", "#dc3545", "#fd7e14", "#ffc107", "#28a745", "#20c997", "#17a2b8",
  "#0d6efd", "#0a58ca", "#0b5ed7", "#d63384", "#198754", "#0dcaf0",
]);

/** Icon and plugin fonts: never the site's text or heading font. */
const ICON_FONTS = /woocommerce|awesome|dashicons|eicons|icomoon|material (?:icons|symbols)|glyphicons|^star$|swiper|revicons|themify|ionicons|genericons|socicon|bootstrap-icons|elementor|fontello|linearicons|simple-line-icons|et-?modules|^icons?$|^astra$|^ast-|^divi$|^etmodules$|^avada|^fusion-icons|^porto|^flatsome-?icons?/i;

/** The darkest colour a black-and-white site uses for its buttons and bands. */
const MONOCHROME_PRIMARY = "#111111";
const MONOCHROME_ACCENT = "#4b5563";

/** #abc -> #aabbcc, lower case; null for anything else. */
export function normalizeHex(value: string | null | undefined): string | null {
  if (!value) return null;
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  const hex = match[1].length === 3 ? match[1].split("").map((c) => c + c).join("") : match[1];
  return `#${hex.toLowerCase()}`;
}

function channels(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Greys, near-white and near-black say nothing about a brand. */
export function isNeutral(hex: string): boolean {
  const [r, g, b] = channels(hex);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return max - min < 24 || max < 30 || min > 235;
}

/** Relative luminance (WCAG), for picking readable text on a colour. */
export function luminance(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** White or near-black, whichever reads better on `background`. */
export function readableOn(background: string): string {
  return luminance(background) > 0.45 ? "#111827" : "#ffffff";
}

/** A font family name safe to put in CSS: letters, digits, spaces and hyphens only. */
export function cleanFontName(value: string | null | undefined): string | null {
  if (!value) return null;
  const first = value.split(",")[0].replace(/["']/g, "").trim();
  if (!first || first.length > 40 || !/^[a-z0-9 -]+$/i.test(first)) return null;
  if (/^(inherit|initial|unset|sans-serif|serif|monospace|system-ui|-apple-system|var)$/i.test(first)) return null;
  return first;
}

function stack(font: string | null): string {
  return font ? `'${font}', ${DEFAULT_BRAND.font}` : DEFAULT_BRAND.font;
}

const PRIMARY_VARS = /--(?:wp--preset--color--primary|e-global-color-primary|primary(?:-color)?|color-primary|brand(?:-color)?|theme-color|main-color|accent(?:-color)?)\s*:\s*(#[0-9a-f]{3,6})\b/gi;

export function extractBrand(html: string, pageUrl: string, name?: string | null): Brand {
  const $ = cheerio.load(html);
  const css = `${$("style").map((_, el) => $(el).text()).get().join("\n")}\n${$("[style]").map((_, el) => $(el).attr("style") ?? "").get().join(";")}`;

  const declared: string[] = [];
  const theme = normalizeHex($('meta[name="theme-color"]').attr("content"));
  if (theme && !isNeutral(theme) && !THEME_DEFAULT_COLOURS.has(theme)) declared.push(theme);
  for (const match of css.matchAll(PRIMARY_VARS)) {
    const hex = normalizeHex(match[1]);
    if (hex && !isNeutral(hex) && !THEME_DEFAULT_COLOURS.has(hex)) declared.push(hex);
  }

  const counts = new Map<string, number>();
  for (const match of css.matchAll(HEX)) {
    const hex = normalizeHex(match[0]);
    if (hex && !isNeutral(hex) && !THEME_DEFAULT_COLOURS.has(hex)) counts.set(hex, (counts.get(hex) ?? 0) + 1);
  }
  const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([hex]) => hex);
  const colours = [...new Set([...declared, ...ranked])];
  // No colour of its own (a black-and-white site): black buttons and grey, never RepGet's orange.
  const primary = colours[0] ?? MONOCHROME_PRIMARY;
  const accent = colours.length === 0 ? MONOCHROME_ACCENT : (colours.find((hex) => hex !== primary && Math.abs(luminance(hex) - luminance(primary)) > 0.08) ?? DEFAULT_BRAND.accent);

  // Fonts: Google Fonts links first (the family the site chose), then the CSS.
  const googleFamilies = $('link[href*="fonts.googleapis.com"]')
    .map((_, el) => {
      const href = $(el).attr("href") ?? "";
      return [...href.matchAll(/family=([^&:]+)/g)].map((m) => decodeURIComponent(m[1].replace(/\+/g, " ")));
    })
    .get()
    .flat();
  const cssFamilies = [...css.matchAll(/font-family\s*:\s*([^;}]+)/gi)].map((m) => m[1]);
  const textFont = (value: string | null | undefined) => {
    const clean = cleanFontName(value);
    return clean && !ICON_FONTS.test(clean) ? clean : null;
  };
  const fonts = [...googleFamilies, ...cssFamilies].map(textFont).filter((font): font is string => Boolean(font));
  const headingMatch = /(?:^|[\s,}])h[12][^{]*\{[^}]*?font-family\s*:\s*([^;}]+)/i.exec(css);
  const font = fonts[0] ?? null;
  const headingFont = textFont(headingMatch?.[1]) ?? fonts[1] ?? font;

  let logoUrl: string | null = null;
  const logo = $('img[class*="logo" i], img[id*="logo" i], img[alt*="logo" i], .logo img, #logo img, header img').first();
  const src = logo.attr("src") || logo.attr("data-src") || $('meta[property="og:image"]').attr("content") || null;
  if (src) {
    try {
      const url = new URL(src, pageUrl);
      if (url.protocol === "https:" || url.protocol === "http:") logoUrl = url.toString();
    } catch {
      logoUrl = null;
    }
  }

  return {
    name: name?.trim() || $('meta[property="og:site_name"]').attr("content")?.trim() || null,
    primary,
    accent,
    text: DEFAULT_BRAND.text,
    background: DEFAULT_BRAND.background,
    font: stack(font),
    headingFont: stack(headingFont),
    logoUrl,
  };
}
