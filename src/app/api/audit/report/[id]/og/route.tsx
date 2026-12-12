import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { OG_FONT, OG_LOGO } from "@/lib/audit/interactive/og-assets";
import { loadReport } from "@/lib/audit/interactive/report-store";
import { AUDIT_CATEGORIES, type AuditCategory } from "@/lib/audit/interactive/types";

/**
 * The picture a shared interactive audit report shows (og:image): the
 * domain, the overall score and the six area scores, on the site's dark ink
 * like the site's own share picture (app/opengraph-image.tsx). Only the
 * scores - never a finding - so it shows nothing the free report does not.
 *
 * The font is the ASCII-only Inter ExtraBold the site's picture uses, so the
 * area names are English in every language; domains are ASCII (punycode).
 */
export const dynamic = "force-dynamic";

const INK = "#1c1f1b";
const ORANGE = "#ff6a2e";
const AREA: Record<AuditCategory, string> = {
  technical: "Technical",
  onpage: "On-page",
  content: "Content",
  speed: "Speed",
  ai: "AI search",
  local: "Local",
};

const tone = (score: number) => (score >= 80 ? "#34d399" : score >= 50 ? "#fbbf24" : "#f87171");

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const report = await loadReport(id).catch(() => null);
  if (!report) return new Response("Not found", { status: 404 });

  const [font, logo] = await Promise.all([
    readFile(join(process.cwd(), OG_FONT)),
    readFile(join(process.cwd(), OG_LOGO)),
  ]);
  const logoSrc = `data:image/png;base64,${logo.toString("base64")}`;
  const domain = report.domain.replace(/[^\x20-\x7e]/g, "").slice(0, 40);
  const scores = AUDIT_CATEGORIES.map((category) => ({ category, score: report.categories.find((c) => c.category === category)?.score ?? null }));

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: INK, color: "#fff", padding: "56px 72px", fontFamily: "Inter" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- ImageResponse renders plain <img> */}
          <img src={logoSrc} width={240} height={60} alt="" />
          <div style={{ display: "flex", fontSize: 26, color: ORANGE, letterSpacing: 2 }}>WEBSITE AUDIT</div>
        </div>
        <div style={{ display: "flex", flex: 1, alignItems: "center", marginTop: 24 }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ display: "flex", fontSize: 60, lineHeight: 1.1 }}>{domain}</div>
            <div style={{ display: "flex", flexDirection: "column", marginTop: 36, gap: 14 }}>
              {scores.map(({ category, score }) => (
                <div key={category} style={{ display: "flex", alignItems: "center", fontSize: 24 }}>
                  <div style={{ display: "flex", width: 170, color: "#cbd5c0" }}>{AREA[category]}</div>
                  <div style={{ display: "flex", width: 360, height: 14, borderRadius: 7, background: "#3a3f37" }}>
                    {score !== null ? <div style={{ display: "flex", width: `${score}%`, height: 14, borderRadius: 7, background: tone(score) }} /> : null}
                  </div>
                  <div style={{ display: "flex", marginLeft: 18, width: 60 }}>{score === null ? "-" : String(score)}</div>
                </div>
              ))}
            </div>
          </div>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              width: 300,
              height: 300,
              borderRadius: 150,
              border: `18px solid ${tone(report.overall)}`,
            }}
          >
            <div style={{ display: "flex", fontSize: 120, lineHeight: 1 }}>{String(report.overall)}</div>
            <div style={{ display: "flex", fontSize: 28, color: "#cbd5c0" }}>/ 100</div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      fonts: [{ name: "Inter", data: font, weight: 800, style: "normal" }],
      headers: { "Cache-Control": "public, max-age=3600" },
    },
  );
}
