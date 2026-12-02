import type {CategoryKey} from '../types/grocery';
import type {TillSlipSelection} from './tillSlipPicker';

export const TILL_SLIP_CACHE_KEY = 'gb_za_till_slip_cache_v1';
export const LAST_VIEWED_CATEGORY_KEY = 'gb_za_last_category';

export interface CachedTillSlipRecord {
  selection: TillSlipSelection;
  pool?: TillSlipSelection[];
  cachedAt: number;
  dayLabel: string;
  catalogueUpdated: string;
}

export function formatCachedDayLabel(timestamp: number): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return 'earlier this week';
  try {
    return new Intl.DateTimeFormat('en-ZA', {
      timeZone: 'Africa/Johannesburg',
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

export function readCachedTillSlip(): CachedTillSlipRecord | null {
  try {
    const raw = window.localStorage.getItem(TILL_SLIP_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedTillSlipRecord>;
    if (
      !parsed ||
      !parsed.selection ||
      typeof parsed.cachedAt !== 'number' ||
      parsed.selection.kind === 'empty'
    ) {
      return null;
    }
    const validPool = Array.isArray(parsed.pool)
      ? parsed.pool.filter((item) => item && item.kind !== 'empty')
      : [];
    return {
      selection: parsed.selection,
      pool: validPool.length > 0 ? validPool : [parsed.selection],
      cachedAt: parsed.cachedAt,
      dayLabel: parsed.dayLabel || formatCachedDayLabel(parsed.cachedAt),
      catalogueUpdated: parsed.catalogueUpdated || '',
    };
  } catch {
    return null;
  }
}

export function writeCachedTillSlipPool(
  pool: TillSlipSelection[],
  catalogueUpdated = ''
): void {
  const validPool = pool.filter(
    (s) => s && s.kind !== 'empty' && s.sourceKind !== 'seed'
  );
  if (validPool.length === 0) return;
  const now = Date.now();
  const record: CachedTillSlipRecord = {
    selection: validPool[0],
    pool: validPool.slice(0, 6),
    cachedAt: now,
    dayLabel: formatCachedDayLabel(now),
    catalogueUpdated,
  };
  try {
    window.localStorage.setItem(TILL_SLIP_CACHE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage quota errors
  }
}

export function writeCachedTillSlip(
  selection: TillSlipSelection,
  catalogueUpdated = ''
): void {
  writeCachedTillSlipPool([selection], catalogueUpdated);
}

export function readLastViewedCategory(): CategoryKey | null {
  try {
    const raw = window.localStorage.getItem(LAST_VIEWED_CATEGORY_KEY);
    if (!raw || raw === 'all') return null;
    return raw as CategoryKey;
  } catch {
    return null;
  }
}

export function writeLastViewedCategory(category: CategoryKey): void {
  try {
    if (!category || category === 'all') {
      window.localStorage.removeItem(LAST_VIEWED_CATEGORY_KEY);
    } else {
      window.localStorage.setItem(LAST_VIEWED_CATEGORY_KEY, category);
    }
  } catch {
    // ignore storage errors
  }
}
