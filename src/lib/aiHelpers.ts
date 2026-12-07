import {formatZar, getJhbTodayIso, getShopInfo} from './format';
import type {
  CategoryKey,
  IndexedProduct,
  PantryItem,
  ShopKey,
  ShopMeta,
} from '../types/grocery';

export const FOOD_SPECIAL_CATEGORIES = new Set<CategoryKey>([
  'produce',
  'meat',
  'dairy',
  'pantry',
  'bakery',
  'deli',
  'frozen',
  'hot',
  'drinks',
]);

const CORE_COOKING_CATEGORIES = new Set<CategoryKey>([
  'produce',
  'meat',
  'dairy',
  'pantry',
  'bakery',
]);

/**
 * Picks up to `limit` food-only specials relevant to the user's pantry
 * (prioritizing active deals, verified markdowns, pantry overlap, and store diversity).
 */
export function selectRelevantFoodSpecials(
  catalogue: IndexedProduct[],
  pantryItems: Array<Pick<PantryItem, 'name'>>,
  limit = 18,
  shopMetas?: Partial<Record<ShopKey, ShopMeta>>,
  todayOverride?: string
): string[] {
  if (!catalogue.length || limit <= 0) return [];
  const today = todayOverride || getJhbTodayIso();

  const pantryTokens = new Set<string>();
  for (const p of pantryItems) {
    const words = String(p.name || '')
      .toLowerCase()
      .split(/[^a-z0-9]+/);
    for (const w of words) {
      if (w.length >= 3) pantryTokens.add(w);
    }
  }

  const foodActive: IndexedProduct[] = [];
  const foodEnded: IndexedProduct[] = [];
  for (const item of catalogue) {
    if (!FOOD_SPECIAL_CATEGORIES.has(item.category)) continue;
    const until = item.validUntil || shopMetas?.[item.store]?.validUntil || '';
    if (until && until < today) {
      foodEnded.push(item);
    } else {
      foodActive.push(item);
    }
  }

  const pool = foodActive.length >= Math.min(limit, 6) ? foodActive : [...foodActive, ...foodEnded];
  if (!pool.length) return [];

  const scored = pool.map((item) => {
    let score = CORE_COOKING_CATEGORIES.has(item.category) ? 2 : 1;
    if (
      (item.cardPrice > 0 && item.cardPrice < item.price) ||
      item.combo.saving > 0 ||
      Boolean(item.multiBuy)
    ) {
      score += 2;
    }
    if (pantryTokens.size > 0) {
      const words = item.lowerName.split(/[^a-z0-9]+/);
      for (const w of words) {
        if (w.length >= 3 && pantryTokens.has(w)) {
          score += 3;
          break;
        }
      }
    }
    const effPrice =
      item.cardPrice > 0 && item.cardPrice < item.price ? item.cardPrice : item.price;
    return {item, score, effPrice};
  });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.effPrice - b.effPrice ||
      a.item.name.localeCompare(b.item.name)
  );

  // Spread picks across stores so prompts stay balanced (max 4 per store first pass)
  const picked: typeof scored = [];
  const seenNames = new Set<string>();
  const storeCounts = new Map<ShopKey, number>();
  const perStoreCap = Math.max(2, Math.ceil(limit / 4));

  for (const pass of [0, 1]) {
    for (const entry of scored) {
      if (picked.length >= limit) break;
      if (seenNames.has(entry.item.lowerName)) continue;
      const count = storeCounts.get(entry.item.store) || 0;
      if (pass === 0 && count >= perStoreCap) continue;
      seenNames.add(entry.item.lowerName);
      storeCounts.set(entry.item.store, count + 1);
      picked.push(entry);
    }
  }

  return picked.map(
    ({item, effPrice}) =>
      `${item.name} (${formatZar(effPrice)} at ${getShopInfo(item.store).label})`
  );
}

interface RawRefineMeal {
  slot?: unknown;
  title?: unknown;
  pantryIngredientsUsed?: unknown;
  missingIngredients?: unknown;
}

