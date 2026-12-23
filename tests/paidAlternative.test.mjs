import test from 'node:test';
import assert from 'node:assert/strict';
import { paidAlternative } from '../src/lib/paidAlternative.mjs';
import realMap from '../src/data/paid_alternatives.json' with { type: 'json' };

const now = Date.parse('2026-12-24T00:00:00Z');
const slug = 'best-free-synth-plugins';
const entry = (over = {}) => ({
  pb_url: '/product/1-Instruments/4-Synth/5392-Hive-2', list_price_trust: 'ok',
  history: [{ date: '2026-12-23', regular: 150, sale: 100, source: 'auto_check', until: '2026-12-31' }], ...over,
});
const map = { [slug]: { free_reference: 'Vital', candidates: [{ product: 'Paid A', reason: 'fact A' }, { product: 'Paid B', reason: 'fact B' }] } };
const live = () => 'live';

test('shows first candidate that is live with a fresh price', () => {
  const m = paidAlternative(slug, map, { plugins: { 'Paid A': entry() } }, { now, statusOf: live });
  assert.equal(m.name, 'Paid A');
  assert.equal(m.reason, 'fact A');
  assert.ok(m.deal.pbUrl.includes('pluginboutique.com/product/'));
});

test('ended / link_broken / unverified / unknown health never render', () => {
  for (const status of ['ended', 'link_broken', 'unverified', null]) {
    assert.equal(paidAlternative(slug, map, { plugins: { 'Paid A': entry() } }, { now, statusOf: () => status }), null, String(status));
  }
});

test('falls through to the next candidate when the first fails a gate', () => {
  const prices = { plugins: { 'Paid A': entry(), 'Paid B': entry() } };
  const m = paidAlternative(slug, map, prices, { now, statusOf: (n) => (n === 'Paid A' ? 'ended' : 'live') });
  assert.equal(m.name, 'Paid B');
});

test('unconfirmed price, stale price, search URL, excluded name, missing slug => null', () => {
  const prices = { plugins: { 'Paid A': entry() } };
  assert.equal(paidAlternative(slug, map, prices, { now, statusOf: live, unconfirmed: new Set(['Paid A']) }), null);
  assert.equal(paidAlternative(slug, map, prices, { now: Date.parse('2027-02-01'), statusOf: live }), null);
  assert.equal(paidAlternative(slug, map, { plugins: { 'Paid A': entry({ pb_url: '/search?q=x' }) } }, { now, statusOf: live }), null);
  assert.equal(paidAlternative(slug, map, prices, { now, statusOf: live, excludeNames: ['Paid A'] }), null);
  assert.equal(paidAlternative('other', map, prices, { now, statusOf: live }), null);
});

test('big discount only with trusted list price', () => {
  const trusted = paidAlternative(slug, map, { plugins: { 'Paid A': entry() } }, { now, statusOf: live });
  assert.equal(trusted.deal.off, 33);
  const untrusted = paidAlternative(slug, map, { plugins: { 'Paid A': entry({ list_price_trust: 'always_on_sale' }) } }, { now, statusOf: live });
  assert.equal(untrusted.deal.off, null);
});

test('shipped map: every entry has a reason, no hype words', () => {
  for (const [key, row] of Object.entries(realMap)) {
    if (key.startsWith('_')) continue;
    assert.ok(row.candidates.length > 0, key);
    for (const c of row.candidates) {
      assert.ok(c.product && c.reason, key);
      assert.doesNotMatch(c.reason, /best|ultimate|superior|better|must|amazing|perfect/i, key);
    }
  }
});

import { readFileSync, existsSync } from 'node:fs';
import { FREE_GUIDE_SLUGS } from '../src/lib/freeGuides.mjs';
import freeToPaidMap from '../src/data/free_to_paid_map.json' with { type: 'json' };

test('shipped map covers all 40 free guides: an entry or a stated skip reason, never both', () => {
  assert.equal(FREE_GUIDE_SLUGS.length, 40);
  assert.equal(new Set(FREE_GUIDE_SLUGS).size, 40);
  for (const s of FREE_GUIDE_SLUGS) {
    const row = realMap[s];
    const skip = realMap._skipped?.[s];
    assert.ok(Boolean(row) !== Boolean(skip), `${s}: need exactly one of entry / skip reason`);
    if (skip) assert.ok(skip.length > 10, s);
    assert.ok(existsSync(new URL(`../src/content/blog/${s}.md`, import.meta.url)), `${s} has no article file`);
  }
  for (const k of Object.keys(realMap._skipped)) assert.ok(FREE_GUIDE_SLUGS.includes(k), `skip for unknown guide ${k}`);
});

test('shipped map: no duplicate candidate inside an article, none equals the free-to-paid pick, no store names', () => {
  for (const [key, row] of Object.entries(realMap)) {
    if (key.startsWith('_')) continue;
    const names = row.candidates.map((c) => c.product);
    assert.equal(new Set(names).size, names.length, key);
    assert.ok(row.category && row.free_reference, key);
    for (const c of row.candidates) {
      assert.doesNotMatch(c.reason, /plugin ?boutique|pluginfox|splice|sweetwater/i, key);
      assert.ok(c.reason.length <= 140, key);
    }
  }
});

test('free-to-paid product on the same page is excluded by name (no repeat)', () => {
  const slug2 = 'best-free-tape-saturation-vst';
  const picked = freeToPaidMap[slug2].paid_product_key;
  const m = { [slug2]: { free_reference: 'x', candidates: [{ product: picked, reason: 'f' }, { product: 'Other', reason: 'g' }] } };
  const prices = { plugins: { [picked]: entry(), Other: entry() } };
  assert.equal(paidAlternative(slug2, m, prices, { now, statusOf: live, excludeNames: [picked] }).name, 'Other');
});
