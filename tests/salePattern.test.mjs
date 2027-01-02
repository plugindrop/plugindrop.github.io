import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { salePattern, SALE_PATTERN_MIN_EPISODES, SALE_PATTERN_MIN_TRACKED_DAYS } from '../src/lib/salePattern.mjs';
import { episodeRows } from '../src/lib/pricePageEvidence.mjs';

const row = (date, sale, regular = 100) => ({ date, source: 'auto_check', store: 'plugin_boutique', cur: 'USD', sale, regular });
const entryOf = (history) => ({ history });
const history = [
  row('2026-01-05', null), row('2026-02-10', null), row('2026-03-01', 70), row('2026-03-03', 70), row('2026-03-10', null),
  row('2026-04-20', null), row('2026-06-10', 60), row('2026-06-12', 60), row('2026-06-20', null), row('2026-09-01', null),
  row('2026-12-01', 50), row('2026-12-02', 50), row('2026-12-10', null),
];

test('thresholds are fixed', () => {
  assert.equal(SALE_PATTERN_MIN_EPISODES, 2);
  assert.equal(SALE_PATTERN_MIN_TRACKED_DAYS, 45);
});

test('summary comes from the same episodes as the episode table', () => {
  const entry = entryOf(history);
  const p = salePattern(entry);
  const episodes = episodeRows(entry);
  assert.equal(p.episodes, episodes.length);
  assert.equal(p.episodes, 3);
  assert.deepEqual(p.months, ['Mar', 'Jun', 'Dec']);
  assert.equal(p.monthsOnSale, 3);
  assert.equal(p.windowMonths, 12);
  assert.equal(p.last.low, 50);
  assert.equal(p.last.end, '2026-12-02');
  assert.equal(p.medianGap, 136);
  assert.match(p.summary, /^On sale in 3 of the last 12 months we tracked \(Mar, Jun, Dec\)\./);
  assert.match(p.summary, /Last sale: \$50\.00, ended Dec 2\./);
  assert.match(p.summary, /Median gap between sales: 136 days\.$/);
});

test('returns null below two episodes or under 45 tracked days', () => {
  assert.equal(salePattern(entryOf([row('2026-03-01', 70), row('2026-03-03', null), row('2026-06-01', null)])), null);
  assert.equal(salePattern(entryOf([row('2026-03-01', 70), row('2026-03-05', null), row('2026-03-10', 70), row('2026-03-20', null)])), null);
  assert.equal(salePattern(entryOf([])), null);
  assert.equal(salePattern(null), null);
});

test('a sale still running at the latest check is not described as ended', () => {
  const p = salePattern(entryOf([...history.slice(0, 10), row('2026-12-01', 50), row('2026-12-10', 50)]));
  assert.match(p.summary, /Last sale: \$50\.00, still on sale at our latest check \(Dec 10\)\./);
});

test('when every month in the window had a sale the sentence says so', () => {
  const p = salePattern(entryOf([row('2026-10-01', 70), row('2026-10-05', null), row('2026-11-01', 70), row('2026-11-05', null), row('2026-12-01', 70), row('2026-12-05', null)]));
  assert.match(p.summary, /^On sale in each of the 3 months we tracked \(Oct, Nov, Dec\)\./);
});

test('an ongoing sale reports the latest price and retains its historical low', () => {
  const entry = entryOf([...history.slice(0, 12), row('2026-12-02', 99)]);
  assert.match(salePattern(entry).summary, /\$99\.00, still on sale/);
  assert.match(salePattern(entry, { openNow: false }).summary, /\$50\.00/);
});
