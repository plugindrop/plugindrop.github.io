import assert from 'node:assert/strict';
import test from 'node:test';
import { formatPrice } from '../src/lib/priceUtils.ts';
import { buildPageFacts, buildDecisionAnswers } from '../src/lib/priceInsights.mjs';

test('formatPrice rounds cents and strips zero cents', () => {
  assert.equal(formatPrice(null), '—');
  assert.equal(formatPrice(12), '$12');
  assert.equal(formatPrice(12.345), '$12.35');
  assert.equal(formatPrice(12.5), '$12.50');
  assert.equal(formatPrice(12.999), '$13');
});
test('decision block uses dated checks and preserves the availability answer', () => {
  const entry = { pb_url: '/product/test', history: [
    { date: '2026-01-01', regular: 100, sale: 50, source: 'auto_check' },
    { date: '2026-01-20', regular: 100, sale: null, source: 'auto_check' },
  ] };
  const facts = buildPageFacts(entry, { buildDate: '2026-01-20' });
  assert.deepEqual(buildDecisionAnswers('Test', facts, 'Available.').map(({ key, q }) => [key, q]), [
    ['discount', 'How much cheaper does Test get on sale?'],
    ['last', 'When was Test last on sale?'],
    ['availability', 'Is Test available on Plugin Boutique?'],
  ]);
  assert.equal(buildDecisionAnswers('Test', facts, 'Available.').at(-1).a, 'Available.');
});

test('decision answers assert no price, %, or end date unless the offer is assertable', () => {
  const entry = { pb_url: '/product/test', history: [
    { date: '2026-01-01', regular: 100, sale: 50, source: 'auto_check', until: '2026-02-01' },
  ] };
  const facts = buildPageFacts(entry, { buildDate: '2026-01-02' });
  const live = buildDecisionAnswers('Test', facts, 'Available.', { buildDate: '2026-01-02' });
  assert.match(live.map((a) => a.a).join(' '), /\$50.*50% below/);
  for (const offerState of ['check', 'ended', 'unavailable']) {
    const text = buildDecisionAnswers('Test', facts, 'Available.', { buildDate: '2026-01-02', offerState }).map((a) => `${a.q} ${a.a}`).join(' ');
    assert.doesNotMatch(text, /\$\d|%|20\d\d-\d\d-\d\d/, offerState);
    assert.equal(buildDecisionAnswers('Test', facts, 'Available.', { offerState }).at(-1).a, 'Available.');
  }
  assert.match(buildDecisionAnswers('Test', facts, 'A.', { offerState: 'check' })[0].a, /isn't confirmed/);
  const noPct = buildDecisionAnswers('Test', facts, 'A.', { buildDate: '2026-01-02', showPercent: false }).map((a) => a.a).join(' ');
  assert.match(noPct, /\$50/);
  assert.doesNotMatch(noPct, /%/);
  const list = buildPageFacts({ pb_url: '/p', history: [
    { date: '2026-01-01', regular: 100, sale: 50, source: 'auto_check' }, { date: '2026-01-20', regular: 100, sale: null, source: 'auto_check' }] }, { buildDate: '2026-01-20' });
  assert.match(buildDecisionAnswers('T', list, 'A.')[0].a, /% off/);
  assert.doesNotMatch(buildDecisionAnswers('T', list, 'A.', { showPercent: false }).map((a) => a.a).join(' '), /%/);
});
