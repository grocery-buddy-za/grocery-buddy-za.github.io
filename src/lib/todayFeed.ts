import {
  type ContentSpecialItem,
  type ContentStorePriceRow,
  type ContentThemeFilter,
  filterAndSortContentItems,
} from './contentPost';
import {isSpecialCurrent} from './format';
import type {CategoryKey, ShopKey, ShopMeta} from '../types/grocery';

export const TODAY_SHELF_MAX_ITEMS = 10;
export const TODAY_SHELF_MIN_ITEMS = 4;
export const TODAY_FEED_VERSION = 1;
export const TODAY_FEED_HERO_POOL_SIZE = 48;
export const TODAY_FEED_SHELF_POOL_SIZE = 24;

export interface TodayFeedStoreRow extends ContentStorePriceRow {
  productId?: string;
  validFrom?: string;
  validUntil?: string;
}

export interface TodayFeedCandidate extends Omit<ContentSpecialItem, 'stores' | 'cheapestStores'> {
  stores: TodayFeedStoreRow[];
  cheapestStores: TodayFeedStoreRow[];
}

export interface TodayFeedPayload {
  v: number;
  updated: string;
  builtForDate: string;
  shops: Partial<Record<ShopKey, ShopMeta>>;
  items: TodayFeedCandidate[];
}

const NON_FOOD_CATEGORIES = new Set<CategoryKey>([
  'household',
  'baby',
  'personal',
  'health',
  'pet',
  'outdoor',
]);

const FESTIVE_FOOD_RE =
  /\b(?:turkey|gammon|ham|christmas|festive|mince pies?|pudding|fruit cake|nuts|dates|nougat|marshmallows|chocolates?|sweets|cheese|cream|crackers|biscuits|trifle|custard|cranberry|cookies|panettone|roast|salmon|prawns|snacks)\b/i;

function hasExplicitImage(item: ContentSpecialItem): boolean {
  return item.imageCandidates.some(
    (c) => Array.isArray(c.explicitImages) && c.explicitImages.length > 0
  );
}

function getPriceGapRatio(item: ContentSpecialItem): number {
  if (!Number.isFinite(item.highestPrice) || item.highestPrice <= 0) return Infinity;
  return item.priceDiff / item.highestPrice;
}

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

export const BEST_DEAL_HOUR_MS = 3_600_000;
export const BEST_DEAL_ROTATION_POOL_SIZE = 24;

export function getBestDealHourSlot(now: Date = new Date()): number {
  const ms = now.getTime();
  if (!Number.isFinite(ms)) return 0;
  return Math.floor(ms / BEST_DEAL_HOUR_MS);
}

/**
 * Picks a believable featured deal across 2+ shops, rotating every hour
 * through the top qualifying deals:
 * - Not alcohol, not non-food (household/baby/personal/health/pet/outdoor)
 * - Sold in 2+ shops, lowestPrice >= 20, priceDiff >= 10
 * - priceDiff / highestPrice <= 0.6 (rejects mismatched pack sizes)
 * - Prefers items with an explicit image if any exist
 * - Ranks by largest priceDiff / highestPrice, breaking ties by larger priceDiff
 * - Rotates hourly across up to BEST_DEAL_ROTATION_POOL_SIZE top deals
 */
