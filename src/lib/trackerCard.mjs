// Display rules for one row of the /plugin-prices/ list. Pure; no I/O.
import { daysLeft, daysLeftLabel, money, shortDate } from './dealDisplay.mjs';
import { cardSupport } from './cardSupport.mjs';

export function trackerSection({ inBundleMap, category, kindId }) {
  return inBundleMap || category === 'Bundle' || /^bundle/.test(kindId ?? '') ? 'bundles' : 'individual';
}

// Same wording as the home cards ("Ends Jan 1"), plus the days left as of `todayIso`.
export function endsText(until, todayIso) {
  const days = daysLeft(until, todayIso);
  if (days === null) return '';
  if (days < 0) return 'Sale ended';
  return days === 0 ? 'Ends today' : `Ends ${shortDate(until)} · ${daysLeftLabel(days)}`;
}

export function lowestText({ low, lowDate, current, checked }) {
  if (low === null || low === undefined || (current !== null && Math.abs(low - current) < 0.01) || (current !== null && low > current)) return '';
  const day = shortDate(lowDate);
  const year = day && lowDate.slice(0, 4) !== String(checked).slice(0, 4) ? `, ${lowDate.slice(0, 4)}` : '';
  return `Lowest seen ${money(low)}${day ? ` · ${day}${year}` : ''}`;
}

// One line about what the product is, from the same sourced data as the home cards.
export function productLine({ section, tagline, content, pbUrl, category, health }) {
  if (section === 'bundles' && content?.status === 'ok') {
    const inside = (content.features ?? []).map((f) => String(f?.text ?? '').trim())
      .find((t) => /^includes?\b/i.test(t) && t.length <= 72 && !/[$€£%!]|\b(?:free|bonus|offer)\b/i.test(t));
    if (inside) return inside;
  }
  return cardSupport({ tagline, content, pbUrl, category, health }).text;
}