interface RawRefineDay {
  dayLabel?: unknown;
  meals?: unknown;
}

interface RawRefinePlan {
  planTitle?: unknown;
  days?: unknown;
  consolidatedShoppingList?: unknown;
}

/**
 * Strips verbose recipe steps, descriptions, and metadata from an existing meal plan
 * before sending it to `/api/meal-plan/refine` to cut input token usage.
 */
export function buildCompactRefinePlan(rawPlan: unknown): {
  planTitle: string;
  days: Array<{
    dayLabel: string;
    meals: Array<{
      slot: string;
      title: string;
      pantryUsed: string[];
      missing: string[];
    }>;
  }>;
  shoppingList: string[];
} {
  const plan = (rawPlan && typeof rawPlan === 'object' ? rawPlan : {}) as RawRefinePlan;
  const rawDays = Array.isArray(plan.days) ? plan.days.slice(0, 7) : [];
  const days = rawDays.map((d, idx) => {
    const day = (d && typeof d === 'object' ? d : {}) as RawRefineDay;
    const rawMeals = Array.isArray(day.meals) ? day.meals.slice(0, 6) : [];
    return {
      dayLabel: String(day.dayLabel || `Day ${idx + 1}`).slice(0, 40),
      meals: rawMeals.map((m) => {
        const meal = (m && typeof m === 'object' ? m : {}) as RawRefineMeal;
        const pantryUsed = Array.isArray(meal.pantryIngredientsUsed)
          ? meal.pantryIngredientsUsed
              .slice(0, 12)
              .map((x) => String(x || '').trim().slice(0, 40))
              .filter(Boolean)
          : [];
        const missing = Array.isArray(meal.missingIngredients)
          ? meal.missingIngredients
              .slice(0, 10)
              .map((x) => String(x || '').trim().slice(0, 40))
              .filter(Boolean)
          : [];
        return {
          slot: String(meal.slot || 'Meal').slice(0, 20),
          title: String(meal.title || '').trim().slice(0, 80),
          pantryUsed,
          missing,
        };
      }),
    };
  });

  const shoppingList = Array.isArray(plan.consolidatedShoppingList)
    ? plan.consolidatedShoppingList
        .slice(0, 25)
        .map((entry) => {
          if (typeof entry === 'string') return entry.trim().slice(0, 50);
          if (entry && typeof entry === 'object' && 'item' in entry) {
            return String((entry as {item?: unknown}).item || '')
              .trim()
              .slice(0, 50);
          }
          return '';
        })
        .filter(Boolean)
    : [];

  return {
    planTitle: String(plan.planTitle || 'Meal Plan').trim().slice(0, 80),
    days,
    shoppingList,
  };
}

export interface TtlCache<T> {
  get(key: string, now?: number): T | undefined;
  set(key: string, value: T, now?: number): void;
  clear(): void;
  readonly size: number;
}

/** Simple bounded LRU+TTL in-memory cache for server AI responses. */
export function createTtlCache<T>(options: {
  ttlMs: number;
  maxEntries: number;
}): TtlCache<T> {
  const {ttlMs, maxEntries} = options;
  const store = new Map<string, {value: T; expiresAt: number}>();

  return {
    get(key: string, now = Date.now()): T | undefined {
      const hit = store.get(key);
      if (!hit) return undefined;
      if (hit.expiresAt <= now) {
        store.delete(key);
        return undefined;
      }
      // Refresh insertion order for LRU eviction
      store.delete(key);
      store.set(key, hit);
      return hit.value;
    },
    set(key: string, value: T, now = Date.now()): void {
      if (store.has(key)) store.delete(key);
      while (store.size >= maxEntries) {
        const oldestKey = store.keys().next().value;
        if (oldestKey === undefined) break;
        store.delete(oldestKey);
      }
      store.set(key, {value, expiresAt: now + ttlMs});
    },
    clear(): void {
      store.clear();
    },
    get size(): number {
      return store.size;
    },
  };
}
