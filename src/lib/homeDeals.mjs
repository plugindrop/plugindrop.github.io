import productContent from '../data/product_content.json' with { type: 'json' };
import contentRollout from '../data/content_rollout.json' with { type: 'json' };
import { hasContentDepth } from './productContent.mjs';
import { rankLiveDeals, pbProductId } from './dealRanking.mjs';
import { detectBrand, tierOf } from './brands.mjs';
import { categoryForProduct } from './categoryInference.mjs';
import { dealState, everydayPrice, findTrackerEntryForPost, isPostDealEnded } from './articleDeal.mjs';
import { isProductNameIndexable, isBrandPageIndexable, isPricePageIndexable } from './indexPolicy.mjs';
import { isSearchUrl, pbLink, slugify } from './priceUtils.ts';
import { ownChecks, ownLowBefore, rarityTag, urgencyTag, supportChips } from './dealSignals.mjs';
import { composeHeadline } from './headline.mjs';
import { taglineForProduct, makerQuoteForProduct } from './dealCopy.mjs';
import { cardCopyLine } from './cardCopy.mjs';
import { cardSupport, heroReasons } from './cardSupport.mjs';
import { staticRedirects } from '../data/plugin_price_redirects.mjs';
import { displayPresetCount, formatsLine } from './pluginFacts.mjs';
import { listPriceTrust, trustStats, healthOf, isDealRemoved } from './dealTrust.mjs';
import { discountFloor, badgeFor, evidenceLine, rarityHolds } from './dealDisplay.mjs';

export function aboveUsualState(entry, current, now) { const low = ownLowBefore(entry, now); return low ? { above: current > low.low + 0.01, ...low } : null; }

export function resolveCardImage({ post, entry, siblings = [] }) {
  const hero = post?.data?.heroImage;
  const large = entry?.image_lg ?? null;
  const largeContain = Boolean(large && Number.isFinite(Number(entry?.image_lg_width)) && Number(entry.image_lg_width) > 0 && Number(entry.image_lg_width) < 800);
  if (post?.data?.aiImage !== true && typeof hero === 'string' && hero.startsWith('/images/') && !hero.includes('placeholder')) return { src: hero, large, largeContain, kind: 'article', aspect: '16/10' };
  if (entry?.image) return { src: entry.image, large, largeContain, kind: 'product', aspect: '16/10' };
  const sibling = siblings.find(s => s?.image);
  if (sibling) return { src: sibling.image, kind: 'product', aspect: '16/10' };
  return { src: null, kind: 'typographic', aspect: '16/10' };
}

function postIsFree(post) { const price = String(post?.data?.dealPrice ?? '').toUpperCase(); return ['FREE', '$0', '$0.00', '0', '0.00'].includes(price); }
export function buildDealPool(entries, posts, now) {
  const byId = new Map();
  const deepest = new Map();
  for (const e of Object.values(entries ?? {})) { const i = pbProductId(e?.pb_url); if (i) deepest.set(i, Math.max(deepest.get(i) ?? 0, e?.history?.length ?? 0)); }
  for (const deal of rankLiveDeals(entries, now, { limit: Number.MAX_SAFE_INTEGER, perKeyCap: Number.MAX_SAFE_INTEGER })) {
    if (dealState(deal.entry, now) !== 'live') continue;
    if (everydayPrice(deal.entry, now)) continue;
    const id = pbProductId(deal.entry.pb_url);
    // A renamed legacy entry (redirect stub page) must not displace its canonical twin as the card for this product.
    if (`/plugin-prices/${slugify(deal.name)}/` in staticRedirects && byId.has(id)) continue;
    // Same PB product tracked under two names: keep the twin with the deeper history so a thin auto-crawl duplicate
    // cannot displace the indexable canonical card (the thin one would fall back to a store-direct card body).
    if ((deal.entry?.history?.length ?? 0) < (deepest.get(id) ?? 0)) continue; // thin duplicate of a better-tracked twin
    const prev = byId.get(id);
    if (prev && (prev.entry?.history?.length ?? 0) >= (deal.entry?.history?.length ?? 0)) continue;
    byId.set(id, { ...deal, kind: 'tracker', post: null });
  }
  for (const post of posts) {
    if (!post?.data?.affiliate || postIsFree(post) || isPostDealEnded(post, entries, now)) continue;
    const match = findTrackerEntryForPost(post, entries, post.body);
    if (match) {
      const id = pbProductId(match.entry.pb_url);
      if (byId.has(id) && !byId.get(id).post) byId.get(id).post = post;
      continue;
    }
  }
  return [...byId.values()].sort((a, b) => b.score - a.score || b.off - a.off || a.name.localeCompare(b.name));
}

