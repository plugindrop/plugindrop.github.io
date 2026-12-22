import test from 'node:test';
import assert from 'node:assert/strict';
import { usableHealth, healthMap, healthRecords, priceUnconfirmedNames, isPriceUnconfirmed, listingBlock, HEALTH_MAX_AGE_MS } from '../src/lib/dealTrust.mjs';
import { utcIsoDate, resolveToday } from '../src/lib/dealDisplay.mjs';
import { detailOfferModel } from '../src/lib/detailOffer.mjs';
import { videoBuyModel } from '../src/lib/videoBuy.mjs';

const NOW = Date.parse('2026-12-23T00:00:00Z');
const iso = (msAgo) => new Date(NOW - msAgo).toISOString();
const deals = { A: { status: 'ended' }, B: { status: 'unverified', reason: 'PB sale $59 differs from history $49' }, C: { status: 'live' } };

// ---- 5. deal_health freshness ----
test('fresh deal_health is used', () => {
  const json = { generated_at: iso(HEALTH_MAX_AGE_MS - 1000), deals };
  assert.equal(usableHealth(json, NOW), json);
  assert.equal(healthMap(json, NOW).get('A'), 'ended');
});
test('deal_health older than 48h is ignored everywhere (nothing excluded, nothing highlighted)', () => {
  const json = { generated_at: iso(HEALTH_MAX_AGE_MS + 1000), deals };
  assert.equal(usableHealth(json, NOW), null);
  assert.equal(healthMap(json, NOW).size, 0);
  assert.equal(healthRecords(json, NOW).size, 0);
  assert.equal(priceUnconfirmedNames(json, NOW).size, 0);
});
test('missing generated_at is still used; an unreadable one is not', () => {
  assert.ok(usableHealth({ deals }, NOW));
  assert.equal(usableHealth({ generated_at: 'yesterday', deals }, NOW), null);
  assert.equal(usableHealth(null, NOW), null);
});

// ---- 5. structured price_mismatch ----
test('price_mismatch flag wins over the reason text', () => {
  assert.equal(isPriceUnconfirmed({ status: 'unverified', price_mismatch: true, reason: 'anything' }), true);
  assert.equal(isPriceUnconfirmed({ status: 'unverified', price_mismatch: false, reason: 'PB sale $59 differs from history $49' }), false);
});
test('old files without the flag fall back to the reason pattern', () => {
  assert.equal(isPriceUnconfirmed({ status: 'unverified', reason: 'PB sale $59 not yet in history' }), true);
  assert.equal(isPriceUnconfirmed({ status: 'unverified', reason: 'non-PB store URL' }), false);
  assert.equal(isPriceUnconfirmed({ status: 'live', price_mismatch: true }), false);
});
test('priceUnconfirmedNames collects flagged names from a fresh file', () => {
  const json = { generated_at: iso(1000), deals: { ...deals, D: { status: 'unverified', price_mismatch: true } } };
  assert.deepEqual([...priceUnconfirmedNames(json, NOW)].sort(), ['B', 'D']);
});

// ---- 6. one listing rule for every card list ----
test('listingBlock: removed and mismatched deals are not listed', () => {
  const unconfirmed = new Set(['B']);
  assert.equal(listingBlock('A', { status: 'ended', unconfirmed }), 'removed');
  assert.equal(listingBlock('A', { status: 'link_broken', unconfirmed }), 'removed');
  assert.equal(listingBlock('B', { status: 'unverified', unconfirmed }), 'price_mismatch');
  assert.equal(listingBlock('C', { status: 'live', unconfirmed }), null);
  assert.equal(listingBlock('C', {}), null);
});

// ---- 4. UTC date for end checks; ?now only on local hosts ----
test('utcIsoDate uses the UTC calendar day, not the viewer local day', () => {
  assert.equal(utcIsoDate(new Date('2026-12-23T03:00:00Z')), '2026-12-23');
  assert.equal(utcIsoDate(new Date('2026-12-22T23:59:59Z')), '2026-12-22');
});
test('?now= is honoured on localhost / 127.0.0.1 / ::1 / .localhost only', () => {
  const date = new Date('2026-12-23T12:00:00Z');
  for (const hostname of ['localhost', '127.0.0.1', '[::1]', '::1', 'app.localhost']) assert.equal(resolveToday({ search: '?now=2026-01-02', hostname, date }), '2026-01-02', hostname);
  for (const hostname of ['plugindrop.github.io', 'plugindrop.com', 'localhost.evil.com', '']) assert.equal(resolveToday({ search: '?now=2026-01-02', hostname, date }), '2026-12-23', hostname);
});
test('resolveToday ignores a malformed ?now= even on localhost', () => {
  const date = new Date('2026-12-23T12:00:00Z');
  assert.equal(resolveToday({ search: '?now=tomorrow', hostname: 'localhost', date }), '2026-12-23');
  assert.equal(resolveToday({ search: '', hostname: 'localhost', date }), '2026-12-23');
});

