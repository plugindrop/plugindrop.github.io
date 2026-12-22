import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { discountFloor } from '../src/lib/dealDisplay.mjs';
import { videoBuyModel } from '../src/lib/videoBuy.mjs';
import { selectTopDeals } from '../src/lib/articleTopDeals.mjs';
import { pctOff } from '../src/lib/priceUtils.ts';
import { isPriceUnconfirmed, priceUnconfirmedNames, healthMap } from '../src/lib/dealTrust.mjs';

const NOW = Date.parse('2026-12-23T00:00:00Z');

test('every surface floors the discount like Plugin Boutique (29.99 / 149 = 79, not 80)', () => {
  assert.equal(discountFloor(149, 29.99), 79);
  assert.equal(pctOff(29.99, 149), 79);
  const video = videoBuyModel({ current: 29.99, regular: 149, onSale: true, verifiedLive: true });
  assert.equal(video.off, 79);
  const entry = { pb_url: 'https://www.pluginboutique.com/product/2-Effects/16-EQ/1234-Test', typical_regular: 149, list_price_trust: 'ok', history: [{ date: '2026-12-22', regular: 149, sale: 29.99, source: 'auto_check', until: '2026-12-31' }] };
  const [deal] = selectTopDeals([{ name: 'Waves CLA-2A', entry }], NOW);
  assert.equal(deal.off, 79);
});

test('no Math.round((1 - a / b) * 100) discount math is left in src', () => {
  const hits = [];
  const walk = (dir) => { for (const name of readdirSync(dir)) { const p = join(dir, name); if (statSync(p).isDirectory()) walk(p); else if (/\.(mjs|ts|astro|js)$/.test(name) && /Math\.round\(\(1\s*-/.test(readFileSync(p, 'utf8'))) hits.push(p); } };
  walk(new URL('../src', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  assert.deepEqual(hits, []);
});

test('price mismatch rule: only unverified rows whose reason says the PB price differs from history', () => {
  assert.equal(isPriceUnconfirmed({ status: 'unverified', reason: 'PB sale $59 differs from history $49' }), true);
  assert.equal(isPriceUnconfirmed({ status: 'unverified', reason: 'PB sale $24 not yet in history' }), true);
  assert.equal(isPriceUnconfirmed({ status: 'unverified', reason: 'non-PB store URL' }), false);
  assert.equal(isPriceUnconfirmed({ status: 'live', reason: 'sale $49 confirmed' }), false);
  assert.equal(isPriceUnconfirmed(null), false);
  const json = { deals: { A: { status: 'unverified', reason: 'PB sale $59 differs from history $49' }, B: { status: 'live', reason: 'ok' }, C: { status: 'ended', reason: 'x' } } };
  assert.deepEqual([...priceUnconfirmedNames(json)], ['A']);
  assert.deepEqual([...healthMap(json)].sort(), [['A', 'unverified'], ['B', 'live'], ['C', 'ended']]);
  for (const bad of [null, undefined, {}, [], 'x', 3]) assert.equal(priceUnconfirmedNames(bad).size, 0);
});

test('unconfirmed products: no price/discount/end date in the video box, none in the article box', () => {
  const video = videoBuyModel({ current: 49, regular: 149, onSale: true, verifiedLive: true, until: '2026-12-27', priceUnconfirmed: true });
  assert.deepEqual([video.current, video.regular, video.off, video.until, video.mode], [null, null, 0, null, 'recorded']);
  assert.equal(video.ctaLabel, 'Check current price');
  const entry = { pb_url: 'https://www.pluginboutique.com/product/2-Effects/16-EQ/1234-Test', typical_regular: 149, list_price_trust: 'ok', history: [{ date: '2026-12-22', regular: 149, sale: 49, source: 'auto_check', until: '2026-12-27' }] };
  assert.equal(selectTopDeals([{ name: 'UAD Topline Vocal Tune', entry }], NOW).length, 1);
  assert.equal(selectTopDeals([{ name: 'UAD Topline Vocal Tune', entry }], NOW, { unconfirmed: new Set(['UAD Topline Vocal Tune']) }).length, 0);
});
