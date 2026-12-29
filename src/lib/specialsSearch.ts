import {CATEGORIES} from '../data/categories';
import type {CategoryKey, IndexedProduct, ShopKey} from '../types/grocery';

export const RECENT_SEARCHES_KEY = 'gb_za_recent_specials_searches_v1';
export const MAX_RECENT_SEARCHES = 6;
export const MAX_AUTOCOMPLETE_SUGGESTIONS = 5;

export interface SearchSuggestion {
  value: string;
  label: string;
  kind: 'brand' | 'product';
}

export interface CompactSearchRow {
  id: string;
  name: string;
  lowerName: string;
  store: ShopKey;
  category: CategoryKey;
  aisleKey: string;
  onSpecial: boolean;
  vatZero: boolean;
  isCombo: boolean;
  validUntil: string;
  eans?: string[];
}

export interface WorkerSearchFilters {
  selectedShop: 'all' | ShopKey;
  selectedCategory: CategoryKey;
  selectedAisle: string;
  onSpecialOnly: boolean;
  vatZeroOnly: boolean;
  combosOnly: boolean;
  hideEnded: boolean;
  todayIso: string;
  shopValidUntil: Partial<Record<ShopKey, string>>;
}

export const TOP_CATEGORY_KEYS: CategoryKey[] = [
  'produce',
  'dairy',
  'pantry',
  'meat',
  'bakery',
  'drinks',
  'snacks',
  'household',
];

export function getTopCategorySuggestions(): Array<{key: CategoryKey; label: string}> {
  const out: Array<{key: CategoryKey; label: string}> = [];
  for (const key of TOP_CATEGORY_KEYS) {
    const found = CATEGORIES.find((c) => c.key === key);
    if (found) out.push({key: found.key, label: found.shortLabel || found.label});
  }
  return out;
}

export function readRecentSearches(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return dedupeRecentSearches(
      parsed.filter((v): v is string => typeof v === 'string')
    );
  } catch {
    return [];
  }
}

export function dedupeRecentSearches(
  items: string[],
  max: number = MAX_RECENT_SEARCHES
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const trimmed = raw.trim().replace(/\s+/g, ' ');
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed.slice(0, 80));
    if (out.length >= max) break;
  }
  return out;
}

export function addRecentSearch(
  query: string,
  prev: string[] = [],
  max: number = MAX_RECENT_SEARCHES
): string[] {
  const trimmed = query.trim().replace(/\s+/g, ' ');
  if (!trimmed) return dedupeRecentSearches(prev, max);
  return dedupeRecentSearches([trimmed, ...prev], max);
}

export function persistRecentSearches(items: string[]): string[] {
  const clean = dedupeRecentSearches(items);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(clean));
    } catch {
      // ignore quota errors
    }
  }
  return clean;
}

export function clearRecentSearches(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // ignore storage errors
  }
}

const GENERIC_BRAND_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'fresh',
  'large',
  'small',
  'medium',
  'pack',
  'buy',
  'any',
  'all',
  'save',
  'value',
  'original',
  'classic',
  'sweet',
  'mild',
  'hot',
  'full',
  'cream',
  'low',
  'fat',
  'white',
  'brown',
  'red',
  'green',
  'blue',
  'gold',
  'assorted',
  'selected',
  'each',
  'per',
]);

export function extractAutocompleteBrands(
  rows: Array<{name: string; lowerName: string}>,
  maxBrands = 250
): string[] {
  const counts = new Map<string, {label: string; count: number}>();
  for (const row of rows) {
    const first = row.name.trim().split(/\s+/)[0] || '';
    const cleaned = first.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9'&-]+$/g, '');
    if (cleaned.length < 3 || /^\d/.test(cleaned)) continue;
    const key = cleaned.toLowerCase();
    if (GENERIC_BRAND_WORDS.has(key)) continue;
    const entry = counts.get(key);
    if (entry) entry.count += 1;
    else counts.set(key, {label: cleaned, count: 1});
  }
  return Array.from(counts.values())
    .filter((b) => b.count >= 2)
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, maxBrands)
    .map((b) => b.label);
}

/**
 * Pure autocomplete ranker returning up to `limit` suggestions from brands and
 * distinct product names. Prefers prefix matches over word-boundary/substring matches.
 */