// ---- 1-3. price detail offer model ----
const base = { current: 49, regular: 199, onSale: true, verifiedLive: true, status: 'live', mismatch: false, healthRecord: null, searchOnly: false };
test('trust ok + live sale: price, strike and floored percent', () => {
  const m = detailOfferModel({ ...base, trust: 'ok' });
  assert.deepEqual([m.state, m.price, m.strike, m.pct, m.note, m.ctaLabel], ['buy', 49, 199, 75, '', 'Check current price']);
});
test('always_on_sale: price and "Usually on sale" only, never a percent or strike', () => {
  const m = detailOfferModel({ ...base, trust: 'always_on_sale' });
  assert.deepEqual([m.state, m.price, m.strike, m.pct, m.note], ['buy', 49, null, 0, 'Usually on sale']);
});
test('unverified list price: list text only, never a percent', () => {
  const m = detailOfferModel({ ...base, trust: 'unverified' });
  assert.deepEqual([m.pct, m.strike, m.note], [0, null, 'List $199']);
});
test('a recorded (not verified live) price shows no strike, percent or note', () => {
  const m = detailOfferModel({ ...base, trust: 'ok', verifiedLive: false });
  assert.deepEqual([m.price, m.strike, m.pct, m.note], [49, null, 0, '']);
});
test('price mismatch: no price, no percent, button stays as "Check current price"', () => {
  const m = detailOfferModel({ ...base, trust: 'ok', mismatch: true, status: 'unverified' });
  assert.deepEqual([m.state, m.price, m.strike, m.pct, m.ctaLabel, m.offerAssertable], ['check', null, null, 0, 'Check current price', false]);
  assert.equal(detailOfferModel({ ...base, trust: 'ok', mismatch: true, searchOnly: true }).ctaLabel, 'Find current price');
});
test('ended: no buy button, "Sale ended", shows PB regular price when known', () => {
  const m = detailOfferModel({ ...base, trust: 'ok', status: 'ended', healthRecord: { status: 'ended', pb_price: 149 } });
  assert.deepEqual([m.state, m.ctaLabel, m.statusLabel, m.price, m.pct, m.offerAssertable], ['ended', null, 'Sale ended', 149, 0, false]);
  assert.equal(detailOfferModel({ ...base, trust: 'ok', status: 'ended' }).price, null);
});
test('link_broken: no buy button, "Offer unavailable", no price', () => {
  const m = detailOfferModel({ ...base, trust: 'ok', status: 'link_broken' });
  assert.deepEqual([m.state, m.ctaLabel, m.statusLabel, m.price, m.pct, m.offerAssertable], ['unavailable', null, 'Offer unavailable', null, 0, false]);
});
test('a live ok sale is assertable (JSON-LD may carry it)', () => {
  assert.equal(detailOfferModel({ ...base, trust: 'ok' }).offerAssertable, true);
});

// ---- 1. video buy block obeys the same gate ----
test('videoBuyModel: percent and strike only with trust ok', () => {
  const live = { current: 49, regular: 199, onSale: true, verifiedLive: true, until: '2026-12-31' };
  const ok = videoBuyModel({ ...live, trust: 'ok' });
  assert.deepEqual([ok.off, ok.regular, ok.note], [75, 199, '']);
  const always = videoBuyModel({ ...live, trust: 'always_on_sale' });
  assert.deepEqual([always.off, always.regular, always.note, always.current], [0, null, 'Usually on sale', 49]);
  const unv = videoBuyModel({ ...live, trust: 'unverified' });
  assert.deepEqual([unv.off, unv.regular, unv.note], [0, null, 'List $199']);
});
test('videoBuyModel: default trust (omitted) keeps the old behaviour', () => {
  assert.equal(videoBuyModel({ current: 75, regular: 100, onSale: true, verifiedLive: true }).off, 25);
});
test('videoBuyModel: ended / link_broken drop the button and the price', () => {
  const ended = videoBuyModel({ current: 49, regular: 199, onSale: true, verifiedLive: true, status: 'ended', trust: 'ok', healthRecord: { pb_price: 149 } });
  assert.deepEqual([ended.ctaLabel, ended.statusLabel, ended.off, ended.current], [null, 'Sale ended', 0, 149]);
  const broken = videoBuyModel({ current: 49, regular: 199, onSale: true, verifiedLive: true, status: 'link_broken', trust: 'ok' });
  assert.deepEqual([broken.ctaLabel, broken.statusLabel, broken.current], [null, 'Offer unavailable', null]);
});
