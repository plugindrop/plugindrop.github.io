import { currentPriceOf, latestPriceRow, regularPriceOf } from './priceUtils.ts';

const MAX_AGE_MS = 45 * 86400000;

export function bundleRows(defs, catalog, statusOf, now) {
  return defs.flatMap(def => {
    const entry = catalog.bundles?.[def.catalogKey];
    const status = statusOf(def.catalogKey);
    if (!entry?.pb_url || !Array.isArray(entry.history) || status === 'link_broken') return [];

    const latest = latestPriceRow(entry);
    const age = now - Date.parse(latest?.date);
    if (!Number.isFinite(age) || age < 0 || age > MAX_AGE_MS || (latest.cur && latest.cur !== 'USD')) return [];

    const regularPrice = regularPriceOf(entry);
    // `until` is the last day of the sale; after it the sale price is history.
    const expired = latest.sale != null && !!latest.until && latest.until.slice(0, 10) < new Date(now).toISOString().slice(0, 10);
    const ended = status === 'ended' || expired;
    const current = ended ? regularPrice : currentPriceOf(entry);
    if (!Number.isFinite(current) || current <= 0) return [];

    const salePrice = regularPrice != null && current < regularPrice ? current : null;
    return [{ ...def, regularPrice, salePrice, effectivePrice: current, pbUrl: entry.pb_url, observedOn: latest.date, ended }];
  });
}
