// Cuts Dumitru out of the white studio background with a soft, colour-based
// matte, shared by make-expressions.mjs (every face) and make-portrait.mjs
// (the fallback cut-out). Replaces defringe.mjs (1.3.3-1.3.5), whose peel()
// took pale skin and grey beard for left-over background (notches on the
// cheek and jaw) and whose crown darkening painted the outer hair into a flat
// cap.
//
//  1. matte(rest)  works out ONE alpha for the resting photo:
//     - background: near-white connected to the top or sides (not the bottom:
//       the white shirt reaches it), plus near-white pockets between strands
//       of hair close to it;
//     - a narrow band either side of that cut is "unknown"; everything further
//       in is solid;
//     - in the band, alpha is how far a pixel's colour is from the background
//       towards the colour just inside it (hair, skin, beard or jacket):
//       alpha = (C - B)·(F - B) / |F - B|². Pale skin next to pale skin stays
//       solid; a hair strand over white comes out partly transparent;
//     - a light edge-aware pass evens the band out (alpha only, never colour).
//  2. unmix(face, alpha) gives each face that shared alpha and takes the
//     white background out of the colours in the band only:
//     F = (C - (1 - alpha) B) / alpha, falling back to the colour just inside
//     where alpha is too small to trust. Solid pixels are not touched, so hair
//     highlights, skin and beard keep their own colours.
//
// The same alpha for every face keeps the outline still while faces change.

/** Band inside the cut that may still hold background (px of a 640px face). */
export const INNER = 5;
/** Band outside the cut that may still hold hair (px of a 640px face). */
export const OUTER = 2;
/** Near-white pockets this close to the background are background too (px). */
export const POCKET = 16;

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/** Chessboard distance, up to `far`, from the pixels where seed[i] is set. */
function distanceFrom(seed, width, height, far) {
  const n = width * height;
  const dist = new Int16Array(n).fill(-1);
  let queue = [];
  for (let i = 0; i < n; i++) if (seed[i]) { dist[i] = 0; queue.push(i); }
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
  return dist;
}

/**
 * Colours for the `todo` pixels, filled ring by ring from the `known` ones
 * (each takes the mean of its already-known neighbours).
 */
function fillFrom(rgba, known, todo, width, height, reach = 200) {
  const n = width * height;
  const out = new Float32Array(n * 3);
  const have = Uint8Array.from(known);
  out.have = have; // which pixels got a colour (within `reach` rings)
  for (let i = 0; i < n; i++) if (have[i]) { out[i * 3] = rgba[i * 4]; out[i * 3 + 1] = rgba[i * 4 + 1]; out[i * 3 + 2] = rgba[i * 4 + 2]; }
  let list = [];
  for (let i = 0; i < n; i++) if (todo[i] && !have[i]) list.push(i);
  for (let pass = 0; pass < reach && list.length; pass++) {
    const fill = [], left = [];
    for (const i of list) {
      const x = i % width, y = (i - x) / width;
      let r = 0, g = 0, b = 0, k = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const j = ny * width + nx;
          if (!have[j]) continue;
          r += out[j * 3]; g += out[j * 3 + 1]; b += out[j * 3 + 2]; k++;
        }
      }
      if (k) fill.push(i, r / k, g / k, b / k); else left.push(i);
    }
    if (!fill.length) break;
    for (let f = 0; f < fill.length; f += 4) {
      const i = fill[f];
      out[i * 3] = fill[f + 1]; out[i * 3 + 1] = fill[f + 2]; out[i * 3 + 2] = fill[f + 3];
      have[i] = 1;
    }
    list = left;
  }
  return out;
}

/**
 * What a solid pixel is made of, by colour: 0 dark (hair, beard, shadow),
 * 1 skin (warm), 2 light or cool (jacket, shirt, grey hair highlights).
 */
function materialOf(r, g, b) {
  if (lum(r, g, b) < 85) return 0;
  return r - b > 22 ? 1 : 2;
}

/** Per material: the colour of the nearest solid pixels of that material only. */
function foreByMaterial(rgba, solid, todo, width, height, reach) {
  const n = width * height;
  const fills = [];
  for (let k = 0; k < 3; k++) {
    const known = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (solid[i] && materialOf(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]) === k) known[i] = 1;
    fills.push(fillFrom(rgba, known, todo, width, height, reach));
  }
  return fills;
}

