// Finds Plugin Boutique product links in built HTML that point at a product whose offer link is
// broken (deal_health status link_broken). Pure: callers pass the data and the HTML.
import { pbProductId } from './dealRanking.mjs';

const PB_HOST = /^(?:www\.)?pluginboutique\.com$/i;

/**
 * Product ids (from pb_url) whose every tracked entry has one of `statuses` (default: only link_broken);
 * an id shared with a healthy entry is not dead. Pass ['link_broken', 'ended'] for "no purchase link at all".
 */
export function deadProductIds(entries, statusByName, statuses = ['link_broken']) {
  const states = new Map();
  for (const [name, entry] of Object.entries(entries ?? {})) {
    const url = entry?.pb_url;
    if (typeof url !== 'string' || !/\/product\//.test(url)) continue;
    const id = pbProductId(url);
    const dead = statuses.includes(statusByName.get(name));
    states.set(id, (states.get(id) ?? true) && dead);
  }
  return new Set([...states].filter(([, allDead]) => allDead).map(([id]) => id));
}

// { href, id } when the <a ...> tag targets a PB product page whose id is in `deadIds`, else null.
function deadAnchor(tag, deadIds) {
  const raw = tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
  const href = (raw?.[1] ?? raw?.[2] ?? '').replace(/&amp;|&#38;|&#x26;/g, '&');
  if (!href) return null;
  let url;
  try { url = new URL(href, 'https://plugindrop.net'); } catch { return null; }
  if (!PB_HOST.test(url.hostname) || !/\/product\//.test(url.pathname)) return null;
  const id = pbProductId(url.pathname);
  return deadIds.has(id) ? { href, id } : null;
}

/** hrefs of PB product anchors in `html` that target a dead product id (an ended product's one data-regular-link anchor is allowed). */
export function findDeadOfferLinks(html, deadIds, { endedIds } = {}) {
  const found = [];
  if (!deadIds?.size) return found;
  for (const tag of String(html).match(/<a\b[^>]*>/gi) ?? []) {
    const hit = deadAnchor(tag, deadIds);
    if (hit && !(endedIds?.has(hit.id) && /\bdata-regular-link\b/i.test(tag))) found.push(hit.href);
  }
  return found;
}

/**
 * On a page whose deal box says the sale ended, the TL;DR must not still say the plugin "is down to $X ... a real discount".
 * Rewrites that one opening paragraph to the past tense and drops the live-price call to action; other paragraphs are untouched.
 */
export function pastTenseTldr(html) {
  return String(html).replace(/<p><strong>TL;DR:<\/strong>\s*([^<]*?) is down to \$[\d,.]+ at Plugin Boutique, a \d+% cut off the <del>\$[\d,.]+<\/del> regular price\.([^<]*)<\/p>/, (whole, name, rest) => {
    const tail = rest.replace(/\s*[^.]*\bis a real discount\b[^.]*\./i, '').replace(/\s*Check the current price at Plugin Boutique\.?/i, '').trim();
    return `<p><strong>TL;DR:</strong> ${name} was discounted at Plugin Boutique, but that sale has ended.${tail ? ' ' + tail : ''}</p>`;
  });
}

const BUTTON_CLASS = /(?:^|[\s_-])(?:cta|buy|btn|button)(?:$|[\s_-])|deal-cta/i;

/**
 * Build-time sweep: every PB product anchor aimed at a dead id is removed from the HTML.
 * - A paragraph / list item whose only content is such an anchor (optionally after an arrow) is a call to action that
 *   can no longer be pressed: it is dropped, or for an ended sale replaced by "Sale ended" plus an internal link to the
 *   product's price page when `internalFor(id)` knows one.
 * - Button-like anchors become a plain label ("Sale ended" for ids in `endedIds`, else "Offer unavailable").
 * - Other text links keep their text without the link.
 * - An anchor carrying data-regular-link on an ended (not link_broken) id is kept: the one regular-price link on its price page.
 */
export function stripDeadOfferLinks(html, deadIds, { endedIds, internalFor } = {}) {
  let count = 0;
  if (!deadIds?.size) return { html, count };
  const keepRegular = (attrs, id) => /\bdata-regular-link\b/i.test(attrs) && endedIds?.has(id);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  let out = String(html).replace(/<(p|li)\b([^>]*)>(\s*(?:(?:&rarr;|&#8594;|&#x2192;|[→»›>–-])\s*)?)(?:<(strong|em|b)>\s*)?<a\b([^>]*)>((?:(?!<\/a>)[\s\S])*)<\/a>(?:\s*<\/\4>)?\s*<\/\1>/gi, (whole, tagName, pAttrs, lead, _w, attrs, inner) => {
    const hit = deadAnchor(`<a${attrs}>`, deadIds);
    if (!hit || keepRegular(attrs, hit.id)) return whole;
    if (BUTTON_CLASS.test(attrs.match(/\bclass\s*=\s*"([^"]*)"/i)?.[1] ?? '')) return whole; // handled below as a label
    count += 1;
    const page = endedIds?.has(hit.id) ? internalFor?.(hit.id) : null;
    if (!page) return '';
    return `<${tagName}${pAttrs}><span class="offer-unavailable">Sale ended</span> <a href="${esc(page.href)}">See ${esc(page.name)} price history</a></${tagName}>`;
  });
  out = out.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (whole, attrs, inner) => {
    const hit = deadAnchor(`<a${attrs}>`, deadIds);
    if (!hit || keepRegular(attrs, hit.id)) return whole;
    count += 1;
    const cls = attrs.match(/\bclass\s*=\s*"([^"]*)"/i)?.[1] ?? '';
    const label = endedIds?.has(hit.id) ? 'Sale ended' : 'Offer unavailable';
    return BUTTON_CLASS.test(cls) ? `<span class="offer-unavailable">${label}</span>` : inner;
  });
  return { html: out, count };
}

const norm = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Free plugins are not sent through Plugin Boutique: Map of PB product id -> official URL for price_history entries
 * flagged `free` whose name matches a free_plugin_facts entry that has an official_url.
 */
export function freeOfficialUrls(entries, freeFacts) {
  const official = [];
  for (const list of Object.values(freeFacts?.articles ?? {})) {
    for (const item of list ?? []) if (item?.name && /^https?:\/\//.test(item?.official_url ?? '')) official.push([norm(item.name), item.official_url]);
  }
  const map = new Map();
  for (const [name, entry] of Object.entries(entries ?? {})) {
    if (!entry?.free || typeof entry.pb_url !== 'string' || !/\/product\//.test(entry.pb_url)) continue;
    const n = norm(name);
    const hit = official.find(([f]) => n === f || n.endsWith(' ' + f));
    if (hit) map.set(pbProductId(entry.pb_url), hit[1]);
  }
  return map;
}

/** Rewrites PB product anchors of free plugins to the official page (no sponsored rel, no affiliate parameters). */
export function redirectFreeLinks(html, officialById) {
  let count = 0;
  if (!officialById?.size) return { html, count };
  const out = String(html).replace(/<a\b([^>]*)>/gi, (tag, attrs) => {
    const hit = deadAnchor(tag, officialById);
    if (!hit) return tag;
    count += 1;
    let next = attrs.replace(/\bhref\s*=\s*(?:"[^"]*"|'[^']*')/i, `href="${officialById.get(hit.id)}"`);
    next = next.replace(/\brel\s*=\s*"([^"]*)"/i, (m, v) => `rel="${v.split(/\s+/).filter(x => x && x !== 'sponsored').concat('noopener').filter((x, i, arr) => arr.indexOf(x) === i).join(' ')}"`);
    return `<a${next}>`;
  });
  return { html: out, count };
}
