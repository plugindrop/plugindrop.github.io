import type { APIRoute } from 'astro';
import { allRows, PAGE_SIZE } from '../../lib/priceTracker';

export const GET: APIRoute = () => Response.json(allRows.map((row, index) => ({
  id: row.id,
  slug: row.slug,
  page: Math.floor(index / PAGE_SIZE) + 1,
  section: row.section,
  category: row.category.toLowerCase(),
  developer: row.developer,
  search: row.searchText,
  name: row.name,
  price: row.current,
  off: row.off,
  score: row.dealScore.verdict === 'none' ? null : row.dealScore.score,
  low: row.bundle.all_time_low,
  ends: row.ends,
  sale: row.currentIsSale && row.off > 0,
})));
