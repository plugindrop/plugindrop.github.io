import { episodeRows, measuredPriceChecks } from './pricePageEvidence.mjs';

// "When does it go on sale": a short factual summary built from the same episode rows as the episode table on the price page.
export const SALE_PATTERN_MIN_EPISODES = 2;
export const SALE_PATTERN_MIN_TRACKED_DAYS = 45;
const WINDOW_MONTHS = 12;
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const monthIndex = (iso) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
const day = (iso) => `${MONTH[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}`;
const money = (n) => `$${(Math.round(n * 100) / 100).toFixed(2)}`;
const median = (values) => {
  const a = [...values].sort((x, y) => x - y);
  return a.length ? Math.round((a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2) : null;
};

// openNow=false: the page cannot vouch for the current offer, so only past observations are stated.
export function salePattern(entry, { openNow = true } = {}) {
  const checks = measuredPriceChecks(entry);
  const episodes = episodeRows(entry);
  if (checks.length < 2 || episodes.length < SALE_PATTERN_MIN_EPISODES) return null;
  const first = checks[0].date;
  const lastCheck = checks.at(-1).date;
  if ((Date.parse(lastCheck) - Date.parse(first)) / 86400000 < SALE_PATTERN_MIN_TRACKED_DAYS) return null;
  const endMonth = monthIndex(lastCheck);
  const startMonth = Math.max(monthIndex(first), endMonth - (WINDOW_MONTHS - 1));
  const onSale = new Set();
  for (const episode of episodes) {
    for (let m = Math.max(monthIndex(episode.start), startMonth); m <= Math.min(monthIndex(episode.end), endMonth); m++) onSale.add(m);
  }
  const sorted = [...onSale].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const windowMonths = endMonth - startMonth + 1;
  const months = sorted.map((m) => MONTH[m % 12]);
  const latest = episodes[0];
  const medianGap = median(episodes.map((e) => e.daysSincePrevious).filter((d) => d !== null));
  const last = { low: latest.low, start: latest.start, end: latest.end, ongoing: openNow && latest.end === lastCheck };
  const label = windowMonths === WINDOW_MONTHS ? `the last ${WINDOW_MONTHS} months` : `the ${windowMonths} months`;
  // Prefer the last sale check on the same day without changing historical episode lows.
  const currentSale = last.ongoing && measuredPriceChecks({
    history: entry.history.filter(row => row.date === lastCheck).reverse(),
  })[0]?.sale;
  const lastLine = latest.low === null ? null
    : last.ongoing ? `Last sale: ${money(currentSale)}, still on sale at our latest check (${day(lastCheck)}).`
      : latest.end === lastCheck ? `Last sale we recorded: ${money(latest.low)}, seen ${latest.start === latest.end ? day(latest.end) : `${day(latest.start)} to ${day(latest.end)}`}.`
        : `Last sale: ${money(latest.low)}, ended ${day(latest.end)}.`;
  const summary = [
    sorted.length === windowMonths
      ? `On sale in each of the ${windowMonths} months we tracked (${months.join(', ')}).`
      : `On sale in ${sorted.length} of ${label} we tracked (${months.join(', ')}).`,
    lastLine,
    medianGap !== null ? `Median gap between sales: ${medianGap} days.` : null,
  ].filter(Boolean).join(' ');
  return { summary, months, monthsOnSale: sorted.length, windowMonths, episodes: episodes.length, medianGap, last };
}
