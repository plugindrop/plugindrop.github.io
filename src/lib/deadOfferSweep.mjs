// Astro integration: after the build, remove purchase links to products deal_health marks link_broken or ended
// (ended = the sale is over; no sale/buy prompt is left for it, the regular price stays as plain text).
// No-op (with a warning) when deal_health.json is missing or older than 48h, like every other consumer of it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { healthRecords, usableHealth } from './dealTrust.mjs';
import { eagerFirstImage } from './lcpImage.mjs';
import { pbProductId } from './dealRanking.mjs';
import { pastTenseTldr, deadProductIds, stripDeadOfferLinks, freeOfficialUrls, redirectFreeLinks } from './deadOffers.mjs';

function* htmlFiles(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* htmlFiles(p);
    else if (entry.name.endsWith('.html')) yield p;
  }
}

export default function deadOfferSweep({ dataDir }) {
  return {
    name: 'dead-offer-sweep',
    hooks: {
      'astro:build:done': ({ dir, logger }) => {
        const healthPath = path.join(dataDir, 'deal_health.json');
        if (!fs.existsSync(healthPath)) { logger.warn('deal_health.json missing; dead-offer sweep skipped'); return; }
        const json = JSON.parse(fs.readFileSync(healthPath, 'utf8'));
        if (!usableHealth(json)) { logger.warn('deal_health.json older than 48h; dead-offer sweep skipped'); return; }
        const prices = JSON.parse(fs.readFileSync(path.join(dataDir, 'price_history.json'), 'utf8'));
        const statuses = new Map([...healthRecords(json)].map(([name, record]) => [name, record.status]));
        const entries = { ...prices.bundles, ...prices.plugins };
        const dead = deadProductIds(entries, statuses, ['link_broken', 'ended']);
        const broken = deadProductIds(entries, statuses);
        const endedIds = new Set([...dead].filter(id => !broken.has(id)));
        const freeFactsPath = path.join(dataDir, 'free_plugin_facts.json');
        const freeUrls = fs.existsSync(freeFactsPath) ? freeOfficialUrls(entries, JSON.parse(fs.readFileSync(freeFactsPath, 'utf8'))) : new Map();
        // id -> own price page (only when the page was built as a real page, not a redirect stub) for ended products
        const nameById = new Map();
        for (const [name, entry] of Object.entries(entries)) if (typeof entry?.pb_url === 'string' && /\/product\//.test(entry.pb_url)) { const id = pbProductId(entry.pb_url); if (!nameById.has(id)) nameById.set(id, name); }
        const distDir = fileURLToPath(dir);
        const internalFor = (id) => {
          const name = nameById.get(id);
          if (!name) return null;
          const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
          const page = path.join(distDir, 'plugin-prices', slug, 'index.html');
          if (!slug || !fs.existsSync(page) || /Redirecting to/.test(fs.readFileSync(page, 'utf8').slice(0, 300))) return null;
          return { href: `/plugin-prices/${slug}/`, name };
        };
        let freeLinks = 0, eagerPages = 0;
        let links = 0, pages = 0;
        for (const file of htmlFiles(fileURLToPath(dir))) {
          const original = fs.readFileSync(file, 'utf8');
          const result = stripDeadOfferLinks(original, dead, { endedIds, internalFor });
          const ended = result.html.includes('data-sale-ended') ? pastTenseTldr(result.html) : result.html;
          const freed = redirectFreeLinks(ended, freeUrls);
          if (result.count) { links += result.count; pages += 1; }
          freeLinks += freed.count;
          const lcp = eagerFirstImage(freed.html);
          if (lcp.changed) eagerPages += 1;
          if (lcp.html !== original) fs.writeFileSync(file, lcp.html);
        }
        logger.info(`removed ${links} purchase links to ${dead.size} ended/link_broken products on ${pages} pages; ${freeLinks} free-plugin links sent to official pages; ${eagerPages} first images made eager`);
      },
    },
  };
}
