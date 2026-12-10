import type {CategoryKey} from '../types/grocery';
import {getJhbDateIso, type TillSlipSelection} from './tillSlipPicker';

export const TILL_SLIP_CACHE_KEY = 'gb_za_till_slip_cache_v2';
export const LAST_VIEWED_CATEGORY_KEY = 'gb_za_last_category';

export interface CachedTillSlipRecord {
  dateIso: string;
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

/**
 * Reads today's cached daily till slip if it belongs to the same calendar day in SAST.
 * Never returns Example / seed slips or expired previous-day slips.
 */
export function readCachedTillSlip(
  todayIso: string = getJhbDateIso()
): CachedTillSlipRecord | null {
  try {
    const raw = window.localStorage.getItem(TILL_SLIP_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedTillSlipRecord>;
    if (
      !parsed ||
      !parsed.selection ||
      typeof parsed.cachedAt !== 'number' ||
      parsed.dateIso !== todayIso ||
      parsed.selection.kind !== 'multi_store' ||
      parsed.selection.savingRand <= 0 ||
      parsed.selection.isExample ||
      parsed.selection.sourceKind === 'seed'
    ) {
      return null;
    }
    const validPool = Array.isArray(parsed.pool)
      ? parsed.pool.filter(
          (item) =>
            item &&
            item.kind === 'multi_store' &&
            item.savingRand > 0 &&
            !item.isExample &&
            item.sourceKind !== 'seed'
        )
      : [];
    return {
      dateIso: parsed.dateIso,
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
  catalogueUpdated = '',
  todayIso: string = getJhbDateIso()
): void {
  const validPool = pool.filter(
    (s) =>
      s &&
      s.kind === 'multi_store' &&
      s.savingRand > 0 &&
      !s.isExample &&
      s.sourceKind !== 'seed'
  );
  if (validPool.length === 0) return;
  const now = Date.now();
  const record: CachedTillSlipRecord = {
    dateIso: todayIso,
    selection: validPool[0],
    pool: validPool.slice(0, 12),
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
  catalogueUpdated = '',
  todayIso: string = getJhbDateIso()
): void {
  writeCachedTillSlipPool([selection], catalogueUpdated, todayIso);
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
