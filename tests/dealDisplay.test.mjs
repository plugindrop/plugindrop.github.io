import test from 'node:test';
import assert from 'node:assert/strict';
import { capGroupedNotes, discountFloor, daysLeft, daysLeftLabel, priceParts, money, badgeFor, pickHeroes, heroEligible, evidenceLine, rarityHolds, capRepeatedNotes, heroEvidence, utcIsoDate } from '../src/lib/dealDisplay.mjs';

test('discountFloor floors like Plugin Boutique and survives float noise', () => {
  assert.equal(discountFloor(199, 39), 80);          // 80.4
  assert.equal(discountFloor(100, 71), 29);          // 28.999999 in floats
  assert.equal(discountFloor(149, 69), 53);          // 53.69 floors, never rounds up to 54
  assert.equal(discountFloor(29, 14), 51);           // 51.72
  assert.equal(discountFloor(100, 100), 0);
  assert.equal(discountFloor(100, 120), 0);
  assert.equal(discountFloor(0, 10), 0);
  assert.equal(discountFloor('x', 10), 0);
  assert.equal(discountFloor(1000, 1), 99);          // never claims 100%
});

test('daysLeft is calendar based and flags ended sales', () => {
  assert.equal(daysLeft('2026-12-31', '2026-12-23'), 8);
  assert.equal(daysLeft('2026-12-23', '2026-12-23'), 0);
  assert.equal(daysLeft('2026-12-22', '2026-12-23'), -1);
  assert.equal(daysLeft(null, '2026-12-23'), null);
  assert.equal(daysLeftLabel(8), '8 days left');
  assert.equal(daysLeftLabel(1), '1 day left');
  assert.equal(daysLeftLabel(0), 'Ends today');
  assert.equal(daysLeftLabel(-3), 'Ended');
  assert.equal(daysLeftLabel(null), '');
  assert.equal(utcIsoDate(new Date('2026-01-05T23:30:00Z')), '2026-01-05');
});

test('price formatting keeps cents separate for the superscript', () => {
  assert.deepEqual(priceParts(39), { whole: '$39', cents: '' });
  assert.deepEqual(priceParts(24.99), { whole: '$24', cents: '99' });
  assert.deepEqual(priceParts(1299), { whole: '$1,299', cents: '' });
  assert.equal(money(24.9), '$24.90');
});

test('badge only shows a percentage for a trusted list price', () => {
  assert.deepEqual(badgeFor({ trust: 'ok', regular: 199, current: 39 }), { kind: 'pct', pct: 80, text: '-80%' });
  assert.deepEqual(badgeFor({ trust: 'always_on_sale', regular: 299, current: 9 }), { kind: 'usually', text: 'Usually on sale' });
  assert.deepEqual(badgeFor({ trust: 'unverified', regular: 149, current: 29 }), { kind: 'list', text: 'List $149' });
  assert.equal(badgeFor({ trust: 'unverified', regular: 20, current: 29 }).kind, 'none');
});

const card = (o = {}) => ({ key: 'A', trust: 'ok', off: 50, current: 10, regular: 20, until: '2026-12-31', image: { src: '/a.jpg', kind: 'product', w: 400, h: 400 }, ...o });
test('hero must be trusted, running, healthy and pictured', () => {
  const today = '2026-12-23';
  assert.ok(heroEligible(card(), today));
  assert.ok(!heroEligible(card({ trust: 'always_on_sale' }), today));
  assert.ok(!heroEligible(card({ trust: 'unverified' }), today));
  assert.ok(!heroEligible(card({ health: 'ended' }), today));
  assert.ok(!heroEligible(card({ health: 'link_broken' }), today));
  assert.ok(heroEligible(card({ health: 'unverified' }), today));
  assert.ok(!heroEligible(card({ until: '2026-12-22' }), today));
  assert.ok(!heroEligible(card({ image: { kind: 'typographic' } }), today));
  assert.ok(!heroEligible(card({ aboveUsual: true }), today));
});

test('pickHeroes prefers square pictures, then discount; expired ones drop out', () => {
  const cards = [
    card({ key: 'wide', off: 90, until: '2027-01-20', image: { src: '/w', kind: 'product', w: 625, h: 203 } }),
    card({ key: 'sq60', off: 60 }),
    card({ key: 'sq80', off: 80 }),
    card({ key: 'low', off: 70, rarity: { type: 'new-low' } }),
    card({ key: 'dead', off: 99, until: '2026-12-22' }),
  ];
  assert.deepEqual(pickHeroes(cards, { todayIso: '2026-12-23' }).map(c => c.key), ['sq80', 'low', 'sq60']);
  // The leader ends: the next candidate takes over.
  assert.deepEqual(pickHeroes(cards, { todayIso: '2027-01-02' }).map(c => c.key), ['wide']);
});

