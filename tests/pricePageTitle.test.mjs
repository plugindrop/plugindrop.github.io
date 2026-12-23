import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { composeDealPriceTitle, composeDealPriceDescription, composeTrackerTitle } from '../src/lib/headline.mjs';

const live = { name: 'AmpliTube 5', price: 29.99, pct: 84, until: '2027-01-05' };

test('live deal title carries price, percent and end date within 70 chars', () => {
  const t = composeDealPriceTitle(live);
  assert.equal(t, 'AmpliTube 5 Sale: $29.99 (84% off, ends Jan 5) – Price History');
  assert.ok(t.length >= 10 && t.length <= 70);
  assert.ok(!/plugin ?boutique/i.test(t));
});

test('long names drop the end date first, then the "Sale" word, and keep price and percent', () => {
  const t = composeDealPriceTitle({ ...live, name: 'Universal Audio Ultimate Mastering Collection' });
  assert.ok(t.length <= 70);
  assert.match(t, /\$29\.99/);
  assert.match(t, /84% off/);
  const u = composeDealPriceTitle({ ...live, until: null });
  assert.equal(u, 'AmpliTube 5 Sale: $29.99 (84% off) – Price History');
});

test('no end date or non-positive percent never invents values', () => {
  assert.equal(composeDealPriceTitle({ ...live, pct: 0 }), null);
  assert.equal(composeDealPriceTitle({ ...live, price: null }), null);
  assert.ok(!/ends/.test(composeDealPriceTitle({ ...live, until: 'bad' })));
});

test('description lists price, was, percent, end, lowest and counts only from given facts', () => {
  const d = composeDealPriceDescription({ ...live, regular: 199.99, lowPrice: 24.99, lowDate: '2025-11-28', sales: 7, since: '2024-03-02' });
  assert.equal(d, "Now $29.99 (was $199.99, 84% off) until Jan 5. Lowest we've tracked: $24.99 (Nov 2025). 7 sales tracked since 2024.");
  const bare = composeDealPriceDescription({ ...live, regular: 199.99, until: null, lowPrice: null, sales: 0, since: null });
  assert.equal(bare, 'Now $29.99 (was $199.99, 84% off).');
  assert.ok(!/plugin ?boutique/i.test(d));
});

test('a low recorded before tracking started is not called one we tracked', () => {
  const d = composeDealPriceDescription({ ...live, lowPrice: 24, lowDate: '2024-12-05', sales: 1, since: '2026-05-04' });
  assert.match(d, /Lowest on record: \$24\.00 \(Dec 2024, before our tracking\)\./);
  assert.ok(!d.includes("Lowest we've tracked"));
});

test('tracker index title uses the tracked count and page number', () => {
  assert.equal(composeTrackerTitle(576, 1, 'PluginDrop'), 'VST Plugin Price Tracker: 576 Plugins, Price History | PluginDrop');
  assert.match(composeTrackerTitle(576, 2, 'PluginDrop'), /\(Page 2\)/);
});
