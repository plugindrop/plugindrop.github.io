import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_SUPPORT_CHARS, KINDS, KIND_BY_PB, pbKindKey, kindFor, supportLine, cardSupport, heroReasons, allSupportWords } from '../src/lib/cardSupport.mjs';

const TAPE = 'https://www.pluginboutique.com/product/2-Effects/96-Tape-Emulation/3416-Tape-Saturation';

test('the PB sub-category is read from the product URL; store-direct and search links have none', () => {
  assert.equal(pbKindKey(TAPE), 'tape-emulation');
  assert.equal(pbKindKey('https://www.pluginboutique.com/product/3-Studio-Tools/51-Audio-Restoration-/1-X'), 'audio-restoration');
  assert.equal(pbKindKey('https://www.pluginboutique.com/product/2-Effects/53-Multi-Effect-/9-Y'), 'multi-effect');
  assert.equal(pbKindKey('https://www.spitfireaudio.com/albion-one'), null);
  assert.equal(pbKindKey('https://www.pluginboutique.com/search?q=x'), null);
  assert.equal(pbKindKey('/product/2-Effects/17-Reverb/13674-Renaissance-Reverb'), 'reverb');
  assert.equal(pbKindKey(undefined), null);
});

test('kind dictionary is hand-written: small, short, plain, and every PB key points at a real kind', () => {
  const ids = Object.keys(KINDS);
  assert.ok(ids.length >= 20 && ids.length <= 45, `kinds=${ids.length}`);
  for (const [id, k] of Object.entries(KINDS)) {
    assert.ok(k.chip && k.chip.length <= 20, `${id} chip`);
    assert.ok(k.gist.split(/\s+/).length <= 20, `${id} gist words`);
    assert.ok(k.gist.length <= MAX_SUPPORT_CHARS, `${id} gist chars ${k.gist.length}`);
    assert.doesNotMatch(k.gist, /\$|%|\bsale\b|\boff\b|\bbest\b|\bamazing\b|\bpremium\b/i, id);
  }
  for (const [pb, id] of Object.entries(KIND_BY_PB)) assert.ok(KINDS[id], `${pb} -> ${id}`);
});

test('kindFor: PB sub-category first, inferred category second, generic "Effects" gives nothing', () => {
  assert.equal(kindFor({ pbUrl: TAPE, category: 'Saturation' }).chip, 'Tape saturation');
  assert.equal(kindFor({ pbUrl: 'https://www.spitfireaudio.com/x', category: 'Instrument' }).chip, 'Instrument');
  assert.equal(kindFor({ pbUrl: 'https://www.spitfireaudio.com/x', category: 'Effects' }), null);
  assert.equal(kindFor({ pbUrl: 'https://www.pluginboutique.com/product/2-Effects/999-Unheard-Of/1-Z', category: 'Reverb' }).chip, 'Reverb');
  assert.equal(kindFor({}), null);
});

test('supportLine order: validated tagline > product-page feature > nothing (the overview is marketing prose and is not used)', () => {
  const content = { status: 'ok', features: [{ text: 'Choose from halls, chambers and plates' }], overview: 'A fine reverb.' };
  assert.deepEqual(supportLine({ tagline: 'Plate reverb for vocals', content }), { text: 'Plate reverb for vocals', source: 'tagline' });
  assert.deepEqual(supportLine({ content }), { text: 'Choose from halls, chambers and plates', source: 'feature' });
  assert.deepEqual(supportLine({ content: { status: 'ok', features: [], overview: 'Warm tape sound for any track. It has more.' } }), { text: null, source: null });
  assert.deepEqual(supportLine({ content: { status: 'no_source', features: [] } }), { text: null, source: null });
  assert.deepEqual(supportLine({}), { text: null, source: null });
});

test('supportLine: product-page text never carries price, discount or sales words, and respects the length cap', () => {
  const bad = ['Save 50% on this plugin today', 'Get it for $49 this week', 'Limited time offer on strings', 'Buy now and get a bonus pack', 'Free upgrade to version 3 included'];
  for (const text of bad) assert.equal(supportLine({ content: { status: 'ok', features: [{ text }] } }).text, null, text);
  const long = 'Choose from halls, chambers, plates and nine other reverb types with early reflections';
  assert.ok(long.length > MAX_SUPPORT_CHARS);
  assert.equal(supportLine({ content: { status: 'ok', features: [{ text: long }] } }).text, null);
  // a too-long first feature is skipped, the next fitting one is used
  assert.equal(supportLine({ content: { status: 'ok', features: [{ text: long }, { text: 'Includes all four reverb plates' }] } }).text, 'Includes all four reverb plates');
  assert.equal(supportLine({ content: { status: 'ok', features: [{ text: 'Adds warmth' }] } }).text, null); // under 3 words
  for (const text of ['Use with any audio interface, no hardware needed', 'Requires macOS 11 or later to run', 'Works in VST3, AU and AAX hosts']) assert.equal(supportLine({ content: { status: 'ok', features: [{ text }] } }).text, null, text);
  for (const text of ['4-pole resonant lowpass filter', 'Probably the best diode clipper on the market', '500+ Presets for instant playability', 'NEW: Instrument mode and a new guitar model', 'Visual reduction RMS meter here']) assert.equal(supportLine({ content: { status: 'ok', features: [{ text }] } }).text, null, text);
  assert.equal(supportLine({ content: { status: 'ok', features: [{ text: 'Layer FX and global FX' }] } }).text, null);
  assert.equal(supportLine({ content: { status: 'ok', features: [{ text: 'lower-case fragment that starts mid sentence' }] } }).text, null);
});