/**
 * Small hand-checked areas, in the pixels of the base photo rest.png
 * (535x486, the expression masters' frame). make-expressions.mjs and
 * make-portrait.mjs both map them into the 640px portrait square.
 *
 * earGap (viewer's left, Dumitru's right ear): the white backdrop shows
 * through a narrow gap between the hair and the ear, softened and tinted
 * lilac by the camera's colour fringing (about 211,195,207, where the backdrop
 * is 255). It is too grey to pass as a white pocket, so here light pixels that
 * are not warm count as backdrop too; the ear's shaded skin is warm and stays.
 *
 * lapelNeck (viewer's left, where the jacket's lapel meets the neck): the
 * lapel's edge is faintly warm in the photo and the neck is right next to it,
 * so the edge colour, once the backdrop is taken out, came out skin-coloured
 * (a yellowish patch on the lapel). Here each edge pixel keeps the colour of
 * its own material: fabric stays fabric, skin stays skin.
 *
 * Both were measured on the 2026-11 photo (white shirt, grey ear gap). The
 * 2026-12-08 photo is a clean cut-out on white with a black top and needs
 * neither, so both are off; a zone set to null is skipped.
 */
export const CORRECTIONS = {
  earGap: null, // 2026-11 photo: { x0: 176, y0: 118, x1: 205, y1: 155 }
  lapelNeck: null, // 2026-11 photo: { x0: 215, y0: 255, x1: 258, y1: 296 }
};

/** The zone, in the 640px square, as a test on a pixel index (never, when the zone is off). */
function zone(name, width) {
  if (!CORRECTIONS[name]) return () => false;
  const k = width / BASE_FRAME.size, g = CORRECTIONS[name];
  const x0 = Math.floor((g.x0 - BASE_FRAME.left) * k), x1 = Math.ceil((g.x1 - BASE_FRAME.left) * k);
  const y0 = Math.floor((g.y0 - BASE_FRAME.top) * k), y1 = Math.ceil((g.y1 - BASE_FRAME.top) * k);
  return (i) => { const x = i % width, y = (i - x) / width; return x >= x0 && x < x1 && y >= y0 && y < y1; };
}

/** The base photo's pixels mapped into the 640px square (make-expressions' CROP). */
export const BASE_FRAME = { left: 42, top: -24, size: 424 };

/**
 * The shared alpha, worked out on the resting photo.
 *
 * @param {Uint8Array} rgba Straight RGBA of the rest photo on its white background.
 * @param {number} width
 * @param {number} height
 * @returns {{ alpha: Uint8Array, band: Uint8Array, solid: Uint8Array, background: Float32Array }}
 *   alpha 0-255; band = the pixels whose colour unmix() corrects; solid = the
 *   pixels taken as they are; background = the background colour per pixel.
 */