// Some tracker pb_urls carry another page's tags (e.g. chan=art from an article deal). A card must tag its own channel.
function untagged(url) { try { const u = new URL(url, 'https://www.pluginboutique.com'); if (!/pluginboutique\.com$/i.test(u.hostname)) return url; for (const k of ['chan', 'data1', 'data2', 'utm_source', 'utm_medium', 'utm_campaign']) u.searchParams.delete(k); return url.startsWith('/') ? u.pathname + u.search : u.toString(); } catch { return url; } }

function cardChannel(source) { return { home: ['home', 'homepage', 'home-card'], tracker: ['trk', 'tracker', 'plugin-prices'], article: ['art', 'article', 'alternatives'], brand: ['trk', 'tracker', 'brands'], posts: ['home', 'posts-index', 'posts-card'], newyear: ['new-year-sale', 'new-year-sale', 'new-year-card'] }[source] ?? ['home', 'homepage', 'home-card']; }

const sectionData1 = (name, section) => `${slugify(name)}${section ? `--${section}` : ''}`;
// A renamed legacy entry only has a redirect stub page; point the card at its canonical page when that one is indexable.
function canonicalPricePath(priceData, name) {
  const target = staticRedirects[`/plugin-prices/${slugify(name)}/`];
  if (!target) return null;
  const all = { ...(priceData?.plugins ?? {}), ...(priceData?.bundles ?? {}) };
  const canonical = Object.keys(all).find((n) => `/plugin-prices/${slugify(n)}/` === target);
  return canonical && isProductNameIndexable(priceData, canonical) ? target : null;
}
export function cardTarget(deal, priceData, source = 'home', section, contentData = productContent, rollout = contentRollout, data1Base = null) {
  const canonicalPath = deal.kind === 'tracker' ? canonicalPricePath(priceData, deal.name) : null;
  if (canonicalPath) return canonicalPath;
  const pricePage = deal.kind === 'tracker' && isProductNameIndexable(priceData, deal.name);
  const postPage = deal.post && !isPostDealEnded(deal.post, { [deal.name]: deal.entry });
  if (process.env.HOME_CARD_TARGET !== 'post_first' && pricePage && hasContentDepth(deal.name, contentData, rollout)) return `/plugin-prices/${slugify(deal.name)}/`;
  if (postPage) return `/posts/${deal.post.id}/`;
  if (pricePage) return `/plugin-prices/${slugify(deal.name)}/`;
  const channel = cardChannel(source);
  return pbLink(untagged(deal.entry.pb_url), `chan=${channel[0]}`, { medium: channel[1], campaign: channel[2], data1: data1Base ? `${data1Base}${section ? `--${section}` : ''}` : sectionData1(deal.name, section), placement: { brand: 'brand-card', posts: 'posts-card', newyear: 'new-year-card' }[source] ?? 'home-card' });
}

