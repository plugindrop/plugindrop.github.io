import test from 'node:test';
import assert from 'node:assert/strict';
import { listPriceTrust, fallbackListPriceTrust, trustStats, healthMap, healthOf, isDealRemoved } from '../src/lib/dealTrust.mjs';

const day = (i) => new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10);
const rows = (n, saleEvery, reg = 100, sale = 40) => Array.from({ length: n }, (_, i) => ({ date: day(i), source: 'auto_check', regular: reg, sale: saleEvery(i) ? sale : null }));

test('explicit list_price_trust from the backend wins', () => {
  assert.equal(listPriceTrust({ list_price_trust: 'always_on_sale', history: rows(40, () => false) }, 100), 'always_on_sale');
  assert.equal(listPriceTrust({ list_price_trust: 'ok', history: [] }, 100), 'ok');
});

test('fallback: 100+ checks with 90%+ on sale is always on sale', () => {
  assert.equal(fallbackListPriceTrust({ history: rows(137, i => i % 33 !== 0) }, 100), 'always_on_sale');
  assert.equal(fallbackListPriceTrust({ history: rows(100, i => i < 90) }, 100), 'always_on_sale');
  assert.equal(fallbackListPriceTrust({ history: rows(100, i => i < 89) }, 100), 'ok');
});

test('fallback: fewer than 30 checks is unverified, otherwise ok', () => {
  assert.equal(fallbackListPriceTrust({ history: rows(29, () => false) }, 100), 'unverified');
  assert.equal(fallbackListPriceTrust({ history: rows(30, i => i > 20) }, 100), 'ok');
  assert.equal(fallbackListPriceTrust({ history: [] }, 100), 'unverified');
  assert.equal(listPriceTrust(undefined, 100), 'unverified');
});

test('fallback: a list price far above every full price we saw is not trusted', () => {
  const entry = { history: rows(60, i => i > 40, 69.99, 30) };
  assert.equal(fallbackListPriceTrust(entry, 69.99), 'ok');
  assert.equal(fallbackListPriceTrust(entry, 129), 'unverified');
});

test('trustStats counts only our own checks', () => {
  const entry = { history: [...rows(10, i => i > 5), { date: '2020-01-01', source: 'wayback', regular: 5, sale: null }] };
  const s = trustStats(entry);
  assert.equal(s.checks, 10);
  assert.equal(s.fullPriceChecks, 6);
  assert.equal(s.observedRegular, 100);
  assert.ok(Math.abs(s.saleShare - 0.4) < 1e-9);
});

test('deal_health.json: missing file and unknown shapes are harmless', () => {
  assert.equal(healthMap(undefined).size, 0);
  assert.equal(healthMap({}).size, 0);
  assert.equal(healthOf(healthMap(null), 'X'), null);
  assert.equal(healthOf(healthMap({ X: { status: 'ended' } }), 'X'), 'ended');
  assert.equal(healthOf(healthMap({ items: { X: { status: 'link_broken' } } }), 'X'), 'link_broken');
  assert.equal(healthOf(healthMap([{ name: 'X', status: 'live' }]), 'X'), 'live');
  assert.equal(healthOf(healthMap({ generated_at: '2026-12-23', products: { X: 'unverified' } }), 'X'), 'unverified');
  assert.equal(healthOf(healthMap({ X: { status: 'weird' } }), 'X'), null);
  assert.ok(isDealRemoved('ended') && isDealRemoved('link_broken') && !isDealRemoved('unverified') && !isDealRemoved(null));
});

test('backend ok is demoted when our own checks show it is nearly always on sale', () => {
  const row = (sale) => ({ date: '2026-12-01', regular: 149, sale, source: 'auto_check', store: 'plugin_boutique' });
  const always = { list_price_trust: 'ok', history: [...Array(30).fill(0).map(() => row(29.99)), ...Array(4).fill(0).map(() => row(null))] };
  assert.equal(listPriceTrust(always, 149), 'always_on_sale');
  const normal = { list_price_trust: 'ok', history: [...Array(10).fill(0).map(() => row(99)), ...Array(30).fill(0).map(() => row(null))] };
  assert.equal(listPriceTrust(normal, 149), 'ok');
});
