// What a deal card says about the product itself: a kind chip ("Reverb") and one short line of what it does.
// Pure functions, build time only. No generated text: the line comes from existing sourced data
// (validated tagline, Plugin Boutique product-page bullets) and, when all of those are missing,
// from the hand-written kind dictionary below.
import { evidenceLine, shortDate, money, discountFloor } from './dealDisplay.mjs';

export const MAX_SUPPORT_CHARS = 72;

// Hand-written. chip = what the kind is called; gist = what that kind of plugin does, for someone who has never used one.
export const KINDS = {
  synth: { chip: 'Synth', gist: 'Makes sounds from scratch: bass, leads, pads and more.' },
  instrument: { chip: 'Instrument', gist: 'Playable instrument sounds you trigger from a keyboard or MIDI.' },
  kontakt: { chip: 'Sampled instrument', gist: 'Recorded real instruments you play from a keyboard, run inside Kontakt.' },
  sampler: { chip: 'Sampler', gist: 'Loads recordings and lets you play them like an instrument.' },
  drums: { chip: 'Drum machine', gist: 'Builds drum beats and patterns from kicks, snares and hats.' },
  reverb: { chip: 'Reverb', gist: 'Adds the space of a room, hall or plate so sounds feel less dry.' },
  delay: { chip: 'Delay', gist: 'Repeats a sound like an echo, from short slaps to long trails.' },
  eq: { chip: 'EQ', gist: 'Boosts or cuts bass, mids and treble to shape a sound.' },
  compressor: { chip: 'Compressor', gist: 'Evens out loud and quiet parts so a sound sits steady in the mix.' },
  limiter: { chip: 'Limiter', gist: 'Stops peaks from clipping and makes a track louder.' },
  gate: { chip: 'Gate', gist: 'Mutes a track below a set volume to cut noise between notes.' },
  transient: { chip: 'Transient shaper', gist: 'Adds or softens the attack of drums and other punchy sounds.' },
  deesser: { chip: 'De-esser', gist: 'Tames harsh S and T sounds in vocals.' },
  'tape-saturation': { chip: 'Tape saturation', gist: 'The warm, slightly distorted sound of analog tape machines.' },
  saturation: { chip: 'Saturation', gist: 'Adds warmth and grit by gently overdriving a sound.' },
  distortion: { chip: 'Distortion', gist: 'Adds crunch and grit, from mild drive to harsh fuzz.' },
  amp: { chip: 'Amp simulator', gist: 'Recreates guitar and bass amps and speaker cabinets on your computer.' },
  'channel-strip': { chip: 'Channel strip', gist: 'EQ, compression and more in one plugin for quick mixing.' },
  mastering: { chip: 'Mastering', gist: 'Final polish for a finished track: balance, loudness and clarity.' },
  'multi-effect': { chip: 'Multi-effect', gist: 'Several effects in one plugin, ready to reshape a sound quickly.' },
  vocal: { chip: 'Vocal', gist: 'Tools for tuning, polishing and transforming singing and speech.' },
  filter: { chip: 'Filter', gist: 'Cuts or boosts parts of the sound to add tone and movement.' },
  modulation: { chip: 'Modulation', gist: 'Adds movement and width: sweeping, swirling or pulsing effects.' },
  pitch: { chip: 'Pitch effect', gist: 'Shifts the pitch of a sound or stacks harmony voices on it.' },
  width: { chip: 'Stereo width', gist: 'Makes a mix sound wider and bigger across the speakers.' },
  enhancer: { chip: 'Enhancer', gist: 'Brightens dull sounds and adds presence and punch.' },
  granular: { chip: 'Granular effect', gist: 'Chops sound into tiny grains for textures, glitches and ambience.' },
  'drum-tool': { chip: 'Drum tool', gist: 'Effects and helpers made for drums: punch, room and grit.' },
  vocoder: { chip: 'Vocoder', gist: 'Robot-style voice effect that makes an instrument seem to talk.' },
  'midi-tool': { chip: 'MIDI tool', gist: 'Helps write chords, melodies and patterns without deep music theory.' },
  repair: { chip: 'Audio repair', gist: 'Removes noise, hum and clicks from recordings.' },
  editor: { chip: 'Audio editor', gist: 'Cut, clean up and edit audio recordings.' },
  analyzer: { chip: 'Analyzer', gist: 'Shows level, frequency and loudness so you can check a mix by eye.' },
  daw: { chip: 'DAW', gist: 'Full music-making software for recording, arranging and mixing songs.' },
  utility: { chip: 'Utility', gist: 'A handy mixing helper for gain, panning and routing.' },
  dj: { chip: 'DJ tool', gist: 'Effects and tools for DJ sets and live mixing.' },
  'bundle-effects': { chip: 'Effects bundle', gist: 'A collection of effect plugins sold together at one price.' },
  'bundle-instruments': { chip: 'Instrument bundle', gist: 'A collection of instruments sold together at one price.' },
  'bundle-mix': { chip: 'Mixing bundle', gist: 'Mixing and mastering plugins sold together at one price.' },
  'vocal-synth': { chip: 'Vocal synth', gist: 'Turns lyrics and MIDI notes into sung vocals.' },
  resonance: { chip: 'Resonance suppressor', gist: 'Finds and softens harsh resonant peaks in a sound.' },
  expansion: { chip: 'Sound expansion', gist: 'Extra sounds for a synth you already own.' },
  bundle: { chip: 'Plugin bundle', gist: 'Several plugins sold together at one price.' },
};

