// Builds the two placeholder pictures that deploy/setup-site.mjs uploads until
// Daniel adds his own: the About photo and the dummy project card. Each one
// says on it that it is a placeholder.
//
//   node tools/make-placeholders.mjs [folder whose node_modules has sharp]
import { createRequire } from "node:module";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sharpHome = process.argv[2] || process.cwd();
const sharp = createRequire(path.join(sharpHome, "package.json"))("sharp");
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "..", "deploy");

const ACCENT = "#f45b07", PAPER = "#f3efe7", INK = "#1d1b18";
const font = "font-family='Helvetica, Arial, sans-serif'";

function svg(w, h, lines, sub, shape) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <rect width="${w}" height="${h}" fill="${PAPER}"/>
  <g fill="none" stroke="${INK}" stroke-opacity="0.08" stroke-width="2">
    ${Array.from({ length: Math.ceil((w + h) / 40) }, (_, i) => `<line x1="${i * 40 - h}" y1="${h}" x2="${i * 40}" y2="0"/>`).join("")}
  </g>
  ${shape}
  <rect x="${w / 2 - 210}" y="${h - 150}" width="420" height="96" rx="14" fill="${INK}"/>
  <text x="${w / 2}" y="${h - 108}" ${font} font-size="30" font-weight="700" fill="#fff" text-anchor="middle">${lines}</text>
  <text x="${w / 2}" y="${h - 72}" ${font} font-size="20" fill="#fff" fill-opacity="0.75" text-anchor="middle">${sub}</text>
</svg>`;
}

// About: a portrait frame (head and shoulders) in the accent colour.
const about = svg(900, 1100, "PLACEHOLDER PHOTO", "Replace it in Elementor: About", `
  <circle cx="450" cy="400" r="150" fill="${ACCENT}" fill-opacity="0.85"/>
  <path d="M170 900 C170 690 300 600 450 600 C600 600 730 690 730 900 Z" fill="${ACCENT}" fill-opacity="0.85"/>`);

// Project: a browser window with an empty page.
const project = svg(1200, 800, "PLACEHOLDER PROJECT", "Replace it in Elementor: Projects", `
  <rect x="200" y="120" width="800" height="470" rx="18" fill="#fff" stroke="${INK}" stroke-opacity="0.18" stroke-width="3"/>
  <rect x="200" y="120" width="800" height="56" rx="18" fill="${ACCENT}"/>
  <rect x="200" y="150" width="800" height="26" fill="${ACCENT}"/>
  <circle cx="236" cy="148" r="9" fill="#fff"/><circle cx="266" cy="148" r="9" fill="#fff" fill-opacity="0.7"/><circle cx="296" cy="148" r="9" fill="#fff" fill-opacity="0.45"/>
  <rect x="260" y="230" width="420" height="34" rx="8" fill="${INK}" fill-opacity="0.12"/>
  <rect x="260" y="290" width="680" height="18" rx="6" fill="${INK}" fill-opacity="0.08"/>
  <rect x="260" y="326" width="600" height="18" rx="6" fill="${INK}" fill-opacity="0.08"/>
  <rect x="260" y="362" width="640" height="18" rx="6" fill="${INK}" fill-opacity="0.08"/>`);

for (const [name, s] of [["placeholder-about.jpg", about], ["placeholder-project.jpg", project]]) {
  const buf = await sharp(Buffer.from(s)).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
  writeFileSync(path.join(out, name), buf);
  console.log(name, Math.round(buf.length / 1024), "KB");
}
