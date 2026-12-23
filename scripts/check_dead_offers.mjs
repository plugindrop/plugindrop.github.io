// CI check: no purchase link in dist may point at a product deal_health marks link_broken or ended
// (the one small "View at regular price" link on an ended product's own price page is the only allowed exception).
// Skips with a warning when deal_health.json is missing or older than 48h (nothing to judge against).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { healthRecords, usableHealth } from '../src/lib/dealTrust.mjs';
import { deadProductIds, findDeadOfferLinks } from '../src/lib/deadOffers.mjs';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const distDir = path.resolve(process.env.DIST_DIR ?? path.join(projectRoot, 'dist'));
const healthPath = path.resolve(process.env.DEAL_HEALTH_PATH ?? path.join(projectRoot, 'src', 'data', 'deal_health.json'));
const pricePath = path.join(projectRoot, 'src', 'data', 'price_history.json');

function listHtmlFiles(directory) {
  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...listHtmlFiles(entryPath));
    else if (entry.isFile() && entry.name.endsWith('.html')) files.push(entryPath);
  }
  return files;
}

if (!fs.existsSync(distDir)) {
  console.error(`FAIL: Missing ${distDir}. Run npm run build first.`);
  process.exitCode = 1;
} else if (!fs.existsSync(healthPath)) {
  console.warn('WARN: deal_health.json not found; dead-offer check skipped.');
} else {
  const json = JSON.parse(fs.readFileSync(healthPath, 'utf8'));
  if (!usableHealth(json)) {
    console.warn(`WARN: deal_health.json is older than 48h (generated_at ${json?.generated_at ?? 'unknown'}); dead-offer check skipped.`);
  } else {
    const prices = JSON.parse(fs.readFileSync(pricePath, 'utf8'));
    const statuses = new Map([...healthRecords(json)].map(([name, record]) => [name, record.status]));
    const dead = deadProductIds({ ...prices.bundles, ...prices.plugins }, statuses, ['link_broken', 'ended']);
    const broken = deadProductIds({ ...prices.bundles, ...prices.plugins }, statuses);
    const endedIds = new Set([...dead].filter(id => !broken.has(id)));
    const hits = [];
    for (const file of listHtmlFiles(distDir)) {
      const links = findDeadOfferLinks(fs.readFileSync(file, 'utf8'), dead, { endedIds });
      if (links.length) hits.push({ page: path.relative(distDir, file).replaceAll(path.sep, '/'), links });
    }
    for (const { page, links } of hits) console.error(`FAIL: ${page} links to an ended/link_broken offer: ${links[0]}${links.length > 1 ? ` (+${links.length - 1})` : ''}`);
    if (hits.length) {
      console.error(`FAIL: ${hits.length} page(s) keep a purchase link to an ended/link_broken product.`);
      process.exitCode = 1;
    } else console.log(`PASS: no purchase links to ${dead.size} ended/link_broken products across dist.`);
  }
}
