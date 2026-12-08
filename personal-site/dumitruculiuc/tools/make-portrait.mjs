// Builds the portrait derivatives the theme ships, from the base photo the
// expressions are made from, at any size with its 535:486 shape (for the
// 2026-12-08 photo: rest-hi.png, 1316x1195, his cut-out on white). The photo
// is only read, never changed or copied into the theme.
//
//   node tools/make-portrait.mjs "<path to the base photo>" [path to a folder whose node_modules has sharp]
//
// Output (theme/dumitru/assets/images/portrait/):
//   portrait-{320,480,640}.webp   head and shoulders on white, square
//   portrait-640.jpg              the same for the no-JavaScript fallback / old browsers
//   cutout-{480,640}.webp         the same crop with the white background made transparent
//                                 (flood-filled from the edges, so the white shirt stays)
//   og-1200x630.jpg               social sharing image
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { BASE_FRAME, matte, unmix } from "./matte.mjs";

const [source, sharpHome = process.cwd()] = process.argv.slice(2);
if (!source) {
  console.error('usage: node tools/make-portrait.mjs "<base photo.png>" [folder with sharp installed]');
  process.exit(1);
}
const sharp = createRequire(path.join(sharpHome, "package.json"))("sharp");
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, "..", "theme", "dumitru", "assets", "images", "portrait");
mkdirSync(out, { recursive: true });

// The same square as the expressions (matte.mjs BASE_FRAME, in the 535x486
// base photo's pixels), scaled to this photo. It starts above the photo: that
// strip is filled with white, like the background.
const meta = await sharp(source).metadata();
const k = meta.width / 535;
if (Math.abs(meta.height / k - 486) > 1) {
  console.error(`the base photo must have the 535x486 shape, got ${meta.width}x${meta.height}`);
  process.exit(1);
}
const pad = Math.max(0, Math.ceil(-BASE_FRAME.top * k));
const CROP = { left: Math.round(BASE_FRAME.left * k), top: Math.round(BASE_FRAME.top * k) + pad, width: Math.round(BASE_FRAME.size * k), height: Math.round(BASE_FRAME.size * k) };
const padded = await sharp(source).flatten({ background: "#ffffff" }).extend({ top: pad, background: "#ffffff" }).png().toBuffer();
const crop = () => sharp(padded).extract(CROP);

for (const size of [320, 480, 640]) {
  await crop().resize(size, size, { kernel: "lanczos3" }).webp({ quality: 86 }).toFile(path.join(out, `portrait-${size}.webp`));
}
await crop().resize(640, 640).jpeg({ quality: 84, mozjpeg: true }).toFile(path.join(out, "portrait-640.jpg"));

// Transparent cutout, made exactly as make-expressions.mjs makes the faces (it
// is the fallback when the theme has no expression set): the crop scaled to
// 640, then the soft colour-based matte of tools/matte.mjs, which also takes
// the white background out of the colours along the outline. Always from the
// original photo, never from an earlier cutout.
const { data, info } = await crop().resize(640, 640, { kernel: "lanczos3" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info;
unmix(data, matte(data, w, h), w, h);
const cut = sharp(data, { raw: { width: w, height: h, channels: 4 } });
await cut.clone().webp({ quality: 86, alphaQuality: 100 }).toFile(path.join(out, "cutout-640.webp"));
await cut.clone().resize(480, 480).webp({ quality: 86, alphaQuality: 100 }).toFile(path.join(out, "cutout-480.webp"));

// 1200x630 sharing image: the portrait on the theme's paper colour.
const og = await crop().resize(560, 560).toBuffer();
await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#f3efe6" } })
  .composite([{ input: og, left: 600, top: 35 }])
  .jpeg({ quality: 84, mozjpeg: true })
  .toFile(path.join(out, "og-1200x630.jpg"));

console.log("written to", out);
