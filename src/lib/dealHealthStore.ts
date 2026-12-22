// One place that loads deal_health.json for every page. The file is written by the backend and may be missing or stale (older than 48h -> ignored).
import { healthMap, healthRecords, priceUnconfirmedNames, healthOf, listingBlock } from './dealTrust.mjs';

const files = import.meta.glob('../data/deal_health.json', { eager: true, import: 'default' });
const json = Object.values(files)[0] ?? null;
const now = Date.now();

export const healthStatuses = healthMap(json, now);
export const healthRecordsByName = healthRecords(json, now);
export const priceUnconfirmed = priceUnconfirmedNames(json, now);

export const statusOf = (name: string): string | null => healthOf(healthStatuses, name);
export const recordOf = (name: string) => healthRecordsByName.get(name) ?? null;
// Same rule everywhere a list of deal cards is built (home, brands, categories, best, article cards).
export const isListable = (name: string): boolean => listingBlock(name, { status: statusOf(name), unconfirmed: priceUnconfirmed }) === null;
export const listableCards = <T extends { key: string }>(cards: T[]): T[] => cards.filter((card) => isListable(card.key));