// Plugin Boutique sub-category (the "96-Tape-Emulation" part of the product URL, number and trailing dash removed) -> kind.
export const KIND_BY_PB = {
  synth: 'synth', 'vocal-synth': 'vocal-synth', 'virtual-instruments': 'instrument', 'virtual-instrument': 'instrument', 'expansion-packs': 'instrument',
  'kontakt-instrument': 'kontakt', sampler: 'sampler', 'drum-machine': 'drums', 'drum-synth': 'drums', groovebox: 'drums',
  reverb: 'reverb', delay: 'delay', echo: 'delay', eq: 'eq', compressor: 'compressor', 'dynamics-processor': 'compressor', limiter: 'limiter', gate: 'gate',
  'transient-shaper': 'transient', 'de-esser': 'deesser', 'tape-emulation': 'tape-saturation', saturation: 'saturation', distortion: 'distortion', 'bit-crusher': 'distortion',
  'amp-simulator': 'amp', 'channel-strip': 'channel-strip', 'mastering-suite': 'mastering', mastering: 'mastering', preamp: 'channel-strip',
  'multi-effect': 'multi-effect', 'vocal-processing': 'vocal', filter: 'filter',
  chorus: 'modulation', flanger: 'modulation', phaser: 'modulation', tremolo: 'modulation', modulator: 'modulation',
  'pitch-shifter': 'pitch', harmonizer: 'pitch', 'frequency-shifter': 'pitch', 'stereo-width': 'width', enhancer: 'enhancer', 'granular-fx': 'granular',
  'drum-fx': 'drum-tool', 'drum-tools': 'drum-tool', vocoder: 'vocoder', 'music-theory-tools': 'midi-tool', 'midi-arp': 'midi-tool', sequencer: 'midi-tool',
  'audio-restoration': 'repair', 'audio-editor': 'editor', 'sound-editor': 'editor', 'referencing-tools': 'analyzer', metering: 'analyzer', 'spectral-analysis': 'analyzer',
  daw: 'daw', utility: 'utility', 'dj-tools': 'dj',
  'effects-bundles': 'bundle-effects', 'instrument-bundles': 'bundle-instruments', 'complete-collection': 'bundle', 'various-category': 'bundle', 'mix-master': 'bundle-mix',
};

// Products whose PB sub-category names the wrong kind (found in the round-6 audit, LOW-1). Keyed by the numeric PB product id in the URL.
export const KIND_BY_PB_ID = { 14846: 'mastering', 8320: 'resonance', 7683: 'expansion' };

// Site category (categoryInference) -> kind, used only when the URL has no Plugin Boutique sub-category. "Effects" is too generic to name.
const KIND_BY_CATEGORY = {
  Synth: 'synth', Instrument: 'instrument', Drums: 'drums', Reverb: 'reverb', Delay: 'delay', EQ: 'eq', Compressor: 'compressor', Limiter: 'limiter',
  Mastering: 'mastering', Saturation: 'saturation', Vocal: 'vocal', Utility: 'utility', Bundle: 'bundle',
};

