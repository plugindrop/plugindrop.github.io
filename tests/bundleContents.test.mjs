import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bundleContents, bundleContentsLine, cardSupport } from '../src/lib/cardSupport.mjs';
import { resolvePick } from '../src/lib/guideV4.mjs';

const BUNDLE_URL = 'https://www.pluginboutique.com/product/81-Bundles/58-Instrument-Bundles/1-Some-Bundle';
const feat = (text) => ({ status: 'ok', features: [{ text }] });

test('names are shown only when the source lists them; capped at three with "and more"', () => {
  const c = bundleContents({ facts: { included_count: 5, included_quote: '5 Effects Modules (Re-amp, Dirt, Format, Width & Space)' } });
  assert.deepEqual(c, { count: 5, noun: 'effects modules', names: ['Re-amp', 'Dirt', 'Format', 'Width & Space'] });
  assert.equal(bundleContentsLine(c), 'Includes 5 effects modules: Re-amp, Dirt, Format and more');
  assert.equal(bundleContentsLine({ count: 2, noun: 'plugins', names: ['A1', 'B2'] }), 'Includes 2 plugins: A1, B2');
});

test('a count with no listed names gives the count only; prose after the colon is never read as names', () => {
  const c = bundleContents({ facts: { included_count: 67, included_quote: '67 plugins: All plugins from Waves Gold plus 22 more' } });
  assert.equal(bundleContentsLine(c), 'Includes 67 plugins');
  assert.equal(bundleContentsLine(bundleContents({ facts: { included_count: 3, included_quote: '3 effects: 2 Delays + Reverb with flexible routing' } })), 'Includes 3 effects');
});

test('single-letter labels, preset counts and unrelated bullets are not contents', () => {
  assert.equal(bundleContentsLine(bundleContents({ content: feat('4 Sound Sources (A, B, C, D)') })), null);
  assert.equal(bundleContents({ content: feat('130 Production-ready Presets.') }), null);
  assert.equal(bundleContents({ content: feat('Full Addictive Drums 2 Engine.') }), null);
  assert.equal(bundleContents({}), null);
  assert.equal(bundleContents({ content: { status: 'partial', features: [{ text: '5 plugins' }] } }), null);
});

test('only bundle cards use the contents line; others and bundles without contents keep their old line', () => {
  const facts = { included_count: 5, included_quote: '5 Effects Modules (Re-amp, Dirt, Format, Width & Space)' };
  const b = cardSupport({ tagline: 'A tagline', pbUrl: BUNDLE_URL, category: 'Bundle', facts });
  assert.equal(b.source, 'contents');
  assert.match(b.text, /^Includes 5 effects modules: /);
  assert.equal(b.chip, 'Instrument bundle');
  const plain = cardSupport({ tagline: 'A tagline', pbUrl: 'https://www.pluginboutique.com/product/2-Effects/17-Reverb/1-X', category: 'Reverb', facts });
  assert.equal(plain.source, 'tagline');
  const counted = cardSupport({ tagline: 'Mixing tools for vocals', pbUrl: BUNDLE_URL, category: 'Bundle', facts: { included_count: 67, included_quote: '67 plugins: All plugins from Waves Gold plus 22 more' } });
  assert.equal(counted.text, 'Includes 67 plugins. Mixing tools for vocals');
  const none = cardSupport({ pbUrl: BUNDLE_URL, category: 'Bundle' });
  assert.equal(none.source, 'kind');
  assert.equal(none.text, none.gist);
});

test('real data: every contents line is short, plain, and traceable to its source text', () => {
  const facts = JSON.parse(readFileSync(new URL('../src/data/plugin_facts.json', import.meta.url), 'utf8'));
  const content = JSON.parse(readFileSync(new URL('../src/data/product_content.json', import.meta.url), 'utf8'));
  let n = 0;
  for (const name of new Set([...Object.keys(facts), ...Object.keys(content)])) {
    const c = bundleContents({ facts: facts[name], content: content[name] });
    if (!c) continue;
    n++;
    const line = bundleContentsLine(c);
    assert.ok(line.length <= 80, `${name}: ${line}`);
    assert.doesNotMatch(line, /[$%!]/, name);
    const source = [facts[name]?.included_quote, ...(content[name]?.features ?? []).map(f => f.text)].join(' | ');
    for (const part of c.names) assert.ok(source.includes(part), `${name}: ${part}`);
  }
  assert.ok(n > 0);
});

test('a numbered guide pick ("1. Vital") resolves to the same product as the plain name', () => {
  const data = { priceHistory: { plugins: {} }, productContent: {}, videos: {}, freeFacts: { articles: { x: [{ name: 'Vital' }] } }, articleAliases: {}, brandAliases: [] };
  assert.equal(resolvePick('1. Vital', data)?.name, 'Vital');
  assert.equal(resolvePick('12) Vital', data)?.name, 'Vital');
  assert.equal(resolvePick('Vital', data)?.name, 'Vital');
  assert.equal(resolvePick('1. Nope', data), null);
});
