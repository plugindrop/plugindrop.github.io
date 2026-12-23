// The first image inside <main> is the likely LCP candidate: it must not be lazy-loaded. Pure string transform.
export function eagerFirstImage(html) {
  const text = String(html);
  const mainAt = text.search(/<main\b/i);
  if (mainAt < 0) return { html: text, changed: false };
  const rest = text.slice(mainAt);
  const m = /<img\b[^>]*>/i.exec(rest);
  if (!m || !/\bloading\s*=\s*"lazy"/i.test(m[0])) return { html: text, changed: false };
  let tag = m[0].replace(/\bloading\s*=\s*"lazy"/i, 'loading="eager"');
  if (!/\bfetchpriority\s*=/i.test(tag)) tag = tag.replace(/<img\b/i, '<img fetchpriority="high"');
  const at = mainAt + m.index;
  return { html: text.slice(0, at) + tag + text.slice(at + m[0].length), changed: true };
}
