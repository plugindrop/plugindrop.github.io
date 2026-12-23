// Click-tracking helpers for the GA4 inline script in BaseHead.
// Every function is self-contained (no closures, no imports, ES5 syntax) because
// BaseHead stringifies them into a classic inline script that runs before gtag.js.

// Which user gesture an event represents. Chrome fires `auxclick` for the right
// button too, but `contextmenu` already covers that, so only the middle button counts.
export function pdClickKind(type, button) {
  if (type === 'auxclick') return button === 1 ? 'middle' : null;
  if (type === 'contextmenu') return 'context';
  if (type === 'click' || type === undefined || type === null) return 'primary';
  return null;
}

// Middle / right clicks are not purchase intent signals on par with a normal click, so they
// go out under a separate `<name>_aux` event. Existing reports that count pb_click stay unchanged.
export function pdEventName(name, params) {
  var t = params && params.click_type;
  return t === 'middle' || t === 'context' ? name + '_aux' : name;
}

// Ignore an identical gesture on the same link fired again within one second.
export function pdIsRepeat(last, key, now) {
  return !!last && last.key === key && now - last.at >= 0 && now - last.at < 1000;
}

// 'loaded' once gtag.js ran, 'failed' when the script request errored (ad blocker,
// tracking protection), otherwise 'pending' (dataLayer still delivers after load).
export function pdGtagState(w) {
  if (w && w.__pdGtagLoaded) return 'loaded';
  if (w && w.__pdGtagFailed) return 'failed';
  return 'pending';
}

// Only descriptive, non-personal event fields survive; values are length-capped.
export function pdSafeParams(params) {
  var allowed = ['slug', 'chan', 'placement', 'page_type', 'link_data1', 'link_domain', 'link_url', 'link_text', 'page_title', 'link_location', 'click_type', 'traffic_type'];
  var out = {};
  var src = params || {};
  for (var i = 0; i < allowed.length; i++) {
    var k = allowed[i];
    if (src[k] === undefined || src[k] === null || src[k] === '') continue;
    out[k] = String(src[k]).slice(0, k === 'link_url' ? 300 : 100);
  }
  return out;
}

// Queue helpers work on the raw localStorage string so storage access stays in the caller.
export function pdQueueRead(raw, now) {
  var items = [];
  try { items = JSON.parse(raw || '[]'); } catch (e) { items = []; }
  if (!Array.isArray(items)) return [];
  var out = [];
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (!it || typeof it.n !== 'string' || typeof it.t !== 'number') continue;
    if (now - it.t > 7 * 86400000 || it.t > now + 60000) continue;
    out.push(it);
  }
  return out;
}

export function pdQueueAdd(raw, entry, now) {
  var items = pdQueueRead(raw, now);
  items.push({ n: String(entry.n), p: pdSafeParams(entry.p), t: entry.t });
  if (items.length > 20) items = items.slice(items.length - 20);
  return JSON.stringify(items);
}

// Params for an event replayed on a later page view.
export function pdReplayParams(item, now) {
  var p = pdSafeParams(item.p);
  p.queued = 1;
  p.delay_s = Math.max(0, Math.round((now - item.t) / 1000));
  p.transport_type = 'beacon';
  return p;
}
