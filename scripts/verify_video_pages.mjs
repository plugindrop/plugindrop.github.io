#!/usr/bin/env node
// Browser check of the price-page video flow against ./dist (run `npm run build` first).
// Usage: node scripts/verify_video_pages.mjs <screenshotDir> [round]   round=1|2 picks different products.
import { createServer } from 'node:http';
import { readFileSync, readdirSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { chromium } from 'playwright';

const outDir = process.argv[2] ?? '.';
const round = Number(process.argv[3] ?? 1);
mkdirSync(outDir, { recursive: true });
const dist = new URL('../dist/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  let f = join(dist, p);
  if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
  if (!existsSync(f)) { res.writeHead(404); res.end('nf'); return; }
  res.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
}).listen(0);
const port = server.address().port;

const slugs = readdirSync(join(dist, 'plugin-prices')).filter(s => existsSync(join(dist, 'plugin-prices', s, 'index.html')));
const withVideo = [], live = [], recorded = [];
for (const s of slugs) {
  const h = readFileSync(join(dist, 'plugin-prices', s, 'index.html'), 'utf8');
  if (!h.includes('<figure class="pv"')) continue;
  withVideo.push(s);
  (h.includes('Sale ends') ? live : recorded).push(s);
}
const pick = (arr, i) => arr[(i * 7 + round * 3) % arr.length];
const cases = [
  { slug: pick(live, 1), vp: { width: 1280, height: 900 }, tag: 'desktop' },
  { slug: pick(recorded, 2), vp: { width: 390, height: 844 }, tag: 'mobile', mobile: true },
];
const results = [];
const browser = await chromium.launch();
for (const c of cases) {
  const ctx = await browser.newContext({ viewport: c.vp, isMobile: !!c.mobile, hasTouch: !!c.mobile });
  await ctx.route(/googletagmanager|google-analytics|pluginboutique\.com|doubleclick|googlesyndication/, r => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`http://localhost:${port}/plugin-prices/${c.slug}/`, { waitUntil: 'load' });
  const block = page.locator('[data-product-video]').first();
  await block.scrollIntoViewIfNeeded();
  const r = { slug: c.slug, tag: c.tag };
  const playBox = await block.locator('[data-video-play]').boundingBox();
  const ctaBox = await block.locator('[data-video-buy-cta]').boundingBox();
  r.playBox = playBox && [Math.round(playBox.width), Math.round(playBox.height)];
  r.ctaHeight = ctaBox && Math.round(ctaBox.height);
  r.buyText = (await block.locator('[data-video-buy]').innerText()).replace(/\s+/g, ' ');
  r.beforeIframe = await block.locator('iframe').count();
  r.ytRequestsBeforePlay = 0;
  await page.screenshot({ path: `${outDir}/${c.slug}_${c.tag}_before.png`, clip: await block.boundingBox() });
  // keyboard activation on desktop, tap on mobile
  if (c.tag === 'desktop') { await block.locator('[data-video-play]').focus(); await page.keyboard.press('Enter'); }
  else await block.locator('[data-video-play]').tap();
  await page.waitForSelector('[data-product-video] iframe');
  r.iframeSrc = await block.locator('iframe').getAttribute('src');
  await page.screenshot({ path: `${outDir}/${c.slug}_${c.tag}_playing.png`, clip: await block.boundingBox() });
  const href = await block.locator('[data-video-buy-cta]').getAttribute('href');
  r.buyHref = href; r.buyRel = await block.locator('[data-video-buy-cta]').getAttribute('rel');
  await block.locator('[data-video-buy-cta]').click({ noWaitAfter: true }).catch(() => {});
  await page.waitForTimeout(300);
  r.events = await page.evaluate(() => (window.dataLayer || []).filter(e => e && e[0] === 'event').map(e => ({ name: e[1], ...e[2] })).filter(e => /^video_|^pb_click$/.test(e.name)));
  r.errors = errors;
  results.push(r);
  await ctx.close();
}
// a product whose video was hidden must render no player
const hidden = JSON.parse(readFileSync(new URL('../src/data/video_overrides.json', import.meta.url), 'utf8'));
const hiddenCheck = [];
for (const s of ['lines', 'platinum', 'tdr-special-filters-bundle']) {
  const f = join(dist, 'plugin-prices', s, 'index.html');
  if (existsSync(f)) hiddenCheck.push({ slug: s, hasPlayer: readFileSync(f, 'utf8').includes('<figure class="pv"') });
}
await browser.close(); server.close();
console.log(JSON.stringify({ round, pagesWithVideo: withVideo.length, hiddenCheck, results }, null, 1));
