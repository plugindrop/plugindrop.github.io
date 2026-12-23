/**
 * freeGuides — the free-plugin guides that get the paid-option row and the one mid-article
 * newsletter form (2026-12-24). The list is the 40 indexed /posts/ pages whose slug contains "free"
 * in the 2026-12-23 site audit (F-11); keep it explicit so a new news post with "free" in its slug
 * does not pick it up by accident.
 */
export const FREE_GUIDE_SLUGS = [
  'best-free-alternatives-to-waves', 'best-free-bass-synth-vst', 'best-free-brass-vst-plugins',
  'best-free-choir-vst-plugins', 'best-free-chorus-flanger-vst', 'best-free-compressor-vst-plugins',
  'best-free-daw-software-2026', 'best-free-delay-vst-plugins', 'best-free-eq-vst-plugins',
  'best-free-drum-plugins', 'best-free-limiter-vst', 'best-free-guitar-amp-vst',
  'best-free-lofi-sample-packs', 'best-free-multiband-compressor-vst', 'best-free-mastering-plugins',
  'best-free-piano-vst', 'best-free-plugins-ableton', 'best-free-plugins-fl-studio',
  'best-free-reverb-vst-plugins', 'best-free-plugins-hip-hop', 'best-free-sample-packs-2026',
  'best-free-strings-vst-plugins', 'best-free-saturation-vst-plugins', 'best-free-tape-saturation-vst',
  'best-free-synth-plugins', 'best-free-vocal-vst-plugins', 'best-free-woodwind-vst-plugins',
  'best-free-vst-plugins-beginners', 'best-free-wavetable-synth-vst', 'best-free-vst-plugins-2026',
  'dexed-free-dx7-emulation', 'free-alternative-to-fabfilter-pro-q', 'free-alternative-to-kontakt',
  'free-alternative-to-omnisphere', 'free-alternative-to-serum-vst', 'free-alternative-to-valhalla-reverb',
  'free-plugins-vs-paid-worth-upgrading', 'izotope-vinyl-free-lofi-plugin',
  'spitfire-labs-free-sample-library', 'surge-xt-free-open-source-synth',
];

const SET = new Set(FREE_GUIDE_SLUGS);
export const isFreeGuide = (slug) => SET.has(slug);

/**
 * Index of the section the mid-article block goes BEFORE: about half way down, never before the
 * second section and never after the last one. n = number of sections. Returns -1 when the
 * article is too short (< 3 sections) to host a block without it being the first or last thing.
 */
export function midInsertIndex(n) {
  if (!Number.isInteger(n) || n < 3) return -1;
  return Math.min(Math.max(2, Math.floor(n / 2)), n - 1);
}

/**
 * Legacy (non guide-v4) bodies: split rendered HTML before the h2 that sits about half way down.
 * Returns null when there are fewer than 3 h2 elements.
 */
export function splitHtmlAtMidH2(html) {
  if (typeof html !== 'string') return null;
  const starts = [...html.matchAll(/<h2\b/gi)].map((m) => m.index);
  const at = midInsertIndex(starts.length);
  if (at < 0) return null;
  return { head: html.slice(0, starts[at]), tail: html.slice(starts[at]) };
}
