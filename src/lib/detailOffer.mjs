import { badgeFor, discountFloor } from './dealDisplay.mjs';

// What a price detail page may say about the current offer (hero, sticky bar, JSON-LD, meta). Pure; no I/O.
//   buy          live, verified or recorded price; % and strike only for a trusted list price
//   check        store price differs from our history: no price, no %, button reads "Check current price"
//   ended        sale is over: no sale/buy prompt; the regular price is shown when known with one small secondary "View at regular price" link
//   unavailable  store link is dead: no buy button, no price
export function detailOfferModel({ trust, status = null, mismatch = false, verifiedLive = false, onSale = false, current = null, regular = null, healthRecord = null, searchOnly = false, fresh = false }) {
  const ctaLabel = searchOnly ? 'Find current price' : 'Check current price';
  const none = { price: null, strike: null, pct: 0, note: '', offerAssertable: false };
  if (status === 'link_broken') return { ...none, state: 'unavailable', ctaLabel: null, statusLabel: 'Offer unavailable' };
  if (status === 'ended') {
    const storePrice = Number(healthRecord?.pb_price);
    return { ...none, state: 'ended', ctaLabel: null, statusLabel: 'Sale ended', price: storePrice > 0 ? storePrice : null };
  }
  if (mismatch) return { ...none, state: 'check', ctaLabel, statusLabel: '' };
  const hasPrice = Number.isFinite(Number(current)) && current !== null && current > 0;
  const price = hasPrice ? current : null;
  const claim = verifiedLive && onSale && price !== null && regular > price;
  const pct = claim && trust === 'ok' ? discountFloor(regular, price) : 0;
  const note = claim && trust !== 'ok' ? badgeFor({ trust, regular, current: price }).text : '';
  // The latest check (verified, or recent enough) found it below list price: say so, with the list price.
  const sale = (verifiedLive || fresh) && onSale && status !== 'unverified' && price !== null && regular > price
    ? { list: regular, usually: trust === 'always_on_sale' } : null;
  return { state: 'buy', ctaLabel, sale, statusLabel: '', price, strike: pct > 0 ? regular : null, pct, note, offerAssertable: price !== null && claim && trust === 'ok' };
}
