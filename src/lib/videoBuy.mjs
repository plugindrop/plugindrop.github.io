import { discountFloor, badgeFor } from './dealDisplay.mjs';
// What to show next to a product video so a viewer can act on it. Pure; no I/O.
// Prices are shown as a live deal only when the latest check verified it; otherwise they are labelled "recorded".
// A percentage / strike-through appears only for a trusted list price (trust 'ok'); other trusts get a plain note instead.
export function sale_until(latestAutoCheckUntil, now) {
  return /^\d{4}-\d{2}-\d{2}$/.test(latestAutoCheckUntil ?? '') && Date.parse(`${latestAutoCheckUntil}T23:59:59Z`) >= now ? latestAutoCheckUntil : null;
}

export function videoBuyModel({ current, regular, onSale, verifiedLive, until = null, lastCheck = null, searchOnly = false, priceUnconfirmed = false, trust = 'ok', status = null, healthRecord = null }) {
  const ctaLabel = searchOnly ? 'Find current price' : 'Check current price';
  // Dead link / finished sale: no buy button and no sale claims.
  if (status === 'link_broken') return { mode: 'recorded', current: null, regular: null, off: 0, until: null, asOf: null, note: '', ctaLabel: null, statusLabel: 'Offer unavailable' };
  if (status === 'ended') {
    const storePrice = Number(healthRecord?.pb_price);
    return { mode: 'recorded', current: storePrice > 0 ? storePrice : null, regular: null, off: 0, until: null, asOf: null, note: '', ctaLabel: null, statusLabel: 'Sale ended' };
  }
  // Store price differs from our history: no price, discount or end date is asserted; the button stays.
  if (priceUnconfirmed) return { mode: 'recorded', current: null, regular: null, off: 0, until: null, asOf: null, note: '', ctaLabel, statusLabel: '' };
  const live = Boolean(verifiedLive);
  const claim = live && onSale && regular > 0 && current !== null && current < regular;
  const trusted = trust === 'ok';
  const off = claim && trusted ? discountFloor(regular, current) : 0;
  return {
    mode: live ? 'live' : 'recorded',
    current,
    regular: off > 0 ? regular : null,
    off,
    until: live && claim ? until : null,
    asOf: live ? null : lastCheck,
    note: claim && !trusted ? badgeFor({ trust, regular, current }).text : '',
    ctaLabel,
    statusLabel: '',
  };
}
