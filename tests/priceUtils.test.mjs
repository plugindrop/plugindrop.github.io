import assert from 'node:assert/strict';
import test from 'node:test';
import { currentPriceOf, regularPriceOf } from '../src/lib/priceUtils.ts';

test('latest date wins and same-day additions take precedence', () => {
  const entry = { history: [
    { date: '2027-01-02', sale: 29, regular: 99 },
    { date: '2027-01-02', sale: 35, regular: 100 },
    { date: '2020-12-01', sale: 10, regular: 50 },
  ] };
  assert.equal(currentPriceOf(entry), 35);
  assert.equal(regularPriceOf(entry), 100);
});
