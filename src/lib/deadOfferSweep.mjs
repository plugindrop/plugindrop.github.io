// Astro integration: after the build, remove purchase links to products deal_health marks link_broken.
// No-op (with a warning) when deal_health.json is missing or older than 48h, like every other consumer of it.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { healthRecords, usableHealth } from './dealTrust.mjs';
import { deadProductIds, stripDeadOfferLinks } from './deadOffers.mjs';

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
        const dead = deadProductIds({ ...prices.bundles, ...prices.plugins }, statuses);
        let links = 0, pages = 0;
        for (const file of htmlFiles(fileURLToPath(dir))) {
          const html = fs.readFileSync(file, 'utf8');
          const result = stripDeadOfferLinks(html, dead);
          if (result.count) { fs.writeFileSync(file, result.html); links += result.count; pages += 1; }
        }
        logger.info(`removed ${links} purchase links to ${dead.size} link_broken products on ${pages} pages`);
      },
    },
  };
}
