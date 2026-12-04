import assert from 'node:assert/strict';
import { test } from 'node:test';
import { capGridExtra } from '../src/lib/homeDeals.mjs';

const mk = (n, category) => Array.from({ length: n }, (_, i) => ({ key: `${category}${i}`, category }));
test('capGridExtra keeps everything under the target', () => {
  const extra = mk(5, 'Synth');
  assert.equal(capGridExtra(extra, 100, 110), extra);
});
test('capGridExtra trims to the room left and keeps every category represented', () => {
  const extra = [...mk(20, 'Synth'), ...mk(20, 'Reverb'), ...mk(3, 'EQ')];
  const out = capGridExtra(extra, 100, 110);
  assert.equal(out.length, 10);
  assert.ok(['Synth', 'Reverb', 'EQ'].every(cat => out.some(c => c.category === cat)));
  assert.deepEqual(out.filter(c => c.category === 'Synth').map(c => c.key), ['Synth0', 'Synth1', 'Synth2', 'Synth3']);
  assert.equal(capGridExtra(extra, 200, 110).length, 0);
});
