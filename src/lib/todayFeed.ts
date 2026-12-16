import {
  type ContentSpecialItem,
  type ContentThemeFilter,
  filterAndSortContentItems,
} from './contentPost';

export const TODAY_SHELF_MAX_ITEMS = 10;
export const TODAY_SHELF_MIN_ITEMS = 4;

export interface TodayShelfConfig {
  id: 'festive' | 'braai' | 'bigsave' | 'fresh' | 'snacks' | 'staples';
  filter: ContentThemeFilter;
  titleKey:
    | 'shelf_festive'
    | 'shelf_braai'
    | 'shelf_bigsave'
    | 'shelf_fresh'
    | 'shelf_snacks'
    | 'shelf_staples';
}

export interface TodayShelf extends TodayShelfConfig {
  items: ContentSpecialItem[];
}

/**
 * Picks the product with the largest price gap between 2+ shops.
 * Returns null if no multi-shop item with a positive gap exists.
 */
export function pickBestDealToday(
  items: ContentSpecialItem[]
): ContentSpecialItem | null {
  let best: ContentSpecialItem | null = null;
  for (const item of items) {
    if (item.stores.length < 2 || !Number.isFinite(item.priceDiff) || item.priceDiff <= 0) {
      continue;
    }
    if (!best || item.priceDiff > best.priceDiff) {
      best = item;
    }
  }
  return best;
}

/**
 * Returns the shelf display order for the Today screen:
 * - On Fridays (5) and Saturdays (6), put "Braai this weekend" first.
 * - Otherwise start with "Biggest savings".
 * - In December (month === 11), add "Festive season" first.
 */
export function buildTodayShelfOrder(now: Date = new Date()): TodayShelfConfig[] {
  const day = now.getDay();
  const isBraaiDay = day === 5 || day === 6;
  const isDecember = now.getMonth() === 11;

  const braai: TodayShelfConfig = {
    id: 'braai',
    filter: 'braai',
    titleKey: 'shelf_braai',
  };
  const bigsave: TodayShelfConfig = {
    id: 'bigsave',
    filter: 'bigsave',
    titleKey: 'shelf_bigsave',
  };
  const fresh: TodayShelfConfig = {
    id: 'fresh',
    filter: 'fresh',
    titleKey: 'shelf_fresh',
  };
  const snacks: TodayShelfConfig = {
    id: 'snacks',
    filter: 'snacks',
    titleKey: 'shelf_snacks',
  };
  const staples: TodayShelfConfig = {
    id: 'staples',
    filter: 'staples',
    titleKey: 'shelf_staples',
  };

  const base: TodayShelfConfig[] = isBraaiDay
    ? [braai, bigsave, fresh, snacks, staples]
    : [bigsave, braai, fresh, snacks, staples];

  if (isDecember) {
    return [
      {
        id: 'festive',
        filter: 'weekend',
        titleKey: 'shelf_festive',
      },
      ...base,
    ];
  }

  return base;
}

/**
 * Builds populated Today shelves using the existing theme filters.
 * - Caps each shelf to at most 10 items.
 * - Hides any shelf with fewer than 4 items.
 */
export function buildTodayShelves(
  items: ContentSpecialItem[],
  now: Date = new Date(),
  maxPerShelf: number = TODAY_SHELF_MAX_ITEMS,
  minPerShelf: number = TODAY_SHELF_MIN_ITEMS
): TodayShelf[] {
  const cap = Math.min(Math.max(1, maxPerShelf), TODAY_SHELF_MAX_ITEMS);
  const shelves: TodayShelf[] = [];

  for (const config of buildTodayShelfOrder(now)) {
    const matched = filterAndSortContentItems(items, config.filter);
    if (matched.length < minPerShelf) continue;
    shelves.push({
      ...config,
      items: matched.slice(0, cap),
    });
  }

  return shelves;
}
