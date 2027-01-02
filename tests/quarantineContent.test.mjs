import fs from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { lintContent } from '../scripts/quarantine_content.mjs';

test('rejects CTA fragments and short Plugin Boutique search queries', () => {
  for (const q of ['%E2%86%92%20Get%20Auto', 'Get%20Waves', 'u']) {
    const body = `[Get product](https://www.pluginboutique.com/search?q=${q}&chan=art&data1=test)`;
    assert.ok(lintContent(body, '2026-10-23').includes('pb_search_bad_query'), q);
  }
  assert.ok(!lintContent('[Get product](https://www.pluginboutique.com/search?q=Auto-Tune+Pro&chan=art&data1=test)', '2026-10-23').includes('pb_search_bad_query'));
  assert.ok(!lintContent('[Browse products](https://www.pluginboutique.com/search?search=valhalla&chan=art&data1=test)', '2026-10-23').includes('pb_search_bad_query'));
});

test('a disclaimer saying not a hands-on test is not an experience claim', () => {
  assert.ok(!lintContent('This section is a practical reading of the listed specs, not a hands-on test.', '2026-10-23').includes('unsupported_experience'));
});

test('quarantine limit scales with published post count instead of a fixed 5', () => {
  const src = fs.readFileSync(new URL('../scripts/quarantine_content.mjs', import.meta.url), 'utf8');
  assert.match(src, /Math\.max\(minLimit, Math\.ceil\(publishedCount \* 0\.1\)\)/);
});

test('explicitly unconfirmed deals do not count as live claims', () => {
  assert.deepEqual(lintContent('On sale now: none confirmed.', '2027-01-02', { trackerEnded: true }), []);
  assert.ok(lintContent('On sale now for $29', '2027-01-02', { trackerEnded: true }).includes('expired_sale_live'));
});

test('confirmed live price overrides dates, but tracker end takes precedence', () => {
  const text = '---\nsaleExpiry: 2026-12-31\n---\nOn sale now for $29';
  assert.deepEqual(lintContent(text, '2027-01-02', { confirmedLive: true }), []);
  assert.ok(lintContent(text, '2027-01-02', { confirmedLive: true, trackerEnded: true }).includes('expired_sale_live'));
});

test('live confirmation requires a matched, recent observation within 1%', async () => {
  const { isDealConfirmedLive } = await import('../scripts/quarantine_content.mjs');
  const now = Date.parse('2027-01-02T12:00:00Z');
  const post = { data: { productKey: 'Example', dealPrice: '$99.50' } };
  const row = { date: '2027-01-01', source: 'auto_check', regular: 200, sale: 99 };
  const entries = { Example: { history: [row] } };
  assert.equal(isDealConfirmedLive(post, entries, now), true);
  assert.equal(isDealConfirmedLive(post, {}, now), false);
  assert.equal(isDealConfirmedLive({ data: { productKey: 'Example' } }, entries, now), false);
  row.sale = 97;
  assert.equal(isDealConfirmedLive(post, entries, now), false);
  row.sale = null;
  assert.equal(isDealConfirmedLive(post, entries, now), false);
});

test('rendered sale checks ignore template sections and comments', async () => {
  const { hasExpiredRenderedSale } = await import('../scripts/quarantine_content.mjs');
  const schema = '<script type="application/ld+json">{"priceValidUntil":"2026-12-31"}</script>';
  const template = '<!-- On sale now --><section class="inline-deals">On sale now</section>'
    + '<aside class="top-deals other">On sale now</aside><section class="cheapest">On sale now</section>';
  assert.equal(hasExpiredRenderedSale(schema + template, '2027-01-02'), false);
  assert.equal(hasExpiredRenderedSale(schema + template + '<p>On sale now for $29</p>', '2027-01-02'), true);
  assert.equal(hasExpiredRenderedSale('<!--' + schema + '--><p>On sale now for $29</p>', '2027-01-02'), false);
});
