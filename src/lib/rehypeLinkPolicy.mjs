import fs from 'node:fs';
import path from 'node:path';
import { isInternalPathIndexable, isNoindexMarkdownFile } from './linkPolicy.mjs';
import { pbLink } from './priceUtils.ts';
import { buildPbCatalog, decidePbLink, withArticleCampaign } from './pbArticleLinks.mjs';

const catalog = buildPbCatalog(JSON.parse(fs.readFileSync(new URL('../data/price_history.json', import.meta.url), 'utf8')));

const textOf = (node) => (node.type === 'text' ? node.value : (node.children ?? []).map(textOf).join(''));
const isBlank = (node) => node.type === 'text' && !node.value.trim();
const isHttpAnchor = (node) => node.type === 'element' && node.tagName === 'a' && /^https?:\/\//i.test(node.properties?.href ?? '');

export default function rehypeLinkPolicy() {
  return (tree, file) => {
    const slug = path.basename(file?.path ?? file?.history?.[0] ?? 'article').replace(/\.mdx?$/i, '');
    const productKey = file?.data?.astro?.frontmatter?.productKey ?? null;
    // Hand-written PB links: homepage / search targets are resolved to the product page or dropped (see pbArticleLinks.mjs);
    // every PB link then carries this article's slug as data1 (a stale or truncated data1 in the markdown is replaced).
    const decisionOf = (anchor) => decidePbLink({ href: anchor.properties.href, text: textOf(anchor), productKey, slug }, catalog);
    function tagAffiliateLinks(node) {
      const kids = node.children;
      if (!Array.isArray(kids)) return;
      for (let i = 0; i < kids.length; i++) {
        const child = kids[i];
        const own = child.type === 'element' && child.tagName === 'p' ? child.children.filter(item => !isBlank(item)) : [];
        // A paragraph that is only a link to a product PB does not carry: remove the whole paragraph.
        if (own.length === 1 && isHttpAnchor(own[0]) && decisionOf(own[0]).action === 'drop') { kids.splice(i, 1); i -= 1; continue; }
        if (isHttpAnchor(child)) {
          const decision = decisionOf(child);
          if (decision.action === 'drop') {
            const inner = child.children ?? [];
            kids.splice(i, 1, ...inner);
            i += inner.length - 1;
            continue;
          }
          const target = decision.action === 'replace' ? decision.href : child.properties.href;
          child.properties.href = withArticleCampaign(pbLink(target, 'chan=art', { campaign: slug, data1: slug, placement: 'body' }), slug);
        }
        tagAffiliateLinks(child);
      }
    }
    tagAffiliateLinks(tree);
    if (isNoindexMarkdownFile(file?.path ?? file?.history?.[0])) return;
    function walk(node) {
      if (!Array.isArray(node.children)) return;
      for (let i = 0; i < node.children.length; i++) {
        const child = node.children[i];
        if (child.type === 'element' && child.tagName === 'a' && !isInternalPathIndexable(child.properties?.href)) {
          const children = child.children ?? [];
          node.children.splice(i, 1, ...children);
          i += children.length - 1;
        } else walk(child);
      }
    }
    walk(tree);
  };
}
