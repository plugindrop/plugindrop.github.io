/**
 * Shared price-data helpers used across the price-tracker surfaces
 * (PriceTracker.astro, TopDeals.astro, plugin-prices.astro,
 * plugin-prices/[slug].astro, brands/[brand].astro).
 */
import { latestTrackerRow, lowestSeen } from './priceBasis.mjs';
import { discountFloor } from './dealDisplay.mjs';

export const AFF = "a_aid=69cb95abe1763";

export interface HistoryEntry {
  date: string;
  regular: number | null;
  sale: number | null;
  source: string;
  reg_src?: string;
}

export interface PriceEntry {
  pb_url: string;
  typical_regular: number | null;
  typical_sale: number | null;
  all_time_low: number | null;
  notes?: string;
  category?: string;
  image?: string;
  history: HistoryEntry[];
}

/** True when a Plugin Boutique URL points to search results, not a product page. */
export function isSearchUrl(pb_url: string): boolean {
  try {
    const url = new URL(pb_url, 'https://www.pluginboutique.com');
    return ['pluginboutique.com', 'www.pluginboutique.com'].includes(url.hostname) && url.pathname.replace(/\/$/, '') === '/search' && url.searchParams.has('q');
  } catch { return false; }
}

// Slug used for per-product pages: /plugin-prices/{slug}/
// Mirrors the slugify() in plugin-prices.astro / plugin-prices/[slug].astro exactly.
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function formatPrice(val: number | null | undefined): string {
  if (val === null || val === undefined) return '—';
  return `$${Number.isInteger(val) ? val : val.toFixed(2).replace(/\.00$/, '')}`;
}

// Affiliate link builder. price_history.json sometimes stores a full PB
// product-page URL instead of a relative path; those still need the
// affiliate id appended (previously passed through untouched, losing
// commission on 19 tracked products). Non-PB full URLs pass through as-is.
export function pbLink(path: string, extraParams = '', ctx?: { medium?: string; campaign?: string; data1?: string; placement?: string }): string {
  if (!path) return '#';
  let url: URL;
  try { url = new URL(path, 'https://www.pluginboutique.com'); } catch { return path; }
  if (!/(^|\.)pluginboutique\.com$/i.test(url.hostname)) return path;
  const aid = url.searchParams.get('a_aid');
  if (aid && aid !== AFF.slice('a_aid='.length)) return path;
  const extra = new URLSearchParams(extraParams);
  let chan = url.searchParams.get('chan') ?? extra.get('chan');
  if (!chan) {
    if (import.meta.env?.DEV) throw new Error(`pbLink: missing chan for ${path}`);
    console.warn(`pbLink: missing chan for ${path}; using art`);
    chan = 'art';
  }
  const medium = ctx?.medium ?? ({ trk: 'tracker', home: 'homepage', art: 'article', rail: 'rail' } as Record<string, string>)[chan] ?? 'tracker';
  const campaign = ctx?.campaign ?? ctx?.data1 ?? 'site';
  const values = new URLSearchParams();
  values.set('a_aid', AFF.slice('a_aid='.length));
  values.set('utm_source', 'plugindrop');
  values.set('utm_medium', medium);
  values.set('utm_campaign', campaign);
  values.set('chan', chan);
  values.set('data1', ctx?.data1 ?? url.searchParams.get('utm_campaign') ?? extra.get('utm_campaign') ?? campaign);
  values.set('data2', ctx?.placement ?? 'body');
  // Existing URL keys win, then the second argument, then inferred defaults.
  for (const [key, value] of extra) if (!url.searchParams.has(key)) url.searchParams.set(key, value);
  for (const [key, value] of values) if (!url.searchParams.has(key)) url.searchParams.set(key, value);
  // An explicit data1 from the caller (the article / placement slug) beats a stale one stored in the source URL.
  if (ctx?.data1) url.searchParams.set('data1', ctx.data1);
  return url.toString();
}

// "Current" price for an entry: the most recent tracked snapshot (sale price
// if one was recorded, else regular), falling back to the typical sale/regular
// figures only when there's no history at all yet. Mirrors the convention
// already used by plugin-prices.astro (row.current = sale ?? regular).
export function latestPriceRow(entry: PriceEntry): HistoryEntry | undefined {
  return entry.history.reduce<HistoryEntry | undefined>(
    (latest, row) => !latest || (row.date ?? '') >= (latest.date ?? '') ? row : latest,
    undefined,
  );
}

export function currentPriceOf(entry: PriceEntry): number | null {
  const latest = latestPriceRow(entry);
  const latestVal = latest ? (latest.sale ?? (latest.reg_src === 'typical' ? entry.typical_regular : latest.regular)) : null;
  return latestVal ?? entry.typical_sale ?? entry.typical_regular ?? null;
}

// "Regular" price paired with currentPriceOf — same latest-snapshot-first logic.
export function regularPriceOf(entry: PriceEntry): number | null {
  const latest = latestPriceRow(entry);
  return (latest?.reg_src === 'typical' ? entry.typical_regular : latest?.regular) ?? entry.typical_regular ?? null;
}

