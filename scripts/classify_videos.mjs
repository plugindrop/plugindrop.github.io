#!/usr/bin/env node
// Classify every product video as safe / review / unfit and write src/data/video_overrides.json.
// product_videos.json is read-only here. Usage:
//   node scripts/classify_videos.mjs --api <api_videos.json> [--report <dir>] [--dry]
// api_videos.json = YouTube Data API videos.list result ({found:{id:{title,channel,channelId,published,duration,...}}}).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { classifyVideo, isPublisherVideo, tokenize } from '../src/lib/videoFit.mjs';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const root = new URL('..', import.meta.url);
const videos = JSON.parse(readFileSync(new URL('src/data/product_videos.json', root), 'utf8'));
const api = JSON.parse(readFileSync(arg('--api'), 'utf8')).found;
const manual = JSON.parse(readFileSync(new URL('scripts/data/video_manual_decisions.json', root), 'utf8'));
const reportDir = arg('--report');
const NOW = Date.parse('2026-12-23T00:00:00Z');

// Videos shared by several products
const shareCount = {};
for (const v of Object.values(videos)) shareCount[v.video_id] = (shareCount[v.video_id] ?? 0) + 1;

// Trusted publisher channels: channel IDs behind stored official=true whose channel name is the brand
// that opens the product name (self-consistent), never an aggregator.
const AGGREGATORS = new Set(['plugin boutique', 'music marketing tv', 'plugin alliance']);
const AMBIGUOUS_FIRST = new Set(['native', 'plugin']);
const trusted = {};
for (const [name, v] of Object.entries(videos)) {
  const a = api[v.video_id];
  if (!a || v.official !== true || AGGREGATORS.has((a.channel ?? '').toLowerCase())) continue;
  const chTok = tokenize(a.channel).filter(t => !['official', 'music', 'audio', 'plugins', 'software', 'instruments', 'inc', 'tv'].includes(t));
  const nameJoin = tokenize(name).join('');
  // Brand key = first channel word when it is distinctive, else the first two words ("u-he" -> "uhe", "Native Instruments").
  const brand = chTok.length && chTok[0].length >= 4 && !AMBIGUOUS_FIRST.has(chTok[0]) ? chTok[0] : chTok.slice(0, 2).join('');
  if (brand && nameJoin.startsWith(brand)) trusted[a.channelId] = brand;
}

const rows = [];
for (const [name, v] of Object.entries(videos)) {
  const a = api[v.video_id] ?? {};
  const age = a.published ? (NOW - Date.parse(a.published)) / (365.25 * 864e5) : null;
  const fit = classifyVideo({ name, title: a.title ?? v.title, channel: a.channel ?? v.channel, channelId: a.channelId,
    ageYears: age ?? 0, duration: a.duration, regionBlocked: a.regionBlocked, regionAllowed: a.regionAllowed, shared: shareCount[v.video_id] });
  const m = manual[name];
  let cls = fit.cls, manualNote = null;
  if (m) { manualNote = m.reason; cls = m.decision === 'show' ? 'safe' : 'review'; }
  const publisher = isPublisherVideo({ channelId: a.channelId, name, fitClass: cls }, trusted);
  rows.push({ name, vid: v.video_id, src: v.source, title: a.title ?? v.title, channel: a.channel ?? v.channel, channelId: a.channelId,
    storedOfficial: v.official === true, publisher, cls, autoCls: fit.cls, reasons: fit.reasons, titleCov: +fit.titleCov.toFixed(2), allCov: +fit.allCov.toFixed(2),
    age: age === null ? null : +age.toFixed(1), shared: shareCount[v.video_id], manualNote });
}

const overrides = {};
for (const r of rows) {
  if (r.cls !== 'safe') overrides[r.name] = { hide: true, reason: `${r.cls}: ${r.reasons.join(',') || 'manual'}${r.manualNote ? ` (${r.manualNote})` : ''}` };
  else if (r.storedOfficial && !r.publisher) overrides[r.name] = { official: false, reason: 'official flag not backed by channel-ID + product match' };
}

const count = (f) => rows.filter(f).length;
const stats = {
  total: rows.length, safe: count(r => r.cls === 'safe'), review: count(r => r.cls === 'review'), unfit: count(r => r.cls === 'unfit'),
  manualShown: count(r => r.manualNote && r.cls === 'safe'), manualHidden: count(r => r.manualNote && r.cls !== 'safe'),
  officialStored: count(r => r.storedOfficial), officialAfter: count(r => r.cls === 'safe' && r.publisher),
  officialDowngradedVisible: count(r => r.cls === 'safe' && r.storedOfficial && !r.publisher),
  trustedChannels: Object.keys(trusted).length,
};
console.log(JSON.stringify(stats));
if (!process.argv.includes('--dry')) writeFileSync(new URL('src/data/video_overrides.json', root), JSON.stringify(overrides, null, 1) + '\n');
if (reportDir) { mkdirSync(reportDir, { recursive: true }); writeFileSync(`${reportDir}/classification.json`, JSON.stringify({ stats, trusted, rows }, null, 1)); }
