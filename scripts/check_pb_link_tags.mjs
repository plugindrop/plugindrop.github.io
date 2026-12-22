import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OWN_AID = '69cb95abe1763';
const REQUIRED = ['chan', 'data1', 'data2', 'utm_source', 'utm_medium', 'utm_campaign'];
// Attribute hygiene for affiliate anchors: never a bare dofollow link, always a new tab without opener.
const ATTR_KEYS = ['rel_sponsored', 'rel_noopener', 'target_blank'];
const PB_HOST = /(^|\.)pluginboutique\.com$/i;

export function attrGaps(tag) {
  const rel = (tag.match(/\brel\s*=\s*(["'])(.*?)\1/i)?.[2] ?? '').toLowerCase().split(/\s+/);
  const target = tag.match(/\btarget\s*=\s*(["'])(.*?)\1/i)?.[2]?.toLowerCase();
  const gaps = [];
  if (!rel.includes('sponsored')) gaps.push('rel_sponsored');
  if (!rel.includes('noopener')) gaps.push('rel_noopener');
  if (target !== '_blank') gaps.push('target_blank');
  return gaps;
}

function decodeEntities(value) {
  return value.replace(/&(?:amp|#38|#x26);/gi, '&');
}

export async function checkPbLinkTags(distDir) {
  let files;
  try { files = await readdir(distDir); } catch {
    throw new Error(`dist directory not found: ${distDir}`);
  }
  const examples = [];
  const jsonLdExamples = [];
  let jsonLdFailures = 0;
  const counts = Object.fromEntries(REQUIRED.map((key) => [key, 0]));
  const attrCounts = Object.fromEntries([...ATTR_KEYS, 'no_aid'].map((key) => [key, 0]));
  const attrExamples = [];
  const perSection = {};
  let checked = 0;
  async function scan(dir, entries) {
    for (const entry of entries) {
      const filename = path.join(dir, entry);
      const info = await stat(filename);
      if (info.isDirectory()) { await scan(filename, await readdir(filename)); continue; }
      if (!entry.endsWith('.html')) continue;
      const html = await readFile(filename, 'utf8');
      for (const script of html.matchAll(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
        if (/a_aid=/i.test(script[1])) {
          jsonLdFailures++;
          if (jsonLdExamples.length < 20) jsonLdExamples.push(filename);
        }
      }
      for (const anchor of html.matchAll(/<a\b[^>]*>/gi)) {
        const href = anchor[0].match(/\bhref\s*=\s*(["'])(.*?)\1/i)?.[2];
        if (!href) continue;
        let url;
        try { url = new URL(decodeEntities(href)); } catch { continue; }
        if (!PB_HOST.test(url.hostname)) continue;
        const section = path.relative(distDir, filename).split(path.sep)[0] === 'posts' ? 'posts' : 'other';
        if (url.searchParams.get('a_aid') !== OWN_AID) {
          // A PB product/deals/search link without our id earns nothing (a_aid mismatches included).
          if (/^\/(product|deals|search|brand)/i.test(url.pathname)) {
            attrCounts.no_aid++;
            if (attrExamples.length < 20) attrExamples.push({ file: filename, href: decodeEntities(href), missing: ['a_aid'] });
          }
          continue;
        }
        checked++;
        perSection[section] = (perSection[section] ?? 0) + 1;
        const gaps = attrGaps(anchor[0]);
        for (const key of gaps) attrCounts[key]++;
        if (gaps.length && attrExamples.length < 20) attrExamples.push({ file: filename, href: decodeEntities(href), missing: gaps });
        const missing = REQUIRED.filter((key) => !url.searchParams.has(key));
        for (const key of missing) counts[key]++;
        if (missing.length && examples.length < 20) examples.push({ file: filename, href: decodeEntities(href), missing });
      }
    }
  }
  await scan(distDir, files);
  const attrFailures = Object.values(attrCounts).reduce((a, b) => a + b, 0);
  return { checked, counts, attrCounts, attrExamples, perSection, examples, jsonLdExamples, jsonLdFailures, attrFailures,
    failures: Object.values(counts).reduce((a, b) => a + b, 0) + jsonLdFailures + attrFailures };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const distDir = path.resolve(process.argv[2] ?? 'dist');
    const result = await checkPbLinkTags(distDir);
    console.log(`PB affiliate links checked: ${result.checked} (${JSON.stringify(result.perSection)})`);
    console.log(`PB link attributes: ${JSON.stringify(result.attrCounts)}`);
    if (result.failures) {
      console.error(`Missing tags: ${JSON.stringify(result.counts)}`);
      for (const example of result.attrExamples) console.error(`${example.file}: ${example.missing.join(', ')} ${example.href}`);
      for (const example of result.examples) console.error(`${example.file}: ${example.missing.join(', ')} ${example.href}`);
      for (const file of result.jsonLdExamples) console.error(`${file}: JSON-LD contains a_aid=`);
      process.exitCode = 1;
    } else console.log('PB affiliate tags: pass');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
