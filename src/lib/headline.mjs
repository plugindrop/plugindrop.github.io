export function composeHeadline({ brand, product, tagline, off, state, category = 'plugin' }) {
  const base = brand ? `${brand} ${product}` : product;
  // Without a tagline the title would be only company + product: add the product's own category word (never the generic ones).
  const kind = !tagline && category && !/^(plugin|effects?|bundle)$/i.test(category) ? ` ${String(category).toLowerCase()}` : '';
  const name = `${base}${kind}`;
  if (state === 'free') return tagline ? `${tagline}: ${name} is free` : `${name} is free`;
  if (state === 'live' && off > 0) return tagline ? `${tagline}: ${name} is ${off}% off` : `${name} is ${off}% off`;
  return tagline ? `${tagline}: ${name}: price history and last sale` : `${name}: price history and last sale`;
}

export function composeSeoTitle({ brand, product, off, state, until }) {
  const name = `${brand ? `${brand} ` : ''}${product}`;
  if (state === 'free') return `${name}: Free Download`.slice(0, 65);
  if (state !== 'live' || !(off > 0)) {
    const recap = `${name} Sale Recap`;
    const detailed = `${recap}: Last Deal & Current Price`;
    return detailed.length <= 65 ? detailed : recap.length <= 65 ? recap : `Sale Recap: ${name}`.slice(0, 65);
  }
  const date = until ? ` (Ends ${new Date(`${until}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })})` : '';
  return `${name} ${off}% Off${date}`.slice(0, 65);
}

export function composePricePageTitle(name, siteTitle) {
  const full = `${name} Price History & Sale Tracker | ${siteTitle}`;
  if (full.length <= 70) return full;
  const mid = `${name} Price History | ${siteTitle}`;
  return mid.length <= 70 ? mid : `${name} Price History`;
}

const shortDate = (iso) => /^\d{4}-\d{2}-\d{2}$/.test(iso ?? '')
  ? new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }) : null;
const money = (n) => `$${(Math.round(n * 100) / 100).toFixed(2)}`;
const validDeal = ({ price, pct }) => Number.isFinite(price) && price > 0 && Number.isFinite(pct) && pct > 0;

// Title for a price page whose deal is live, verified and trusted (caller decides that). Null when it cannot state price and percent.
export function composeDealPriceTitle({ name, price, pct, until = null }) {
  if (!validDeal({ price, pct })) return null;
  const end = shortDate(until);
  const tries = [
    end && `${name} Sale: ${money(price)} (${pct}% off, ends ${end}) – Price History`,
    `${name} Sale: ${money(price)} (${pct}% off) – Price History`,
    `${name}: ${money(price)} (${pct}% off) – Price History`,
    `${name}: ${money(price)} (${pct}% off)`,
  ].filter(Boolean);
  return tries.find((t) => t.length <= 70) ?? null;
}

export function composeDealPriceDescription({ price, regular = null, pct, until = null, lowPrice = null, lowDate = null, sales = 0, since = null }) {
  if (!validDeal({ price, pct })) return null;
  const end = shortDate(until);
  const was = Number.isFinite(regular) && regular > price ? `was ${money(regular)}, ` : '';
  const parts = [`Now ${money(price)} (${was}${pct}% off)${end ? ` until ${end}` : ''}.`];
  if (Number.isFinite(lowPrice) && lowPrice > 0 && /^\d{4}-\d{2}/.test(lowDate ?? '')) {
    const month = new Date(`${lowDate.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
    const beforeTracking = /^\d{4}-\d{2}-\d{2}$/.test(since ?? '') && lowDate.slice(0, 10) < since;
    parts.push(beforeTracking ? `Lowest on record: ${money(lowPrice)} (${month}, before our tracking).` : `Lowest we've tracked: ${money(lowPrice)} (${month}).`);
  }
  if (sales > 0 && /^\d{4}/.test(since ?? '')) parts.push(`${sales} sale${sales === 1 ? '' : 's'} tracked since ${since.slice(0, 4)}.`);
  return parts.join(' ');
}

export function composeTrackerTitle(count, page, siteTitle) {
  return `VST Plugin Price Tracker: ${count} Plugins, Price History${page > 1 ? ` (Page ${page})` : ''} | ${siteTitle}`;
}
