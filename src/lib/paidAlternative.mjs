/**
 * paidAlternative — one "paid option" row near the top of a free-plugin guide (2026-12-24 CRO:
 * 61% of search landings are free-plugin articles with no path to a paid product).
 *
 * Pure: `now`, `statusOf` and `unconfirmed` are arguments. Gates (a candidate failing any is skipped,
 * the next one is tried, none passing = null and nothing renders):
 *  - deal_health status must be exactly 'live' (ended / link_broken / unverified / missing => skip);
 *  - price must not be flagged "store differs from history" (unconfirmed);
 *  - price comes from selectTopDeals() so the freshness / list_price_trust / discount rules are the
 *    same as the top-of-article price box. Big -% only when that function says so;
 *  - a product already shown in the price box of that article is not repeated.
 */
import { selectTopDeals } from './articleTopDeals.mjs';

export function paidAlternative(slug, map, prices, { now = Date.now(), statusOf = () => null, unconfirmed = null, excludeNames = [] } = {}) {
  const row = map?.[slug];
  if (!row || !Array.isArray(row.candidates)) return null;
  for (const cand of row.candidates) {
    const name = cand?.product;
    if (!name || typeof cand.reason !== 'string' || !cand.reason.trim() || excludeNames.includes(name)) continue;
    if (statusOf(name) !== 'live') continue;
    const entry = prices?.plugins?.[name] ?? prices?.bundles?.[name];
    if (!entry) continue;
    const [deal] = selectTopDeals([{ name, entry }], now, { limit: 1, unconfirmed });
    if (!deal) continue;
    return { slug, name, reason: cand.reason.trim(), freeReference: row.free_reference ?? null, deal };
  }
  return null;
}
