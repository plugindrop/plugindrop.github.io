// Pure helpers for Plugin Boutique links written by hand in article markdown (used by rehypeLinkPolicy).
//   - campaign: an article's PB links must carry the article's own slug as data1 / utm_campaign
//   - home / search targets: a PB homepage or search URL is not a purchase page; resolve it to the product page
//     when the catalog knows the product, keep it only when the link is about the store itself, else drop it.
const PB_HOST = /(^|\.)pluginboutique\.com$/i;
const PB_ORIGIN = 'https://www.pluginboutique.com';

export const normName = (value) => String(value ?? '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
const tokensOf = (value) => new Set(normName(value).split(' ').filter(Boolean));

function parsePb(href) {
  try {
    const url = new URL(href, PB_ORIGIN);
    return PB_HOST.test(url.hostname) ? url : null;
  } catch { return null; }
}

/** 'home' | 'search' | 'product' | 'other' for a PB url, null for anything that is not PB. */
export function classifyPbUrl(href) {
  const url = parsePb(href);
  if (!url) return null;
  const path = url.pathname.replace(/\/+$/, '');
  if (path === '' || path === '/tags') return 'home';
  if (/^\/search/.test(path)) return 'search';
  if (/\/product\//.test(path)) return 'product';
  return 'other';
}

/** Sets data1 and utm_campaign (when present) of an affiliate PB link to `slug`; every other param is kept. */
export function withArticleCampaign(href, slug) {
  const url = parsePb(href);
  if (!url || !url.searchParams.has('a_aid')) return href;
  url.searchParams.set('data1', slug);
  if (url.searchParams.has('utm_campaign')) url.searchParams.set('utm_campaign', slug);
  return url.toString();
}

/** Catalog of tracked products: byName (normalized) and product entries that have a real PB product page. */
export function buildPbCatalog(priceData) {
  const byName = new Map();
  const products = [];
  for (const section of [priceData?.plugins ?? {}, priceData?.bundles ?? {}]) {
    for (const [name, entry] of Object.entries(section)) {
      const norm = normName(name);
      const url = typeof entry?.pb_url === 'string' ? entry.pb_url : '';
      const isProduct = classifyPbUrl(url) === 'product';
      const record = { name, norm, tokens: tokensOf(name), url: isProduct ? new URL(url, PB_ORIGIN).toString().split('?')[0] : null };
      byName.set(norm, record);
      if (record.url) products.push(record);
    }
  }
  return { byName, products };
}

/** The catalog product whose normalized name equals the query exactly (and has a PB product page), else null. Near matches are never guessed. */
export function matchProduct(query, catalog) {
  const exact = catalog.byName.get(normName(query));
  return exact?.url ? exact : null;
}

const CTA_PRODUCT = /^[\s→>]*(?:get|buy|grab|view|check|see|find|browse|shop|try)\s+(.+?)\s+(?:on|at|from|via)\s+plugin boutique[\s→>.!]*$/i;
const GENERIC_OBJECT = /^(?:all|the|more|current|these|every|our|today|best|any|it|them|this|that)\b/i;
const STORE_MENTION = /plugin boutique|virtualcash|pluginboutique/i;

/**
 * What to do with a hand-written PB link.
 *  { action: 'keep' }                    leave it (product page, or a link that is about the store itself)
 *  { action: 'replace', href }           point it at the product page
 *  { action: 'drop' }                    remove the link (the product is not on PB / cannot be resolved)
 */
export function decidePbLink({ href, text, slug = '' }, catalog) {
  const kind = classifyPbUrl(href);
  if (kind !== 'home' && kind !== 'search') return { action: 'keep' };
  const label = String(text ?? '').trim();
  let query = null;
  if (kind === 'search') query = parsePb(href).searchParams.get('q') ?? parsePb(href).searchParams.get('search_query');
  const askedRaw = label.match(CTA_PRODUCT)?.[1] ?? null;
  const asked = askedRaw && !GENERIC_OBJECT.test(askedRaw) ? askedRaw : null;
  // Both the link's own search term and the words in its label name a product: they must be the same one, else this is not a link we can vouch for.
  if (query || asked) {
    const byQuery = query ? matchProduct(query, catalog) : null;
    const byLabel = asked ? matchProduct(asked, catalog) : null;
    if (query && asked) return byQuery && byLabel && byQuery.url === byLabel.url ? { action: 'replace', href: byQuery.url } : { action: 'drop' };
    const product = byQuery ?? byLabel;
    return product ? { action: 'replace', href: product.url } : { action: 'drop' };
  }
  if (kind === 'home' && (STORE_MENTION.test(label) || /plugin-boutique/.test(slug))) return { action: 'keep' };
  return kind === 'home' && GENERIC_OBJECT.test(askedRaw ?? '') ? { action: 'keep' } : { action: 'drop' };
}