export function toCardModel(deal, { entries, priceData, now, videos = {}, copy = {}, facts = {}, source = 'home', section, health = null, data1Base = null }) {
  const id = pbProductId(deal.entry.pb_url);
  const siblings = Object.values(entries).filter(entry => entry !== deal.entry && pbProductId(entry.pb_url) === id);
  const brand = deal.brand ?? detectBrand(deal.name, deal.entry.notes);
  const prefix = brand && (deal.name.toLowerCase().startsWith(`${brand.toLowerCase()} `) ? brand : brand === 'Universal Audio' && deal.name.startsWith('UAD ') ? 'UAD' : brand === 'Solid State Logic' && deal.name.startsWith('SSL ') ? 'SSL' : null);
  const product = prefix ? deal.name.slice(prefix.length).trim() : deal.name;
  const category = categoryForProduct(deal.name, deal.entry, !!priceData.bundles?.[deal.name]);
  const latest = ownChecks(deal.entry).filter(r => r.source === 'auto_check').at(-1);
  const until = /^\d{4}-\d{2}-\d{2}$/.test(latest?.until ?? '') && Date.parse(`${latest.until}T23:59:59Z`) >= now ? latest.until : null;
  const urgency = deal.kind === 'tracker' ? urgencyTag(deal.entry, now) : null;
  const rarity = deal.kind === 'tracker' ? (r => (rarityHolds(r, deal.current) ? r : null))(rarityTag(deal.entry, now)) : null;
  const image = resolveCardImage({ post: deal.post, entry: deal.entry, siblings });
  const channel = cardChannel(source);
  const ctaHref = pbLink(untagged(deal.entry.pb_url), `chan=${channel[0]}`, { medium: channel[1], campaign: channel[2], data1: data1Base ? `${data1Base}${section ? `--${section}` : ''}` : sectionData1(deal.name, section), placement: { brand: 'brand-card', posts: 'posts-card', newyear: 'new-year-card' }[source] ?? 'home-card' });
  const tagline = taglineForProduct(deal.name, copy);
  const aboveState = aboveUsualState(deal.entry, deal.current, now);
  const aboveUsual = aboveState?.above ?? false;
  const cardUrgency = aboveUsual ? null : urgency;
  const status = healthOf(health, deal.name);
  const trust = listPriceTrust(deal.entry, deal.regular);
  const stats = trustStats(deal.entry);
  const off = deal.regular > 0 ? discountFloor(deal.regular, deal.current) : deal.off; // floored like Plugin Boutique
  const videoRecord = videos[deal.name];
  const video = videoRecord?.video_id || videoRecord?.id ? { id: videoRecord.video_id ?? videoRecord.id, official: videoRecord.official === true, title: videoRecord.title ?? '', channel: videoRecord.channel ?? '' } : null;
  const card = { key: deal.name, brand, product, category, tagline, formats: formatsLine(facts[deal.name]), presetCount: displayPresetCount(facts[deal.name]), formatsSource: facts[deal.name]?.source_url && facts[deal.name]?.retrieved_on ? `${facts[deal.name].source_url} (retrieved ${facts[deal.name].retrieved_on})` : undefined, copyLine: cardCopyLine({ tagline, makerQuote: makerQuoteForProduct(deal.name, copy), brand }), headline: aboveUsual ? `${brand ? `${brand} ` : ''}${product}: above its previous low` : composeHeadline({ brand, product, category, tagline, off: deal.off, state: 'live' }), off, trust, health: status, saleShare: stats.saleShare, fullPriceChecks: stats.fullPriceChecks, observedRegular: stats.observedRegular, offTone: aboveUsual ? 'muted' : 'strong', current: deal.current, regular: deal.regular, until, urgency: cardUrgency, rarity: aboveUsual ? null : rarity, aboveUsual, ownLow: aboveUsual ? aboveState : null, chips: aboveUsual ? [`Was $${Number.isInteger(aboveState.low) ? aboveState.low : aboveState.low.toFixed(2)} on sale in ${aboveState.month}`] : deal.kind === 'tracker' ? supportChips(deal.entry, now, 2) : [], image, href: cardTarget(deal, priceData, source, section, undefined, undefined, data1Base), ctaHref, video, filters: [category.toLowerCase(), ...(cardUrgency ? ['ending'] : []), ...(rarity?.type === 'new-low' && !aboveUsual ? ['new-low'] : []), ...(deal.current < 50 ? ['under-50'] : []), ...(deal.current < 20 ? ['under-20'] : []), ...(video ? ['has-demo'] : []), ...(category === 'Bundle' ? ['bundles'] : [])], score: deal.score, tier: tierOf(brand) };
  card.badge = badgeFor({ trust, regular: deal.regular, current: deal.current });
  card.evidence = evidenceLine(card);
  card.support = cardSupport({ tagline, content: productContent[deal.name], pbUrl: deal.entry.pb_url, category, health: status, facts: facts[deal.name] });
  card.reasons = heroReasons(card, { content: productContent[deal.name] });
  return card;
}