export function pbKindKey(url) {
  const m = /(?:^|\/)product\/\d+-[^/]+\/\d+-([^/]+)\//i.exec(String(url ?? ''));
  return m ? m[1].replace(/-+$/, '').toLowerCase() : null;
}

export function pbProductId(url) {
  const m = /(?:^|\/)product\/\d+-[^/]+\/\d+-[^/]+\/(\d+)-/i.exec(String(url ?? ''));
  return m ? Number(m[1]) : null;
}

export function kindFor({ pbUrl, category } = {}) {
  const id = KIND_BY_PB_ID[pbProductId(pbUrl)] ?? KIND_BY_PB[pbKindKey(pbUrl)] ?? KIND_BY_CATEGORY[category] ?? null;
  return id ? { id, ...KINDS[id] } : null;
}

export const allSupportWords = () => Object.values(KINDS).flatMap(k => [k.chip, k.gist]);

const list = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '');
// Product-page text may describe the product; it may not sell it or quote a price.
const SELLING = /[$€£%]|\b(?:sale|off|discount|deal|save|saving|limited|buy|offer|bonus|free|coupon|bundle|upgrade|crossgrade)\b|!/i;
// Setup and compatibility bullets say nothing about what the plugin is.
const NOT_A_DESCRIPTION = /\b(?:require[sd]?|compatib\w*|iLok|licen[cs]\w*|interfaces?|hardware|DSP|CPU|RAM|VST3?|AU|AAX|NKS|install\w*|download\w*|updates?|authori[sz]\w*|activat\w*|supports?|versions?)\b/i;
// Hype, spec-sheet counts and "new in this version" notes are not descriptions either.
const HYPE = /\b(?:best|most|ultimate|legendary|revered|probably|authentic|unique|extreme|supernatural|iconic|amazing|perfect|incredible|huge|massive|stunning|classic|essential|exclusive|partnership|presets?|new)\b/i;
// A bullet describes what the plugin does when it opens with what you can do with it.
const DOES = /^(?:adds?|mix(?:es)?|choose|records?|widen|gets?|gives?|sculpt|access|creates?|shape|turns?|plays?|builds?|makes?|blends?|tames?|boosts?|cuts?|routes?|combines?|includes?|enrich|dial|craft|transforms?|controls?|smooth|sharpen|fatten|clean|removes?|reduces?|enhances?|generates?|warms?|designs?|morphs?|explore|process|shifts?|slices?|stacks?|captures?|models?|emulates?|recreates?|delivers?|features?|provides?|offers?|turn|use|play|load|blend|stretch|bend|tune|detect|analy[sz]es?|monitor|compare|measure)\b/i;
const TRAILING_WEAK = /[\s,;:\-–—]+(?:and|or|with|of|a|an|the|to|for|in|on|at|by|from|into|plus)?$/i;

export function cutAtWord(text, max = MAX_SUPPORT_CHARS) {
  const t = str(text);
  if (t.length <= max) return t;
  let cut = t.slice(0, max + 1);
  cut = cut.slice(0, Math.max(cut.lastIndexOf(' '), 0)).trim();
  let prev;
  do { prev = cut; cut = cut.replace(TRAILING_WEAK, '').trim(); } while (cut !== prev);
  return cut.replace(/[,;:]+$/, '');
}

function fitsAsLine(text) {
  const t = str(text);
  return t.length >= 12 && t.length <= MAX_SUPPORT_CHARS && t.split(' ').length >= 4 && /^[A-Z]/.test(t) && !SELLING.test(t) && !NOT_A_DESCRIPTION.test(t) && !HYPE.test(t) && !/https?:|www\./i.test(t);
}

export function supportLine({ tagline, content } = {}) {
  const t = str(tagline);
  if (t) return { text: cutAtWord(t), source: 'tagline' };
  if (content && content.status === 'ok') {
    const feature = list(content.features).map(f => str(f?.text)).find(t => fitsAsLine(t) && DOES.test(t));
    if (feature) return { text: feature, source: 'feature' };
  }
  return { text: null, source: null };
}