test('supportLine: a tagline that is over the cap is cut at a word boundary, never mid-word', () => {
  const out = supportLine({ tagline: 'Wavetable synth with two oscillators, sixteen voices of unison and a huge modulation matrix' });
  assert.ok(out.text.length <= MAX_SUPPORT_CHARS);
  assert.match(out.text, /^Wavetable synth with two oscillators/);
  assert.doesNotMatch(out.text, /\s(?:and|with|of|a|the|to|for)$/i);
});

test('cardSupport: chip + line; falls back to the kind gist; both missing -> empty; ended / link_broken still carry only product facts', () => {
  const full = cardSupport({ tagline: 'Add cohesion and weight to mixes with three tape machine types', pbUrl: TAPE, category: 'Saturation' });
  assert.equal(full.chip, 'Tape saturation');
  assert.equal(full.source, 'tagline');
  assert.ok(full.gist.length > 0);
  const gist = cardSupport({ pbUrl: TAPE, category: 'Saturation', content: { status: 'no_source' } });
  assert.equal(gist.source, 'kind');
  assert.equal(gist.text, KINDS['tape-saturation'].gist);
  const none = cardSupport({ pbUrl: 'https://x.test/p', category: 'Effects' });
  assert.deepEqual({ chip: none.chip, text: none.text, source: none.source }, { chip: null, text: null, source: null });
  for (const health of ['ended', 'link_broken']) {
    const s = cardSupport({ tagline: 'Plate reverb for vocals', pbUrl: TAPE, category: 'Reverb', health });
    assert.equal(s.text, 'Plate reverb for vocals');
    assert.equal(s.priceNote, false);
  }
  assert.equal(cardSupport({ tagline: 'x y z', pbUrl: TAPE }).priceNote, true);
});

test('heroReasons: only facts the card already holds; at most three; ended deals give none', () => {
  const base = { trust: 'ok', current: 39, regular: 199, off: 80, until: '2026-12-31', rarity: { type: 'matches-low' }, fullPriceChecks: 18, observedRegular: 199 };
  const r = heroReasons(base, { content: { status: 'ok', features: [{ text: 'Includes both tape machines and the bus' }] } });
  assert.deepEqual(r.map(x => x.kind), ['low', 'ends', 'includes']);
  assert.equal(r[0].text, 'Matches our lowest recorded price');
  assert.equal(r[1].text, 'Ends Dec 31');
  assert.equal(r[2].text, 'Includes both tape machines and the bus');
  // no rarity, no date, no "Includes" bullet -> only the backed regular price
  const plain = heroReasons({ ...base, rarity: null, until: null }, {});
  assert.deepEqual(plain.map(x => x.kind), ['regular']);
  assert.equal(plain[0].text, 'Regular price $199 (18 full-price checks)');
  // list price not backed by enough checks -> falls to "% under the list price"
  assert.equal(heroReasons({ ...base, rarity: null, until: null, fullPriceChecks: 1 }, {})[0].text, '80% under the $199 list price');
  // untrusted list price: no regular/percent claim at all
  assert.deepEqual(heroReasons({ ...base, trust: 'unverified', rarity: null, until: null }, {}), []);
  assert.deepEqual(heroReasons({ ...base, health: 'ended' }, {}), []);
  assert.deepEqual(heroReasons({ ...base, health: 'link_broken' }, {}), []);
  assert.ok(heroReasons(base, { content: { status: 'ok', features: [{ text: 'Includes a, b, c' }, { text: 'Includes d e f' }] } }).length <= 3);
});

test('allSupportWords lists every dictionary string so dist checks can look for banned wording', () => {
  assert.ok(allSupportWords().length >= Object.keys(KINDS).length * 2);
});

test('LOW-1: INTENSITY 2, RESO, ACE Studio and the Hive 2 Synthwave Expansion get their own kind, not the PB sub-category default', () => {
  const pb = (cat, id, slug) => `https://www.pluginboutique.com/product/${cat}/${id}/${slug}`;
  assert.equal(kindFor({ pbUrl: pb('2-Effects', '71-Dynamics-Processor', '14846-INTENSITY-2') }).chip, 'Mastering');
  assert.equal(kindFor({ pbUrl: pb('2-Effects', '71-Dynamics-Processor', '8320-RESO') }).chip, 'Resonance suppressor');
  assert.equal(kindFor({ pbUrl: pb('1-Instruments', '140-Vocal-Synth', '15409-ACE-Studio-2-0-Artist-Pro-Lifetime-License') }).chip, 'Vocal synth');
  assert.equal(kindFor({ pbUrl: pb('81-Bundles', '97-Various-Category', '7683-u-he-Hive-2-FREE-Synthwave-Expansion') }).chip, 'Sound expansion');
  // other products in the same PB sub-categories are unchanged
  assert.equal(kindFor({ pbUrl: pb('2-Effects', '71-Dynamics-Processor', '1-Other') }).chip, 'Compressor');
  assert.equal(kindFor({ pbUrl: pb('81-Bundles', '97-Various-Category', '2-Other') }).chip, 'Plugin bundle');
});
