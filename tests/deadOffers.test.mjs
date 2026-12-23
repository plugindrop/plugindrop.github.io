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

test('deadProductIds with ended: ids whose every entry is ended or broken; a live peer keeps the id', () => {
  const st = new Map([['A', 'ended'], ['B', 'link_broken'], ['B2', 'ended'], ['C', 'live']]);
  assert.deepEqual([...deadProductIds(entries, st, ['link_broken', 'ended'])].sort(), ['1111', '2222']);
  assert.deepEqual([...deadProductIds(entries, st)], ['2222'].filter(() => false));
});

test('stripDeadOfferLinks labels ended ids "Sale ended" and broken ids "Offer unavailable"', () => {
  const html = `<a class="deal-cta-btn" href="${pb(1111)}">Buy</a><a class="buy" href="${pb(2222)}">Buy</a>`;
  const r = stripDeadOfferLinks(html, new Set(['1111', '2222']), { endedIds: new Set(['1111']) });
  assert.equal(r.count, 2);
  assert.match(r.html, /Sale ended<\/span><span class="offer-unavailable">Offer unavailable<\/span>/);
});

test('free plugins are sent to the official page without sponsored rel', async () => {
  const { freeOfficialUrls, redirectFreeLinks } = await import('../src/lib/deadOffers.mjs');
  const map = freeOfficialUrls(
    { 'u-he Zebralette 3': { free: true, pb_url: '/product/1-Instruments/4-Synth/17688-Zebralette-3' }, 'Paid Thing': { pb_url: '/product/1/2/99-Paid' } },
    { articles: { a: [{ name: 'Zebralette 3', official_url: 'https://u-he.com/products/zebralette/' }] } },
  );
  assert.equal(map.get('17688'), 'https://u-he.com/products/zebralette/');
  const html = '<a href="https://www.pluginboutique.com/product/1-Instruments/4-Synth/17688-Zebralette-3?a_aid=x" rel="noopener sponsored">Zebralette 3</a><a href="https://www.pluginboutique.com/product/1/2/99-Paid?a_aid=x" rel="sponsored">Paid</a>';
  const out = redirectFreeLinks(html, map);
  assert.equal(out.count, 1);
  assert.match(out.html, /href="https:\/\/u-he\.com\/products\/zebralette\/" rel="noopener"/);
  assert.match(out.html, /99-Paid/);
});

test('a paragraph that is only a dead call to action is dropped or becomes "Sale ended" with an internal link', () => {
  const html = `<p>Intro text.</p><p>→ <a href="${pb(1111)}?a_aid=x" rel="sponsored">Get Thing on Plugin Boutique</a></p><p><a href="${pb(1111)}">View Thing on Plugin Boutique</a></p><p>Mixed <a href="${pb(1111)}">sentence</a> keeps text.</p><ul><li><strong><a href="${pb(2222)}">Buy Other</a></strong></li></ul>`;
  const plain = stripDeadOfferLinks(html, new Set(['1111', '2222']), { endedIds: new Set(['1111']) });
  assert.equal(plain.html, '<p>Intro text.</p><p>Mixed sentence keeps text.</p><ul></ul>');
  const linked = stripDeadOfferLinks(html, new Set(['1111', '2222']), { endedIds: new Set(['1111']), internalFor: (id) => id === '1111' ? { href: '/plugin-prices/thing/', name: 'Thing' } : null });
  assert.match(linked.html, /<p><span class="offer-unavailable">Sale ended<\/span> <a href="\/plugin-prices\/thing\/">See Thing price history<\/a><\/p>/);
  assert.doesNotMatch(linked.html, /Plugin Boutique/);
  // two anchors in one paragraph are not a lone CTA
  const two = stripDeadOfferLinks(`<p><a href="${pb(1111)}">A</a> / <a href="${pb(3333)}">B</a></p>`, new Set(['1111']));
  assert.equal(two.html, '<p>A / <a href="' + pb(3333) + '">B</a></p>');
});

test('the single regular-price link of an ended product page is kept; a broken one is not', () => {
  const html = `<a class="cta-secondary" data-regular-link href="${pb(1111)}?a_aid=x" rel="noopener sponsored">View at regular price</a>`;
  assert.equal(stripDeadOfferLinks(html, new Set(['1111']), { endedIds: new Set(['1111']) }).html, html);
  assert.equal(stripDeadOfferLinks(html, new Set(['1111']), { endedIds: new Set() }).count, 1);
});

test('pastTenseTldr turns the live-discount TL;DR of an ended sale into the past tense', async () => {
  const { pastTenseTldr } = await import('../src/lib/deadOffers.mjs');
  const html = '<p><strong>TL;DR:</strong> FabFilter Pro L 2 is down to $149 at Plugin Boutique, a 25% cut off the <del>$199</del> regular price. PluginDrop has tracked this since 2021 across 55 observations, and the lowest is $134 — so $149 is a real discount but not the floor. Check the current price at Plugin Boutique.</p>';
  const out = pastTenseTldr(html);
  assert.equal(out, '<p><strong>TL;DR:</strong> FabFilter Pro L 2 was discounted at Plugin Boutique, but that sale has ended.</p>');
  assert.doesNotMatch(out, /is down to|real discount|Check the current price/);
  assert.equal(pastTenseTldr('<p>Other</p>'), '<p>Other</p>');
});
