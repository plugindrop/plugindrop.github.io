// Applies src/data/video_overrides.json on top of the raw product_videos.json map.
// overrides: { "<product>": { hide?: boolean, official?: boolean, reason?: string } }
export function applyVideoOverrides(videos, overrides = {}) {
  const out = {};
  for (const [name, video] of Object.entries(videos ?? {})) {
    const o = overrides[name];
    if (o?.hide === true) continue;
    out[name] = o && typeof o.official === 'boolean' ? { ...video, official: o.official } : video;
  }
  return out;
}

// Video ids that overrides hide for EVERY product using them (shared ids still shown for another product are kept).
export function hiddenOnlyVideoIds(videos, overrides = {}) {
  const hidden = new Set(), shown = new Set();
  for (const [name, video] of Object.entries(videos ?? {})) {
    if (!video?.video_id) continue;
    (overrides[name]?.hide === true ? hidden : shown).add(video.video_id);
  }
  return new Set([...hidden].filter(id => !shown.has(id)));
}

export function countHidden(videos, overrides = {}) {
  return Object.keys(videos ?? {}).filter(name => overrides[name]?.hide === true).length;
}
