import { isArticleDealPastWindow } from './articleDeal.mjs';
import { measuredPriceChecks } from './pricePageEvidence.mjs';

export function validLastmod(value, now = new Date()) {
  if (value == null || value === '') return undefined;
  const raw = value instanceof Date ? value.toISOString() : String(value);
  if (!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/.test(raw)) return undefined;
  const time = Date.parse(raw);
  const day = raw.slice(0, 10);
  const parsedDay = Date.parse(`${day}T00:00:00Z`);
  if (!Number.isFinite(time) || time > now.valueOf() || !Number.isFinite(parsedDay)
    || new Date(parsedDay).toISOString().slice(0, 10) !== day) return undefined;
  return raw;
}

export function postLastmod(data, now = new Date()) {
  return validLastmod(data?.updatedDate, now) ?? validLastmod(data?.pubDate, now);
}

export function latestLastmod(posts, now = new Date()) {
  return posts.map((post) => postLastmod(post.data ?? post, now)).filter(Boolean).sort().at(-1);
}

// 実効価格・セール状態・終了日のどれかが変わった最後の観測日。値が同じ観測が続いても進めない。
function lastMeaningfulChange(history, now) {
  if (!Array.isArray(history)) return undefined;
  const byDay = new Map();
  // 自前チェックの行だけを見る（追跡開始前のアーカイブ行は日付の根拠にしない）
  history.flatMap((item) => measuredPriceChecks({ history: [item] })).forEach((row) => {
    const day = validLastmod(row.date, now);
    if (day) byDay.set(day, row);
  });
  let last;
  let prev;
  for (const day of [...byDay.keys()].sort()) {
    const row = byDay.get(day);
    const regular = Number(row.regular ?? NaN);
    const sale = Number(row.sale ?? NaN); // null はセール無し（Number(null) の 0 にしない）
    const onSale = Number.isFinite(sale) && Number.isFinite(regular) && sale < regular;
    const effective = Number.isFinite(sale) ? sale : regular;
    const signature = `${effective}|${onSale}|${onSale ? row.until ?? '' : ''}`;
    if (signature !== prev) last = day;
    prev = signature;
  }
  return last;
}

export function sitemapLastmod(pathname, posts, now = new Date(), { priceData, staticDates = {} } = {}) {
  const slug = pathname.match(/^\/posts\/([^/]+)\/$/)?.[1];
  if (slug) return postLastmod(posts.find((post) => post.id === slug)?.data, now);
  if (pathname === '/' || pathname === '/posts/') return latestLastmod(posts, now);
  const tag = pathname.match(/^\/tags\/([^/]+)\/$/)?.[1];
  if (tag) return latestLastmod(posts.filter((post) => !isArticleDealPastWindow(post.data, now.valueOf()) && (post.data.tags ?? []).some((value) => value.trim().toLowerCase().replace(/\s+/g, '-') === tag)), now);
  const staticName = pathname.match(/^\/(about|contact|editorial-policy|privacy-policy|how-we-track-prices)\/$/)?.[1];
  if (staticName) return validLastmod(staticDates[staticName], now);
  const priceSlug = pathname.match(/^\/plugin-prices\/([^/]+)\/$/)?.[1];
  if (priceSlug) {
    const entries = { ...(priceData?.bundles ?? {}), ...(priceData?.plugins ?? {}) };
    const entry = Object.entries(entries).find(([name]) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') === priceSlug)?.[1];
    return lastMeaningfulChange(entry?.history, now);
  }
  if (/^\/(plugin-prices|best(?:\/[^/]+)?|brands(?:\/[^/]+)?|categories|compare(?:\/[^/]+)?|sale-stats(?:\/[^/]+)?|bundle-comparison|free)\/$/.test(pathname)) {
    return validLastmod(priceData?.last_updated, now);
  }
  return undefined;
}
