// Pure display helpers for deal cards and the home hero. No imports: the same file runs at build time and in the browser.

const cents = (n) => Math.round(Number(n) * 100);

// Percent off, floored like Plugin Boutique does (a 79.6% saving is shown as 79%). Integer cents avoid 28.999999 float errors.
export function discountFloor(regular, current) {
  if (!Number.isFinite(Number(regular)) || !Number.isFinite(Number(current))) return 0;
  const r = cents(regular), c = cents(current);
  if (r <= 0 || c < 0 || c >= r) return 0;
  return Math.min(99, Math.floor(((r - c) * 100) / r + 1e-9));
}

const DAY = 86400000;
const ISO = /^\d{4}-\d{2}-\d{2}$/;

// Whole calendar days from `todayIso` to `untilIso` (0 = last day, negative = already ended). null when a date is missing/invalid.
export function daysLeft(untilIso, todayIso) {
  if (!ISO.test(untilIso ?? '') || !ISO.test(todayIso ?? '')) return null;
  return Math.round((Date.parse(`${untilIso}T00:00:00Z`) - Date.parse(`${todayIso}T00:00:00Z`)) / DAY);
}

export function daysLeftLabel(days) {
  if (days == null) return '';
  if (days < 0) return 'Ended';
  if (days === 0) return 'Ends today';
  return days === 1 ? '1 day left' : `${days} days left`;
}

// UTC calendar date. Sale ends are dates with no time and the backend (deal_health, article boxes, video block) all judge them in UTC, so the browser must too.
export function utcIsoDate(d = new Date()) {
  return d.toISOString().slice(0, 10);
}

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[?::1\]?|[^/]+\.localhost)$/;

// "Today" for end checks in the browser. `?now=YYYY-MM-DD` (date-shift testing) is honoured on local hosts only; on the live site it is ignored.
export function resolveToday({ search = '', hostname = '', date = new Date() } = {}) {
  const asked = new URLSearchParams(search).get('now');
  return ISO.test(asked ?? '') && LOCAL_HOST.test(hostname) ? asked : utcIsoDate(date);
}

export function shortDate(iso) {
  return ISO.test(iso ?? '') ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : '';
}

// 24.99 -> { whole: '$24', cents: '99' }; 39 -> { whole: '$39', cents: '' }
export function priceParts(n) {
  if (!Number.isFinite(Number(n))) return { whole: '', cents: '' };
  const c = cents(n);
  const whole = Math.floor(c / 100), rest = c % 100;
  return { whole: `$${whole.toLocaleString('en-US')}`, cents: rest ? String(rest).padStart(2, '0') : '' };
}

export const money = (n) => { const p = priceParts(n); return p.cents ? `${p.whole}.${p.cents}` : p.whole; };

// What the price plate may claim. A big percentage only appears for a list price we could back up.
//   ok             -> { kind: 'pct', pct }
//   unverified     -> { kind: 'list', text: 'List $149' }     (no percentage, list price only)
//   always_on_sale -> { kind: 'usually', text: 'Usually on sale' }
export function badgeFor({ trust, regular, current }) {
  if (trust === 'ok') {
    const pct = discountFloor(regular, current);
    if (pct > 0) return { kind: 'pct', pct, text: `-${pct}%` };
    return { kind: 'none', text: '' };
  }
  if (trust === 'always_on_sale') return { kind: 'usually', text: 'Usually on sale' };
  return Number.isFinite(Number(regular)) && regular > current ? { kind: 'list', text: `List ${money(regular)}` } : { kind: 'none', text: '' };
}

const LOW_TYPES = new Set(['new-low', 'matches-low']);
// The hero shows the large picture when there is one, so judge its shape; a picture with big black areas (letterbox bars) looks broken on the stage.
const aspectOk = (img) => { const w = img?.largeW ?? img?.w, h = img?.largeH ?? img?.h; return w > 0 && h > 0 && w / h >= 0.75 && w / h <= 1.33; };
const darkPenalty = (img) => (img?.darkFrac > 0.1 ? 150 : 0);

// A deal may headline the page only when its list price is backed up, the sale is still running and the store link works.
export function heroEligible(card, todayIso) {
  if (!card || card.trust !== 'ok' || card.aboveUsual) return false;
  if (card.health === 'ended' || card.health === 'link_broken') return false;
  if (!card.image?.src || card.image.kind === 'typographic') return false;
  if (!(card.current > 0) || !(card.off > 0)) return false;
  if (card.until && daysLeft(card.until, todayIso) < 0) return false;
  return true;
}

