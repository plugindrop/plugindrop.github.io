import test from 'node:test';
import assert from 'node:assert/strict';
import { pushNewsletterSignup } from '../src/lib/newsletterSignal.mjs';

test('without gtag it pushes an arguments-style event to dataLayer', () => {
  const win = { dataLayer: [] };
  assert.equal(pushNewsletterSignup(win, { placement: 'article-mid', interests: 2, slug: 'best-free-eq-vst-plugins' }), true);
  const [e] = win.dataLayer;
  assert.deepEqual([e[0], e[1]], ['event', 'newsletter_signup']);
  assert.deepEqual(e[2], { placement: 'article-mid', interests_count: 2, page_slug: 'best-free-eq-vst-plugins' });
});

test('with gtag it calls gtag and never includes an email', () => {
  const calls = [];
  const win = { dataLayer: [], gtag: (...a) => calls.push(a) };
  pushNewsletterSignup(win, { placement: 'footer', email: 'a@b.c' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1], 'newsletter_signup');
  assert.ok(!JSON.stringify(calls).includes('a@b.c'));
});

test('no window => false, no throw', () => assert.equal(pushNewsletterSignup(null), false));