export { isDealRemoved };
export function pickSpotlight(cards) { const eligible = cards.filter(c => !c.aboveUsual); const preferred = eligible.filter(c => c.image.kind !== 'typographic' && ['S', 'A'].includes(c.tier) && (c.rarity || c.off >= 50)); const group = preferred.length ? preferred : eligible.filter(c => c.image.kind !== 'typographic'); const first = group[0] ?? eligible[0]; const tierRank = tier => ({ S: 0, A: 1, B: 2, C: 3 })[tier] ?? 4; return group.find(c => c.copyLine?.text && tierRank(c.tier) <= tierRank(first?.tier)) ?? first ?? null; }
export function orderForVariety(cards) {
  const ordered = [];
  for (const group of [cards.filter(c => c.copyLine?.text?.trim() || c.tagline?.trim()), cards.filter(c => !(c.copyLine?.text?.trim() || c.tagline?.trim()))]) {
    const pending = [...group];
    while (pending.length) {
      const last = ordered.at(-1);
      const repeated = last?.brand && ordered.at(-2)?.brand === last.brand;
      const index = repeated ? pending.findIndex(c => c.brand !== last.brand) : 0;
      if (index < 0) { ordered.push(...pending); break; }
      ordered.push(pending.splice(index, 1)[0]);
    }
  }
  return ordered;
}
export function endingSoon(cards) { return cards.filter(c => c.urgency && ['ends-today', 'ends-soon', 'ends-on'].includes(c.urgency.type)).sort((a, b) => a.until.localeCompare(b.until)).slice(0, 10); }
export function brandSaleClusters(cards, entries = {}) {
  const groups = new Map();
  for (const c of cards) if (c.brand && c.until && !c.aboveUsual) { const key = `${c.brand}|${c.until}`; groups.set(key, [...(groups.get(key) ?? []), c]); }
  return [...groups.values()].filter(g => g.length >= 3).sort((a, b) => b.length - a.length).slice(0, 2).map(g => ({ brand: g[0].brand, until: g[0].until, cards: g.slice(0, 4), summary: clusterSummary(g), count: g.length, href: brandHref(g[0].brand, entries) }));
}
export function clusterSummary(cards) {
  const discounts = cards.map(card => card.off).filter(off => Number.isFinite(off) && off > 0);
  return { count: cards.length, min: discounts.length ? Math.min(...discounts) : null, max: discounts.length ? Math.max(...discounts) : null, ...(cards.some(card => Number.isFinite(card.current)) ? { minPrice: Math.min(...cards.filter(card => Number.isFinite(card.current)).map(card => card.current)) } : {}) };
}
export function allocateSections(cards, budget = 28) {
  const spotlight = cards.spotlight ?? null;
  const hot = [...(cards.hot ?? [])];
  const clusters = (cards.clusters ?? []).filter(cluster => cluster.cards?.length).map(cluster => ({ ...cluster, cards: [...cluster.cards] }));
  const soon = [...(cards.soon ?? [])];
  const grid = [...(cards.grid ?? [])];
  let initial = Math.min(12, grid.length);
  const total = () => Number(!!spotlight) + hot.length + clusters.reduce((sum, cluster) => sum + cluster.cards.length, 0) + soon.length + initial;
  while (total() > budget && initial > 8) initial--;
  while (total() > budget && soon.length) soon.pop();
  while (total() > budget && clusters.length > 1) clusters.pop();
  while (total() > budget && initial) initial--;
  while (total() > budget && hot.length) hot.pop();
  while (total() > budget && clusters.length) clusters.pop();
  return { spotlight: total() <= budget ? spotlight : null, hot, clusters, soon, gridInitial: grid.slice(0, initial), gridExtra: grid.slice(initial) };
}
const CATEGORY_GROUPS = [
  ['Synths', ['Synth']], ['Reverb & Delay', ['Reverb', 'Delay']], ['Compression', ['Compressor']], ['EQ & Mixing', ['EQ', 'Utility']], ['Mastering', ['Mastering', 'Limiter']], ['Saturation', ['Saturation']], ['Instruments', ['Instrument', 'Drums', 'Vocal']], ['Bundles', ['Bundle']],
];
export function categoryTiles(cards) { const published = new Set(['Synth','Reverb','Compressor','EQ','Saturation','Instrument','Bundle']); return CATEGORY_GROUPS.map(([label, categories]) => { const deals = cards.filter(c => categories.includes(c.category)); return { label, count: deals.length, image: deals.find(c => c.image.src)?.image ?? null, href: published.has(categories[0]) ? `/best/${slugify(categories[0])}/` : '/categories/' }; }).filter(t => t.count > 0); }
function brandHref(brand, entries) { const count = Object.entries(entries).filter(([name, entry]) => detectBrand(name, entry.notes) === brand && !isSearchUrl(entry.pb_url) && isPricePageIndexable(entry)).length; return isBrandPageIndexable(count) ? `/brands/${slugify(brand)}/` : '/brands/'; }
export function brandTiles(stats, entries = {}) {
  return [...stats]
    .filter(([, { onSaleNow }]) => onSaleNow > 0)
    .sort(([, a], [, b]) => b.onSaleNow - a.onSaleNow)
    .slice(0, 12)
    .map(([brand, { onSaleNow }]) => ({ brand, count: onSaleNow, href: brandHref(brand, entries) }));
}

// Keep the home page light: limit the hidden "show more" cards so the whole page carries ~target cards.
// Extras are picked round-robin across categories (original order inside each) so every category stays represented.
export function capGridExtra(extra, otherCount, target = 110) {
  const room = Math.max(0, target - otherCount);
  if (extra.length <= room) return extra;
  const queues = new Map();
  for (const card of extra) { const key = card.category ?? ''; if (!queues.has(key)) queues.set(key, []); queues.get(key).push(card); }
  const picked = new Set();
  while (picked.size < room) {
    let progressed = false;
    for (const queue of queues.values()) {
      const next = queue.shift();
      if (!next) continue;
      picked.add(next); progressed = true;
      if (picked.size >= room) break;
    }
    if (!progressed) break;
  }
  return extra.filter(card => picked.has(card));
}
