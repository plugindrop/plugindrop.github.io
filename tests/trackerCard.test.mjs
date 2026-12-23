import test from 'node:test';
import assert from 'node:assert/strict';
import { trackerSection, endsText, lowestText, productLine } from '../src/lib/trackerCard.mjs';
import { detailOfferModel } from '../src/lib/detailOffer.mjs';

test('a bundle is listed under bundles even when it sits in the plugin map', () => {
  assert.equal(trackerSection({ inBundleMap: false, category: 'Bundle' }), 'bundles');
  assert.equal(trackerSection({ inBundleMap: false, category: 'EQ', kindId: 'bundle-effects' }), 'bundles');
  assert.equal(trackerSection({ inBundleMap: false, category: 'EQ', kindId: 'eq' }), 'individual');
});

test('end date reads like the home card, with days left', () => {
  assert.equal(endsText('2027-01-01', '2026-12-24'), 'Ends Jan 1 · 8 days left');
  assert.equal(endsText('2026-12-24', '2026-12-24'), 'Ends today');
  assert.equal(endsText('2026-12-20', '2026-12-24'), 'Sale ended');
  assert.equal(endsText(null, '2026-12-24'), '');
});

test('the earlier low is hidden when it equals the current price', () => {
  assert.equal(lowestText({ low: 49, lowDate: '2026-10-18', current: 49, checked: '2026-12-23' }), '');
  assert.equal(lowestText({ low: 49, lowDate: '2026-10-18', current: 99, checked: '2026-12-23' }), 'Lowest seen $49 · Oct 18');
  assert.equal(lowestText({ low: 49, lowDate: '2025-10-18', current: 99, checked: '2026-12-23' }), 'Lowest seen $49 · Oct 18, 2025');
  assert.equal(lowestText({ low: null, lowDate: null, current: 99, checked: '2026-12-23' }), '');
});

test('bundles say what is inside when the product page says so', () => {
  const content = { status: 'ok', features: [{ text: 'Includes 14 effect plugins' }] };
  assert.equal(productLine({ section: 'bundles', content, pbUrl: '', category: 'Bundle' }), 'Includes 14 effect plugins');
  assert.equal(productLine({ section: 'individual', pbUrl: '', category: 'Reverb' }), 'Adds the space of a room, hall or plate so sounds feel less dry.');
});

test('a latest check that found a sale says On sale with the list price; % stays trust gated', () => {
  const base = { trust: 'unverified', onSale: true, current: 39, regular: 59, fresh: true };
  assert.deepEqual(detailOfferModel(base).sale, { list: 59, usually: false });
  assert.equal(detailOfferModel(base).pct, 0);
  assert.equal(detailOfferModel({ ...base, trust: 'always_on_sale' }).sale.usually, true);
  for (const off of [{ status: 'ended' }, { status: 'unverified' }, { status: 'link_broken' }, { mismatch: true }, { fresh: false }, { onSale: false }]) {
    assert.ok(!detailOfferModel({ ...base, ...off }).sale, JSON.stringify(off));
  }
});
