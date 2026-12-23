import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nyActive, isHubDeal, pickHubDeals, hubIndexable, NY_HUB_PATH } from '../src/lib/seasonHub.mjs';

const T = (iso) => Date.parse(`${iso}T03:00:00Z`);
const card = (key, over = {}) => ({ key, health: 'live', trust: 'ok', aboveUsual: false, off: 40, until: null, href: `/plugin-prices/${key}/`, ...over });

test('window is JST calendar based and inclusive', () => {
  assert.equal(nyActive(T('2026-12-14')), false);
  assert.equal(nyActive(T('2026-12-15')), true);
  assert.equal(nyActive(T('2027-01-15')), true);
  assert.equal(nyActive(T('2027-01-16')), false);
  assert.equal(nyActive(Date.parse('2026-12-14T15:30:00Z')), true, '00:30 JST on the 15th is already in');
  assert.equal(NY_HUB_PATH, '/new-year-sale/');
});

test('isHubDeal needs live status, trusted list price, own price page and no past end date', () => {
  const today = '2026-12-23';
  assert.equal(isHubDeal(card('a'), today), true);
  for (const bad of [{ health: null }, { health: 'ended' }, { health: 'unverified' }, { trust: 'always_on_sale' }, { trust: 'unverified' }, { aboveUsual: true }, { off: 0 }, { off: NaN },
    { href: 'https://www.pluginboutique.com/product/1' }, { until: '2026-12-22' }]) {
    assert.equal(isHubDeal(card('a', bad), today), false, JSON.stringify(bad));
  }
  assert.equal(isHubDeal(card('a', { until: '2026-12-23' }), today), true, 'ends today is still live');
});

test('pickHubDeals: ending list soonest first, top list by discount without duplicates', () => {
  const cards = [
    card('late', { until: '2027-01-05', off: 70 }),
    card('soon', { until: '2026-12-25', off: 30 }),
    card('soon2', { until: '2026-12-25', off: 50 }),
    card('nodate-big', { off: 80 }),
    card('nodate-small', { off: 20 }),
    card('ended', { health: 'ended', until: '2026-12-24' }),
    card('always', { trust: 'always_on_sale', off: 90 }),
  ];
  const r = pickHubDeals(cards, { todayIso: '2026-12-23', endingLimit: 2, topLimit: 5 });
  assert.deepEqual(r.ending.map((c) => c.key), ['soon2', 'soon']);
  assert.deepEqual(r.top.map((c) => c.key), ['nodate-big', 'late', 'nodate-small'], 'late was cut from ending by the limit and appears by discount');
  assert.equal(r.total, 5);
  assert.equal(r.endingTotal, 3);
  const all = [...r.ending, ...r.top].map((c) => c.key);
  assert.equal(new Set(all).size, all.length);
  assert.deepEqual(pickHubDeals([], { todayIso: '2026-12-23' }), { ending: [], top: [], total: 0, endingTotal: 0 });
});

test('hubIndexable requires the window and a minimum of live deals', () => {
  assert.equal(hubIndexable(6, T('2026-12-23')), true);
  assert.equal(hubIndexable(5, T('2026-12-23')), false);
  assert.equal(hubIndexable(50, T('2027-02-01')), false);
});

test('hub cards are tagged with their own channel, not home', async () => {
  const { toCardModel } = await import('../src/lib/homeDeals.mjs');
  const deal = { name: 'X Plugin', entry: { pb_url: 'https://www.pluginboutique.com/product/1-x', category: 'Synth' } };
  const model = toCardModel(deal, { entries: { 'X Plugin': deal.entry }, priceData: { plugins: {}, bundles: {} }, now: Date.now(), source: 'newyear', section: 'nyend' });
  assert.match(model.href ?? model.ctaHref ?? '', /chan=new-year-sale/);
  assert.doesNotMatch(model.href ?? model.ctaHref ?? '', /chan=home|homepage/);
});
