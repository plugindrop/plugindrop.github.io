import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  pdClickKind, pdIsRepeat, pdGtagState, pdSafeParams, pdQueueRead, pdQueueAdd, pdReplayParams,
} from '../src/lib/clickQueue.mjs';

test('pdClickKind maps primary, middle and context gestures; ignores right-button auxclick', () => {
  assert.equal(pdClickKind('click', 0), 'primary');
  assert.equal(pdClickKind(undefined, 0), 'primary');
  assert.equal(pdClickKind('auxclick', 1), 'middle');
  assert.equal(pdClickKind('auxclick', 2), null);
  assert.equal(pdClickKind('contextmenu', 2), 'context');
  assert.equal(pdClickKind('mousedown', 0), null);
});

test('pdIsRepeat only matches the same key inside one second', () => {
  assert.equal(pdIsRepeat(null, 'a', 1000), false);
  assert.equal(pdIsRepeat({ key: 'a', at: 500 }, 'a', 1000), true);
  assert.equal(pdIsRepeat({ key: 'a', at: 500 }, 'b', 1000), false);
  assert.equal(pdIsRepeat({ key: 'a', at: 0 }, 'a', 1500), false);
});

test('pdGtagState distinguishes loaded, failed and pending', () => {
  assert.equal(pdGtagState({}), 'pending');
  assert.equal(pdGtagState({ __pdGtagFailed: 1 }), 'failed');
  assert.equal(pdGtagState({ __pdGtagLoaded: 1, __pdGtagFailed: 1 }), 'loaded');
});

test('pdSafeParams keeps only whitelisted descriptive fields and caps length', () => {
  const out = pdSafeParams({ slug: 'a', email: 'x@y.z', userId: 9, link_url: 'u'.repeat(500), chan: '', placement: null, link_text: 't'.repeat(200) });
  assert.deepEqual(Object.keys(out).sort(), ['link_text', 'link_url', 'slug']);
  assert.equal(out.link_url.length, 300);
  assert.equal(out.link_text.length, 100);
});

test('queue add/read: caps at 20, drops entries older than 7 days and malformed data', () => {
  const now = 10 * 86400000;
  let raw = null;
  for (let i = 0; i < 25; i++) raw = pdQueueAdd(raw, { n: 'pb_click', p: { slug: 's' + i }, t: now - i }, now);
  const items = pdQueueRead(raw, now);
  assert.equal(items.length, 20);
  assert.equal(items.at(-1).p.slug, 's24');
  const stale = pdQueueAdd(null, { n: 'pb_click', p: {}, t: now - 8 * 86400000 }, now);
  assert.equal(pdQueueRead(stale, now).length, 0);
  assert.deepEqual(pdQueueRead('not json', now), []);
  assert.deepEqual(pdQueueRead('{"a":1}', now), []);
  assert.deepEqual(pdQueueRead('[{"n":1,"t":"x"},null]', now), []);
});

test('pdReplayParams marks the event as queued with its delay and beacon transport', () => {
  const p = pdReplayParams({ n: 'pb_click', p: { slug: 'a', secret: 'x' }, t: 1000 }, 31000);
  assert.deepEqual(p, { slug: 'a', queued: 1, delay_s: 30, transport_type: 'beacon' });
});

test('pdEventName routes middle/context clicks to *_aux and leaves primary alone', async () => {
  const { pdEventName } = await import('../src/lib/clickQueue.mjs');
  assert.equal(pdEventName('pb_click', { click_type: 'primary' }), 'pb_click');
  assert.equal(pdEventName('pb_click', { click_type: 'middle' }), 'pb_click_aux');
  assert.equal(pdEventName('affiliate_click', { click_type: 'context' }), 'affiliate_click_aux');
  assert.equal(pdEventName('pb_click', {}), 'pb_click');
});
