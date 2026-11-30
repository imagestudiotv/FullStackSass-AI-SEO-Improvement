import { ImageResponse } from "next/og";

import { barLengths, type GraphicSpec } from "./graphic";
import type { BlockPalette } from "./look";

/**
 * The branded graphic, drawn as a 1280 x 720 PNG (16:9, the size of every
 * other article picture, lib/images/process.ts), like the benchmark's
 * g1-rates-graphic.png: a header strip - the article's cover picture, or the
 * brand colour - with the title and the business's logo, then one bar or one
 * numbered step per row in the brand's colours.
 *
 * Drawn with next/og's ImageResponse (Satori and Resvg, bundled with Next and
 * already used for RepGet's own share picture, app/opengraph-image.tsx) - no
 * new dependency, no browser, no image model: the numbers are typeset, so
 * they are exactly the facts' numbers. Its bundled font is Geist (Latin, with
 * the accents and currency signs of the five languages).
 *
 * Pure: the cover and the logo come in as bytes the caller fetched and
 * checked (lib/articles/blocks/make-graphic.ts); nothing is fetched here.
 */

export const GRAPHIC_WIDTH = 1280;
export const GRAPHIC_HEIGHT = 720;
const HEADER = 250;
// The bar track: the width left of the 330-pixel label column inside 64-pixel margins.
const TRACK = GRAPHIC_WIDTH - 2 * 64 - 330;

export type GraphicLook = {
  palette: BlockPalette;
  /** The cover picture, already cropped to GRAPHIC_WIDTH x HEADER, as a JPEG; null for the brand colour. */
  header: Buffer | null;
  /** The logo as a PNG with its size, fitted inside 220 x 72; null for none. */
  logo: { data: Buffer; width: number; height: number } | null;
};

const dataUrl = (data: Buffer, type: string) => `data:${type};base64,${data.toString("base64")}`;

export async function renderGraphicPng(spec: GraphicSpec, look: GraphicLook): Promise<Buffer> {
  const { palette } = look;
  const rows = spec.items.length;
  const rowHeight = Math.min(92, Math.floor((GRAPHIC_HEIGHT - HEADER - 8 - 80) / rows));
  const lengths = spec.kind === "bars" ? barLengths(spec.items) : [];
  const titleSize = spec.title.length > 48 ? 40 : 50;

  const element = (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", backgroundColor: "#ffffff" }}>
      <div style={{ display: "flex", position: "relative", width: GRAPHIC_WIDTH, height: HEADER, backgroundColor: palette.accent }}>
        {look.header ? (
          // eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain <img>, not next/image
          <img src={dataUrl(look.header, "image/jpeg")} width={GRAPHIC_WIDTH} height={HEADER} alt="" style={{ position: "absolute", top: 0, left: 0, objectFit: "cover" }} />
        ) : null}
        {look.header ? (
          // Darker towards the bottom, so the white title reads on any picture.
          <div
            style={{
              position: "absolute",
              top: 0,
              left: 0,
              width: GRAPHIC_WIDTH,
              height: HEADER,
              display: "flex",
              backgroundImage: "linear-gradient(180deg, rgba(0,0,0,0.05) 0%, rgba(0,0,0,0.62) 100%)",
            }}
          />
        ) : null}
        <div
          style={{
            position: "absolute",
            left: 64,
            right: look.logo ? 320 : 64,
            bottom: 34,
            display: "flex",
            fontSize: titleSize,
            lineHeight: 1.15,
            color: look.header ? "#ffffff" : palette.onAccent,
          }}
        >
          {spec.title}
        </div>
        {look.logo ? (
          <div style={{ position: "absolute", top: 28, right: 40, display: "flex", padding: 14, borderRadius: 14, backgroundColor: "#ffffff" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain <img>, not next/image */}
            <img src={dataUrl(look.logo.data, "image/png")} width={look.logo.width} height={look.logo.height} alt="" />
          </div>
        ) : null}
      </div>
      <div style={{ display: "flex", width: GRAPHIC_WIDTH, height: 8, backgroundColor: palette.accent }} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flexGrow: 1, padding: "40px 64px" }}>
        {spec.items.map((item, i) =>
          spec.kind === "bars" ? (
            <div key={i} style={{ display: "flex", alignItems: "center", height: rowHeight }}>
              <div style={{ display: "flex", width: 330, flexShrink: 0, paddingRight: 24, fontSize: 27, lineHeight: 1.2, color: palette.ink }}>{item.label}</div>
              <div style={{ display: "flex", alignItems: "center", width: TRACK, height: 46, borderRadius: 23, backgroundColor: palette.tint }}>
                <div
                  style={{
                    display: "flex",
                    width: Math.max(46, Math.round(lengths[i] * (TRACK - 230))),
                    height: 46,
                    borderRadius: 23,
                    backgroundColor: palette.accent,
                  }}
                />
                <div style={{ display: "flex", marginLeft: 18, fontSize: 27, color: palette.deep }}>{item.value}</div>
              </div>
            </div>
          ) : (
            <div key={i} style={{ display: "flex", alignItems: "center", height: rowHeight }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: 52,
                  height: 52,
                  marginRight: 24,
                  borderRadius: 26,
                  backgroundColor: palette.accent,
                  color: palette.onAccent,
                  fontSize: 26,
                }}
              >
                {String(i + 1)}
              </div>
              <div style={{ display: "flex", flexGrow: 1, fontSize: 27, lineHeight: 1.2, color: palette.ink }}>{item.label}</div>
              {item.value ? <div style={{ display: "flex", marginLeft: 24, fontSize: 27, color: palette.deep }}>{item.value}</div> : null}
            </div>
          ),
        )}
      </div>
    </div>
  );

  const response = new ImageResponse(element, { width: GRAPHIC_WIDTH, height: GRAPHIC_HEIGHT });
  return Buffer.from(await response.arrayBuffer());
}
