import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { bundleRows } from '../src/lib/bundleComparison.mjs';

test('bundle rows use dated catalog prices and skip unavailable products', () => {
  const defs = ['live', 'ended', 'stale', 'broken', 'missing'].map(catalogKey => ({ catalogKey }));
  const live = { pb_url: '/product/81-Bundles/39-Effects-Bundles/18433-Music-Production-Suite-10', history: [
    { date: '2027-01-01', regular: 100, sale: 60 },
    { date: '2026-05-01', regular: 200, sale: 80 },
  ] };
  const ended = { ...live, history: [{ date: '2027-01-01', regular: 100, sale: null }] };
  const catalog = { bundles: { live, ended, stale: { ...live, history: live.history.slice(1) }, broken: live } };
  const rows = bundleRows(defs, catalog, key => ({ ended: 'ended', broken: 'link_broken' })[key], Date.parse('2027-01-02'));
  assert.deepEqual(rows.map(({ catalogKey, regularPrice, salePrice, pbUrl, observedOn }) => [catalogKey, regularPrice, salePrice, pbUrl, observedOn]), [
    ['live', 100, 60, live.pb_url, '2027-01-01'], ['ended', 100, null, live.pb_url, '2027-01-01'],
  ]);
});

test('comparison page has no hard-coded prices or retired product IDs', () => {
  const page = fs.readFileSync(new URL('../src/pages/bundle-comparison.astro', import.meta.url), 'utf8');
  assert.doesNotMatch(page, /regularPrice:\s*\d|13188|13187|13854/);
});

test('a sale row past its until date shows the regular price', () => {
  const entry = { pb_url: '/product/x', history: [{ date: '2027-01-01', regular: 100, sale: 60, until: '2027-01-03' }] };
  const row = now => bundleRows([{ catalogKey: 'a' }], { bundles: { a: entry } }, () => undefined, Date.parse(now))[0];
  assert.equal(row('2027-01-03T23:00:00Z').salePrice, 60);
  const after = row('2027-01-04');
  assert.deepEqual([after.salePrice, after.effectivePrice, after.ended], [null, 100, true]);
});
