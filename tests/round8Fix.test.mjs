import test from 'node:test';
import assert from 'node:assert/strict';
import { salePattern } from '../src/lib/salePattern.mjs';
import { dedupeChecks } from '../src/lib/productContent.mjs';
import { thinTicks } from '../src/lib/chartTicks.mjs';

const row = (date, sale) => ({ date, regular: 100, sale, source: 'auto_check' });
const entry = { history: [row('2026-09-01', 50), row('2026-09-02', null), row('2026-10-20', null), row('2026-11-01', 39), row('2026-11-20', 39)] };

test('sale pattern states an ongoing sale only when the offer may be asserted', () => {
  assert.match(salePattern(entry).summary, /still on sale/);
  const past = salePattern(entry, { openNow: false }).summary;
  assert.ok(!/still on sale/.test(past));
  assert.match(past, /Last sale we recorded: \$39\.00, seen Nov 20\./);
});

test('cut-off included-product fragments are not shown as requirements', () => {
  const out = dedupeChecks([{ key: 'included_products', text: 'd' }, { key: 'included_products', text: 'd in V Collection' }, { key: 'mac_range', text: 'macOS 14 or later' }, { key: 'included_products', text: 'Pigments' }]);
  assert.deepEqual(out.map((i) => i.text), ['macOS 14 or later', 'Pigments']);
});

test('chart x labels keep a minimum gap, keep both ends and drop repeats', () => {
  const t = (pos, label) => ({ pos, label });
  assert.deepEqual(thinTicks([t(0, 'a'), t(20, 'b'), t(100, 'c'), t(190, 'd'), t(200, 'e')], 80).map((x) => x.label), ['a', 'c', 'e']);
  assert.deepEqual(thinTicks([t(0, 'a'), t(100, 'a'), t(300, 'b')], 80).map((x) => x.label), ['a', 'b']);
  assert.deepEqual(thinTicks([t(0, 'a'), t(10, 'b')], 80).map((x) => x.label), ['b']);
});
