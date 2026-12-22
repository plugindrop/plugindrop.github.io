import test from 'node:test';
import assert from 'node:assert/strict';
import { measureHome } from '../src/lib/homeDensity.mjs';
import { readFileSync } from 'node:fs';

test('home density counts cards, copy, images and initially visible cards', () => {
  const html = `<img src="outside"><article data-deal-card data-product-key="A"><p class="tagline">Useful</p><img src="a"></article><div class="grid-item" data-extra="true"><article data-deal-card data-product-key="B"><p class="tagline tagline--fallback">Category</p><img src="b"></article></div><article data-deal-card data-product-key="C"><p class="card-copy-line"><q cite="https://example.com">Maker</q></p><span class="off-tag is-muted">-20%</span><p>Above its usual</p></article>`;
  const m = measureHome(html);
  assert.equal(m.M1, 2); assert.equal(m.M2, 1); assert.equal(m.M3, 2); assert.equal(m.M4, 1);
  assert.equal(m.M5, 2); assert.equal(m.M6, 3); assert.equal(m.M12.maxBrandShare, null);
});
test('home has one trusted hero, a 5-column tile grid and no view toggle or video buttons', () => {
  const filters = readFileSync(new URL('../src/components/HomeFilters.astro', import.meta.url), 'utf8');
  assert.doesNotMatch(filters, /data-view-choice/);
  assert.match(filters, /aria-pressed/);
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  assert.match(html, /data-heroset/);
  assert.ok((html.match(/class="hero-buy"/g) ?? []).length >= 1);
  assert.doesNotMatch(html, /pip-preview/);
  assert.doesNotMatch(html, /class="demo-tag"/);
  assert.match(readFileSync(new URL('../src/pages/index.astro', import.meta.url), 'utf8'), /repeat\(5,minmax\(0,1fr\)\)/);
});
test('home tiles carry the price plate as the affiliate button and a days-left chip', () => {
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  const items = [...html.matchAll(/<div class="grid-item"[^>]*>([\s\S]*?)<\/article><\/div>/g)].map(match => match[1]);
  assert.ok(items.length > 0);
  for (const item of items) {
    assert.match(item, /class="card-cta"[^>]*data-buy/);
    assert.match(item, /rel="noopener sponsored"/);
  }
  assert.ok(items.some(item => /data-days/.test(item)));
});
test('a percentage badge only appears on trusted list prices', () => {
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  for (const m of html.matchAll(/<article[^>]*data-trust="(\w+)"[^>]*>([\s\S]*?)<\/article>/g)) {
    if (m[1] !== 'ok') assert.doesNotMatch(m[2], /class="off-tag"|class="hero-off"/);
  }
});
test('every sale grid item has four order attributes', () => {
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  const items = [...html.matchAll(/<div class="grid-item"[^>]*>/g)].map(match => match[0]);
  assert.ok(items.length > 0);
  assert.equal(items.filter(item => !item.includes('data-extra')).length, Math.min(20, items.length));
  for (const item of items) for (const key of ['off', 'until', 'price', 'low']) assert.match(item, new RegExp(`data-order-${key}="\\d+"`));
});
test('sorting reveals every deal and restored sort is applied on init', () => {
  const filters = readFileSync(new URL('../src/components/HomeFilters.astro', import.meta.url), 'utf8');
  assert.match(filters, /removeAttribute\('data-extra'\)/);
  assert.match(filters, /sortSelect\.value/);
  assert.match(filters, /more\.hidden = true/);
});
test('sorting preserves the initial extra-card gate', () => {
  const filters = readFileSync(new URL('../src/components/HomeFilters.astro', import.meta.url), 'utf8');
  assert.match(filters, /item\.style\.order =/);
  assert.match(filters, /removeAttribute\('data-extra'\)/);
});
