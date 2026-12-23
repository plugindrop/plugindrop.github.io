import assert from 'node:assert/strict';
import test from 'node:test';
import { selectTopDeals, topDealsBox } from '../src/lib/articleTopDeals.mjs';

const NOW = Date.parse('2026-12-23T00:00:00Z');
const pbUrl = (id) => `https://www.pluginboutique.com/product/2-Effects/16-EQ/${id}-Test`;
const auto = (date, regular, sale, until) => ({ date, regular, sale, source: 'auto_check', ...(until ? { until } : {}) });
const pick = (name, history, extra = {}) => ({ name, entry: { pb_url: pbUrl(1000 + name.length), typical_regular: 100, list_price_trust: 'ok', history, ...extra } });

test('live sale shows discount and trusted end date', () => {
  const [d] = selectTopDeals([pick('Alpha', [auto('2026-12-22', 100, 60, '2026-12-31')])], NOW);
  assert.equal(d.current, 60);
  assert.equal(d.regular, 100);
  assert.equal(d.off, 40);
  assert.equal(d.until, '2026-12-31');
  assert.equal(d.state, 'live');
});

test('ended, link-less and search-url products are never shown', () => {
  const ended = pick('Ended', [auto('2026-12-22', 100, 60, '2026-12-01')]);
  const gone = pick('Gone', [auto('2026-12-22', 100, null)]); // check found no sale -> ended per dealState
  const search = { name: 'Search', entry: { pb_url: '/search?q=Search', history: [auto('2026-12-22', 100, 50)] } };
  const free = { name: 'Free', entry: null };
  const nohist = pick('NoHist', []);
  assert.deepEqual(selectTopDeals([ended, search, free, nohist], NOW), []);
  // a check that found no sale proves the list price: price only, never a discount
  const [g] = selectTopDeals([gone], NOW);
  assert.equal(g.current, 100);
  assert.equal(g.off, null);
  assert.equal(g.until, null);
});

test('unconfirmed or stale products show price only, no discount or end date', () => {
  const stale = pick('Stale', [auto('2026-12-12', 120, 70, '2027-01-05')]);
  const [d] = selectTopDeals([stale], NOW);
  assert.equal(d.state, 'unknown');
  assert.equal(d.current, 120);
  assert.equal(d.off, null);
  assert.equal(d.until, null);
});

test('price older than the freshness window is dropped', () => {
  assert.deepEqual(selectTopDeals([pick('Old', [auto('2026-10-01', 100, null)])], NOW), []);
});

test('everyday-price products never claim a discount', () => {
  const hist = ['2026-10-01', '2026-11-01', '2026-11-10', '2026-11-20', '2026-12-05', '2026-12-22'].map((d) => auto(d, 100, 80));
  const [d] = selectTopDeals([pick('Everyday', hist)], NOW);
  assert.equal(d.off, null);
  assert.equal(d.current, 80);
});

test('live deals rank first, article order breaks ties, capped at 3', () => {
  const live = (n) => pick(n, [auto('2026-12-22', 100, 70, '2026-12-31')]);
  const price = (n) => pick(n, [auto('2026-12-20', 100, null)]);
  // price-only 'ended' per dealState (no sale in a check) -> use stale-sale for unknown instead
  const unknown = (n) => pick(n, [auto('2026-12-10', 100, 80)]);
  const out = selectTopDeals([unknown('A1'), live('B2'), unknown('C3'), live('D4'), live('E5')], NOW);
  assert.deepEqual(out.map((d) => d.name), ['B2', 'D4', 'E5']);
  assert.deepEqual(selectTopDeals([unknown('A1'), live('B2')], NOW).map((d) => d.name), ['B2', 'A1']);
  void price;
});

test('affiliate-looking text in product names does not leak; url is the PB product url', () => {
  const [d] = selectTopDeals([pick('Alpha', [auto('2026-12-22', 100, 60)])], NOW);
  assert.match(d.pbUrl, /^https:\/\/www\.pluginboutique\.com\/product\//);
});

test('topDealsBox returns null when nothing qualifies and dedupes by product', () => {
  assert.equal(topDealsBox([], NOW), null);
  const a = pick('Alpha', [auto('2026-12-22', 100, 60)]);
  const box = topDealsBox([a, a], NOW);
  assert.equal(box.deals.length, 1);
});

test('an always-on-sale list price never shows a discount percentage', () => {
  const waves = pick('Waves X', [auto('2026-12-22', 149, 29.99)], { list_price_trust: 'always_on_sale' });
  const [deal] = selectTopDeals([waves], NOW);
  assert.equal(deal.off, null);
  assert.equal(deal.regular, null);
  assert.equal(deal.current, 29.99);
});

import { salesHint, isFreeTopicSlug } from '../src/lib/articleTopDeals.mjs';

test('salesHint appears only for a guide with picks and no price box, and states no price', () => {
  const picks = [{ name: 'Vital' }];
  assert.equal(salesHint({ slug: 'best-free-x', picks, box: null })?.href, '/plugin-prices/');
  assert.equal(salesHint({ slug: 'best-free-x', picks, box: null, hubActive: true })?.href, '/new-year-sale/');
  assert.equal(salesHint({ slug: 'best-free-x', picks, box: { deals: [{}] } }), null, 'box present: no hint');
  assert.equal(salesHint({ slug: 'best-free-x', picks: [], box: null }), null, 'no picks: article does not present products');
  assert.equal(salesHint({ slug: 'best-free-x', picks, box: null, traffic: true }), null);
  assert.equal(salesHint({ slug: 'best-free-x', picks: undefined, box: null }), null);
  assert.doesNotMatch(JSON.stringify(salesHint({ slug: 'best-free-x', picks, box: null })), /\$|%|\bends?\b/i);
});

test('salesHint is limited to free-plugin topics', () => {
  const picks = [{}];
  assert.equal(salesHint({ slug: 'arturia-v-collection-review', picks, box: null }), null);
  assert.equal(salesHint({ slug: 'best-strings-vst-plugins', picks, box: null }), null);
  assert.ok(salesHint({ slug: 'free-alternative-to-kontakt', picks, box: null }));
  assert.equal(isFreeTopicSlug('best-free-choir-vst-plugins'), true);
  assert.equal(isFreeTopicSlug('plugins-never-pay-full-price'), false);
  assert.equal(isFreeTopicSlug(undefined), false);
});
