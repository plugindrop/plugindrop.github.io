import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { freeStepUpModels } from '../src/lib/freeToPaid.mjs';

const read = (name) => JSON.parse(readFileSync(new URL(`../src/data/${name}`, import.meta.url), 'utf8'));
const map = read('free_to_paid_map.json');
const prices = read('price_history.json');

test('freeStepUpModels returns one slot per paid product and per category', () => {
  const models = freeStepUpModels(map, prices);
  assert.ok(models.length >= 1, 'at least one step-up slot is renderable');
  assert.equal(new Set(models.map(m => m.name)).size, models.length);
  assert.equal(new Set(models.map(m => m.category)).size, models.length);
  assert.ok(models.length < Object.keys(map).length, 'repeated picks are collapsed');
});

test('freeStepUpModels ignores unknown or untracked mappings', () => {
  assert.deepEqual(freeStepUpModels({ 'best-free-x': { free_reference: 'X', paid_product_key: 'No Such Plugin', category: 'EQ', pb_check: { in_stock: true } } }, prices), []);
  assert.deepEqual(freeStepUpModels(undefined, prices), []);
});
