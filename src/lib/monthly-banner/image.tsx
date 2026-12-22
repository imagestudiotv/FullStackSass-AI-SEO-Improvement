import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { blockPalette, contrast, mix } from "@/lib/articles/blocks/look";

import { BANNER_SIZES, type BannerSize } from "./rules";
import { oneLine } from "./words";

/**
 * The monthly banner, drawn as a PNG (docs/monthly-banner.md): the business's colour as the background, its logo
 * (or its name's first letter) and name at the top, its headline in big type, its line under it and its address at
 * the bottom. 1200 x 675 for X, LinkedIn and Facebook links; 1080 x 1080 for square posts.
 *
 * Drawn with next/og's ImageResponse (Satori and Resvg, bundled with Next, as the article graphic,
 * lib/articles/blocks/graphic-image.tsx): no browser, no image model, no cost. The font is next/og's own Geist, which
 * has every letter of the six languages (ș, ț, ß, ñ, é...); it comes in one weight, so the headline is made heavier
 * with a stroke of its own colour. Pure: the logo comes in as the bytes kept on the banner's row.
 *
 * Even gaps between words: Satori places each word by the sum of its letters' widths measured one by one, but draws
 * the word with the font's kerning (and ligatures), so a word with many kerned pairs comes out shorter than its place
 * and the gap after it grows ("Brightframe  Studio"). The banner therefore draws with the same Geist, read from next/og
 * and with its kerning and ligature tables switched off (flatFont), so a word is drawn exactly as wide as it was
 * measured. The words are also put on one line with plain single spaces (oneLine).
 */

export type MonthlyBannerLook = {
  brandName: string;
  headline: string;
  line: string | null;
  domain: string;
  color: string | null;
  logo: { png: Buffer; width: number; height: number; tone: string | null } | null;
};

const dataUrl = (png: Buffer) => `data:image/png;base64,${png.toString("base64")}`;

/** next/og's own Geist; traced into the banner routes (next.config.ts outputFileTracingIncludes). */
const GEIST = join(process.cwd(), "node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf");
const FONT_NAME = "Banner Geist";

/**
 * A copy of a TrueType/OpenType font whose kerning (GPOS, kern) and substitution (GSUB: ligatures) tables are renamed,
 * so the renderer skips them and every letter keeps its plain width. Only the table directory's tags change; the
 * letters are untouched. Exported for the test.
 */
export function flatFont(font: Buffer): Buffer {
  const copy = Buffer.from(font);
  const tables = copy.readUInt16BE(4);
  const off: Record<string, string> = { GPOS: "XPOS", GSUB: "XSUB", kern: "xern" };
  for (let i = 0; i < tables; i += 1) {
    const at = 12 + i * 16;
    const tag = copy.toString("latin1", at, at + 4);
    if (off[tag]) copy.write(off[tag], at, "latin1");
  }
  return copy;
}

let fontRead: Promise<Buffer | null> | null = null;
/** The flat Geist, read once; null (next/og's default, kerned font) when the file cannot be read. */
function bannerFont(): Promise<Buffer | null> {
  fontRead ??= readFile(GEIST).then(flatFont, () => null);
  return fontRead;
}

/** The headline's size: the shorter it is, the bigger. */
export function headlineSize(headline: string, size: BannerSize): number {
  const steps = size === "wide" ? [92, 76, 64, 56] : [116, 98, 84, 72];
  const length = headline.length;
  return length <= 22 ? steps[0] : length <= 38 ? steps[1] : length <= 54 ? steps[2] : steps[3];
}

/** The logo fitted whole inside a box (contain, never cropped), keeping its shape, never enlarged past twice its size. */
function fit(logo: { width: number; height: number }, box: { width: number; height: number }) {
  const scale = Math.min(box.width / logo.width, box.height / logo.height, 2);
  return { width: Math.max(1, Math.round(logo.width * scale)), height: Math.max(1, Math.round(logo.height * scale)) };
}