export function matte(rgba, width, height) {
  const n = width * height;
  const s = width / 640;
  const inner = Math.max(2, Math.round(INNER * s)), outer = Math.max(1, Math.round(OUTER * s)), pocket = Math.round(POCKET * s);
  const minOf = (i) => Math.min(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]);
  const spread = (i) => Math.max(rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]) - minOf(i);

  // Background: near-white reached from the top and the sides.
  const bg = new Uint8Array(n);
  const stack = [];
  for (let x = 0; x < width; x++) stack.push(x);
  for (let y = 0; y < height; y++) stack.push(y * width, y * width + width - 1);
  while (stack.length) {
    const i = stack.pop();
    if (bg[i] || minOf(i) <= 232) continue;
    bg[i] = 1;
    const x = i % width, y = (i - x) / width;
    if (x > 0) stack.push(i - 1);
    if (x < width - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - width);
    if (y < height - 1) stack.push(i + width);
  }
  // Pockets of background caught between strands, near the outline and above
  // the shoulders (the white shirt is lower). Neutral near-white only: skin,
  // even its highlights, is warm.
  const nearBg = distanceFrom(bg, width, height, pocket);
  const pocketPx = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (bg[i] || nearBg[i] === -1 || i / width > height * 0.62) continue;
    if (minOf(i) > 228 && spread(i) < 16) pocketPx[i] = 1;
  }
  // The ear gap (CORRECTIONS.earGap): light, not warm, not strongly coloured.
  if (CORRECTIONS.earGap) {
    const k = width / BASE_FRAME.size, g = CORRECTIONS.earGap;
    const fx0 = Math.floor((g.x0 - BASE_FRAME.left) * k), fx1 = Math.ceil((g.x1 - BASE_FRAME.left) * k);
    const fy0 = Math.floor((g.y0 - BASE_FRAME.top) * k), fy1 = Math.ceil((g.y1 - BASE_FRAME.top) * k);
    for (let y = Math.max(0, fy0); y < Math.min(height, fy1); y++) {
      for (let x = Math.max(0, fx0); x < Math.min(width, fx1); x++) {
        const i = y * width + x;
        if (bg[i]) continue;
        const r = rgba[i * 4], gg = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
        if (lum(r, gg, b) > 150 && r - b < 14 && spread(i) < 45) pocketPx[i] = 1;
      }
    }
  }

  // The band: inside the cut by `inner`, outside it by `outer`, and the pockets.
  const fgSeed = new Uint8Array(n);
  for (let i = 0; i < n; i++) fgSeed[i] = bg[i] ? 0 : 1;
  // Measured from the pockets too, so their light-grey edges are in the band.
  const open = new Uint8Array(n);
  for (let i = 0; i < n; i++) open[i] = bg[i] || pocketPx[i];
  const toBg = distanceFrom(open, width, height, inner);
  const toFg = distanceFrom(fgSeed, width, height, outer);
  const band = new Uint8Array(n), solid = new Uint8Array(n), clear = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (bg[i]) { if (toFg[i] !== -1) band[i] = 1; else clear[i] = 1; }
    else if (pocketPx[i] || toBg[i] !== -1) band[i] = 1;
    else solid[i] = 1;
  }

  // What the band would be without the background (from the solid pixels just
  // inside) and what the background is (from the clear pixels just outside).
  const fore = fillFrom(rgba, solid, band, width, height);
  const back = fillFrom(rgba, clear, band, width, height);
  // In the lapelNeck zone, colour never crosses from one material to another:
  // each edge pixel takes the material nearby (within MATERIAL_REACH) that
  // best explains it as that material mixed with the backdrop.
  const reachM = Math.max(2, Math.round(MATERIAL_REACH * s));
  const byMat = foreByMaterial(rgba, solid, band, width, height, reachM);
  const material = new Int8Array(n).fill(-1);
  const inLapel = zone("lapelNeck", width);
  for (let i = 0; i < n; i++) {
    if (!band[i] || !inLapel(i)) continue;
    const cr = rgba[i * 4], cg = rgba[i * 4 + 1], cb = rgba[i * 4 + 2];
    const br = back[i * 3] || 255, bgc = back[i * 3 + 1] || 255, bb = back[i * 3 + 2] || 255;
    let best = -1, bestErr = Infinity;
    for (let k = 0; k < 3; k++) {
      const f = byMat[k];
      if (!f.have[i]) continue;
      // A pale pixel is easily "explained" as dark hair plus a lot of white.
      if (k === 0 && lum(cr, cg, cb) >= 120) continue;
      const fr = f[i * 3] - br, fg = f[i * 3 + 1] - bgc, fb = f[i * 3 + 2] - bb;
      const len = fr * fr + fg * fg + fb * fb;
      const a = len < 400 ? 1 : Math.min(1, Math.max(0, ((cr - br) * fr + (cg - bgc) * fg + (cb - bb) * fb) / len));
      const er = cr - (br + a * fr), eg = cg - (bgc + a * fg), eb = cb - (bb + a * fb);
      const err = er * er + eg * eg + eb * eb;
      if (err < bestErr) { bestErr = err; best = k; }
    }
    material[i] = best;
  }
  // Alpha comes from the colour just inside, whatever its material (as in
  // 1.3.6): the outline itself does not change.
  const F = fore;

  const alpha = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (solid[i]) { alpha[i] = 1; continue; }
    if (!band[i]) continue;
    const cr = rgba[i * 4], cg = rgba[i * 4 + 1], cb = rgba[i * 4 + 2];
    const br = back[i * 3] || 255, bgc = back[i * 3 + 1] || 255, bb = back[i * 3 + 2] || 255;
    const fr = F[i * 3] - br, fg = F[i * 3 + 1] - bgc, fb = F[i * 3 + 2] - bb;
    const len = fr * fr + fg * fg + fb * fb;
    // A colour (almost) like the solid one just inside is solid: pale skin
    // and grey beard are not background just because they are light.
    const dr = cr - F[i * 3], dg = cg - F[i * 3 + 1], db = cb - F[i * 3 + 2];
    if (!pocketPx[i] && !bg[i] && dr * dr + dg * dg + db * db < 18 * 18) { alpha[i] = 1; continue; }
    let a = len < 400 ? (lum(cr, cg, cb) < lum(br, bgc, bb) - 12 ? 1 : 0) : ((cr - br) * fr + (cg - bgc) * fg + (cb - bb) * fb) / len;
    alpha[i] = Math.min(1, Math.max(0, a));
  }

  // Even the band out: each band pixel moves towards the alpha of neighbours
  // of a similar colour (alpha only; the photo itself is not blurred).
  const smooth = Float32Array.from(alpha);
  for (let i = 0; i < n; i++) {
    if (!band[i]) continue;
    const x = i % width, y = (i - x) / width;
    let sum = 0, wsum = 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const j = ny * width + nx;
        const d2 = (rgba[i * 4] - rgba[j * 4]) ** 2 + (rgba[i * 4 + 1] - rgba[j * 4 + 1]) ** 2 + (rgba[i * 4 + 2] - rgba[j * 4 + 2]) ** 2;
        const w = Math.exp(-d2 / (2 * 28 * 28)) * (dx || dy ? 1 : 2);
        sum += alpha[j] * w; wsum += w;
      }
    }
    smooth[i] = sum / wsum;
  }

  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = Math.round(Math.min(1, Math.max(0, smooth[i])) * 255);
  const m = { alpha: out, band, solid, background: back, material, reachM, spill: null, toEdge: null, crown: null };

  // Light spill on the crown: the white backdrop lit the outer hair, which
  // then reads as a silvery rim on a dark page. It is not transparency, so the
  // matte cannot take it out; it is measured instead. Hair pixels on the
  // crown are grouped by distance from the outline, after unmixing; the rings
  // deeper in (SPILL_REF) give the hair's own brightness, and each outer ring
  // is brought down to it by one factor (below).
  const reach = Math.round(SPILL_REF[1] * s);
  m.toEdge = distanceFrom(open, width, height, reach);
  m.crown = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (i / width > height * CROWN_TOP || bg[i]) continue;
    const r = rgba[i * 4], g = rgba[i * 4 + 1], b = rgba[i * 4 + 2];
    if (Math.max(r, g, b) - Math.min(r, g, b) < 45 && r - b < 30) m.crown[i] = 1;
  }
  const clean = unmix(Uint8Array.from(rgba), m, width, height);
  const sum = new Float64Array(reach + 1), count = new Float64Array(reach + 1);
  for (let i = 0; i < n; i++) {
    const d = m.toEdge[i];
    if (!m.crown[i] || d < 1 || m.alpha[i] < 128) continue;
    sum[d] += lum(clean[i * 4], clean[i * 4 + 1], clean[i * 4 + 2]);
    count[d]++;
  }
  let refSum = 0, refCount = 0;
  for (let d = Math.round(SPILL_REF[0] * s); d <= reach; d++) { refSum += sum[d]; refCount += count[d]; }
  const ref = refCount ? refSum / refCount : 0;
  // Each outer ring is scaled so its mean brightness comes down to that of
  // the deeper hair: one factor for the whole ring, so strands keep their
  // contrast and their hue and nothing can go black. It fades out by
  // SPILL_FADE[1], so there is no step and the broader sheen on top of the
  // head stays. Ring 1 is part transparent and already unmixed, so it takes
  // ring 2's factor.
  m.spill = new Float32Array(reach + 1).fill(1);
  const fadeAt = (d) => Math.min(1, Math.max(0, 1 - (d - SPILL_FADE[0] * s) / ((SPILL_FADE[1] - SPILL_FADE[0]) * s)));
  for (let d = 2; d <= reach; d++) {
    if (!count[d] || !ref) continue;
    const k = Math.min(1, Math.max(0.55, ref / (sum[d] / count[d])));
    m.spill[d] = 1 - fadeAt(d) * (1 - k);
  }
  m.spill[1] = m.spill[2];
  return m;
}

