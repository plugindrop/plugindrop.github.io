import { discountFloor } from './dealDisplay.mjs';
// What to show next to a product video so a viewer can act on it. Pure; no I/O.
// Prices are shown as a live deal only when the latest check verified it; otherwise they are labelled "recorded".
export function sale_until(latestAutoCheckUntil, now) {
  return /^\d{4}-\d{2}-\d{2}$/.test(latestAutoCheckUntil ?? '') && Date.parse(`${latestAutoCheckUntil}T23:59:59Z`) >= now ? latestAutoCheckUntil : null;
}

export function videoBuyModel({ current, regular, onSale, verifiedLive, until = null, lastCheck = null, searchOnly = false, priceUnconfirmed = false }) {
  // Store price differs from our history: no price, discount or end date is asserted; the button stays.
  if (priceUnconfirmed) return { mode: 'recorded', current: null, regular: null, off: 0, until: null, asOf: null, ctaLabel: searchOnly ? 'Find current price' : 'Check current price' };
  const live = Boolean(verifiedLive);
  const off = live && onSale && regular > 0 && current !== null && current < regular ? discountFloor(regular, current) : 0;
  return {
    mode: live ? 'live' : 'recorded',
    current,
    regular: live && off > 0 ? regular : null,
    off,
    until: live && off > 0 ? until : null,
    asOf: live ? null : lastCheck,
    ctaLabel: searchOnly ? 'Find current price' : 'Check current price',
  };
}
