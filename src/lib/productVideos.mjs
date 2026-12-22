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

export function countHidden(videos, overrides = {}) {
  return Object.keys(videos ?? {}).filter(name => overrides[name]?.hide === true).length;
}
