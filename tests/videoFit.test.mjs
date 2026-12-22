import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, coverage, classifyVideo, isPublisherVideo, parseDurationSeconds } from '../src/lib/videoFit.mjs';
import { applyVideoOverrides, countHidden } from '../src/lib/productVideos.mjs';

const base = { channel: 'Vendor', ageYears: 2, duration: 'PT4M10S', shared: 1 };

test('tokenize normalizes punctuation and accents', () => {
  assert.deepEqual(tokenize("Ozone 12 — Café's"), ['ozone', '12', 'cafes']);
});
test('coverage ignores generic words', () => {
  assert.equal(coverage('Zebra Bundle', 'Zebra tutorial').ratio, 1);
  assert.equal(coverage('Lines', 'My new plugin has a problem').hits, 0);
});
test('video with the product name in the title is safe', () => {
  const r = classifyVideo({ ...base, name: '73 JR Preamp', title: 'Heritage Audio - 73 JR Preamp Plugin DEMOS' });
  assert.equal(r.cls, 'safe');
});
test('unrelated videos are unfit', () => {
  assert.equal(classifyVideo({ ...base, name: 'Lines', title: 'My new plugin has a problem...', channel: 'HAINBACH' }).cls, 'unfit');
  assert.ok(classifyVideo({ ...base, name: 'TDR Special Filters Bundle', title: 'ypsilon', channel: 'Olafur Arnalds - Topic' }).reasons.includes('music-topic-channel'));
});
test('channel-only match is not enough', () => {
  const r = classifyVideo({ ...base, name: 'Excite Audio Bundle', title: 'The Sound of the Future | Evolve Elastic', channel: 'Excite Audio' });
  assert.equal(r.cls, 'review');
  assert.ok(r.reasons.includes('product-not-in-title'));
});
test('shared, very old, short and upgrade videos are not safe', () => {
  assert.equal(classifyVideo({ ...base, name: 'Waves CLA-76', title: 'CLA-76 Tips', channel: 'Waves Audio', shared: 2 }).cls, 'review');
  assert.equal(classifyVideo({ ...base, name: 'Sylenth1', title: 'Sylenth1 demo', ageYears: 19 }).cls, 'review');
  assert.equal(classifyVideo({ ...base, name: 'Sylenth1', title: 'Sylenth1 demo', ageYears: 11 }).cls, 'safe');
  assert.equal(classifyVideo({ ...base, name: 'Sylenth1', title: 'Sylenth1 demo', duration: 'PT12S' }).cls, 'unfit');
  assert.equal(classifyVideo({ ...base, name: 'Sylenth1', title: 'Sylenth1 demo', duration: 'PT45S' }).cls, 'safe');
  assert.equal(classifyVideo({ ...base, name: 'UAD LUNA Studio', title: 'Introducing LUNA 3.0', channel: 'Universal Audio' }).cls, 'safe');
  assert.equal(classifyVideo({ ...base, name: 'GX-80', title: 'GX-80 | Cherry Audio', shared: 2 }).cls, 'safe');
  assert.equal(coverage('Effectrix 2', 'Effectrix2 Trailer').ratio, 1);
  assert.equal(classifyVideo({ ...base, name: 'Ozone 12 Advanced Update', title: 'Ozone 12 Is Here' }).cls, 'review');
});
test('region allow-list without US is unfit', () => {
  assert.ok(classifyVideo({ ...base, name: 'Foo Synth', title: 'Foo Synth demo', regionAllowed: ['DE', 'FR'] }).reasons.includes('region-restricted'));
});
test('duration parser', () => {
  assert.equal(parseDurationSeconds('PT1H2M3S'), 3723);
  assert.equal(parseDurationSeconds('PT45S'), 45);
});
test('publisher status is channel-ID based and requires a safe fit', () => {
  const trusted = { UCgood: 'ujam' };
  assert.equal(isPublisherVideo({ channelId: 'UCgood', name: 'UJAM Amber 2', fitClass: 'safe' }, trusted), true);
  assert.equal(isPublisherVideo({ channelId: 'UCother', name: 'UJAM Amber 2', fitClass: 'safe' }, trusted), false);
  assert.equal(isPublisherVideo({ channelId: 'UCgood', name: 'UJAM Amber 2', fitClass: 'review' }, trusted), false);
  assert.equal(isPublisherVideo({ channelId: 'UCgood', name: 'Other Thing', fitClass: 'safe' }, trusted), false);
});
test('overrides hide videos and force official=false without mutating the source', () => {
  const raw = { A: { video_id: 'aaaaaaaaaaa', official: true }, B: { video_id: 'bbbbbbbbbbb', official: true }, C: { video_id: 'ccccccccccc' } };
  const out = applyVideoOverrides(raw, { A: { hide: true, reason: 'x' }, B: { official: false } });
  assert.deepEqual(Object.keys(out), ['B', 'C']);
  assert.equal(out.B.official, false);
  assert.equal(raw.B.official, true);
  assert.equal(countHidden(raw, { A: { hide: true } }), 1);
  assert.deepEqual(applyVideoOverrides(raw, {}), raw);
});
