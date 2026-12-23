import { utcIsoDate } from './dealDisplay.mjs';
import { endsText } from './trackerCard.mjs';

interface SearchRow {
  id: number;
  slug: string;
  page: number;
  section: string;
  category: string;
  developer: string | null;
  search: string;
  name: string;
  price: number | null;
  off: number;
  score: number | null;
  low: number | null;
  ends: string | null;
  sale: boolean;
}

type SortKey = 'name' | 'price' | 'off' | 'score' | 'low' | 'ends';

export function initializePriceTracker() {
  const tracker = document.querySelector<HTMLElement>('[data-tracker-page]')!;
  const page = Number(tracker.dataset.trackerPage);
  const pageSize = Number(tracker.dataset.pageSize);
  const input = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const search = input<HTMLInputElement>('plugin-search');
  const category = input<HTMLSelectElement>('tracker-category');
  const brand = input<HTMLSelectElement>('tracker-brand');
  const sale = input<HTMLInputElement>('tracker-sale');
  const sort = input<HTMLSelectElement>('tracker-sort');
  const count = input('search-count');
  const status = input('tracker-status');
  const staticPages = tracker.querySelector<HTMLElement>('.tracker-pages')!;
  const filteredPages = input('tracker-filter-pages');
  const previous = input<HTMLButtonElement>('tracker-prev');
  const next = input<HTMLButtonElement>('tracker-next');
  const presets = [...tracker.querySelectorAll<HTMLButtonElement>('[data-preset]')];
  const sections = ['individual', 'bundles'].map(id => {
    const heading = input(id);
    const wrap = heading.nextElementSibling as HTMLElement;
    const body = wrap.querySelector('tbody')!;
    const original = [...body.querySelectorAll<HTMLTableRowElement>('[data-row]')];
    heading.hidden = wrap.hidden = original.length === 0;
    return { id, heading, wrap, body, original };
  });
  const pages = new Map<number, Promise<Map<string, HTMLTableRowElement>>>([
    [page, Promise.resolve(indexRows(sections.flatMap(section => section.original)))],
  ]);
  let searchIndex: Promise<SearchRow[]> | undefined;
  let resultPage = 1;
  let version = 0;
  let preset = 'drops';
  let sortKey: SortKey = 'off';
  let descending = true;

  function indexRows(rows: Iterable<HTMLTableRowElement>) {
    return new Map(Array.from(rows, row => [row.dataset.row!, row]));
  }

  async function fetchResource(path: string) {
    const response = await fetch(path);
    if (!response.ok) throw new Error(`Failed to load ${path}`);
    return response;
  }

  function loadPage(number: number) {
    let pending = pages.get(number);
    if (!pending) {
      pending = (async () => {
        const path = number === 1 ? '/plugin-prices/' : `/plugin-prices/page/${number}/`;
        const html = await (await fetchResource(path)).text();
        // A template keeps images inert until matched rows are inserted.
        const template = document.createElement('template');
        template.innerHTML = html;
        return indexRows(template.content.querySelectorAll<HTMLTableRowElement>('tr[data-row]'));
      })().catch(error => {
        pages.delete(number);
        throw error;
      });
      pages.set(number, pending);
    }
    return pending;
  }

  function compare(a: SearchRow, b: SearchRow) {
    const left = a[sortKey];
    const right = b[sortKey];
    if (left === null || right === null) return Number(left === null) - Number(right === null);
    const order = typeof left === 'number' && typeof right === 'number'
      ? left - right
      : String(left).localeCompare(String(right));
    return descending ? -order : order;
  }

  // The build date goes stale: recount the days left in the browser, and drop the sale button once a sale is over.
  function refreshEnds(rows: Iterable<HTMLTableRowElement>) {
    const today = utcIsoDate();
    for (const row of rows) {
      const label = row.querySelector<HTMLElement>('.ends-label[data-until]');
      if (!label) continue;
      label.textContent = endsText(label.dataset.until, today);
      const button = row.querySelector('.cta-btn-sm');
      if (button && label.textContent === 'Sale ended') button.textContent = 'View price';
    }
  }

  async function render() {
    const request = ++version;
    const query = search.value.trim().toLowerCase();
    const active = query || category.value !== 'all' || brand.value
      || sale.checked || preset !== 'drops' || sortKey !== 'off' || !descending;

    if (!active) {
      for (const section of sections) {
        section.body.replaceChildren(...section.original);
        section.heading.hidden = section.wrap.hidden = section.original.length === 0;
      }
      count.textContent = `Showing ${sections.reduce((sum, section) => sum + section.original.length, 0)} of ${tracker.dataset.totalTracked}`;
      status.hidden = filteredPages.hidden = true;
      staticPages.hidden = false;
      return;
    }

    status.hidden = false;
    status.textContent = 'Loading results...';
    try {
      searchIndex ??= fetchResource('/plugin-prices/search-index.json')
        .then(response => response.json())
        .catch(error => {
          searchIndex = undefined;
          throw error;
        });
      const rows = await searchIndex;
      const matches = rows.filter(row =>
        row.search.includes(query)
        && (category.value === 'all' || row.category === category.value)
        && (!brand.value || row.developer === brand.value)
        && (!sale.checked || row.sale)
        && (preset !== 'low' || (row.low !== null && row.price === row.low))
        && (preset !== 'ending' || row.ends !== null)
      ).sort(compare);
      if (request !== version) return;
      const start = (resultPage - 1) * pageSize;
      const visible = matches.slice(start, start + pageSize);
      const needed = [...new Set(visible.map(row => row.page))];
      await Promise.all(needed.map(loadPage));
      if (request !== version) return;

      const rendered = await Promise.all(visible.map(async row => {
        const element = (await loadPage(row.page)).get(String(row.id));
        if (!element) throw new Error(`Missing tracker row ${row.slug}`);
        return { section: row.section, element };
      }));
      if (request !== version) return;
      refreshEnds(rendered.map(row => row.element));
      for (const section of sections) {
        const elements = rendered.filter(row => row.section === section.id).map(row => row.element);
        section.body.replaceChildren(...elements);
        section.heading.hidden = section.wrap.hidden = elements.length === 0;
      }
      count.textContent = `${matches.length} matching products`;
      status.hidden = matches.length > 0;
      status.textContent = 'No products match these filters.';
      staticPages.hidden = true;
      filteredPages.hidden = matches.length <= pageSize;
      input('tracker-filter-page').textContent = `Page ${resultPage} of ${Math.ceil(matches.length / pageSize)}`;
      previous.disabled = resultPage === 1;
      next.disabled = start + pageSize >= matches.length;
    } catch {
      if (request !== version) return;
      status.textContent = 'Results could not be loaded. Change a filter to retry or browse the price tracker pages.';
      staticPages.hidden = false;
    }
  }

  function resetResultPage() {
    resultPage = 1;
    void render();
  }

  function updateSort(key: SortKey, reverse: boolean) {
    sortKey = key;
    descending = reverse;
    for (const header of tracker.querySelectorAll<HTMLElement>('th[data-sort]')) {
      const active = header.dataset.sort === key;
      header.classList.toggle('sorted-desc', active && reverse);
      header.classList.toggle('sorted-asc', active && !reverse);
      if (active) header.setAttribute('aria-sort', reverse ? 'descending' : 'ascending');
      else header.removeAttribute('aria-sort');
    }
    sort.value = [...sort.options].some(option => option.value === key) ? key : '';
  }

  const params = new URLSearchParams(location.search);
  search.value = params.get('q') ?? '';
  const initialCategory = params.get('category')?.toLowerCase();
  if ([...category.options].some(option => option.value === initialCategory)) category.value = initialCategory!;

  let searchTimer: ReturnType<typeof setTimeout>;
  search.addEventListener('input', () => {
    version++;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(resetResultPage, 150);
  });
  for (const control of [category, brand, sale]) control.addEventListener('change', resetResultPage);
  sort.addEventListener('change', () => {
    updateSort(sort.value as SortKey, sort.value === 'off');
    resetResultPage();
  });
  for (const header of tracker.querySelectorAll<HTMLElement>('th[data-sort]')) {
    header.addEventListener('click', () => {
      const key = header.dataset.sort as SortKey;
      updateSort(key, key === sortKey ? !descending : key === 'off' || key === 'score');
      resetResultPage();
    });
  }
  for (const button of presets) {
    button.addEventListener('click', () => {
      preset = button.dataset.preset!;
      for (const item of presets) item.setAttribute('aria-pressed', String(item === button));
      updateSort(preset === 'ending' ? 'ends' : 'off', preset !== 'ending');
      resetResultPage();
    });
  }
  previous.addEventListener('click', () => { resultPage--; void render(); });
  next.addEventListener('click', () => { resultPage++; void render(); });

  for (const element of tracker.querySelectorAll<HTMLElement>('.tracker-toolbar, .tracker-presets')) {
    element.hidden = false;
  }
  refreshEnds(sections.flatMap(section => section.original));
  void render();
}
