import { getCollection } from 'astro:content';
import priceData from '../../data/price_history.json';
import videos from '../../data/product_videos.json';
import copy from '../../data/deal_copy.json';
import facts from '../../data/plugin_facts.json';
import { buildDealPool, toCardModel } from '../../lib/homeDeals.mjs';
import { buildEmailDealSignals } from '../../lib/emailDealSignals.mjs';
import { isDealRemoved } from '../../lib/dealTrust.mjs';
import { healthStatuses as health, priceUnconfirmed } from '../../lib/dealHealthStore.ts';

export async function GET() {
  const now = Date.now();
  const entries = { ...priceData.bundles, ...priceData.plugins };
  const posts = (await getCollection('blog')).filter(p => !p.data.draft && p.data.pubDate.valueOf() <= now);
  const pool = buildDealPool(entries, posts, now);
  const models = pool.map(deal => toCardModel(deal, { entries, priceData, now, videos, copy, facts, source: 'home', health }));
  return new Response(JSON.stringify(buildEmailDealSignals(pool, models, priceData, new Date(now).toISOString(), { exclude: card => isDealRemoved(card.health) || priceUnconfirmed.has(card.key) })), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
