import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deadProductIds, findDeadOfferLinks } from '../src/lib/deadOffers.mjs';

const pb = (id) => `https://www.pluginboutique.com/product/2-Effects/16-EQ/${id}-Thing`;
const entries = { A: { pb_url: pb(1111) }, B: { pb_url: pb(2222) }, B2: { pb_url: pb(2222) }, C: { pb_url: pb(3333) }, S: { pb_url: 'https://www.pluginboutique.com/search?q=x' } };
const statuses = new Map([['A', 'link_broken'], ['B', 'link_broken'], ['B2', 'live'], ['C', 'live'], ['S', 'link_broken']]);

test('deadProductIds keeps only ids where every entry is broken', () => {
  assert.deepEqual([...deadProductIds(entries, statuses)], ['1111']);
});

test('findDeadOfferLinks flags PB product anchors for dead ids, with tags and entities', () => {
  const dead = new Set(['1111']);
  const html = `<a href="${pb(1111)}?a_aid=x&amp;data1=y" rel="sponsored">Buy</a><a href="${pb(3333)}">ok</a><a href="/plugin-prices/a/">own</a><a href='https://pluginboutique.com/product/9/1111-x'>quote</a>`;
  const hits = findDeadOfferLinks(html, dead);
  assert.equal(hits.length, 2);
  assert.match(hits[0], /a_aid=x&data1=y/);
  assert.deepEqual(findDeadOfferLinks(html, new Set()), []);
  assert.deepEqual(findDeadOfferLinks('<a href="https://example.com/product/1111-a">x</a>', dead), []);
});

import { stripDeadOfferLinks } from '../src/lib/deadOffers.mjs';

test('stripDeadOfferLinks turns buttons into a label and unwraps text links, leaving other links alone', () => {
  const dead = new Set(['1111']);
  const html = `<a class="cta-btn" href="${pb(1111)}?a_aid=x" target="_blank" rel="noopener sponsored">See deal</a> and <a href="${pb(1111)}">the <b>store</b> page</a> and <a class="buy" href="${pb(3333)}">Buy</a>`;
  const r = stripDeadOfferLinks(html, dead);
  assert.equal(r.count, 2);
  assert.match(r.html, /<span class="offer-unavailable">Offer unavailable<\/span> and the <b>store<\/b> page and <a class="buy"/);
  assert.equal(findDeadOfferLinks(r.html, dead).length, 0);
  assert.equal(stripDeadOfferLinks(html, new Set()).html, html);
});
