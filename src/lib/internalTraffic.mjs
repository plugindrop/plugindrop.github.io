export function resolveInternalFlag(search, stored) {
  const params = new URLSearchParams(search);
  const value = params.get('internal');
  if (value === '1') return { flag: true, write: '1' };
  if (value === '0') return { flag: false, write: 'clear' };
  return { flag: stored === '1', write: null };
}

export function tagPbHrefForInternal(href) {
  try {
    const url = new URL(href);
    if (url.hostname !== 'pluginboutique.com' && url.hostname !== 'www.pluginboutique.com') return href;
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return href;
    if (url.searchParams.has('data2')) return href;
    url.searchParams.set('data2', 'internal');
    return url.href;
  } catch {
    return href;
  }
}

// Resolve the descriptive params sent with pb_click / outbound_nonpb events.
// Self-contained (no closures) because BaseHead stringifies it into the inline script.
export function resolveClickMeta(input) {
  var segs = String((input && input.pathname) || '/').split('/').filter(Boolean);
  var pageType = segs.length === 0 ? 'home' : (segs.length > 1 ? segs[0] : segs[0] + '_index');
  var pathSlug = segs.length === 0 ? 'home' : segs[segs.length - 1];
  return {
    slug: (input && (input.hostSlug || input.anchorSlug || input.data1)) || pathSlug,
    chan: (input && input.chan) || 'unset',
    placement: (input && input.data2) || 'unset',
    page_type: pageType,
  };
}