test('evidence lines never overclaim', () => {
  assert.equal(evidenceLine(card({ rarity: { type: 'new-low' } })), "Lowest price we've recorded");
  assert.equal(evidenceLine(card({ rarity: { type: 'new-low', ref: { low: 40, month: 'Jun 2026' } } })), 'Below its $40 low of Jun 2026');
  assert.equal(evidenceLine(card({ current: 39.5, rarity: { type: 'matches-low', ref: { low: 39.5, month: 'Nov 2026' } } })), 'Same as its $39.50 low of Nov 2026');
  assert.equal(evidenceLine(card({ trust: 'always_on_sale', saleShare: 0.97 })), 'On sale in 97% of our checks');
  assert.equal(evidenceLine(card({ trust: 'always_on_sale' })), '');
  assert.equal(evidenceLine(card({ trust: 'unverified' })), 'No full-price history yet');
  assert.equal(evidenceLine(card()), 'Ends Dec 31');
  assert.equal(evidenceLine(card({ aboveUsual: true, chips: ['Was $9 on sale in Oct 2026'] })), 'Was $9 on sale in Oct 2026');
  assert.equal(heroEvidence(card({ rarity: { type: 'new-low' }, observedRegular: 199, fullPriceChecks: 18, regular: 199, current: 39 })), "Lowest price we've recorded \u00b7 regular price $199 (18 full-price checks)");
  assert.equal(heroEvidence(card({ regular: 149, current: 69, off: 53 })), '53% under the $149 list price');
});

test('pickHeroes judges the large picture shape and avoids dark-barred images', () => {
  const card = (key, image, off) => ({ key, trust: 'ok', health: 'live', current: 10, off, image: { src: '/a.jpg', kind: 'photo', ...image } });
  const wide = card('wide', { w: 400, h: 300, largeW: 625, largeH: 364 }, 87);
  const square = card('square', { w: 400, h: 300, largeW: 625, largeH: 625 }, 80);
  const barred = card('barred', { w: 400, h: 300, largeW: 625, largeH: 625, darkFrac: 0.3 }, 85);
  assert.deepEqual(pickHeroes([wide, barred, square], { todayIso: '2026-12-23', limit: 3 }).map(c => c.key), ['square', 'wide', 'barred']);
});

test('a price note that would repeat on a page is kept for the first two cards only', () => {
  const cards = ['a', 'b', 'c', 'd'].map(key => card({ key, evidence: 'Was $19.99 on sale in Nov 2026' })).concat(card({ key: 'e', evidence: 'Ends Dec 31' }));
  const out = capRepeatedNotes(cards);
  assert.deepEqual(out.map(c => c.evidence), ['Was $19.99 on sale in Nov 2026', 'Was $19.99 on sale in Nov 2026', '', '', 'Ends Dec 31']);
  assert.equal(cards[2].evidence, 'Was $19.99 on sale in Nov 2026'); // input untouched
  assert.deepEqual(capRepeatedNotes(cards, 4).map(c => c.evidence).filter(Boolean).length, 5);
});

test('low-price evidence is dropped when the shown price contradicts it', () => {
  // price equals the earlier low: "Below its $49 low" would be false
  assert.equal(evidenceLine(card({ current: 49, until: null, rarity: { type: 'new-low', ref: { low: 49, month: 'Sep 2026' } } })), '');
  // price above the earlier low cannot "match" it
  assert.equal(evidenceLine(card({ current: 59, until: null, rarity: { type: 'matches-low', ref: { low: 49, month: 'Sep 2026' } } })), '');
  assert.equal(evidenceLine(card({ current: 39, rarity: { type: 'new-low', ref: { low: 49, month: 'Sep 2026' } } })), 'Below its $49 low of Sep 2026');
  assert.equal(evidenceLine(card({ current: 49, rarity: { type: 'matches-low', ref: { low: 49, month: 'Sep 2026' } } })), 'Same as its $49 low of Sep 2026');
  assert.equal(rarityHolds({ type: 'new-low', ref: { low: 9, month: 'Oct 2026' } }, 9), false);
  assert.equal(rarityHolds({ type: 'new-low', ref: { low: 9, month: 'Oct 2026' } }, 7), true);
  assert.equal(rarityHolds({ type: 'deeper-than-usual' }, 9), true);
});

test('capRepeatedNotes also caps a repeated kind sentence and the "Usually on sale" tag after the 2nd card', () => {
  const mk = (key, extra = {}) => card({ key, evidence: '', trust: 'always_on_sale', support: { chip: 'Sampled instrument', text: 'Recorded real instruments you play.', source: 'kind' }, ...extra });
  const out = capRepeatedNotes(['a', 'b', 'c', 'd'].map(k => mk(k)));
  assert.deepEqual(out.map(c => c.support.text), ['Recorded real instruments you play.', 'Recorded real instruments you play.', null, null]);
  assert.deepEqual(out.map(c => c.usuallyTag), [undefined, undefined, false, false]);
  assert.equal(out[2].support.chip, 'Sampled instrument'); // the kind chip stays
  // a product's own tagline is never blanked
  const own = ['a', 'b', 'c'].map(k => mk(k, { support: { chip: 'Reverb', text: 'Plate reverb', source: 'tagline' } }));
  assert.deepEqual(capRepeatedNotes(own).map(c => c.support.text), ['Plate reverb', 'Plate reverb', 'Plate reverb']);
});

test('capGroupedNotes caps across groups in page order and keeps each group shape', () => {
  const g = (...keys) => keys.map(key => card({ key, evidence: 'Ends Dec 31' }));
  const out = capGroupedNotes([g('a', 'b'), g('c'), g('d', 'e')]);
  assert.deepEqual(out.map(x => x.length), [2, 1, 2]);
  assert.deepEqual(out.flat().map(c => c.evidence), ['Ends Dec 31', 'Ends Dec 31', '', '', '']);
});
