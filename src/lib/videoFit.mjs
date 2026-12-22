// Pure helpers that decide whether a stored YouTube video really belongs to a product.
// Used by scripts/classify_videos.mjs (build-time audit) and unit tests. No I/O.

const STOP = new Set(['the', 'and', 'for', 'by', 'of', 'a', 'an', 'to', 'in', 'with', 'from', 'on', 'is', 'it', 'at', 'your', 'you', 'my', 'new']);
// Words that appear in many product names without identifying the product.
const GENERIC = new Set(['plugin', 'plugins', 'vst', 'au', 'aax', 'bundle', 'bundles', 'collection', 'edition', 'pack', 'complete', 'full', 'version',
  'crossgrade', 'upgrade', 'update', 'updates', 'any', 'license', 'lifetime', 'expansion', 'expansions', 'only', 'native', 'standard']);
// Brand-ish words: they help but cannot prove a video is about THIS product.
const WEAK = new Set(['audio', 'music', 'software', 'sound', 'sounds', 'instruments', 'instrument', 'labs', 'lab', 'digital', 'studio', 'studios', 'technology', 'technologies', 'effects', 'fx']);

const BRAND_ABBR = [['universalaudio', 'uad'], ['solidstatelogic', 'ssl'], ['nativeinstruments', 'ni'], ['ikmultimedia', 'ik']];

export function tokenize(text) {
  return String(text ?? '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/&/g, ' and ').replace(/['’`]/g, '')
    .split(/[^a-z0-9]+/).filter(Boolean);
}

export function productTokens(name) {
  const all = tokenize(name).filter(t => !STOP.has(t) && !GENERIC.has(t) && t !== '0' && (t.length > 1 || /^\d$/.test(t)));
  const strong = all.filter(t => !WEAK.has(t));
  return { all, strong: strong.length ? strong : all, weak: all.filter(t => WEAK.has(t)) };
}

function hit(token, tokenSet, compact, prev) {
  if (tokenSet.has(token)) return true;
  // "Effectrix 2" vs "Effectrix2": a bare number matches when glued to the previous product word.
  if (/^\d+$/.test(token) && prev && compact.includes(prev + token)) return true;
  // "ozone12" vs "ozone 12", "cla2a" vs "cla-2a": compare the glued form for tokens that are distinctive enough.
  return token.length >= 4 && compact.includes(token);
}

/** Share of the product's distinctive tokens found in `text`. */
export function coverage(name, text) {
  const { strong } = productTokens(name);
  if (!strong.length) return { ratio: 0, hits: 0, total: 0 };
  const toks = tokenize(text);
  const compact = toks.join('');
  const set = new Set(toks);
  // Publisher abbreviations used in product names ("UAD ...", "SSL ...") vs. the full channel/brand name.
  for (const [full, abbr] of BRAND_ABBR) if (compact.includes(full)) set.add(abbr);
  const hits = strong.filter((t, i) => hit(t, set, compact, strong[i - 1])).length;
  return { ratio: hits / strong.length, hits, total: strong.length };
}

export const MAX_AGE_YEARS = 15;
export const MIN_SECONDS = 20;
const NEGATIVE_TITLE = /\b(top\s?\d+|best\s\d+|vs\.?|versus|#?shorts|crack(ed)?|free download)\b/i;
const UPGRADE_NAME = /\b(crossgrade|upgrade|update|cross-grade)\b/i;

export function parseDurationSeconds(iso) {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso ?? '');
  return m ? (+(m[1] ?? 0)) * 3600 + (+(m[2] ?? 0)) * 60 + (+(m[3] ?? 0)) : null;
}

/**
 * @param {{name:string,title:string,channel:string,channelId?:string,ageYears?:number,duration?:string,
 *   regionBlocked?:string[]|null,regionAllowed?:string[]|null,shared?:number}} v
 * @returns {{cls:'safe'|'review'|'unfit', reasons:string[], titleCov:number, allCov:number}}
 */
export function classifyVideo(v) {
  const reasons = [];
  const title = v.title ?? '';
  const channel = v.channel ?? '';
  const t = coverage(v.name, title);
  const a = coverage(v.name, `${title} ${channel}`);
  const strongTitleHit = t.hits >= 1;

  if (/ - topic$/i.test(channel)) reasons.push('music-topic-channel');
  if (NEGATIVE_TITLE.test(title)) reasons.push('negative-title');
  const secs = parseDurationSeconds(v.duration);
  if (secs !== null && secs < MIN_SECONDS) reasons.push('short-video');
  const blocked = v.regionBlocked ?? [];
  if ((v.regionAllowed && !v.regionAllowed.includes('US')) || ['US', 'GB', 'JP', 'CA', 'DE'].some(c => blocked.includes(c))) reasons.push('region-restricted');
  if (a.hits === 0) reasons.push('no-token-overlap');
  const unfit = reasons.length > 0;
  if (unfit) return { cls: 'unfit', reasons, titleCov: t.ratio, allCov: a.ratio };

  if (!strongTitleHit) reasons.push('product-not-in-title');
  if (a.ratio < 0.6) reasons.push('low-overlap');
  // A video shared by several products is accepted only when it names this product in full (e.g. two listings of one plugin).
  if ((v.shared ?? 1) > 1 && t.ratio < 1) reasons.push('shared-video');
  if ((v.ageYears ?? 0) > MAX_AGE_YEARS) reasons.push('older-than-15y');
  if (UPGRADE_NAME.test(v.name) && t.ratio < 1) reasons.push('upgrade-product-generic-video');
  return { cls: reasons.length ? 'review' : 'safe', reasons, titleCov: t.ratio, allCov: a.ratio };
}

/**
 * Publisher (official) status is decided by channel ID, never by display name,
 * and only for videos that already passed the fit check.
 * @param {{channelId?:string, name:string, fitClass:string}} v
 * @param {Record<string,string>} trusted channelId -> brand token (lower case)
 */
export function isPublisherVideo(v, trusted) {
  if (v.fitClass !== 'safe' || !v.channelId) return false;
  const brand = trusted[v.channelId];
  if (!brand) return false;
  return tokenize(v.name).join('').includes(brand.replace(/[^a-z0-9]/g, ''));
}
