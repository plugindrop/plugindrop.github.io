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
