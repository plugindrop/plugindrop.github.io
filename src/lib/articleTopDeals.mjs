/**
 * articleTopDeals — picks which products get a compact "current price" box at
 * the top of an article (2026-12-23 CRO: first PB link sat 4,400-16,000px down).
 *
 * Pure: `now` is an argument. Trust rules mirror articleDeal.mjs so the box can
 * never say more than the rest of the site does:
 *  - discount % / end date only when dealState() === 'live' (a store check in the
 *    last 7 days confirmed sale < regular and the end date is not past) and the
 *    price is not an "everyday price";
 *  - otherwise price only (list price from the latest confirmed check), and only
 *    if that check is recent;
 *  - ended / unreadable / search-URL / free (no tracker entry) products are skipped.
 */
import { dealState, trustedHistory, everydayPrice } from './articleDeal.mjs';
import { isSearchUrl } from './priceUtils.ts';
import { listPriceTrust } from './dealTrust.mjs';
import { discountFloor } from './dealDisplay.mjs';

const DAY_MS = 86400000;
export const PRICE_FRESH_DAYS = 14;
export const TOP_DEALS_LIMIT = 3;
const CHECK_SOURCES = new Set(['auto_check', 'live_check']);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const finite = (n) => typeof n === 'number' && Number.isFinite(n);

function pbProductUrl(entry) {
  const raw = entry?.pb_url;
  if (typeof raw !== 'string' || !raw || isSearchUrl(raw)) return null;
  try {
    const url = new URL(raw, 'https://www.pluginboutique.com');
    if (!/^(?:www\.)?pluginboutique\.com$/i.test(url.hostname) || !/^\/product\//.test(url.pathname)) return null;
    return url.toString();
  } catch { return null; }
}

function dealOf(pick, now) {
  const entry = pick?.entry;
  const pbUrl = pbProductUrl(entry);
  if (!pbUrl) return null;
  const state = dealState(entry, now);
  const latest = trustedHistory(entry).at(-1);
  if (!latest) return null;
  // 'ended' = a store check saw no sale (or the sale's end date passed). A check that
  // found no sale still proves the list price, so show that; an expired sale proves nothing.
  if (state === 'ended' && !(CHECK_SOURCES.has(latest.source) && latest.sale === null && finite(latest.regular))) return null;
  const age = (now - Date.parse(`${latest.date}T00:00:00Z`)) / DAY_MS;
  if (!(age >= 0 && age <= PRICE_FRESH_DAYS)) return null;

  const regular = finite(latest.regular) ? latest.regular : null;
  const live = state === 'live' && finite(latest.sale) && regular !== null && latest.sale < regular && !everydayPrice(entry, now)
    && listPriceTrust(entry, regular) === 'ok'; // an unbacked list price (Waves-style) never earns a big -%
  const current = state === 'live' && finite(latest.sale) ? latest.sale : regular;
  if (!finite(current) || current <= 0) return null;

  let until = null;
  if (live) {
    const check = [...(entry.history ?? [])].filter((r) => CHECK_SOURCES.has(r.source)).sort((a, b) => a.date.localeCompare(b.date)).at(-1);
    if (isDate(check?.until) && Date.parse(`${check.until}T23:59:59Z`) >= now) until = check.until;
  }
  return {
    name: pick.name, pbUrl, state, current,
    regular: live ? regular : null,
    off: live ? discountFloor(regular, current) : null,
    until, checked: latest.date,
    pricePath: pick.pricePath ?? null,
  };
}

/** Up to `limit` deals: confirmed live sales first, then price-only; article order breaks ties. */
export function selectTopDeals(picks, now, { limit = TOP_DEALS_LIMIT, unconfirmed = null } = {}) {
  const seen = new Set();
  const out = [];
  (picks ?? []).forEach((pick, index) => {
    if (!pick?.name || seen.has(pick.name) || unconfirmed?.has?.(pick.name)) return; // store price differs from history: skip, never state a price
    seen.add(pick.name);
    const deal = dealOf(pick, now);
    if (deal) out.push({ ...deal, index });
  });
  return out
    .sort((a, b) => Number(b.off !== null) - Number(a.off !== null) || a.index - b.index)
    .slice(0, limit)
    .map(({ index, ...deal }) => deal);
}

/** Box model, or null (render nothing — no empty frame). */
export function topDealsBox(picks, now, options) {
  const deals = selectTopDeals(picks, now, options);
  return deals.length ? { deals, hasLive: deals.some((d) => d.off !== null) } : null;
}

/**
 * Quiet pointer shown instead of the price box when a guide really presents products
 * (picks resolved) but none has a confirmed, fresh Plugin Boutique price. It states no
 * price, discount or date. `hubActive` sends readers to the seasonal hub; otherwise the
 * price tracker (the site's sale list) is the target. Returns null when it does not apply.
 *
 * Why only some free guides show it (checked against the 2026-12-24 build of the 36 `best-free-*` / `free-*` guides):
 * - it is the fallback of the price box, never shown beside it: a guide with a confirmed fresh PB price gets the box (15 guides);
 * - it needs a guide-format article with at least one resolved pick (a guide with no product in the price/free data, e.g. a list of sample-pack
 *   sites or free DAWs, has nothing to point from, so it gets none);
 * - the legacy-format `best-free-piano-vst` has no picks and gets none.
 * Numbered pick markers (`pick:1. Vital`) used to resolve to nothing, which hid it on best-free-vst-plugins-2026 and best-free-drum-plugins (fixed in resolvePick).
 */
/** True when the article is about free plugins (slug `best-free-*` / `free-*`), the only kind the "paid plugins too" pointer reads naturally on. */
export function isFreeTopicSlug(slug) {
  return /^(?:best-)?free-/.test(String(slug ?? ''));
}

export function salesHint({ slug, picks, box, traffic = false, hubActive = false, hubPath = '/new-year-sale/', fallbackPath = '/plugin-prices/' }) {
  if (traffic || box || !isFreeTopicSlug(slug) || !Array.isArray(picks) || picks.length === 0) return null;
  return hubActive
    ? { href: hubPath, text: 'Looking for paid plugins too? See the New Year sales confirmed live today.', kind: 'hub' }
    : { href: fallbackPath, text: 'Looking for paid plugins too? See which ones are on sale now.', kind: 'tracker' };
}
