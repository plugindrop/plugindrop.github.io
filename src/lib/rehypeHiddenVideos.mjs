// Articles embed videos by hand. Videos that video_overrides.json hides (wrong product / unfit) must not stay in article bodies either:
// the embed is removed and links to it become plain text.
const EMBED = (id) => new RegExp(`<iframe\\b[^>]*(?:youtube(?:-nocookie)?\\.com/embed/|youtu\\.be/)${id}[^>]*>\\s*</iframe>`, 'gi');
const hasId = (value, ids) => typeof value === 'string' && [...ids].some(id => value.includes(id));

const unescapeTitle = (v) => String(v).replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim();
const norm = (v) => unescapeTitle(v).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').toLowerCase();
const textOf = (n) => n?.type === 'text' ? n.value : (n?.children ?? []).map(textOf).join('');
const quoted = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// What the removed embeds leave behind: the italic caption paragraph (`<p><em>title</em></p>`) and the sentence
// `A demo video titled "title" walks through ...`. Only titles of embeds removed from this very tree are touched.
function dropLeftovers(node, titles) {
  if (!Array.isArray(node?.children)) return;
  const kids = node.children, gone = new Set();
  const blank = (n) => n?.type === 'text' && !n.value.trim() && !n.data?.strippedEmbed;
  kids.forEach((child, i) => {
    const prev = kids.slice(0, i).reverse().find((n) => !blank(n));
    const next = kids.slice(i + 1).find((n) => !blank(n));
    const afterEmbed = prev?.data?.strippedEmbed === true;
    const emOnly = child?.type === 'element' && child.tagName === 'p' && child.children?.length > 0 && child.children.every((c) => c.type === 'element' && c.tagName === 'em');
    if (emOnly && (afterEmbed || titles.has(norm(textOf(child))))) gone.add(child);
    if (child?.type === 'element' && /^h[1-6]$/.test(child.tagName) && next?.data?.strippedEmbed === true) gone.add(child);
  });
  node.children = kids.filter((child) => !gone.has(child) && !(child?.type === 'text' && child.data?.strippedEmbed));
  for (const child of node.children) {
    if (child?.type === 'text' && typeof child.value === 'string') {
      for (const t of titles) {
        child.value = child.value.replace(new RegExp(`\\s*A demo video titled ["“'‘]?${quoted(t).replace(/'/g, "['’]")}["”'’]?[^.\\n]*\\.`, 'i'), '');
      }
    } else dropLeftovers(child, titles);
  }
}

export function stripHiddenVideos(node, ids, titles = null) {
  const top = titles === null;
  if (top) titles = new Set();
  if (!node || !ids?.size) return node;
  if (node.type === 'raw' && typeof node.value === 'string' && node.value.includes('<iframe')) {
    for (const id of ids) {
      node.value = node.value.replace(EMBED(id), (m) => { const t = m.match(/\btitle="([^"]*)"/i); if (t) titles.add(norm(t[1])); return ''; });
    }
    if (!node.value.trim()) node.data = { ...node.data, strippedEmbed: true };
  }
  if (!Array.isArray(node.children)) return node;
  const next = [];
  for (const child of node.children) {
    if (child?.type === 'element' && child.tagName === 'iframe' && hasId(child.properties?.src, ids)) {
      if (child.properties?.title) titles.add(norm(child.properties.title));
      next.push({ type: 'text', value: '', data: { strippedEmbed: true } });
      continue;
    }
    stripHiddenVideos(child, ids, titles);
    if (child?.type === 'element' && child.tagName === 'a' && /youtu(?:\.be|be\.com)/.test(String(child.properties?.href ?? '')) && hasId(child.properties?.href, ids)) next.push(...(child.children ?? []));
    else next.push(child);
  }
  node.children = next;
  if (top) dropLeftovers(node, titles);
  return node;
}

export default function rehypeHiddenVideos({ ids } = {}) { return (tree) => { stripHiddenVideos(tree, ids); }; }
