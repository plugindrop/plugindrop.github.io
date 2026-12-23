// Length rules for <title> and meta description (pure). Titles 10-70 chars, descriptions 50-170 chars.
export const TITLE_MAX = 70;
export const DESC_MIN = 50;
export const DESC_MAX = 170;
const SITE_SUFFIX = / [|\u2013\u2014-] PluginDrop$/;

const wordCut = (text, max) => {
  if (text.length <= max) return text;
  const cut = text.slice(0, max + 1);
  const at = cut.lastIndexOf(' ');
  return (at > max * 0.5 ? cut.slice(0, at) : text.slice(0, max)).replace(/[\s,;:\u2013\u2014|&-]+$/, '');
};

export function fitTitle(title, max = TITLE_MAX) {
  const t = String(title ?? '').replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const bare = t.replace(SITE_SUFFIX, '');
  if (bare.length <= max) return bare;
  // Never cut inside the title: separators/word cuts dropped the keywords (compare pages) or broke words. Callers shorten at the source.
  return bare;
}

export function fitDescription(description, { min = DESC_MIN, max = DESC_MAX, filler = ' Prices and sales tracked by PluginDrop.' } = {}) {
  let d = String(description ?? '').replace(/\s+/g, ' ').trim();
  if (d.length > max) {
    const head = d.slice(0, max);
    const stop = Math.max(head.lastIndexOf('. '), head.lastIndexOf('! '), head.lastIndexOf('? '));
    d = stop >= min ? head.slice(0, stop + 1) : `${wordCut(d, max - 1)}\u2026`;
  }
  if (d.length < min && d.length > 0) d = `${d}${filler}`.slice(0, max);
  return d;
}