export function pickBestDealToday(
  items: ContentSpecialItem[],
  now: Date = new Date()
): ContentSpecialItem | null {
  const candidates = items.filter((item) => {
    if (item.isAlcohol) return false;
    if (NON_FOOD_CATEGORIES.has(item.category)) return false;
    if (item.stores.length < 2) return false;
    if (!Number.isFinite(item.lowestPrice) || item.lowestPrice < 20) return false;
    if (!Number.isFinite(item.priceDiff) || item.priceDiff < 10) return false;
    if (!Number.isFinite(item.highestPrice) || item.highestPrice <= 0) return false;
    if (item.priceDiff / item.highestPrice > 0.6) return false;
    return true;
  });

  if (candidates.length === 0) return null;

  const withImages = candidates.filter(hasExplicitImage);
  const pool = withImages.length > 0 ? withImages : candidates;

  pool.sort((a, b) => {
    const ratioDiff = getPriceGapRatio(b) - getPriceGapRatio(a);
    if (Math.abs(ratioDiff) > 1e-9) return ratioDiff;
    if (b.priceDiff !== a.priceDiff) return b.priceDiff - a.priceDiff;
    return a.id.localeCompare(b.id);
  });

  const rotationPool = pool.slice(0, BEST_DEAL_ROTATION_POOL_SIZE);
  if (rotationPool.length === 0) return null;

  const hourSlot = getBestDealHourSlot(now);
  const idx =
    ((hourSlot % rotationPool.length) + rotationPool.length) %
    rotationPool.length;
  return rotationPool[idx] || null;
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
 * - Excludes alcohol from every shelf.
 * - "Biggest savings" drops items with priceDiff / highestPrice > 0.6.
 * - "Staples" drops non-food categories and items with lowestPrice > 400.
 * - "Festive season" shows non-alcohol, non-household festive food (or falls back to non-alcohol, non-household weekend items if < 4 match).
 * - In every shelf, puts items with an explicit image first when there are at least 4 of them.
 * - Caps each shelf to at most 10 items and hides any shelf with fewer than 4 items.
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
    let matched: ContentSpecialItem[];

    if (config.id === 'festive') {
      const festiveFood = items.filter(
        (item) =>
          !item.isAlcohol &&
          item.category !== 'household' &&
          FESTIVE_FOOD_RE.test(item.productName)
      );
      if (festiveFood.length >= minPerShelf) {
        matched = festiveFood;
      } else {
        matched = filterAndSortContentItems(items, 'weekend').filter(
          (item) => !item.isAlcohol && item.category !== 'household'
        );
      }
    } else {
      matched = filterAndSortContentItems(items, config.filter).filter(
        (item) => !item.isAlcohol
      );
      if (config.id === 'bigsave') {
        matched = matched.filter(
          (item) =>
            Number.isFinite(item.highestPrice) &&
            item.highestPrice > 0 &&
            item.priceDiff / item.highestPrice <= 0.6
        );
      } else if (config.id === 'staples') {
        matched = matched.filter(
          (item) =>
            !NON_FOOD_CATEGORIES.has(item.category) &&
            item.lowestPrice <= 400
        );
      }
    }

    if (matched.length < minPerShelf) continue;

    const withImages = matched.filter(hasExplicitImage);
    const ordered =
      withImages.length >= minPerShelf
        ? [...withImages, ...matched.filter((item) => !hasExplicitImage(item))]
        : matched;

    shelves.push({
      ...config,
      items: ordered.slice(0, cap),
    });
  }

  return shelves;
}

/**
 * Selects a compact deduplicated candidate pool from the full ContentSpecialItem
 * list so build-time JSON preserves exact hero rotation, day-of-week ordering,
 * December festive shelf (including weekend fallback), and SA-time expiry rules.
 */
