// Price chart x axis: drop labels that would overlap (viewBox units) or repeat. The first and last points win.
export function thinTicks(ticks, minGap) {
  if (ticks.length < 2) return ticks;
  const last = ticks.at(-1);
  const kept = [];
  for (const tick of ticks.slice(0, -1)) {
    const prev = kept.at(-1);
    if (!prev || (tick.pos - prev.pos >= minGap && tick.label !== prev.label)) kept.push(tick);
  }
  while (kept.length && (last.pos - kept.at(-1).pos < minGap || kept.at(-1).label === last.label)) kept.pop();
  return [...kept, last];
}
