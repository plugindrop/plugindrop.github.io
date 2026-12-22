// Build-time image facts for deal cards: natural size, border colour and whether the picture should fill (cover) or sit whole (contain).
import { existsSync } from 'node:fs';
import { join } from 'node:path';

// Build and tests both run from the project root; import.meta.url points into a bundle chunk at build time, so do not derive from it.
const PUBLIC = join(process.cwd(), 'public');
export const TILE_ASPECT = 4 / 3;
export const COVER_MAX_LOSS = 0.4;     // crop at most 40% of the picture's shape
export const NOISY_EDGE_STD = 14;      // border colour varies too much to be a flat letterbox colour
export const LIGHT_LUMINANCE = 0.6;

export const luminance = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
export const toHex = (rgb) => `#${rgb.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;
export const darken = (rgb, factor) => rgb.map(v => v * factor);

// loss = how much of the picture's shape is lost when it is cropped to fill a box with `target` aspect.
export function shapeLoss(w, h, target = TILE_ASPECT) {
  const ar = w / h;
  return 1 - Math.min(ar / target, target / ar);
}

export function chooseFit({ w, h, edgeStd = 0 }, target = TILE_ASPECT) {
  const loss = shapeLoss(w, h, target);
  return { fit: loss <= COVER_MAX_LOSS ? 'cover' : 'contain', loss: Math.round(loss * 100) / 100, noisyEdge: edgeStd > NOISY_EDGE_STD };
}

// Median colour and spread of the outer ring (`t` px) of an RGB buffer.
export function ringStats(data, w, h, channels = 3, t = 2) {
  const px = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (y < t || y >= h - t || x < t || x >= w - t) { const i = (y * w + x) * channels; px.push([data[i], data[i + 1], data[i + 2]]); }
  }
  const med = [0, 1, 2].map(c => { const a = px.map(p => p[c]).sort((p, q) => p - q); return a[Math.floor(a.length / 2)]; });
  const mean = [0, 1, 2].map(c => px.reduce((s, p) => s + p[c], 0) / px.length);
  const std = [0, 1, 2].reduce((s, c) => s + Math.sqrt(px.reduce((q, p) => q + (p[c] - mean[c]) ** 2, 0) / px.length), 0) / 3;
  return { rgb: med, std };
}

const cache = new Map();
// src is a site path such as /images/plugin-prices/x.jpg. Returns null when the file cannot be read (the card then falls back to plain cover).
export async function describeImage(src) {
  if (!src || /^https?:/.test(src)) return null;
  if (cache.has(src)) return cache.get(src);
  const file = join(PUBLIC, src.replace(/^\//, ''));
  let out = null;
  if (existsSync(file)) {
    try {
      const { default: sharp } = await import('sharp');
      const meta = await sharp(file).metadata();
      const { data, info } = await sharp(file).removeAlpha().resize(64, 64, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
      const { rgb, std } = ringStats(data, info.width, info.height, info.channels);
      let dark = 0; for (let i = 0; i < info.width * info.height; i++) if (luminance([data[i * info.channels], data[i * info.channels + 1], data[i * info.channels + 2]]) < 0.06) dark++;
      out = { w: meta.width, h: meta.height, darkFrac: Math.round((dark / (info.width * info.height)) * 100) / 100, edge: toHex(rgb), edgeStd: Math.round(std * 10) / 10, edgeLum: Math.round(luminance(rgb) * 100) / 100 };
    } catch { out = null; }
  }
  cache.set(src, out);
  return out;
}

// Adds w/h/edge/fit/backdrop to card.image (and to card.image.large when present). Safe to call with images that cannot be read.
export async function enrichCardImage(card) {
  const image = card.image;
  if (!image?.src) return card;
  const info = await describeImage(image.src);
  if (info) {
    const { fit, noisyEdge } = chooseFit(info);
    image.w = info.w; image.h = info.h; image.darkFrac = info.darkFrac; image.edge = info.edge; image.fit = fit; image.backdrop = fit === 'contain' && noisyEdge;
  }
  if (image.large) { const big = await describeImage(image.large); if (big) { image.largeW = big.w; image.largeH = big.h; image.darkFrac = big.darkFrac; } }
  return card;
}

// Hero stage colour: the picture's own border colour, darkened when light so only one bright plane exists on the page.
export async function heroStage(image) {
  const info = await describeImage(image?.large ?? image?.src);
  if (!info) return { plane: '#26231F', w: 0, h: 0 };
  const rgb = [parseInt(info.edge.slice(1, 3), 16), parseInt(info.edge.slice(3, 5), 16), parseInt(info.edge.slice(5, 7), 16)];
  const plane = luminance(rgb) > LIGHT_LUMINANCE ? toHex(darken(rgb, 0.7)) : info.edge;
  return { plane, w: info.w, h: info.h };
}
