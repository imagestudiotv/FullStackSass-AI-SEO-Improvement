// Removes the light halo around the cut-out portrait (Daniel, 2026-11-10: "grey
// white effect on hair" on the dark page). The photos were cut from a white
// background, so the pixels along the cut still carry some of that white.
//  - peel(): the light grey left between strands along the sides and the hair
//    tips is cut away (one outline, worked out on the rest face).
//  - defringe(): each pixel within RADIUS of the cut, and each grey speck near
//    it on the sides, takes the colour of the solid pixels just inside it, and
//    the cut is softened by about half a pixel so it does not look stepped.
//
// make-expressions.mjs uses both for every face it writes. On its own this
// cleans the faces already in the theme, in place, and re-stamps the manifest:
//
//   node tools/defringe.mjs [folder whose node_modules has sharp]
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** Pixels this close to the cut (in px of a 640px face) are recoloured. */
export const RADIUS = 3;

/** Near-white specks this close to the cut are left-over background too. */
export const SPECKS = 14;

/** On the crown, hair this close to the cut is darkened towards the hair's own tone. */
export const CROWN = 22;

/**
 * Recolours the band along the cut of an RGBA buffer, in place.
 *
 * @param {Buffer|Uint8Array} rgba Straight (not premultiplied) RGBA pixels.
 * @param {number} width
 * @param {number} height
 * @param {number} [radius]
 */
export function defringe(rgba, width, height, radius = RADIUS) {
  const n = width * height;
  // Distance (chessboard) from the nearest pixel that is not fully opaque.
  const dist = new Int32Array(n).fill(-1);
  let queue = [];
  for (let i = 0; i < n; i++) {
    if (rgba[i * 4 + 3] < 255) {
      dist[i] = 0;
      queue.push(i);
    }
  }
  const crown = Math.round((CROWN * width) / 640);
  const far = Math.max(radius, crown, Math.round((SPECKS * width) / 640));
  for (let d = 1; d <= far && queue.length; d++) {
    const next = [];
    for (const i of queue) {
      const x = i % width, y = (i - x) / width;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const j = ny * width + nx;
          if (dist[j] !== -1) continue;
          dist[j] = d;
          next.push(j);
        }
      }
    }
    queue = next;
  }

  // Near-white and grey: what is left of the white background between strands
  // of hair. Only on the sides: not the crown (its highlights are hair), not
  // below the shoulders (the shirt).
  const speck = (i) => {
    const y = Math.floor(i / width);
    if (y < height * 0.33 || y > height * 0.7) return false;
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 130 && Math.max(r, g, b) - Math.min(r, g, b) < 32 && b - r < 12;
  };

  // Known colour: solid pixels farther than radius from the cut, except the
  // specks. The rest is filled ring by ring from the inside, each pixel taking
  // the mean of its already-known neighbours.
  const known = new Uint8Array(n);
  let todo = [];
  for (let i = 0; i < n; i++) {
    // Transparent pixels get a colour too: the softened edge below shows them.
    if (dist[i] !== -1 && dist[i] <= radius) todo.push(i);
    else if (dist[i] !== -1 && speck(i)) todo.push(i);
    else known[i] = 1;
  }
  for (let pass = 0; pass < 4 * far + 8 && todo.length; pass++) {
    const fill = [];
    const left = [];
    for (const i of todo) {
      const x = i % width, y = (i - x) / width;
      let r = 0, g = 0, b = 0, k = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const j = ny * width + nx;
          if (!known[j]) continue;
          r += rgba[j * 4];
          g += rgba[j * 4 + 1];
          b += rgba[j * 4 + 2];
          k++;
        }
      }
      if (k) fill.push([i, r / k, g / k, b / k]);
      else left.push(i);
    }
    if (!fill.length) break;
    for (const [i, r, g, b] of fill) {
      rgba[i * 4] = Math.round(r);
      rgba[i * 4 + 1] = Math.round(g);
      rgba[i * 4 + 2] = Math.round(b);
      known[i] = 1;
    }
    todo = left;
  }

  // The crown: the outer hair is a silvery grey where the white background
  // shone through it, which reads as a white rim on a dark page. Grey hair
  // pixels (not skin) above the ears that are lighter than the hair just
  // inside are darkened most of the way towards it at the cut, fading out by CROWN.
  const lum = (i) => 0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2];
  const hairy = (i) => {
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    return Math.max(r, g, b) - Math.min(r, g, b) < 45 && r - b < 30;
  };
  const inner = [];
  for (let i = 0; i < n; i++) {
    if (i / width >= height * 0.33 || rgba[i * 4 + 3] === 0 || !hairy(i)) continue;
    if (dist[i] === -1 || dist[i] >= crown) inner.push(lum(i));
  }
  if (inner.length) {
    inner.sort((a, b) => a - b);
    const tone = inner[Math.floor(inner.length / 2)];
    for (let i = 0; i < n; i++) {
      if (i / width >= height * 0.33 || dist[i] === -1 || dist[i] >= crown || !hairy(i)) continue;
      const l = lum(i);
      if (l <= tone) continue;
      const w = 0.85 * Math.min(1, Math.max(0, 1 - (dist[i] - radius) / (crown - radius)));
      const f = 1 + (tone / l - 1) * w;
      rgba[i * 4] = Math.round(rgba[i * 4] * f);
      rgba[i * 4 + 1] = Math.round(rgba[i * 4 + 1] * f);
      rgba[i * 4 + 2] = Math.round(rgba[i * 4 + 2] * f);
    }
  }

  // Soften the cut: along it, alpha moves half way to its 3x3 mean.
  const alpha = new Uint8Array(n);
  for (let i = 0; i < n; i++) alpha[i] = rgba[i * 4 + 3];
  for (let i = 0; i < n; i++) {
    if (dist[i] === -1 || dist[i] > 1) continue;
    const x = i % width, y = (i - x) / width;
    let sum = 0, k = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        sum += alpha[ny * width + nx];
        k++;
      }
    }
    rgba[i * 4 + 3] = Math.round((alpha[i] + sum / k) / 2);
  }
  return rgba;
}

