import priceData from '../data/price_history.json';
import { inferCategory } from './categoryInference.mjs';
import { dealScoreNumeric, isSearchUrl, latestPriceRow, sparklinePoints } from './priceUtils';
import { isPricePageIndexable, slugifyProduct } from './indexPolicy.mjs';
import { listPriceTrust, healthOf, isDealRemoved } from './dealTrust.mjs';
import { healthStatuses as health } from './dealHealthStore.ts';
import { discountFloor } from './dealDisplay.mjs';
import dealCopy from '../data/deal_copy.json';
import productContent from '../data/product_content.json';
import { taglineForProduct } from './dealCopy.mjs';
import { detectBrand } from './brands.mjs';
import { kindFor } from './cardSupport.mjs';
import { trackerSection, productLine } from './trackerCard.mjs';

// deal_health.json (missing or older than 48h -> ignored) comes from the shared store.

interface HistoryEntry {
  date: string;
  regular: number | null;
  sale: number | null;
  source: string;
  reg_src?: string;
  until?: string;
}

interface BundleData {
  pb_url: string;
  typical_regular: number | null;
  typical_sale: number | null;
  all_time_low: number | null;
  notes?: string;
  category?: string;
  history: HistoryEntry[];
  image?: string;
}

interface PriceData {
  last_updated: string;
  bundles: Record<string, BundleData>;
  plugins?: Record<string, BundleData>;
}

const data = priceData as PriceData;
export const { last_updated, bundles } = data;
const plugins = data.plugins ?? {};

function pctOff(sale: number | null, regular: number | null): number {
  if (sale === null || regular === null || regular <= 0 || sale >= regular) return 0;
  return discountFloor(regular, sale);
}

export const CATEGORIES = [
  'All', 'Synth', 'EQ', 'Compressor', 'Reverb', 'Saturation', 'Mastering',
  'Limiter', 'Instrument', 'Drums', 'Vocal', 'Bundle', 'Effects', 'Utility',
];

// Same brand-detection rules as /brands/index.astro. Keep this list in sync so
// the tracker facets never disagree with the site's canonical brand pages.
const BRAND_ALIASES: Array<{ canonical: string; prefixes: string[] }> = [
  { canonical: 'FabFilter', prefixes: ['FabFilter'] },
  { canonical: 'u-he', prefixes: ['u-he'] },
  { canonical: 'Native Instruments', prefixes: ['Native Instruments', 'NI Komplete'] },
  { canonical: 'Arturia', prefixes: ['Arturia'] },
  { canonical: 'iZotope', prefixes: ['iZotope'] },
  { canonical: 'Waves', prefixes: ['Waves'] },
  { canonical: 'Soundtoys', prefixes: ['Soundtoys'] },
  { canonical: 'Softube', prefixes: ['Softube'] },
  { canonical: 'Plugin Alliance', prefixes: ['Plugin Alliance'] },
  { canonical: 'Universal Audio', prefixes: ['UAD', 'Universal Audio'] },
  { canonical: 'Spitfire Audio', prefixes: ['Spitfire Audio', 'Spitfire'] },
  { canonical: 'Output', prefixes: ['Output'] },
  { canonical: 'Baby Audio', prefixes: ['Baby Audio'] },
  { canonical: 'Cherry Audio', prefixes: ['Cherry Audio'] },
  { canonical: 'Kilohearts', prefixes: ['Kilohearts'] },
  { canonical: 'Xfer', prefixes: ['Xfer'] },
  { canonical: 'Spectrasonics', prefixes: ['Spectrasonics'] },
  { canonical: 'UVI', prefixes: ['UVI'] },
  { canonical: 'Toontrack', prefixes: ['Toontrack'] },
  { canonical: 'XLN Audio', prefixes: ['XLN Audio'] },
  { canonical: 'Slate Digital', prefixes: ['Slate Digital'] },
  { canonical: 'Valhalla', prefixes: ['Valhalla'] },
  { canonical: 'Eventide', prefixes: ['Eventide'] },
  { canonical: 'Sonnox', prefixes: ['Sonnox'] },
  { canonical: 'Cableguys', prefixes: ['Cableguys'] },
  { canonical: 'Newfangled Audio', prefixes: ['Newfangled Audio', 'Newfangled'] },
  { canonical: 'GForce', prefixes: ['GForce'] },
  { canonical: 'Sonible', prefixes: ['Sonible'] },
  { canonical: 'oeksound', prefixes: ['oeksound'] },
  { canonical: 'Wavesfactory', prefixes: ['Wavesfactory'] },
  { canonical: 'Klanghelm', prefixes: ['Klanghelm'] },
  { canonical: 'AudioThing', prefixes: ['AudioThing'] },
  { canonical: 'Denise Audio', prefixes: ['Denise Audio'] },
  { canonical: 'Minimal Audio', prefixes: ['Minimal Audio'] },
  { canonical: 'Excite Audio', prefixes: ['Excite Audio'] },
  { canonical: 'Heavyocity', prefixes: ['Heavyocity'] },
  { canonical: 'ProjectSAM', prefixes: ['ProjectSAM'] },
  { canonical: 'EastWest', prefixes: ['EastWest'] },
  { canonical: 'Vengeance', prefixes: ['Vengeance Sound', 'Vengeance'] },
  { canonical: 'reFX', prefixes: ['reFX'] },
  { canonical: 'Reveal Sound', prefixes: ['Reveal Sound'] },
  { canonical: 'KV331', prefixes: ['KV331 Audio', 'KV331'] },
  { canonical: 'LennarDigital', prefixes: ['LennarDigital'] },
  { canonical: 'Celemony', prefixes: ['Celemony'] },
  { canonical: 'Antares', prefixes: ['Antares'] },
  { canonical: 'Relab', prefixes: ['Relab Development', 'Relab'] },
  { canonical: 'LiquidSonics', prefixes: ['LiquidSonics'] },
  { canonical: 'DMG Audio', prefixes: ['DMG Audio'] },
  { canonical: 'GetGood Drums', prefixes: ['GetGood Drums'] },
];

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const brandPrefixes = BRAND_ALIASES
  .flatMap(({ canonical, prefixes }) => prefixes.map((prefix) => ({ prefix, canonical })))
  .sort((a, b) => b.prefix.length - a.prefix.length);

