// Finds Plugin Boutique product links in built HTML that point at a product whose offer link is
// broken (deal_health status link_broken). Pure: callers pass the data and the HTML.
import { pbProductId } from './dealRanking.mjs';

const PB_HOST = /^(?:www\.)?pluginboutique\.com$/i;

/** Product ids (from pb_url) whose every tracked entry is link_broken; an id shared with a healthy entry is not dead. */
export function deadProductIds(entries, statusByName) {
  const states = new Map();
  for (const [name, entry] of Object.entries(entries ?? {})) {
    const url = entry?.pb_url;
    if (typeof url !== 'string' || !/\/product\//.test(url)) continue;
    const id = pbProductId(url);
    const broken = statusByName.get(name) === 'link_broken';
    states.set(id, (states.get(id) ?? true) && broken);
  }
  return new Set([...states].filter(([, allBroken]) => allBroken).map(([id]) => id));
}

/** hrefs of PB product anchors in `html` that target a dead product id. */
export function findDeadOfferLinks(html, deadIds) {
  const found = [];
  if (!deadIds?.size) return found;
  for (const tag of String(html).match(/<a\b[^>]*>/gi) ?? []) {
    const raw = tag.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
    const href = (raw?.[1] ?? raw?.[2] ?? '').replace(/&amp;|&#38;|&#x26;/g, '&');
    if (!href) continue;
    let url;
    try { url = new URL(href, 'https://plugindrop.net'); } catch { continue; }
    if (!PB_HOST.test(url.hostname) || !/\/product\//.test(url.pathname)) continue;
    if (deadIds.has(pbProductId(url.pathname))) found.push(href);
  }
  return found;
}

const BUTTON_CLASS = /(?:^|[\s_-])(?:cta|buy|btn|button)(?:$|[\s_-])|deal-cta/i;

/**
 * Build-time sweep: every PB product anchor aimed at a dead id is removed from the HTML.
 * Button-like anchors become a plain "Offer unavailable" label; text links keep their text without the link.
 */
export function stripDeadOfferLinks(html, deadIds) {
  let count = 0;
  if (!deadIds?.size) return { html, count };
  const out = String(html).replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (whole, attrs, inner) => {
    if (findDeadOfferLinks(`<a${attrs}>`, deadIds).length === 0) return whole;
    count += 1;
    const cls = attrs.match(/\bclass\s*=\s*"([^"]*)"/i)?.[1] ?? '';
    return BUTTON_CLASS.test(cls) ? '<span class="offer-unavailable">Offer unavailable</span>' : inner;
  });
  return { html: out, count };
}
