import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseFit, shapeLoss, ringStats, describeImage, heroStage, luminance } from '../src/lib/cardImage.mjs';

test('4:3 and 16:10 pictures fill the tile, wide rack screenshots stay whole', () => {
  assert.equal(chooseFit({ w: 400, h: 300 }).fit, 'cover');
  assert.equal(chooseFit({ w: 640, h: 400 }).fit, 'cover');
  assert.equal(chooseFit({ w: 625, h: 625 }).fit, 'cover');
  assert.equal(chooseFit({ w: 625, h: 203 }).fit, 'contain');
  assert.equal(chooseFit({ w: 625, h: 203, edgeStd: 40 }).noisyEdge, true);
  assert.ok(shapeLoss(400, 300) < 0.01);
});

test('ringStats reads the border colour of a flat picture', () => {
  const w = 8, h = 8, data = Buffer.alloc(w * h * 3);
  for (let i = 0; i < w * h; i++) { data[i * 3] = 20; data[i * 3 + 1] = 40; data[i * 3 + 2] = 60; }
  const mid = (4 * w + 4) * 3; data[mid] = 255; // centre pixel must not matter
  const r = ringStats(data, w, h);
  assert.deepEqual(r.rgb, [20, 40, 60]);
  assert.equal(r.std, 0);
});

test('describeImage reads a real product image and fails soft for missing ones', async () => {
  const info = await describeImage('/images/plugin-prices/dandy-lg.jpg');
  assert.ok(info.w > 0 && info.h > 0); assert.match(info.edge, /^#[0-9a-f]{6}$/);
  assert.equal(await describeImage('/images/nope.jpg'), null);
  assert.equal(await describeImage('https://example.com/x.jpg'), null);
  assert.deepEqual(await heroStage({ src: '/images/nope.jpg' }), { plane: '#26231F', w: 0, h: 0 });
  assert.ok(luminance([255, 255, 255]) > 0.99);
});
