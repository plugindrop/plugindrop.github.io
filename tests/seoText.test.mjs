import test from 'node:test';
import assert from 'node:assert/strict';
import { fitTitle, fitDescription } from '../src/lib/seoText.mjs';

test('fitTitle keeps short titles and drops the site suffix before cutting', () => {
  assert.equal(fitTitle('Short title | PluginDrop'), 'Short title | PluginDrop');
  const t = fitTitle('ACE Studio 2 0 Artist Pro Lifetime License Price History & Sale Tracker | PluginDrop');
  assert.ok(!/\| PluginDrop$/.test(t) && t.length >= 10, t);
});

test('fitTitle only removes the site suffix and never cuts inside the title', () => {
  const long = 'Serum 2 vs Vital vs Pigments 7 vs Massive X: Which Synth Should You Buy in 2027 Review';
  assert.equal(fitTitle(long), long);
  assert.equal(fitTitle(`${long} | PluginDrop`), long);
});

test('fitDescription clamps to 50-170 characters', () => {
  assert.ok(fitDescription('x'.repeat(400)).length <= 170);
  const long = `${'A sentence about a plugin. '.repeat(20)}`;
  const d = fitDescription(long);
  assert.ok(d.length <= 170 && d.length >= 50 && d.endsWith('.'));
  const short = fitDescription('Tiny text.');
  assert.ok(short.length >= 50 && short.length <= 170);
});