// Ordered hero candidates: square-ish pictures first (they fill the stage), then by discount, with a bonus for a recorded low.
export function pickHeroes(cards, { todayIso, limit = 3 } = {}) {
  return cards
    .filter(c => heroEligible(c, todayIso))
    .map((card, index) => ({ card, index, score: (aspectOk(card.image) ? 100 : 0) - darkPenalty(card.image) + card.off + (LOW_TYPES.has(card.rarity?.type) ? 10 : 0) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, limit)
    .map(x => x.card);
}

// A "new low" / "matches low" claim only holds while the price shown sits on the right side of the earlier sale it is measured against.
export function rarityHolds(rarity, current, tol = 0.011) {
  if (!rarity || !['new-low', 'matches-low'].includes(rarity.type)) return true;
  const low = rarity.ref?.low;
  if (!Number.isFinite(low) || !Number.isFinite(current)) return true;
  return rarity.type === 'new-low' ? current < low - 0.01 : Math.abs(current - low) <= tol;
}

// One honest line under the price. Never a claim the data cannot back.
export function evidenceLine(card) {
  if (card.aboveUsual && card.chips?.[0]) return card.chips[0];
  if (card.trust === 'always_on_sale') return card.saleShare ? `On sale in ${Math.round(card.saleShare * 100)}% of our checks` : ''; // the price plate already says Usually on sale
  if (card.trust !== 'ok') return 'No full-price history yet';
  if (LOW_TYPES.has(card.rarity?.type)) {
    // Name the earlier sale it is measured against (amount and month) so no two products carry the same sentence by default.
    const ref = card.rarity.ref;
    if (!rarityHolds(card.rarity, card.current)) return card.until ? `Ends ${shortDate(card.until)}` : '';
    if (ref && Number.isFinite(ref.low) && ref.month) return card.rarity.type === 'new-low' ? `Below its ${money(ref.low)} low of ${ref.month}` : `Same as its ${money(ref.low)} low of ${ref.month}`;
    return card.rarity.type === 'new-low' ? "Lowest price we've recorded" : "Matches our lowest recorded price";
  }
  if (card.rarity?.type === 'first-sale') return card.rarity.text;
  if (card.rarity?.type === 'deeper-than-usual') return 'Deeper than its usual sale';
  return card.until ? `Ends ${shortDate(card.until)}` : '';
}

// A price note only helps when it tells cards apart: past `max` repeats of the same sentence on one page the later cards go without it (the badge and price plate still state the deal).
// Same rule for the kind sentence (only when it is the generic dictionary line, never a product's own tagline; the kind chip stays) and for the "Usually on sale" tag.
// Call it on the final display order.
export function capRepeatedNotes(cards, max = 2) {
  const seen = new Map();
  const count = (k) => { const n = (seen.get(k) ?? 0) + 1; seen.set(k, n); return n; };
  return cards.map((card) => {
    let out = card;
    if (card.evidence && count(`e:${card.evidence}`) > max) out = { ...out, evidence: '' };
    if (card.support?.source === 'kind' && card.support.text && count(`k:${card.support.text}`) > max) out = { ...out, support: { ...card.support, text: null } };
    if (card.trust && card.trust !== 'ok' && count('u') > max) out = { ...out, usuallyTag: false };
    return out;
  });
}

// Same cap across several card groups shown on one page (e.g. two picks per brand): groups keep their shape, the cap runs over them in page order.
export function capGroupedNotes(groups, max = 2) {
  const capped = capRepeatedNotes(groups.flat(), max);
  let i = 0;
  return groups.map(g => g.map(() => capped[i++]));
}

// Detail line for the hero: the recorded low (if any), the regular price and how many full-price checks back it.
export function heroEvidence(card) {
  const lead = LOW_TYPES.has(card.rarity?.type) ? evidenceLine(card) : '';
  const n = card.fullPriceChecks ?? 0;
  const backed = card.observedRegular && n >= 3 ? `regular price ${money(card.observedRegular)} (${n} full-price checks)` : '';
  if (lead && backed) return `${lead} \u00b7 ${backed}`;
  if (lead) return lead;
  if (backed) return backed.charAt(0).toUpperCase() + backed.slice(1);
  return card.regular > card.current ? `${card.off}% under the ${money(card.regular)} list price` : '';
}