// What a bundle holds, read only from sourced text: the plugin_facts `included_quote` and the Plugin Boutique
// product-page bullets. A count needs a leading "N plugins/effects/instruments/..." in that text; names are kept only
// when the source itself lists them in parentheses or after a colon. Nothing is inferred; no match -> null.
const COUNT_NOUN = /^(\d{1,3})\+?\s+((?:[A-Za-z-]+\s+){0,2}(?:plug-?ins?|effects?|instruments?|modules?|synths?|processors?|tools?|sections?))\b/i;
const NAME_LIST_BREAK = /\b(?:with|plus|from|all|and more|etc)\b|[+.!]/i;
const MAX_BUNDLE_NAMES = 3;

function namesFrom(rest) {
  const m = /^\s*(?:\(([^()]+)\)|:\s*(.+))/.exec(rest);
  const raw = str(m?.[1] ?? m?.[2] ?? '');
  if (!raw || NAME_LIST_BREAK.test(raw)) return [];
  const names = raw.split(/\s*,\s*/).map(str).filter(Boolean);
  // "A, B, C, D" are labels, not product names.
  return names.length >= 2 && names.every(n => n.length >= 2 && n.length <= 28) ? names : [];
}

export function bundleContents({ facts, content } = {}) {
  const sources = [];
  if (facts?.included_quote && Number(facts.included_count) > 0) sources.push(str(facts.included_quote));
  if (content?.status === 'ok') for (const f of list(content.features)) sources.push(str(f?.text));
  for (const text of sources) {
    const m = COUNT_NOUN.exec(text);
    if (!m) continue;
    return { count: Number(m[1]), noun: m[2].toLowerCase(), names: namesFrom(text.slice(m[0].length)) };
  }
  return null;
}

export function bundleContentsLine(c) {
  if (!c) return null;
  const head = `Includes ${c.count} ${c.noun}`;
  if (!c.names.length) return head;
  const shown = c.names.slice(0, MAX_BUNDLE_NAMES);
  return `${head}: ${shown.join(', ')}${c.names.length > shown.length ? ' and more' : ''}`;
}

export function cardSupport({ tagline, content, pbUrl, category, health = null, facts = null } = {}) {
  const kind = kindFor({ pbUrl, category });
  const contents = kind?.id?.startsWith('bundle') ? bundleContentsLine(bundleContents({ facts, content })) : null;
  const base = supportLine({ tagline, content });
  // A bare count keeps the product's own description after it; a named list stands alone.
  const line = !contents ? base : contents.includes(':') || !base.text ? { text: contents, source: 'contents' } : { text: `${contents}. ${base.text}`, source: 'contents' };
  const text = line.text ?? kind?.gist ?? null;
  return {
    chip: kind?.chip ?? null,
    gist: kind?.gist ?? null,
    text,
    source: line.text ? line.source : kind ? 'kind' : null,
    // A removed deal keeps its product facts but must not carry a "why buy now" price note.
    priceNote: health !== 'ended' && health !== 'link_broken',
  };
}

// Up to three short reasons under the hero price. Every one is a fact the card already holds.
export function heroReasons(card, { content } = {}) {
  if (!card || card.health === 'ended' || card.health === 'link_broken') return [];
  const out = [];
  const trusted = card.trust === 'ok' && !card.aboveUsual;
  if (trusted && ['new-low', 'matches-low'].includes(card.rarity?.type)) out.push({ kind: 'low', text: evidenceLine(card) });
  if (card.until) out.push({ kind: 'ends', text: `Ends ${shortDate(card.until)}` });
  const includes = content?.status === 'ok' ? list(content.features).map(f => str(f?.text)).find(t => /^includes?\b/i.test(t) && t.length <= 60 && !SELLING.test(t)) : null;
  if (includes) out.push({ kind: 'includes', text: includes });
  if (trusted && card.regular > card.current) {
    const n = card.fullPriceChecks ?? 0;
    out.push(card.observedRegular && n >= 3
      ? { kind: 'regular', text: `Regular price ${money(card.observedRegular)} (${n} full-price checks)` }
      : { kind: 'regular', text: `${discountFloor(card.regular, card.current)}% under the ${money(card.regular)} list price` });
  }
  return out.slice(0, 3);
}
