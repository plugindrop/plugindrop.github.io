// Deletes Astro's content data store before a production build. A stale store keeps the old markdown/rehype output,
// so a plugin or content change would silently not show up (seen twice). Safe: the store is rebuilt from the posts.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

export function clearContentCache(root = new URL('../', import.meta.url)) {
  const file = fileURLToPath(new URL('node_modules/.astro/data-store.json', root));
  if (!fs.existsSync(file)) return false;
  fs.rmSync(file, { force: true });
  return true;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) console.log(clearContentCache() ? 'content cache cleared' : 'no content cache');
