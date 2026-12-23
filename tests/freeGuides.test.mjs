import test from 'node:test';
import assert from 'node:assert/strict';
import { isFreeGuide, midInsertIndex, splitHtmlAtMidH2 } from '../src/lib/freeGuides.mjs';

test('isFreeGuide is an explicit list', () => {
  assert.equal(isFreeGuide('best-free-eq-vst-plugins'), true);
  assert.equal(isFreeGuide('free-plugin-pack-104bd6'), false);
  assert.equal(isFreeGuide(undefined), false);
});

test('midInsertIndex: about half way, never first two or past the end', () => {
  assert.equal(midInsertIndex(2), -1);
  assert.equal(midInsertIndex(3), 2);
  assert.equal(midInsertIndex(4), 2);
  assert.equal(midInsertIndex(8), 4);
  assert.equal(midInsertIndex(11), 5);
  for (let n = 3; n < 40; n++) { const i = midInsertIndex(n); assert.ok(i >= 2 && i <= n - 1, String(n)); }
});

test('splitHtmlAtMidH2 splits before the middle h2 and keeps all html', () => {
  const html = '<p>x</p><h2 id="a">A</h2><p>1</p><h2 id="b">B</h2><p>2</p><h2 id="c">C</h2><p>3</p><h2 id="d">D</h2><p>4</p>';
  const s = splitHtmlAtMidH2(html);
  assert.equal(s.head + s.tail, html);
  assert.ok(s.tail.startsWith('<h2 id="c"'));
  assert.equal(splitHtmlAtMidH2('<h2>a</h2><h2>b</h2>'), null);
  assert.equal(splitHtmlAtMidH2(null), null);
});
