// New Year sale hub (JST calendar window). Only deals that today's store check confirms are live
// and whose list price is backed by history are listed; nothing here invents a price or an end date.
export const NY_HUB_PATH = '/new-year-sale/';
export const NY_WINDOW = { start: '2026-12-15', end: '2027-01-15' };
export const NY_MIN_INDEXABLE = 6;

const jst = (now) => new Date(now + 9 * 3600e3).toISOString().slice(0, 10);

/** True while the hub is linked from the site (build date, JST). */
export function nyActive(now = Date.now()) {
  const d = jst(now);
  return d >= NY_WINDOW.start && d <= NY_WINDOW.end;
}

/** A card qualifies only with an explicit live status, a trusted list price and our own price page as target. */
export function isHubDeal(card, todayIso) {
  return card?.health === 'live'
    && card.trust === 'ok'
    && !card.aboveUsual
    && Number.isFinite(card.off) && card.off > 0
    && String(card.href ?? '').startsWith('/plugin-prices/')
    && !(card.until && card.until < todayIso);
}

/** { ending: dated deals, soonest end first; top: the rest by discount; total } */
export function pickHubDeals(cards, { todayIso, endingLimit = 12, topLimit = 12 } = {}) {
  const eligible = (cards ?? []).filter((card) => isHubDeal(card, todayIso));
  const dated = eligible.filter((card) => card.until)
    .sort((a, b) => a.until.localeCompare(b.until) || b.off - a.off || a.key.localeCompare(b.key));
  const ending = dated.slice(0, endingLimit);
  const taken = new Set(ending.map((card) => card.key));
  const top = eligible.filter((card) => !taken.has(card.key))
    .sort((a, b) => b.off - a.off || a.key.localeCompare(b.key))
    .slice(0, topLimit);
  return { ending, top, total: eligible.length, endingTotal: dated.length };
}

/** The hub is indexed only inside the window and with enough live deals; otherwise it carries noindex. */
export function hubIndexable(total, now = Date.now()) {
  return nyActive(now) && total >= NY_MIN_INDEXABLE;
}