export function buildAutocompleteSuggestions(
  rawQuery: string,
  rows: Array<{name: string; lowerName: string}>,
  brands?: string[],
  limit: number = MAX_AUTOCOMPLETE_SUGGESTIONS
): SearchSuggestion[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q || rows.length === 0) return [];

  const brandList = brands ?? extractAutocompleteBrands(rows);
  const scored: Array<{suggestion: SearchSuggestion; score: number}> = [];
  const seen = new Set<string>();

  for (const brand of brandList) {
    const lower = brand.toLowerCase();
    let score = 0;
    if (lower === q) score = 120;
    else if (lower.startsWith(q)) score = 100 - Math.min(20, lower.length - q.length);
    else if (lower.includes(q)) score = 60;
    if (score > 0 && !seen.has(lower)) {
      seen.add(lower);
      scored.push({
        suggestion: {value: brand, label: brand, kind: 'brand'},
        score,
      });
    }
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  let inspected = 0;
  for (const row of rows) {
    inspected++;
    const lower = row.lowerName;
    if (!tokens.every((tok) => lower.includes(tok))) continue;
    const key = lower.trim();
    if (seen.has(key)) continue;

    let score = 50;
    if (lower.startsWith(q)) score = 95 - Math.min(20, Math.floor((lower.length - q.length) / 4));
    else if (lower.includes(` ${q}`)) score = 78;
    else if (tokens.every((tok) => lower.includes(` ${tok}`) || lower.startsWith(tok))) score = 68;

    seen.add(key);
    scored.push({
      suggestion: {value: row.name, label: row.name, kind: 'product'},
      score,
    });

    if (scored.length >= limit * 16 && inspected > 4000) break;
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.suggestion.kind !== b.suggestion.kind) {
      return a.suggestion.kind === 'brand' ? -1 : 1;
    }
    return a.suggestion.label.length - b.suggestion.label.length;
  });

  const result: SearchSuggestion[] = [];
  const usedBrands = new Set<string>();
  let brandCount = 0;
  const maxBrands = Math.min(2, limit);

  for (const entry of scored) {
    if (result.length >= limit) break;
    if (entry.suggestion.kind === 'brand') {
      if (brandCount >= maxBrands || usedBrands.has(entry.suggestion.value.toLowerCase())) continue;
      usedBrands.add(entry.suggestion.value.toLowerCase());
      brandCount += 1;
    }
    result.push(entry.suggestion);
  }
  return result;
}

export function filterCompactSearchIndex(
  rawQuery: string,
  rows: CompactSearchRow[],
  filters: WorkerSearchFilters
): string[] {
  const q = rawQuery.trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const isBarcodeQuery = /^\d{6,14}$/.test(q);

  const runPass = (ignoreAisle: boolean): string[] => {
    const ids: string[] = [];
    for (const item of rows) {
      if (filters.selectedShop !== 'all' && item.store !== filters.selectedShop) continue;
      if (!ignoreAisle) {
        if (filters.selectedCategory !== 'all' && item.category !== filters.selectedCategory) continue;
        if (
          filters.selectedCategory !== 'all' &&
          filters.selectedAisle !== 'all' &&
          item.aisleKey !== filters.selectedAisle
        ) {
          continue;
        }
      }
      if (filters.onSpecialOnly && !item.onSpecial) continue;
      if (filters.vatZeroOnly && !item.vatZero) continue;
      if (filters.combosOnly && !item.isCombo) continue;
      if (filters.todayIso) {
        const effectiveUntil =
          (item.validUntil && item.validUntil.trim()) ||
          filters.shopValidUntil[item.store] ||
          '';
        if (effectiveUntil && effectiveUntil < filters.todayIso) continue;
      }
      if (tokens.length > 0) {
        const matchesEan =
          isBarcodeQuery && Boolean(item.eans?.some((ean) => ean === q || ean.includes(q)));
        if (!matchesEan && !tokens.every((tk) => item.lowerName.includes(tk))) continue;
      }
      ids.push(item.id);
    }
    return ids;
  };

  const scopedIds = runPass(false);
  if (scopedIds.length === 0 && tokens.length > 0 && filters.selectedCategory !== 'all') {
    return runPass(true);
  }
  return scopedIds;
}

export interface RawSearchIndexInput {
  id: string;
  name: string;
  lowerName: string;
  store: ShopKey;
  category: CategoryKey;
  aisleKey?: string;
  onSpecial: boolean;
  isCombo: boolean;
  validUntil: string;
  eans?: string[];
}

export function buildCompactSearchIndex(
  catalogue: IndexedProduct[],
  helpers: {
    isOnSpecial: (p: IndexedProduct) => boolean;
    isVatZero: (p: IndexedProduct) => boolean;
  }
): CompactSearchRow[] {
  return catalogue.map((p) => ({
    id: p.id,
    name: p.name,
    lowerName: p.lowerName,
    store: p.store,
    category: p.category,
    aisleKey: p.aisleKey,
    onSpecial: helpers.isOnSpecial(p),
    vatZero: helpers.isVatZero(p),
    isCombo: p.combo.isCombo,
    validUntil: p.validUntil || '',
    ...(p.eans && p.eans.length > 0 ? {eans: p.eans} : {}),
  }));
}

export function buildCompactSearchIndexFromRaw(
  rawItems: RawSearchIndexInput[],
  isVatZero: (item: {name: string; lowerName?: string; category?: string}) => boolean
): CompactSearchRow[] {
  const rows: CompactSearchRow[] = new Array(rawItems.length);
  for (let i = 0; i < rawItems.length; i++) {
    const p = rawItems[i];
    rows[i] = {
      id: p.id,
      name: p.name,
      lowerName: p.lowerName,
      store: p.store,
      category: p.category,
      aisleKey: p.aisleKey ?? '',
      onSpecial: p.onSpecial,
      vatZero: isVatZero(p),
      isCombo: p.isCombo,
      validUntil: p.validUntil,
      ...(p.eans && p.eans.length > 0 ? {eans: p.eans} : {}),
    };
  }
  return rows;
}
