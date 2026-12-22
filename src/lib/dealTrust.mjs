// Trust gate for list prices and deal health. Decides when a card may show a big "-80%".
import { ownChecks } from './dealSignals.mjs';

export const TRUST_VALUES = ['ok', 'always_on_sale', 'unverified'];
export const ALWAYS_ON_SALE_MIN_CHECKS = 100;
export const ALWAYS_ON_SALE_MIN_SHARE = 0.9;
export const UNVERIFIED_MAX_CHECKS = 30;
export const INFLATED_LIST_RATIO = 1.1;
// Frontend guard on top of the backend label: 20+ own checks with 80%+ on sale means the list price is a reference, not a price people pay (Waves-style).
export const FRONT_ALWAYS_MIN_CHECKS = 20;
export const FRONT_ALWAYS_MIN_SHARE = 0.8;

const median = (ns) => { const a = [...ns].sort((x, y) => x - y); return a.length ? (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2 : null; };
const isSale = (r) => typeof r.sale === 'number' && (typeof r.regular !== 'number' || r.sale < r.regular - 0.005);
const isFullPrice = (r) => typeof r.regular === 'number' && r.regular > 0 && !isSale(r);

// Our own observations of this product: how many, what share were on sale, and the regular price seen when it was not.
export function trustStats(entry) {
  const rows = ownChecks(entry);
  const full = rows.filter(isFullPrice);
  const sales = rows.filter(isSale);
  return {
    checks: rows.length,
    saleShare: rows.length ? sales.length / rows.length : 0,
    fullPriceChecks: full.length,
    observedRegular: median(full.map(r => r.regular)),
  };
}

// Same rule the backend uses for price_history.json `list_price_trust`; used when that field is missing.
export function fallbackListPriceTrust(entry, regular) {
  const s = trustStats(entry);
  if (s.checks >= ALWAYS_ON_SALE_MIN_CHECKS && s.saleShare >= ALWAYS_ON_SALE_MIN_SHARE) return 'always_on_sale';
  if (s.checks < UNVERIFIED_MAX_CHECKS) return 'unverified';
  // Conservative extra: a list price far above any full price we ever observed is not backed up.
  if (regular > 0 && s.observedRegular && regular > s.observedRegular * INFLATED_LIST_RATIO) return 'unverified';
  return 'ok';
}

export function listPriceTrust(entry, regular) {
  const given = entry?.list_price_trust;
  if (!TRUST_VALUES.includes(given)) return fallbackListPriceTrust(entry, regular);
  if (given === 'ok') {
    const s = trustStats(entry);
    if (s.checks >= FRONT_ALWAYS_MIN_CHECKS && s.saleShare >= FRONT_ALWAYS_MIN_SHARE) return 'always_on_sale';
  }
  return given;
}

// ---- deal_health.json (written by the backend; may be missing) ----
export const HEALTH_VALUES = ['live', 'ended', 'link_broken', 'unverified'];

// Yields [name, value] rows from { name: {status} }, { name: 'ended' }, { items|products|deals|health: ... } or [{ name|key|product, status }].
function* healthRows(json) {
  const stack = [[json, 0]];
  while (stack.length) {
    const [node, depth] = stack.pop();
    if (!node || typeof node !== 'object' || depth > 2) continue;
    if (Array.isArray(node)) { for (const row of node) yield [row?.name ?? row?.key ?? row?.product, row]; continue; }
    for (const wrapper of ['items', 'products', 'deals', 'health', 'entries']) if (node[wrapper] && typeof node[wrapper] === 'object') stack.push([node[wrapper], depth + 1]);
    for (const row of Object.entries(node)) yield row;
  }
}

// A deal_health.json older than this is ignored (the 07:40/19:40 job may have stopped): nothing is excluded or highlighted from stale data.
export const HEALTH_MAX_AGE_MS = 48 * 3600 * 1000;

// json when it is fresh enough to trust, else null. A file with no generated_at (older writers) is still used; an unreadable timestamp is not.
export function usableHealth(json, now = Date.now()) {
  if (!json || typeof json !== 'object') return null;
  if (!('generated_at' in json)) return json;
  const at = Date.parse(json.generated_at);
  return Number.isFinite(at) && now - at <= HEALTH_MAX_AGE_MS ? json : null;
}

export function healthMap(json, now = Date.now()) {
  const map = new Map();
  for (const [name, value] of healthRows(usableHealth(json, now))) {
    const status = typeof value === 'string' ? value : value?.status;
    if (typeof name === 'string' && HEALTH_VALUES.includes(status)) map.set(name, status);
  }
  return map;
}

// name -> full health record ({ status, pb_price, pb_regular, ... }); only for records that carry a valid status.
export function healthRecords(json, now = Date.now()) {
  const map = new Map();
  for (const [name, value] of healthRows(usableHealth(json, now))) {
    if (typeof name === 'string' && value && typeof value === 'object' && HEALTH_VALUES.includes(value.status)) map.set(name, value);
  }
  return map;
}

// The store price differs from (or is missing in) our history: the sale price and end date cannot be stated.
// Backend writes the structured `price_mismatch` flag; the reason-text pattern is only the fallback for files written before it existed.
export const PRICE_MISMATCH_REASON = /differs from history|not yet in history/i;
export const isPriceUnconfirmed = (row) => {
  if (row?.status !== 'unverified') return false;
  if (typeof row.price_mismatch === 'boolean') return row.price_mismatch;
  return typeof row.reason === 'string' && PRICE_MISMATCH_REASON.test(row.reason);
};

// Names whose price must not be asserted anywhere (home, article box, video button). Missing/odd/stale json -> empty set.
export function priceUnconfirmedNames(json, now = Date.now()) {
  const names = new Set();
  for (const [name, value] of healthRows(usableHealth(json, now))) if (typeof name === 'string' && isPriceUnconfirmed(value)) names.add(name);
  return names;
}

export const healthOf = (map, name) => map?.get?.(name) ?? null;
export const isDealRemoved = (status) => status === 'ended' || status === 'link_broken';

// One rule for every list of deal cards: why a product must not be listed as a live deal (null = list it).
//   'removed'        sale ended or the store link is dead
//   'price_mismatch' the store price differs from our history
export function listingBlock(name, { status = null, unconfirmed = null } = {}) {
  if (isDealRemoved(status)) return 'removed';
  if (unconfirmed?.has?.(name)) return 'price_mismatch';
  return null;
}
