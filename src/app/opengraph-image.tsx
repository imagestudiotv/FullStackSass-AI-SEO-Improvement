import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";
import type { ReactNode } from "react";

import { SHARE_IMAGE } from "@/lib/share-image";

/**
 * The picture shown when a RepGet link is shared - Facebook, LinkedIn,
 * WhatsApp, Slack, X (which reads og:image when no twitter:image is set).
 *
 * Placed at the root of app/, so Next applies it to every page; a page that
 * sets its own openGraph.images still wins (a blog post with a cover shows
 * its cover). Built once at build time (no request data is read).
 *
 * Redrawn 2026-12-02 (client: "a random image with very low quality" on
 * Facebook, where a comment shows the picture as a small, nearly square crop
 * of its middle). So: bold and simple, readable at thumbnail size - the
 * light logo and the homepage's promise, "Be the brand they find.", in big
 * heavy type on the site's dark ink, everything that matters inside the
 * centre square (x 285-915) that any crop keeps. The channel tiles of the
 * hero (client, 2026-12-02) sit outside it, at the edges: decoration a crop
 * may lose.
 *
 * The type is Inter ExtraBold, the site's design font, from
 * brand/fonts/Inter-ExtraBold-ascii.ttf: the printable ASCII characters only
 * (37 KB instead of 327), enough for any English line here (OFL licence beside it).
 */

// From lib/share-image.ts, which the pages that name this picture also read.
export const alt = SHARE_IMAGE.alt;
export const size = { width: SHARE_IMAGE.width, height: SHARE_IMAGE.height };
export const contentType = "image/png";

const INK = "#1c1f1b";
const ORANGE = "#ff6a2e";

// Read once at module scope, as the docs advise.
const font = await readFile(join(process.cwd(), "brand/fonts/Inter-ExtraBold-ascii.ttf"));
// The dark theme's lockup (2757x690): the wordmark lightened, the orange mark untouched.
const logo = await readFile(join(process.cwd(), "public/images/repget-logo-light.png"));
const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;
const LOGO_WIDTH = 440;
const LOGO_HEIGHT = Math.round((LOGO_WIDTH * 690) / 2757);

const X_PATH = "M18.9 2h3.2L15 10.2 23 22h-6.6l-5.3-7.3L4.7 22H1.5l7.9-9L1.5 2h6.7l4.8 6.7L18.9 2Zm-1.2 18h1.8L7.2 3.9H5.3Z";

/** One of the hero's channel tiles: a white rounded square, tilted. */
function Tile({ left, top, size: side, angle, children }: { left: number; top: number; size: number; angle: number; children: ReactNode }) {
  return (
    <div
      style={{
        position: "absolute",
        left,
        top,
        width: side,
        height: side,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: side * 0.26,
        background: "#ffffff",
        boxShadow: "0 18px 40px rgba(0,0,0,0.35)",
        transform: `rotate(${angle}deg)`,
      }}
    >
      {children}
    </div>
  );
}

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: INK,
          fontFamily: "Inter",
        }}
      >
        {/* The hero's faint grid and a warm glow behind the words. */}
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 1200,
            height: 630,
            backgroundImage: "linear-gradient(rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.045) 1px, transparent 1px)",
            backgroundSize: "84px 84px",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 1200,
            height: 630,
            backgroundImage: "radial-gradient(circle at 50% 55%, rgba(237,102,48,0.30) 0%, rgba(237,102,48,0) 48%)",
          }}
        />

        <Tile left={84} top={92} size={128} angle={-14}>
          <span style={{ fontSize: 76, color: "#4285f4", lineHeight: 1 }}>G</span>
        </Tile>
        <Tile left={46} top={300} size={104} angle={9}>
          <svg width="56" height="56" viewBox="0 0 32 32" fill="none" stroke="#d44680" strokeWidth="2.6">
            <rect x="4" y="4" width="24" height="24" rx="7" />
            <circle cx="16" cy="16" r="5.5" />
            <circle cx="23" cy="9" r="1.5" fill="#d44680" stroke="none" />
          </svg>
        </Tile>
        <Tile left={128} top={450} size={124} angle={-8}>
          <span style={{ fontSize: 66, color: "#0a66c2", lineHeight: 1 }}>in</span>
        </Tile>
        <Tile left={986} top={84} size={128} angle={12}>
          <svg width="66" height="66" viewBox="0 0 32 32">
            <path d="m15 3 3.5 9.5L28 16l-9.5 3.5L15 29l-3.5-9.5L2 16l9.5-3.5Z" fill="#2f886b" />
          </svg>
        </Tile>
        <Tile left={1046} top={282} size={118} angle={-10}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <rect x="1" y="6" width="30" height="20" rx="6" fill="#ff0033" />
            <path d="m13 11 9 5-9 5Z" fill="#ffffff" />
          </svg>
        </Tile>
        <Tile left={960} top={456} size={104} angle={7}>
          <svg width="52" height="52" viewBox="0 0 24 24">
            <path d={X_PATH} fill="#131513" />
          </svg>
        </Tile>

        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain <img>, not next/image */}
          <img src={logoSrc} width={LOGO_WIDTH} height={LOGO_HEIGHT} alt="" />
          {/* Two set lines rather than one wrapped string: the renderer breaks long lines badly. */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              marginTop: 40,
              fontSize: 96,
              lineHeight: 1.04,
              letterSpacing: -3,
              color: "#ffffff",
            }}
          >
            <span>Be the brand</span>
            <div style={{ display: "flex" }}>
              <span style={{ marginRight: 22 }}>they</span>
              <span style={{ color: ORANGE }}>find.</span>
            </div>
          </div>
        </div>
      </div>
    ),
    { ...size, fonts: [{ name: "Inter", data: font, weight: 800, style: "normal" }] },
  );
}