/** Edge pixels take the colour of a material found within this many px (640px face). */
export const MATERIAL_REACH = 8;
/** Top part of the picture where the hair is the outline (fraction of height). */
export const CROWN_TOP = 0.3;
/** Rings (px of a 640px face) that give the crown hair's own brightness. */
export const SPILL_REF = [24, 36];
/** The measured spill is taken out fully up to the first value, none from the second (px). */
export const SPILL_FADE = [8, 22];

/**
 * Applies the shared alpha to a face (straight RGBA, same size and framing
 * as the rest photo) and takes the background out of the band's colours.
 * Solid pixels keep their colour exactly.
 *
 * @param {Uint8Array} rgba The face, changed in place.
 * @param {ReturnType<typeof matte>} m The rest photo's matte.
 * @param {number} width
 * @param {number} height
 */
export function unmix(rgba, m, width, height) {
  const n = width * height;
  const rest = new Uint8Array(n);
  for (let i = 0; i < n; i++) rest[i] = m.solid[i] ? 0 : 1;
  const fore = fillFrom(rgba, m.solid, rest, width, height);
  // The band's colour comes from the material matte() chose for each pixel,
  // taken from this face's own solid pixels of that material.
  const byMat = m.material ? foreByMaterial(rgba, m.solid, m.band, width, height, m.reachM) : null;
  for (let i = 0; i < n; i++) {
    const a8 = m.alpha[i];
    rgba[i * 4 + 3] = a8;
    if (m.solid[i]) continue;
    if (!m.band[i]) {
      // Fully clear: give it the nearest solid colour so nothing light can
      // bleed in when the picture is scaled.
      rgba[i * 4] = Math.round(fore[i * 3]) || rgba[i * 4];
      rgba[i * 4 + 1] = Math.round(fore[i * 3 + 1]) || rgba[i * 4 + 1];
      rgba[i * 4 + 2] = Math.round(fore[i * 3 + 2]) || rgba[i * 4 + 2];
      continue;
    }
    const a = a8 / 255;
    // Trust the unmixed colour once alpha is large enough; below that lean on
    // the colour just inside.
    const t = Math.min(1, Math.max(0, (a - 0.15) / 0.35));
    const k = byMat ? m.material[i] : -1;
    const src = k >= 0 && byMat[k].have[i] ? byMat[k] : fore;
    const un = [0, 0, 0];
    for (let c = 0; c < 3; c++) {
      const C = rgba[i * 4 + c], B = m.background[i * 3 + c] || 255;
      un[c] = a > 0.02 ? (C - (1 - a) * B) / a : src[i * 3 + c];
    }
    // Unmixing divides by alpha, so a faint cast along the cut (the lapel's
    // edge is slightly warm, the ear gap lilac) grows into a strong colour. The
    // edge keeps the brightness it unmixes to, which carries the shading, but
    // its hue and saturation come from the material just inside it: fabric
    // stays fabric, skin stays skin, hair stays hair.
    let out = un;
    if (k >= 0) {
      const LF = lum(src[i * 3], src[i * 3 + 1], src[i * 3 + 2]);
      // Much brighter than its material is left-over backdrop, not shading.
      const ratio = LF > 1 ? Math.min(1.15, Math.max(0.5, lum(un[0], un[1], un[2]) / LF)) : 1;
      out = [src[i * 3] * ratio, src[i * 3 + 1] * ratio, src[i * 3 + 2] * ratio];
    }
    for (let c = 0; c < 3; c++) {
      const F = src[i * 3 + c];
      rgba[i * 4 + c] = Math.round(Math.min(255, Math.max(0, F + (out[c] - F) * t)));
    }
  }
  // The crown's measured light spill (see matte()), ring by ring.
  if (m.spill) {
    for (let i = 0; i < n; i++) {
      const d = m.toEdge[i];
      if (!m.crown[i] || d < 1 || d >= m.spill.length) continue;
      const k = m.spill[d];
      if (k >= 1) continue;
      for (let c = 0; c < 3; c++) rgba[i * 4 + c] = Math.round(rgba[i * 4 + c] * k);
    }
  }
  return rgba;
}