// A "live" drop must be a RECENT scraped observation (auto_check within
// maxAgeDays). Without this gate, stale months-old observations surfaced as
// "Live Price Drops" (2026-07-12 incident: FabFilter Total Bundle showed a
// May price that no longer existed on the store page).
export function liveDropOf(
  entry: PriceEntry,
  maxAgeDays = 7,
): { current: number; regular: number } | null {
  const obs = [...entry.history]
    .filter((h) => h.source === 'auto_check' && (h.sale ?? h.regular) !== null)
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const latest = obs.at(-1);
  if (!latest) return null;
  const ageMs = Date.now() - new Date(`${latest.date}T00:00:00Z`).getTime();
  if (!(ageMs >= 0) || ageMs > maxAgeDays * 86400000) return null;
  const current = latest.sale ?? latest.regular;
  const regular = latest.regular ?? entry.typical_regular;
  if (current === null || regular === null || current >= regular) return null;
  return { current, regular };
}

// Latest date we actually scraped this entry (source === 'auto_check'), for
// provenance display ("checked Jul 12"). Not gated by freshness — unlike
// liveDropOf, this isn't claiming a live discount, just when we last looked.
// Returns null when we've never auto-checked this entry.
export function latestCheckedDate(entry: PriceEntry): Date | null {
  const obs = entry.history
    .filter((h) => h.source === 'auto_check')
    .sort((a, b) => (a.date < b.date ? -1 : 1));
  const latest = obs.at(-1);
  return latest ? new Date(`${latest.date}T00:00:00Z`) : null;
}

// Formats a provenance date as "Jul 12" (no year — always recent/current year
// in context, matches the short-date convention used elsewhere on the site).
export function formatCheckedDate(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function pctOff(current: number | null, regular: number | null): number {
  if (current === null || regular === null || regular <= 0 || current >= regular) return 0;
  return discountFloor(regular, current);
}

// Builds an SVG polyline points-string from an entry's history (sale price
// when available, otherwise regular price). Returns null when there isn't
// enough data to draw an honest trend line — callers should show "—" instead.
export function sparklinePoints(history: HistoryEntry[]): string | null {
  const vals = history.map((h) => h.sale ?? h.regular).filter((v): v is number => v !== null);
  if (vals.length < 2) return null;

  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const range = max - min || 1;
  const w = 100;
  const h = 28;
  const pad = 3;
  const step = (w - pad * 2) / (vals.length - 1);

  return vals
    .map((v, i) => {
      const x = pad + i * step;
      const y = pad + (h - pad * 2) * (1 - (v - min) / range);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}

export interface DealScoreResult {
  label: string;
  cls: string;
}

/**
 * Honest deal-score badge derived only from tracked data:
 *  - "At its lowest"     — at/near the lowest price we've ever tracked (best)
 *  - "Great deal"        — at or below this product's typical sale price
 *  - "On sale"           — below regular, but not yet at its typical sale depth
 *  - "Rarely discounts"  — no typical sale on record, or its "sale" barely
 *                          moves the needle (<5% off regular) — don't wait for one
 *  - "Wait for a sale"   — sitting at regular price, but it does discount sometimes
 *  - "No data"           — nothing to price at all
 */
export function dealScore(
  current: number | null,
  typicalRegular: number | null,
  typicalSale: number | null,
  allTimeLow: number | null,
): DealScoreResult {
  if (current === null) return { label: 'No data', cls: 'ds-unknown' };

  if (allTimeLow !== null && current <= allTimeLow * 1.02) {
    return { label: 'At its lowest', cls: 'ds-lowest' };
  }
  if (typicalSale !== null && current <= typicalSale) {
    return { label: 'Great deal', cls: 'ds-great' };
  }
  if (typicalRegular !== null && current < typicalRegular) {
    return { label: 'On sale', cls: 'ds-sale' };
  }
  if (typicalSale === null || (typicalRegular !== null && typicalSale >= typicalRegular * 0.95)) {
    return { label: 'Rarely discounts', cls: 'ds-rare' };
  }
  return { label: 'Wait for a sale', cls: 'ds-wait' };
}

export function dealScoreNumeric(entry: PriceEntry): { score: number; verdict: 'good' | 'ok' | 'bad' | 'none' } {
  const latest = latestTrackerRow(entry);
  const current = latest ? (latest.sale ?? latest.regular) : null;
  const hi = latest?.regular ?? entry.typical_regular;
  const atl = lowestSeen(entry)?.price ?? null;

  if (atl !== null && hi !== null && atl >= hi * 0.98) {
    return { score: 0, verdict: 'none' };
  }

  if (current === null || hi === null || atl === null) {
    return { score: 0, verdict: 'none' };
  }

  const score = hi <= atl
    ? (current <= atl ? 100 : 0)
    : Math.round(100 * Math.min(1, Math.max(0, (hi - current) / (hi - atl))));
  const verdict = score >= 70 ? 'good' : score >= 40 ? 'ok' : 'bad';

  return { score, verdict };
}
