import test from 'node:test';
import assert from 'node:assert/strict';
import { videoBuyModel, sale_until } from '../src/lib/videoBuy.mjs';

test('live sale shows discount and expiry', () => {
  const m = videoBuyModel({ current: 75, regular: 100, onSale: true, verifiedLive: true, until: '2026-12-31' });
  assert.deepEqual([m.mode, m.off, m.regular, m.until, m.asOf], ['live', 25, 100, '2026-12-31', null]);
});
test('unverified price is labelled recorded and never shows a discount or expiry', () => {
  const m = videoBuyModel({ current: 75, regular: 100, onSale: true, verifiedLive: false, until: '2026-12-31', lastCheck: '2026-12-01' });
  assert.deepEqual([m.mode, m.off, m.regular, m.until, m.asOf], ['recorded', 0, null, null, '2026-12-01']);
});
test('live at regular price: no discount block', () => {
  const m = videoBuyModel({ current: 100, regular: 100, onSale: false, verifiedLive: true, until: '2026-12-31' });
  assert.deepEqual([m.off, m.regular, m.until], [0, null, null]);
});
test('search-only link changes the CTA wording', () => {
  assert.equal(videoBuyModel({ current: 10, regular: 10, onSale: false, verifiedLive: true, searchOnly: true }).ctaLabel, 'Find current price');
});
test('sale_until ignores expired or malformed dates', () => {
  const now = Date.parse('2026-12-23T00:00:00Z');
  assert.equal(sale_until('2026-12-31', now), '2026-12-31');
  assert.equal(sale_until('2026-12-01', now), null);
  assert.equal(sale_until('soon', now), null);
});
