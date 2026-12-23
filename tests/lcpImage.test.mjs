import test from 'node:test';
import assert from 'node:assert/strict';
import { eagerFirstImage } from '../src/lib/lcpImage.mjs';

test('first image in main loses lazy and gets fetchpriority', () => {
  const html = '<img src="/logo.png" loading="lazy"><main><img src="/a.jpg" loading="lazy"><img src="/b.jpg" loading="lazy"></main>';
  const out = eagerFirstImage(html);
  assert.equal(out.changed, true);
  assert.match(out.html, /<img fetchpriority="high" src="\/a\.jpg" loading="eager">/);
  assert.match(out.html, /<img src="\/b\.jpg" loading="lazy">/);
  assert.match(out.html, /<img src="\/logo\.png" loading="lazy">/);
});

test('already eager or no main is untouched', () => {
  assert.equal(eagerFirstImage('<main><img src="/a.jpg" loading="eager"></main>').changed, false);
  assert.equal(eagerFirstImage('<img loading="lazy">').changed, false);
});