function detectDeveloper(name: string, notes: string | undefined): string | null {
  for (const { prefix, canonical } of brandPrefixes) {
    if (name === prefix || name.startsWith(`${prefix} `)) return canonical;
  }
  if (notes) {
    for (const { prefix, canonical } of brandPrefixes) {
      if (new RegExp(`\\b${escapeRegExp(prefix)}\\b`).test(notes)) return canonical;
    }
  }
  return null;
}


// Finds the date a bundle's recorded all_time_low actually happened, when it
// matches a logged history entry. Returns null rather than guessing.
function findLowestDate(bundle: BundleData): string | null {
  if (bundle.all_time_low === null) return null;
  const match = bundle.history.find((h) => (h.sale ?? h.regular) === bundle.all_time_low);
  return match ? match.date : null;
}

interface Row {
  name: string;
  slug: string;
  section: string;
  category: string;
  developer: string | null;
  bundle: BundleData;
  current: number | null;
  regular: number | null;
  currentIsSale: boolean;
  off: number;
  trust: string;
  health: string | null;
  removed: boolean;
  dealScore: ReturnType<typeof dealScoreNumeric>;
  pts: string | null;
  lowestDate: string | null;
  searchText: string;
  ends: string | null;
  line: string | null;
}

function buildRow(name: string, bundle: BundleData, isBundleSection: boolean): Row {
  const latest = latestPriceRow(bundle);
  const regular = (latest?.reg_src === 'typical' ? bundle.typical_regular : latest?.regular) ?? null;
  const status = healthOf(health, name);
  const removed = isDealRemoved(status); // sale over or store link dead: show the regular price only
  const sale = removed ? null : (latest?.sale ?? null);
  const trust = listPriceTrust(bundle, regular ?? 0);
  const developer = detectDeveloper(name, bundle.notes) ?? detectBrand(name, bundle.notes);
  const category = bundle.category ?? inferCategory(name, bundle.notes, bundle.pb_url, isBundleSection);
  const section = trackerSection({ inBundleMap: isBundleSection, category, kindId: kindFor({ pbUrl: bundle.pb_url, category })?.id });
  return {
    name,
    slug: slugifyProduct(name),
    section,
    category,
    line: productLine({ section, tagline: taglineForProduct(name, dealCopy), content: (productContent as Record<string, any>)[name], pbUrl: bundle.pb_url, category, health: status }),
    developer,
    bundle,
    current: sale ?? regular,
    regular,
    currentIsSale: sale !== null,
    off: trust === 'ok' ? pctOff(sale, regular) : 0, // a big % only for a list price we can back up
    trust,
    health: status,
    removed,
    dealScore: dealScoreNumeric(bundle),
    pts: sparklinePoints(bundle.history),
    lowestDate: findLowestDate(bundle),
    searchText: `${name} ${developer ?? ''} ${bundle.notes ?? ''}`.toLowerCase(),
    ends: removed ? null : [...bundle.history].reverse().find((h) => h.until && h.until >= last_updated)?.until ?? null,
  };
}

const pluginRows = Object.entries(plugins)
  .filter(([, b]) => !isSearchUrl(b.pb_url) && isPricePageIndexable(b))
  .map(([name, b]) => buildRow(name, b, false))
  .sort((a, b) => b.off - a.off);

const bundleRows = Object.entries(bundles)
  .filter(([, b]) => !isSearchUrl(b.pb_url) && isPricePageIndexable(b))
  .map(([name, b]) => buildRow(name, b, true))
  .sort((a, b) => b.off - a.off);

export const allRows = [...pluginRows, ...bundleRows]
  .sort((a, b) => b.off - a.off)
  .map((row, id) => ({ ...row, id }));
export const totalTracked = allRows.length;
export const categoryCounts = new Map<string, number>();
const developerCounts = new Map<string, number>();
for (const row of allRows) {
  categoryCounts.set(row.category, (categoryCounts.get(row.category) ?? 0) + 1);
  if (row.developer) developerCounts.set(row.developer, (developerCounts.get(row.developer) ?? 0) + 1);
}
export const developers = [...developerCounts.entries()]
  .filter(([, count]) => count >= 2)
  .map(([name, count]) => ({ name, count }))
  .sort((a, b) => a.name.localeCompare(b.name));
export const onSaleCount = allRows.filter(
  (r) => r.currentIsSale && r.bundle.typical_regular !== null && r.current !== null && r.current < r.bundle.typical_regular
).length;

export const PAGE_SIZE = 36;
export const pageCount = Math.max(1, Math.ceil(totalTracked / PAGE_SIZE));

export function trackerPagePath(page: number): string {
  return page === 1 ? '/plugin-prices/' : `/plugin-prices/page/${page}/`;
}
