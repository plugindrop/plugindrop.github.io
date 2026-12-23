import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPbCatalog, classifyPbUrl, decidePbLink, matchProduct, withArticleCampaign } from '../src/lib/pbArticleLinks.mjs';

const catalog = buildPbCatalog({
  plugins: {
    'Soundtoys Decapitator': { pb_url: '/product/2-Effects/44-Saturation/1801-Decapitator' },
    '8Dio Insolidus Choir': { pb_url: 'https://www.pluginboutique.com/product/1-Instruments/55-Kontakt-Instrument/777-Insolidus' },
    'Serum': { pb_url: 'https://www.pluginboutique.com/search?q=Serum' },
    'Melodyne 5 Essential': { pb_url: 'https://www.pluginboutique.com/product/3-Studio-Tools/48-Audio-Editor/6446-Melodyne-5-Essential' },
    'Melodyne 5 Studio': { pb_url: 'https://www.pluginboutique.com/product/3-Studio-Tools/48-Audio-Editor/6447-Melodyne-5-Studio' },
  },
  bundles: {},
});
const pb = (path) => `https://www.pluginboutique.com${path}`;

test('classifyPbUrl', () => {
  assert.equal(classifyPbUrl(pb('/?a_aid=x')), 'home');
  assert.equal(classifyPbUrl(pb('/search?q=a')), 'search');
  assert.equal(classifyPbUrl(pb('/product/2-Effects/1-x')), 'product');
  assert.equal(classifyPbUrl('https://example.com/'), null);
});

test('withArticleCampaign rewrites a stale data1 and utm_campaign, keeps the rest', () => {
  const out = new URL(withArticleCampaign(pb('/product/a/1-x?a_aid=Z&chan=art&data1=amber-2-amber-&utm_campaign=old&utm_medium=article'), 'amber-2-33f0f2'));
  assert.equal(out.searchParams.get('data1'), 'amber-2-33f0f2');
  assert.equal(out.searchParams.get('utm_campaign'), 'amber-2-33f0f2');
  assert.equal(out.searchParams.get('a_aid'), 'Z');
  assert.equal(out.searchParams.get('chan'), 'art');
  assert.equal(withArticleCampaign('https://example.com/?data1=a', 's'), 'https://example.com/?data1=a');
  assert.equal(withArticleCampaign(pb('/product/a/1-x'), 's'), pb('/product/a/1-x'));
});

test('matchProduct accepts only the exact product name; near matches and search-only products never match', () => {
  assert.equal(matchProduct('8Dio Insolidus Choir', catalog)?.name, '8Dio Insolidus Choir');
  assert.equal(matchProduct('soundtoys decapitator', catalog)?.name, 'Soundtoys Decapitator');
  assert.equal(matchProduct('insolidus choir', catalog), null);
  assert.equal(matchProduct('Decapitator', catalog), null);
  assert.equal(matchProduct('Serum', catalog), null);
  assert.equal(matchProduct('melodyne', catalog), null);
  assert.equal(matchProduct('Melodyne 5', catalog), null);
  assert.equal(matchProduct('melodyne 5 essential', catalog)?.name, 'Melodyne 5 Essential');
});

test('a link is never pointed at a different product than the one it names', () => {
  const cat = buildPbCatalog({ plugins: {
    'KOMPLETE Synthesizer Collection': { pb_url: pb('/product/1/2/11-Komplete-Synth') },
    'Arturia V Collection 11 Pro': { pb_url: pb('/product/1/2/12-V-Collection-11-Pro') },
    'Scaler EQ Pro': { pb_url: pb('/product/1/2/13-Scaler-EQ-Pro') },
  }, bundles: {} });
  const act = (href, text) => decidePbLink({ href, text }, cat).action;
  assert.equal(act(pb('/search?q=KOMPLETE%2026%20Collector%20s%20Edition'), 'Get Komplete on Plugin Boutique'), 'drop');
  for (const label of ['Get Arturia Pigments 7 on Plugin Boutique', 'Get Pigments on Plugin Boutique', 'Get CS-80 V on Plugin Boutique', 'Get ARP 2600 V3 on Plugin Boutique', 'Get Chorus DIMENSION-D on Plugin Boutique', 'Get Native Instruments Komplete on Plugin Boutique']) {
    assert.equal(act(pb('/search?q=V%20Collection%2011'), label), 'drop', label);
  }
  assert.equal(act(pb('/?a_aid=x'), 'Get Scaler EQ on Plugin Boutique'), 'drop');
  assert.equal(act(pb('/?a_aid=x'), 'Get Scaler EQ Pro on Plugin Boutique'), 'replace');
  assert.equal(act(pb('/search?q=Scaler%20EQ%20Pro'), 'Get Scaler EQ Pro on Plugin Boutique'), 'replace');
});

test('home link CTA for a known product points at its product page', () => {
  const r = decidePbLink({ href: pb('/?a_aid=x'), text: '→ Get Soundtoys Decapitator on Plugin Boutique' }, catalog);
  assert.deepEqual(r, { action: 'replace', href: pb('/product/2-Effects/44-Saturation/1801-Decapitator') });
});

test('home link CTA for an unresolvable product is dropped; store mentions and generic CTAs stay', () => {
  assert.equal(decidePbLink({ href: pb('/?a_aid=x'), text: '→ Get Serum on Plugin Boutique' }, catalog).action, 'drop');
  assert.equal(decidePbLink({ href: pb('/?a_aid=x'), text: '→ Get Unknown Synth on Plugin Boutique' }, catalog).action, 'drop');
  assert.equal(decidePbLink({ href: pb('/?a_aid=x'), text: 'Plugin Boutique' }, catalog).action, 'keep');
  assert.equal(decidePbLink({ href: pb('/?a_aid=x'), text: '→ Browse all vocal mixing plugins on Plugin Boutique' }, catalog).action, 'keep');
  assert.equal(decidePbLink({ href: pb('/?a_aid=x'), text: 'Splice' }, catalog).action, 'drop');
  assert.equal(decidePbLink({ href: pb('/?a_aid=x'), text: 'Splice', slug: 'plugin-boutique-vs-splice' }, catalog).action, 'keep');
});

test('search link resolves via its query, else is dropped; product links are untouched', () => {
  assert.equal(decidePbLink({ href: pb('/search?q=8Dio%20Insolidus%20Choir&a_aid=x'), text: 'View on Plugin Boutique' }, catalog).action, 'replace');
  assert.equal(decidePbLink({ href: pb('/search?q=Serum&a_aid=x'), text: 'Buy' }, catalog).action, 'drop');
  assert.equal(decidePbLink({ href: pb('/product/2-Effects/44-Saturation/1801-Decapitator'), text: 'x' }, catalog).action, 'keep');
  assert.equal(decidePbLink({ href: 'https://example.com/', text: 'x' }, catalog).action, 'keep');
});