/** Layers of left-over background peeled off the outline (px of a 640px face). */
export const PEEL = 8;

/**
 * The cut-out leaves a few pixels of light grey background along the hair,
 * where the photo's white blended into it. Peels them off the outline, layer
 * by layer from the outside: a pixel goes when it touches the outside and is
 * light, neutral (not skin, not the blue-grey jacket), below the crown and
 * above the shoulders.
 * Worked out on one photo (the rest face) and shared by every face, so the
 * outline never flickers when the faces change.
 *
 * @param {Uint8Array} rgba The rest face, straight RGBA.
 * @param {Uint8Array} mask Its alpha, changed in place (0 = outside).
 * @param {number} width
 * @param {number} height
 * @param {number} [layers]
 */
export function peel(rgba, mask, width, height, layers = Math.round((PEEL * width) / 640)) {
  const leftover = (i) => {
    // Below the crown (its light-brown highlights are hair) and above the shoulders.
    const y = i / width;
    if (y < height * 0.33 || y > height * 0.7) return false;
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    return lum > 110 && Math.max(r, g, b) - Math.min(r, g, b) < 40 && b - r < 12;
  };
  for (let layer = 0; layer < layers; layer++) {
    const drop = [];
    for (let i = 0; i < width * height; i++) {
      if (!mask[i] || !leftover(i)) continue;
      const x = i % width, y = (i - x) / width;
      const outside = (x > 0 && !mask[i - 1]) || (x < width - 1 && !mask[i + 1]) || (y > 0 && !mask[i - width]) || (y < height - 1 && !mask[i + width]);
      if (outside) drop.push(i);
    }
    if (!drop.length) break;
    for (const i of drop) mask[i] = 0;
  }

  // The shoulders: the jacket's outline carries a pale rim and steps where the
  // cut followed single pixels. Two layers of the pale rim go, then the outline
  // below the chin is smoothed: a pixel is inside when most of its neighbourhood
  // is (new pixels get their colour from defringe()).
  const shoulders = Math.round(height * 0.6);
  const pale = (i) => 0.2126 * rgba[i * 4] + 0.7152 * rgba[i * 4 + 1] + 0.0722 * rgba[i * 4 + 2] > 198;
  for (let layer = 0; layer < Math.max(1, Math.round((2 * width) / 640)); layer++) {
    const drop = [];
    for (let i = shoulders * width; i < width * height; i++) {
      if (!mask[i] || !pale(i)) continue;
      const x = i % width, y = (i - x) / width;
      const outside = (x > 0 && !mask[i - 1]) || (x < width - 1 && !mask[i + 1]) || (y > 0 && !mask[i - width]) || (y < height - 1 && !mask[i + width]);
      if (outside) drop.push(i);
    }
    for (const i of drop) mask[i] = 0;
  }
  const r = Math.max(2, Math.round((4 * width) / 640));
  const inside = new Uint8Array(width * height);
  for (let i = 0; i < inside.length; i++) inside[i] = mask[i] ? 1 : 0;
  for (let y = shoulders; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let k = 0, total = 0;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          k += inside[ny * width + nx];
          total++;
        }
      }
      const i = y * width + x;
      if (2 * k > total) mask[i] = mask[i] || 255;
      else mask[i] = 0;
    }
  }
  return mask;
}

// Run on its own: clean the faces in the theme.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const sharpHome = process.argv[2] || process.cwd();
  const sharp = createRequire(path.join(sharpHome, "package.json"))("sharp");
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dir = path.join(here, "..", "theme", "dumitru", "assets", "images", "portrait", "expressions");
  const files = readdirSync(dir).filter((f) => /^face-.*\.webp$/.test(f));
  // One outline per size, worked out on the rest face.
  const outlines = {};
  for (const rest of ["face-rest.webp", "face-rest-480.webp"]) {
    const { data, info } = await sharp(readFileSync(path.join(dir, rest))).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const mask = new Uint8Array(info.width * info.height);
    for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3];
    outlines[info.width] = peel(data, mask, info.width, info.height);
  }
  for (const file of files) {
    const full = path.join(dir, file);
    const { data, info } = await sharp(readFileSync(full)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const outline = outlines[info.width];
    for (let i = 0; i < outline.length; i++) data[i * 4 + 3] = outline[i];
    defringe(data, info.width, info.height, Math.max(2, Math.round((RADIUS * info.width) / 640)));
    const webp = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
      .webp({ quality: 86, alphaQuality: 90 })
      .toBuffer();
    writeFileSync(full, webp);
    console.log("cleaned", file);
  }
  // New content, new stamp, so no browser or CDN keeps the old picture.
  const manifestPath = path.join(dir, "expressions.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const stamp = (entry) => {
    const file = entry.split("?")[0];
    return file + "?v=" + createHash("sha256").update(readFileSync(path.join(dir, file))).digest("hex").slice(0, 10);
  };
  for (const name of Object.keys(manifest.faces)) manifest.faces[name] = stamp(manifest.faces[name]);
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
  console.log("manifest re-stamped");
}
