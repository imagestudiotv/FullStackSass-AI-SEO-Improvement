// Builds the site icons from the resting portrait (Daniel's face on the site's
// orange disc). The theme prints them while no Site Icon is set in
// Appearance → Customize → Site Identity (which, when set, takes over).
//
//   node tools/make-favicon.mjs [folder whose node_modules has sharp]
//
// Output (theme/dumitru/assets/images/favicon/):
//   favicon.ico               16, 32 and 48 px (PNG inside ICO)
//   favicon-32.png, favicon-48.png
//   apple-touch-icon.png      180 px, square (iOS rounds it)
//   icon-192.png, icon-512.png
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const sharpHome = process.argv[2] || process.cwd();
const sharp = createRequire(path.join(sharpHome, "package.json"))("sharp");
const here = path.dirname(fileURLToPath(import.meta.url));
const theme = path.join(here, "..", "theme", "dumitru");
const out = path.join(theme, "assets", "images", "favicon");
mkdirSync(out, { recursive: true });

const ACCENT = "#f45b07";
// The face in the 640px resting portrait: chin to the top of the hair (box for
// the 2026-12-08 photo as framed in 1.4.7; it was 166, 78, 308 before).
const FACE = { left: 150, top: 46, width: 356, height: 356 };

const face = await sharp(path.join(theme, "assets", "images", "portrait", "expressions", "face-rest.webp"))
  .extract(FACE).png().toBuffer();

/** The face on an orange disc (round) or an orange square (for iOS). */
async function icon(size, round) {
  const disc = Buffer.from(round
    ? `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="${ACCENT}"/></svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="${size}" height="${size}" fill="${ACCENT}"/></svg>`);
  const inner = Math.round(size * (round ? 0.94 : 0.9));
  const pic = await sharp(face).resize(inner, inner, { kernel: "lanczos3" }).png().toBuffer();
  let img = sharp(disc).composite([{ input: pic, left: Math.round((size - inner) / 2), top: Math.round((size - inner) * (round ? 0.75 : 0.8)) }]);
  if (round) {
    // Keep the face inside the disc.
    const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`);
    img = sharp(await img.png().toBuffer()).composite([{ input: mask, blend: "dest-in" }]);
  }
  return img.png({ compressionLevel: 9, palette: size > 64, quality: 90 }).toBuffer();
}

const sizes = { "favicon-32.png": [32, true], "favicon-48.png": [48, true], "icon-192.png": [192, true], "icon-512.png": [512, true], "apple-touch-icon.png": [180, false] };
for (const [file, [size, round]] of Object.entries(sizes)) writeFileSync(path.join(out, file), await icon(size, round));

// ICO with PNG images inside (understood by every current browser).
const pngs = await Promise.all([16, 32, 48].map((s) => icon(s, true)));
const header = Buffer.alloc(6 + 16 * pngs.length);
header.writeUInt16LE(0, 0); header.writeUInt16LE(1, 2); header.writeUInt16LE(pngs.length, 4);
let offset = header.length;
pngs.forEach((png, k) => {
  const s = [16, 32, 48][k], e = 6 + 16 * k;
  header.writeUInt8(s, e); header.writeUInt8(s, e + 1); header.writeUInt8(0, e + 2); header.writeUInt8(0, e + 3);
  header.writeUInt16LE(1, e + 4); header.writeUInt16LE(32, e + 6);
  header.writeUInt32LE(png.length, e + 8); header.writeUInt32LE(offset, e + 12);
  offset += png.length;
});
writeFileSync(path.join(out, "favicon.ico"), Buffer.concat([header, ...pngs]));
console.log("written to", out);
