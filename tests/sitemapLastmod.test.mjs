import test from 'node:test';
import assert from 'node:assert/strict';
import { postLastmod, sitemapLastmod, validLastmod } from '../src/lib/sitemapLastmod.mjs';

const now = new Date('2026-10-01T12:00:00Z');
test('lastmod uses genuine dates and excludes invalid and future values', () => {
  assert.equal(postLastmod({ updatedDate: '2026-09-01', pubDate: '2026-05-01' }, now), '2026-09-01');
  assert.equal(postLastmod({ updatedDate: '2027-01-01', pubDate: '2026-05-01' }, now), '2026-05-01');
  assert.equal(validLastmod('2026-02-30', now), undefined);
  assert.equal(validLastmod('2026-09-28T00:32:29+09:00', now), '2026-09-28T00:32:29+09:00');
  assert.equal(postLastmod({}, now), undefined);
});
test('price and static URLs use dated source evidence only', () => {
  const priceData = { last_updated: '2026-09-29', plugins: { 'Example Plugin': { history: [{ date: '2026-09-01', regular: 100, sale: null, source: 'auto_check' }, { date: '2026-09-20', regular: 100, sale: 80, source: 'auto_check' }, { date: '2027-01-01', regular: 100, sale: 70, source: 'auto_check' }] } } };
  const options = { priceData, staticDates: { about: '2026-08-01T12:00:00Z' } };
  assert.equal(sitemapLastmod('/plugin-prices/example-plugin/', [], now, options), '2026-09-20');
  assert.equal(sitemapLastmod('/plugin-prices/unknown/', [], now, options), undefined);
  assert.equal(sitemapLastmod('/best/effects/', [], now, options), '2026-09-29');
  assert.equal(sitemapLastmod('/compare/a-vs-b/', [], now, options), '2026-09-29');
  assert.equal(sitemapLastmod('/about/', [], now, options), '2026-08-01T12:00:00Z');
  assert.equal(sitemapLastmod('/contact/', [], now, options), undefined);
});

test('listing dates use newest included article', () => {
  const posts = [{ id: 'a', data: { pubDate: '2026-05-01', tags: ['reverb'] } }, { id: 'b', data: { pubDate: '2026-06-01', tags: ['delay'] } }];
  assert.equal(sitemapLastmod('/posts/', posts, now), '2026-06-01');
  assert.equal(sitemapLastmod('/tags/reverb/', posts, now), '2026-05-01');
  assert.equal(sitemapLastmod('/best/', posts, now), undefined);
  const expired = { id: 'expired', data: { pubDate: '2026-09-01', tags: ['reverb'], saleExpiry: '2026-09-15', dealPrice: '$49' } };
  assert.equal(sitemapLastmod('/tags/reverb/', [...posts, expired], now), '2026-05-01');
});

test('price page lastmod is the last observation day where effective price, sale state or end date changed', () => {
  // 本番の price_history.json と同じ形: セール無しは sale: null、自前チェックは source: 'auto_check'
  const row = (date, regular, sale, until, source = 'auto_check') => ({ date, regular, sale: sale === regular ? null : sale, source, ...(until ? { until } : {}) });
  const mk = (history) => ({ plugins: { 'Example Plugin': { history } } });
  const lm = (history) => sitemapLastmod('/plugin-prices/example-plugin/', [], now, { priceData: mk(history) });
  // 同じ値の観測が続いても進まない
  assert.equal(lm([row('2026-09-01', 100, 100), row('2026-09-10', 100, 100), row('2026-09-20', 100, 100)]), '2026-09-01');
  assert.equal(lm([row('2026-09-01', 100, 50, '2026-09-30'), row('2026-09-02', 100, 50, '2026-09-30'), row('2026-09-03', 100, 50, '2026-09-30')]), '2026-09-01');
  // 値が変われば進む（実効価格・セール状態・終了日）
  assert.equal(lm([row('2026-09-01', 100, 100), row('2026-09-10', 100, 60), row('2026-09-20', 100, 60)]), '2026-09-10');
  assert.equal(lm([row('2026-09-01', 100, 50, '2026-09-30'), row('2026-09-05', 100, 50, '2026-10-05'), row('2026-09-06', 100, 50, '2026-10-05')]), '2026-09-05');
  assert.equal(lm([row('2026-09-01', 100, 50, '2026-09-30'), row('2026-09-10', 100, 100), row('2026-09-11', 100, 100)]), '2026-09-10');
  // 元に戻った場合は戻った日（最後の変化）
  assert.equal(lm([row('2026-09-01', 100, 100), row('2026-09-02', 100, 50), row('2026-09-03', 100, 100), row('2026-09-04', 100, 100)]), '2026-09-03');
  // 未ソート入力・未来日・regular のみの変化
  assert.equal(lm([row('2026-09-20', 100, 100), row('2026-09-01', 100, 100), row('2027-01-01', 1, 1)]), '2026-09-01');
  assert.equal(lm([row('2026-09-01', 100, 100), row('2026-09-09', 120, 120), row('2026-09-10', 120, 120)]), '2026-09-09');
  // 同日複数行は最後の行を採用
  assert.equal(lm([row('2026-09-01', 100, 100), row('2026-09-02', 100, 50), row('2026-09-02', 100, 100)]), '2026-09-01');
  assert.equal(lm([]), undefined);
  // 追跡開始前のアーカイブ行は lastmod にしない
  assert.equal(lm([row('2021-09-20', 79, 79, undefined, 'wayback'), row('2022-01-17', 38, 38, undefined, 'wayback')]), undefined);
  assert.equal(lm([row('2021-09-20', 79, 79, undefined, 'wayback'), row('2026-09-01', 79, 79), row('2026-09-09', 79, 79)]), '2026-09-01');
  // sale: null の定価変化を検出する
  assert.equal(lm([row('2026-09-01', 79, 79), row('2026-09-09', 99, 99)]), '2026-09-09');
});