export function bannerElement(raw: MonthlyBannerLook, size: BannerSize) {
  const look = { ...raw, brandName: oneLine(raw.brandName), headline: oneLine(raw.headline), line: oneLine(raw.line) || null, domain: oneLine(raw.domain) };
  const { width, height } = BANNER_SIZES[size];
  const palette = blockPalette(look.color);
  const ink = palette.onAccent;
  const background = palette.accent;
  // A softer shape of the same colour, towards the ink: depth without a second colour that is not the brand's.
  const shape = mix(background, ink, 0.1);
  const pad = size === "wide" ? 72 : 84;
  const title = headlineSize(look.headline, size);
  const lineSize = size === "wide" ? 32 : 42;
  const nameSize = size === "wide" ? 30 : 34;
  // Wide enough for a long word mark, tall enough for a stacked one; the chip takes the fitted logo's own shape.
  const logoBox = size === "wide" ? { width: 300, height: 64 } : { width: 340, height: 76 };
  const logo = look.logo ? fit(look.logo, logoBox) : null;
  // A white logo goes on a dark chip; any other on a white one.
  const chip = look.logo?.tone === "light" ? "#111827" : "#ffffff";
  const chipEdge = contrast(chip, background) < 1.3 ? `2px solid ${mix(chip, ink, 0.25)}` : "none";

  return (
    <div style={{ width, height, display: "flex", position: "relative", fontFamily: `"${FONT_NAME}"`, flexDirection: "column", backgroundColor: background, color: ink, padding: pad, overflow: "hidden" }}>
      <div style={{ position: "absolute", display: "flex", width: height * 1.1, height: height * 1.1, borderRadius: height, right: -height * 0.45, bottom: -height * 0.55, backgroundColor: shape }} />
      <div style={{ display: "flex", alignItems: "center" }}>
        {look.logo && logo ? (
          <div style={{ display: "flex", flexShrink: 0, padding: 12, borderRadius: 14, backgroundColor: chip, border: chipEdge, marginRight: 22 }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain <img>, not next/image */}
            <img src={dataUrl(look.logo.png)} width={logo.width} height={logo.height} style={{ width: logo.width, height: logo.height, objectFit: "contain" }} alt="" />
          </div>
        ) : (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 64,
              height: 64,
              borderRadius: 32,
              marginRight: 20,
              backgroundColor: ink,
              color: background,
              fontSize: 34,
            }}
          >
            {[...look.brandName][0]?.toUpperCase() ?? ""}
          </div>
        )}
        <div style={{ display: "flex", fontSize: nameSize, WebkitTextStroke: `0.6px ${ink}`, maxWidth: width - pad * 2 - (logo ? logo.width + 46 : 84) }}>{look.brandName}</div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flexGrow: 1, paddingTop: 24, paddingBottom: 24 }}>
        <div style={{ display: "flex", fontSize: title, lineHeight: 1.08, letterSpacing: -1, WebkitTextStroke: `${Math.round(title / 30)}px ${ink}`, maxWidth: width - pad * 2 }}>
          {look.headline}
        </div>
        {look.line ? (
          <div style={{ display: "flex", marginTop: size === "wide" ? 26 : 34, fontSize: lineSize, lineHeight: 1.3, opacity: 0.9, maxWidth: size === "wide" ? 900 : width - pad * 2 }}>
            {look.line}
          </div>
        ) : null}
      </div>
      <div style={{ display: "flex", alignItems: "center", fontSize: size === "wide" ? 24 : 28, opacity: 0.85 }}>
        <div style={{ display: "flex", width: 36, height: 4, borderRadius: 2, backgroundColor: ink, marginRight: 14 }} />
        {look.domain}
      </div>
    </div>
  );
}

export async function renderMonthlyBannerPng(look: MonthlyBannerLook, size: BannerSize): Promise<Buffer> {
  const { width, height } = BANNER_SIZES[size];
  const font = await bannerFont();
  const fonts = font ? [{ name: FONT_NAME, data: font, weight: 400 as const, style: "normal" as const }] : undefined;
  const response = new ImageResponse(bannerElement(look, size), { width, height, fonts });
  return Buffer.from(await response.arrayBuffer());
}