export function selectTodayFeedCandidates(
  items: ContentSpecialItem[],
  heroPoolSize: number = TODAY_FEED_HERO_POOL_SIZE,
  shelfPoolSize: number = TODAY_FEED_SHELF_POOL_SIZE
): ContentSpecialItem[] {
  const byId = new Map<string, ContentSpecialItem>();
  const addItem = (item: ContentSpecialItem) => {
    if (!byId.has(item.id)) byId.set(item.id, item);
  };

  // Hero candidates: keep top image and non-image pools so expiry falls through cleanly
  const heroEligible = items.filter((item) => {
    if (item.isAlcohol) return false;
    if (NON_FOOD_CATEGORIES.has(item.category)) return false;
    if (item.stores.length < 2) return false;
    if (!Number.isFinite(item.lowestPrice) || item.lowestPrice < 20) return false;
    if (!Number.isFinite(item.priceDiff) || item.priceDiff < 10) return false;
    if (!Number.isFinite(item.highestPrice) || item.highestPrice <= 0) return false;
    if (item.priceDiff / item.highestPrice > 0.6) return false;
    return true;
  });
  const sortHero = (list: ContentSpecialItem[]) =>
    list.sort((a, b) => {
      const ratioDiff = getPriceGapRatio(b) - getPriceGapRatio(a);
      if (Math.abs(ratioDiff) > 1e-9) return ratioDiff;
      if (b.priceDiff !== a.priceDiff) return b.priceDiff - a.priceDiff;
      return a.id.localeCompare(b.id);
    });
  const heroWithImages = sortHero(heroEligible.filter(hasExplicitImage));
  const heroWithoutImages = sortHero(heroEligible.filter((i) => !hasExplicitImage(i)));
  for (const item of heroWithImages.slice(0, heroPoolSize)) addItem(item);
  for (const item of heroWithoutImages.slice(0, heroPoolSize)) addItem(item);

  const pushShelfPool = (matched: ContentSpecialItem[]) => {
    const withImages = matched.filter(hasExplicitImage);
    const withoutImages = matched.filter((i) => !hasExplicitImage(i));
    for (const item of withImages.slice(0, shelfPoolSize)) addItem(item);
    for (const item of withoutImages.slice(0, Math.min(shelfPoolSize, 12))) addItem(item);
  };

  // Festive food + weekend fallback pools (for December)
  pushShelfPool(
    items.filter(
      (item) =>
        !item.isAlcohol &&
        item.category !== 'household' &&
        FESTIVE_FOOD_RE.test(item.productName)
    )
  );
  pushShelfPool(
    filterAndSortContentItems(items, 'weekend').filter(
      (item) => !item.isAlcohol && item.category !== 'household'
    )
  );

  // Regular shelves
  const baseFilters: Array<{id: TodayShelfConfig['id']; filter: ContentThemeFilter}> = [
    {id: 'braai', filter: 'braai'},
    {id: 'bigsave', filter: 'bigsave'},
    {id: 'fresh', filter: 'fresh'},
    {id: 'snacks', filter: 'snacks'},
    {id: 'staples', filter: 'staples'},
  ];
  for (const cfg of baseFilters) {
    let matched = filterAndSortContentItems(items, cfg.filter).filter(
      (item) => !item.isAlcohol
    );
    if (cfg.id === 'bigsave') {
      matched = matched.filter(
        (item) =>
          Number.isFinite(item.highestPrice) &&
          item.highestPrice > 0 &&
          item.priceDiff / item.highestPrice <= 0.6
      );
    } else if (cfg.id === 'staples') {
      matched = matched.filter(
        (item) =>
          !NON_FOOD_CATEGORIES.has(item.category) && item.lowestPrice <= 400
      );
    }
    pushShelfPool(matched);
  }

  return [...byId.values()];
}

/**
 * Filters a build-time TodayFeedPayload against the live South African date,
 * dropping expired shop rows and recomputing cheapest/diff fields when a
 * multi-store item loses an expired store.
 */
export function filterTodayFeedCandidates(
  payload: TodayFeedPayload,
  todayIso: string
): TodayFeedCandidate[] {
  const shops = payload.shops || {};
  const active: TodayFeedCandidate[] = [];

  for (const item of payload.items || []) {
    const surviving = (item.stores || []).filter((s) =>
      isSpecialCurrent(
        {validFrom: s.validFrom, validUntil: s.validUntil},
        shops[s.store],
        todayIso
      )
    );
    if (surviving.length === 0) continue;

    if (surviving.length === item.stores.length) {
      active.push(item);
      continue;
    }

    const sorted = [...surviving].sort((a, b) => a.price - b.price);
    const lowestPrice = sorted[0].price;
    const highestPrice = sorted[sorted.length - 1].price;
    const priceDiff = Math.max(0, highestPrice - lowestPrice);
    const cheapestCount = sorted.filter((s) => Math.abs(s.price - lowestPrice) < 0.005).length;
    const updatedStores = sorted.map((s) => {
      const isCheapest = Math.abs(s.price - lowestPrice) < 0.005;
      return {
        ...s,
        isCheapest,
        isTie: isCheapest && cheapestCount > 1,
      };
    });
    const survivingStoreSet = new Set(updatedStores.map((s) => s.store));
    active.push({
      ...item,
      stores: updatedStores,
      cheapestStores: updatedStores.filter((s) => s.isCheapest),
      lowestPrice,
      highestPrice,
      priceDiff,
      hasSingleWinner: cheapestCount === 1,
      imageCandidates: item.imageCandidates.filter((c) => survivingStoreSet.has(c.store)),
    });
  }

  return active;
}

export function getTodayFeedProductId(item: ContentSpecialItem): string | undefined {
  const stores = item.stores as TodayFeedStoreRow[];
  const cheapest = stores.find((s) => s.isCheapest) || stores[0];
  if (cheapest?.productId) return cheapest.productId;
  return stores.find((s) => Boolean(s.productId))?.productId;
}
